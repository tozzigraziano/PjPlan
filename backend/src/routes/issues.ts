import { Router, type Request, type Response } from 'express';
import { IssueSource, IssueStatus, Severity, type ClientIssue } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { toDbDate } from '../lib/dates';
import { conflict, notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { computeProgress } from '../lib/progress';
import { sendOk } from '../lib/response';
import { serializeIssue, serializeTask } from '../lib/serializers';
import {
  dateSchema,
  hoursSchema,
  idParamSchema,
  idSchema,
  markdownSchema,
  nameSchema,
  paramIdSchema,
  textSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { assertTaskOfProject, assertUserExists } from '../services/refs';
import { findOpenProject, findProject, validateTaskRefs } from '../services/tasks';
import { nextTaskSortOrder } from './tasks';

// L'API usa i valori della specifica; in-corso corrisponde al valore Prisma in_corso (@map "in-corso")
const apiStatusSchema = z.enum(['aperta', 'in-corso', 'chiusa']);
const toDbStatus = (status: z.infer<typeof apiStatusSchema>): IssueStatus =>
  status === 'in-corso' ? IssueStatus.in_corso : status;

const issueFields = {
  title: nameSchema,
  description: markdownSchema.optional(),
  source: z.enum(IssueSource).optional(),
  severity: z.enum(Severity).optional(),
  status: apiStatusSchema.optional(),
  assigned_to_user_id: idSchema.nullable().optional(),
  due_date: dateSchema.nullable().optional(),
};
const createSchema = z.strictObject(issueFields);
const updateSchema = z.strictObject({ ...issueFields, title: nameSchema.optional() });

const listQuerySchema = z.object({
  status: apiStatusSchema.optional(),
  severity: z.enum(Severity).optional(),
  source: z.enum(IssueSource).optional(),
  assigned_to_user_id: paramIdSchema.optional(),
});

const createTaskSchema = z.strictObject({
  name: nameSchema.optional(),
  planned_hours: hoursSchema.optional(),
  task_owner_id: idSchema.nullable().optional(),
  due_date: dateSchema.nullable().optional(),
  revision_id: idSchema.nullable().optional(),
});
const linkTaskSchema = z.strictObject({ task_id: idSchema.nullable() });

const projectParamsSchema = z.object({ projectId: paramIdSchema });
const childParamsSchema = z.object({ projectId: paramIdSchema, childId: paramIdSchema });

export function issueAssignmentNotification(issue: Pick<ClientIssue, 'id' | 'projectId' | 'title'>, userId: number) {
  return {
    userId,
    type: 'issue_assigned',
    message: `You have been assigned the issue "${issue.title}"`,
    link: `/projects/${issue.projectId}/issues`,
  };
}

/** GET/POST/PUT/DELETE /projects/:projectId/issues (segnalazioni cliente/interne di un progetto). */
export function createProjectIssuesRouter(deps: AppDeps): Router {
  const { prisma, notifier } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.issues, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const query = listQuerySchema.parse(req.query);
    await findProject(prisma, projectId);
    const issues = await prisma.clientIssue.findMany({
      where: {
        projectId,
        status: query.status ? toDbStatus(query.status) : undefined,
        severity: query.severity,
        source: query.source,
        assignedToUserId: query.assigned_to_user_id,
      },
      orderBy: [{ id: 'asc' }],
    });
    sendOk(res, issues.map(serializeIssue));
  });

  router.get('/:childId', requirePermission(SECTION.issues, 'read'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const issue = await prisma.clientIssue.findFirst({ where: { id: childId, projectId } });
    if (!issue) throw notFound('Issue not found');
    sendOk(res, serializeIssue(issue));
  });

  router.post('/', requirePermission(SECTION.issues, 'create'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const body = createSchema.parse(req.body);
    const issue = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      if (body.assigned_to_user_id != null) await assertUserExists(tx, body.assigned_to_user_id, 'assigned_to_user_id');
      return tx.clientIssue.create({
        data: {
          projectId,
          title: body.title,
          description: body.description ?? null,
          source: body.source ?? 'client',
          severity: body.severity ?? 'media',
          status: body.status ? toDbStatus(body.status) : 'aperta',
          assignedToUserId: body.assigned_to_user_id ?? null,
          dueDate: body.due_date ? toDbDate(body.due_date) : null,
        },
      });
    });
    if (issue.assignedToUserId !== null && issue.assignedToUserId !== req.user!.id) {
      await notifier.notify([issueAssignmentNotification(issue, issue.assignedToUserId)]);
    }
    sendOk(res, serializeIssue(issue), 201);
  });

  router.put('/:childId', requirePermission(SECTION.issues, 'update'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const { issue, previousAssignee } = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const current = await tx.clientIssue.findFirst({ where: { id: childId, projectId } });
      if (!current) throw notFound('Issue not found');
      if (body.assigned_to_user_id != null) await assertUserExists(tx, body.assigned_to_user_id, 'assigned_to_user_id');
      const updated = await tx.clientIssue.update({
        where: { id: childId },
        data: {
          title: body.title,
          description: body.description,
          source: body.source,
          severity: body.severity,
          status: body.status ? toDbStatus(body.status) : undefined,
          assignedToUserId: body.assigned_to_user_id,
          dueDate: body.due_date === undefined ? undefined : body.due_date === null ? null : toDbDate(body.due_date),
        },
      });
      return { issue: updated, previousAssignee: current.assignedToUserId };
    });
    if (
      issue.assignedToUserId !== null &&
      issue.assignedToUserId !== previousAssignee &&
      issue.assignedToUserId !== req.user!.id
    ) {
      await notifier.notify([issueAssignmentNotification(issue, issue.assignedToUserId)]);
    }
    sendOk(res, serializeIssue(issue));
  });

  router.delete('/:childId', requirePermission(SECTION.issues, 'delete'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const { count } = await tx.clientIssue.deleteMany({ where: { id: childId, projectId } });
      if (count === 0) throw notFound('Issue not found');
    });
    sendOk(res, { deleted: true });
  });

  return router;
}

