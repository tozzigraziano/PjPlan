import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeAttachment } from '../lib/serializers';
import { idSchema, nameSchema, paramIdSchema, textSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { assertTaskOfProject } from '../services/refs';
import { findOpenProject, findProject } from '../services/tasks';

const ALLOWED_URL_SCHEMES = new Set(['http', 'https', 'file']);

/**
 * file_url è un riferimento al documento (URL http/https/file o percorso di rete/locale): il backend non
 * riceve né conserva file binari. Gli altri schemi (javascript:, data:, ...) sono rifiutati; "C:\..." è un percorso.
 */
export const fileUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((value) => {
    const scheme = /^([a-z][a-z0-9+.-]+):/i.exec(value)?.[1];
    return scheme === undefined || ALLOWED_URL_SCHEMES.has(scheme.toLowerCase());
  }, 'Expected an http(s)/file URL or a file path');

const attachmentFields = {
  title: nameSchema,
  file_name: textSchema(255).optional(),
  file_url: fileUrlSchema.nullable().optional(),
  notes: textSchema(10_000).optional(),
  // Senza task_id l'allegato è del progetto; con task_id è un documento di quel task (che deve essere del progetto)
  task_id: idSchema.nullable().optional(),
};
const createSchema = z.strictObject(attachmentFields);
const updateSchema = z.strictObject({ ...attachmentFields, title: nameSchema.optional() });

const listQuerySchema = z.object({ task_id: paramIdSchema.optional() });
const projectParamsSchema = z.object({ projectId: paramIdSchema });
const childParamsSchema = z.object({ projectId: paramIdSchema, childId: paramIdSchema });

/** GET/POST/PUT/DELETE /projects/:projectId/attachments (note e riferimenti a documenti del progetto o dei suoi task). */
export function createAttachmentsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.attachments, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const query = listQuerySchema.parse(req.query);
    await findProject(prisma, projectId);
    const attachments = await prisma.attachment.findMany({
      where: { projectId, taskId: query.task_id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    sendOk(res, attachments.map(serializeAttachment));
  });

  router.get('/:childId', requirePermission(SECTION.attachments, 'read'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const attachment = await prisma.attachment.findFirst({ where: { id: childId, projectId } });
    if (!attachment) throw notFound('Attachment not found');
    sendOk(res, serializeAttachment(attachment));
  });

  router.post('/', requirePermission(SECTION.attachments, 'create'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const body = createSchema.parse(req.body);
    const attachment = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      if (body.task_id != null) await assertTaskOfProject(tx, body.task_id, projectId);
      return tx.attachment.create({
        data: {
          projectId,
          taskId: body.task_id ?? null,
          title: body.title,
          fileName: body.file_name ?? null,
          fileUrl: body.file_url ?? null,
          notes: body.notes ?? null,
          uploadedBy: req.user!.id,
        },
      });
    });
    sendOk(res, serializeAttachment(attachment), 201);
  });

  router.put('/:childId', requirePermission(SECTION.attachments, 'update'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const attachment = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      if (body.task_id != null) await assertTaskOfProject(tx, body.task_id, projectId);
      const { count } = await tx.attachment.updateMany({
        where: { id: childId, projectId },
        data: {
          taskId: body.task_id,
          title: body.title,
          fileName: body.file_name,
          fileUrl: body.file_url,
          notes: body.notes,
        },
      });
      if (count === 0) throw notFound('Attachment not found');
      return tx.attachment.findUniqueOrThrow({ where: { id: childId } });
    });
    sendOk(res, serializeAttachment(attachment));
  });

  router.delete('/:childId', requirePermission(SECTION.attachments, 'delete'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const { count } = await tx.attachment.deleteMany({ where: { id: childId, projectId } });
      if (count === 0) throw notFound('Attachment not found');
    });
    sendOk(res, { deleted: true });
  });

  return router;
}
