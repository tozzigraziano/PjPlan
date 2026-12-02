import { Router, type Request, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { forbidden, notFound, unprocessable } from '../lib/errors';
import { parseMentionTokens } from '../lib/mentions';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeComment } from '../lib/serializers';
import { idParamSchema, idSchema, paramIdSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import type { Db } from '../services/calendar';
import type { NotificationInput } from '../services/notifier';
import { assertProjectOpen, findTask } from '../services/tasks';

const contentSchema = z.string().trim().min(1).max(20_000);
// mentions: ids utente espliciti, che si sommano alle @menzioni trovate nel testo
const createSchema = z.strictObject({ content: contentSchema, mentions: z.array(idSchema).max(100).optional() });
const updateSchema = z.strictObject({ content: contentSchema.optional(), mentions: z.array(idSchema).max(100).optional() });

const taskParamsSchema = z.object({ taskId: paramIdSchema });

const commentInclude = {
  author: { select: { id: true, email: true } },
  mentions: { select: { user: { select: { id: true, email: true } } } },
} satisfies Prisma.TaskCommentInclude;

/** Ids degli utenti attivi menzionati nel testo (regola in lib/mentions.ts) o indicati esplicitamente. */
export async function resolveMentionedUsers(db: Db, content: string, explicitIds: number[] = []): Promise<number[]> {
  const ids = new Set<number>();
  const tokens = parseMentionTokens(content);
  if (tokens.length > 0) {
    const emails = tokens.filter((token) => token.includes('@'));
    const locals = tokens.filter((token) => !token.includes('@'));
    const users = await db.user.findMany({
      where: {
        isActive: true,
        OR: [
          ...(emails.length > 0 ? [{ email: { in: emails } }] : []),
          ...locals.map((local) => ({ email: { startsWith: `${local}@`, mode: 'insensitive' as const } })),
        ],
      },
      select: { id: true, email: true },
    });
    const byLocal = new Map<string, number[]>();
    for (const user of users) {
      const local = user.email.split('@')[0].toLowerCase();
      byLocal.set(local, [...(byLocal.get(local) ?? []), user.id]);
    }
    for (const token of tokens) {
      if (token.includes('@')) {
        const match = users.find((user) => user.email.toLowerCase() === token);
        if (match) ids.add(match.id);
      } else {
        const matches = byLocal.get(token) ?? [];
        if (matches.length === 1) ids.add(matches[0]);
      }
    }
  }
  const explicit = [...new Set(explicitIds)];
  if (explicit.length > 0) {
    const found = await db.user.count({ where: { id: { in: explicit }, isActive: true } });
    if (found !== explicit.length) {
      throw unprocessable('mentions contains ids that do not reference active users', 'INVALID_USER');
    }
    for (const id of explicit) ids.add(id);
  }
  return [...ids];
}

export function createTaskCommentsRouter(deps: AppDeps): Router {
  const { prisma, notifier } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.taskComments, 'read'), async (req: Request, res: Response) => {
    const { taskId } = taskParamsSchema.parse(req.params);
    await findTask(prisma, taskId);
    const comments = await prisma.taskComment.findMany({
      where: { taskId },
      include: commentInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, comments.map(serializeComment));
  });

  // Ogni utente menzionato (diverso dall'autore) riceve una notifica, recapitata anche via WebSocket
  router.post('/', requirePermission(SECTION.taskComments, 'create'), async (req: Request, res: Response) => {
    const { taskId } = taskParamsSchema.parse(req.params);
    const body = createSchema.parse(req.body);
    const author = req.user!;
    const { comment, notifications } = await prisma.$transaction(async (tx) => {
      const task = await findTask(tx, taskId);
      assertProjectOpen(task.project);
      const mentioned = (await resolveMentionedUsers(tx, body.content, body.mentions)).filter((id) => id !== author.id);
      const created = await tx.taskComment.create({
        data: {
          taskId,
          authorId: author.id,
          content: body.content,
          mentions: { create: mentioned.map((userId) => ({ userId })) },
        },
        include: commentInclude,
      });
      const items = mentioned.map((userId) => mentionNotification(userId, author.email, task.name, taskId));
      return { comment: created, notifications: await notifier.create(tx, items) };
    });
    notifier.publish(notifications);
    sendOk(res, serializeComment(comment), 201);
  });

  return router;
}

function mentionNotification(userId: number, authorEmail: string, taskName: string, taskId: number): NotificationInput {
  return {
    userId,
    type: 'mention',
    message: `${authorEmail} mentioned you in a comment on "${taskName}"`,
    link: `/tasks/${taskId}`,
  };
}

/** PUT/DELETE /comments/:id — consentito all'autore o a chi ha il permesso update/delete su task_comments. */
export function createCommentsRouter(deps: AppDeps): Router {
  const { prisma, notifier } = deps;
  const router = Router();
  const { authenticate, requirePermission, assertPermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const loadComment = async (db: Db, id: number) => {
    const comment = await db.taskComment.findUnique({
      where: { id },
      include: { ...commentInclude, task: { select: { name: true, project: { select: { status: true } } } } },
    });
    if (!comment) throw notFound('Comment not found');
    return comment;
  };

  const assertCanWrite = async (req: Request, authorId: number, action: 'update' | 'delete') => {
    const user = req.user!;
    if (authorId === user.id) return assertPermission(user, SECTION.taskComments, 'read');
    await assertPermission(user, SECTION.taskComments, action).catch(() => {
      throw forbidden('Only the author or users with permission can modify this comment');
    });
  };

  router.put('/:id', requirePermission(SECTION.taskComments, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const user = req.user!;
    const { comment, notifications } = await prisma.$transaction(async (tx) => {
      const current = await loadComment(tx, id);
      await assertCanWrite(req, current.authorId, 'update');
      assertProjectOpen(current.task.project);
      const content = body.content ?? current.content;
      const explicit = body.mentions ?? [];
      const mentioned = (await resolveMentionedUsers(tx, content, explicit)).filter((uid) => uid !== current.authorId);
      const previous = new Set(current.mentions.map((m) => m.user.id));
      const added = mentioned.filter((uid) => !previous.has(uid));
      await tx.commentMention.deleteMany({ where: { commentId: id, userId: { notIn: mentioned } } });
      await tx.commentMention.createMany({ data: added.map((userId) => ({ commentId: id, userId })) });
      await tx.taskComment.update({ where: { id }, data: { content } });
      const fresh = await tx.taskComment.findUniqueOrThrow({ where: { id }, include: commentInclude });
      const items = added
        .filter((uid) => uid !== user.id)
        .map((uid) => mentionNotification(uid, user.email, current.task.name, current.taskId));
      return { comment: fresh, notifications: await notifier.create(tx, items) };
    });
    notifier.publish(notifications);
    sendOk(res, serializeComment(comment));
  });

  router.delete('/:id', requirePermission(SECTION.taskComments, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      const current = await loadComment(tx, id);
      await assertCanWrite(req, current.authorId, 'delete');
      assertProjectOpen(current.task.project);
      await tx.taskComment.delete({ where: { id } });
    });
    sendOk(res, { deleted: true });
  });

  return router;
}