/** POST /issues/:id/create-task, PUT /issues/:id/link-task */
export function createIssuesRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const findIssue = async (db: Pick<typeof prisma, 'clientIssue'>, id: number) => {
    const issue = await db.clientIssue.findUnique({ where: { id } });
    if (!issue) throw notFound('Issue not found');
    return issue;
  };

  // Crea nel progetto della segnalazione un task con titolo/descrizione/scadenza della segnalazione e lo collega
  router.post(
    '/:id/create-task',
    requirePermission(SECTION.issues, 'update'),
    requirePermission(SECTION.tasks, 'create'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const body = createTaskSchema.parse(req.body ?? {});
      const result = await prisma.$transaction(async (tx) => {
        const issue = await findIssue(tx, id);
        const project = await findOpenProject(tx, issue.projectId);
        if (issue.linkedTaskId !== null) {
          throw conflict('The issue is already linked to a task', 'ISSUE_ALREADY_LINKED');
        }
        const plannedHours = body.planned_hours ?? 0;
        const progress = computeProgress(plannedHours, 0, 'open');
        const dueDate =
          body.due_date === undefined ? issue.dueDate : body.due_date === null ? null : toDbDate(body.due_date);
        const taskOwnerId = body.task_owner_id === undefined ? issue.assignedToUserId : body.task_owner_id;
        await validateTaskRefs(tx, project, {
          revisionId: body.revision_id ?? null,
          taskOwnerId,
          startDate: null,
          dueDate,
          timeSlotStart: null,
          timeSlotEnd: null,
          locationType: 'sede',
          addressId: null,
          plantId: null,
          linkedMilestoneId: null,
          startLinkedTo: null,
          endLinkedTo: null,
        });
        const task = await tx.task.create({
          data: {
            projectId: project.id,
            revisionId: body.revision_id ?? null,
            taskOwnerId,
            name: body.name ?? issue.title,
            description: issue.description,
            dueDate,
            plannedHours,
            loggedHours: 0,
            remainingHours: progress.remaining_hours,
            completionPct: progress.completion_pct,
            status: 'open',
            sortOrder: await nextTaskSortOrder(tx, project.id),
          },
        });
        const linked = await tx.clientIssue.update({ where: { id }, data: { linkedTaskId: task.id } });
        return { issue: linked, task };
      });
      sendOk(res, { issue: serializeIssue(result.issue), task: serializeTask(result.task, 0) }, 201);
    },
  );

  // Collega un task esistente dello STESSO progetto (task_id: null scollega)
  router.put('/:id/link-task', requirePermission(SECTION.issues, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { task_id } = linkTaskSchema.parse(req.body);
    const issue = await prisma.$transaction(async (tx) => {
      const current = await findIssue(tx, id);
      await findOpenProject(tx, current.projectId);
      if (task_id !== null) await assertTaskOfProject(tx, task_id, current.projectId);
      return tx.clientIssue.update({ where: { id }, data: { linkedTaskId: task_id } });
    });
    sendOk(res, serializeIssue(issue));
  });

  return router;
}
