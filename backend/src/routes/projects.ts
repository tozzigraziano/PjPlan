import { Router, type Request, type Response } from 'express';
import { ProjectStatus } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { toDbDate } from '../lib/dates';
import { conflict, notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeMilestone, serializeProject, serializeRevision } from '../lib/serializers';
import {
  dateSchema,
  idParamSchema,
  nameSchema,
  orderSchema,
  paramIdSchema,
  textSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import {
  createProjectRecord,
  createProjectSchema,
  nullableDate,
  updateProjectSchema,
  validateProjectRefs,
} from '../services/projects';
import { findOpenProject, findProject, projectHours, projectHoursByProject } from '../services/tasks';

const listQuerySchema = z.object({
  client_id: paramIdSchema.optional(),
  project_manager_id: paramIdSchema.optional(),
  status: z.enum(ProjectStatus).optional(),
  q: z.string().trim().max(200).optional(),
});

const revisionFields = {
  code: z.string().trim().min(1).max(50),
  title: textSchema(200).optional(),
  notes: textSchema(10_000).optional(),
};
const createRevisionSchema = z.strictObject(revisionFields);
const updateRevisionSchema = z.strictObject({ ...revisionFields, code: revisionFields.code.optional() });

const milestoneFields = {
  name: nameSchema,
  date: dateSchema,
  notes: textSchema(10_000).optional(),
  completed: z.boolean().optional(),
};
const createMilestoneSchema = z.strictObject(milestoneFields);
const updateMilestoneSchema = z.strictObject({
  ...milestoneFields,
  name: nameSchema.optional(),
  date: dateSchema.optional(),
});

const childParamsSchema = z.object({ id: paramIdSchema, childId: paramIdSchema });

export function createProjectsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const respondProject = async (res: Response, projectId: number, status = 200) => {
    const project = await findProject(prisma, projectId);
    sendOk(res, serializeProject(project, await projectHours(prisma, projectId)), status);
  };

  // --- Progetti (planned_hours/logged_hours/remaining_hours calcolati come somma sui task) ---

  router.get('/', requirePermission(SECTION.projects, 'read'), async (req: Request, res: Response) => {
    const query = listQuerySchema.parse(req.query);
    const projects = await prisma.project.findMany({
      where: {
        clientId: query.client_id,
        projectManagerId: query.project_manager_id,
        status: query.status,
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { code: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    const hours = await projectHoursByProject(
      prisma,
      projects.map((project) => project.id),
    );
    sendOk(
      res,
      projects.map((project) => serializeProject(project, hours.get(project.id))),
    );
  });

  router.get('/:id', requirePermission(SECTION.projects, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await respondProject(res, id);
  });

  router.post('/', requirePermission(SECTION.projects, 'create'), async (req: Request, res: Response) => {
    const body = createProjectSchema.parse(req.body);
    const project = await createProjectRecord(prisma, body);
    sendOk(res, serializeProject(project), 201);
  });

  // Un progetto chiuso si può solo riaprire (status: "open", eventualmente insieme ad altre modifiche)
  router.put('/:id', requirePermission(SECTION.projects, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateProjectSchema.parse(req.body);
    await prisma.$transaction(async (tx) => {
      const current = await findProject(tx, id);
      if (current.status === 'closed' && body.status !== 'open') {
        throw conflict('The project is closed: reopen it (status "open") before making changes', 'PROJECT_CLOSED');
      }
      const refs = {
        clientId: body.client_id !== undefined ? body.client_id : current.clientId,
        projectManagerId: body.project_manager_id !== undefined ? body.project_manager_id : current.projectManagerId,
        startDate: body.start_date !== undefined ? (nullableDate(body.start_date) ?? null) : current.startDate,
        endDate: body.end_date !== undefined ? (nullableDate(body.end_date) ?? null) : current.endDate,
      };
      await validateProjectRefs(tx, refs);
      // Gli indirizzi/sedi cliente dei task devono restare del cliente del progetto
      if (refs.clientId !== current.clientId) {
        const bound = await tx.task.count({
          where: { projectId: id, OR: [{ addressId: { not: null } }, { plant: { type: 'cliente' } }] },
        });
        if (bound > 0) {
          throw conflict(
            "Tasks reference addresses or plants of the project's client: update them before changing client",
            'PROJECT_CLIENT_IN_USE',
          );
        }
      }
      await tx.project.update({
        where: { id },
        data: {
          ...refs,
          name: body.name,
          description: body.description,
          code: body.code,
          status: body.status,
          notes: body.notes,
          generalInfo: body.general_info,
          sortOrder: body.sort_order,
        },
      });
    });
    await respondProject(res, id);
  });

  // L'ordinamento riguarda la lista progetti, non il contenuto: consentito anche sui progetti chiusi
  router.put('/:id/order', requirePermission(SECTION.projects, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { sort_order } = orderSchema.parse(req.body);
    await findProject(prisma, id);
    await prisma.project.update({ where: { id }, data: { sortOrder: sort_order } });
    await respondProject(res, id);
  });

  // Elimina in cascata revisioni, milestone, task, slot e consuntivi del progetto
  router.delete('/:id', requirePermission(SECTION.projects, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, id);
      await tx.project.delete({ where: { id } });
    });
    sendOk(res, { deleted: true });
  });

  // --- Revisioni ---

  router.get('/:id/revisions', requirePermission(SECTION.revisions, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await findProject(prisma, id);
    const revisions = await prisma.projectRevision.findMany({ where: { projectId: id }, orderBy: { id: 'asc' } });
    sendOk(res, revisions.map(serializeRevision));
  });

  router.get(
    '/:id/revisions/:childId',
    requirePermission(SECTION.revisions, 'read'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      const revision = await prisma.projectRevision.findFirst({ where: { id: childId, projectId: id } });
      if (!revision) throw notFound('Revision not found');
      sendOk(res, serializeRevision(revision));
    },
  );

  router.post('/:id/revisions', requirePermission(SECTION.revisions, 'create'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = createRevisionSchema.parse(req.body);
    const revision = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, id);
      return tx.projectRevision.create({
        data: { projectId: id, code: body.code, title: body.title ?? null, notes: body.notes ?? null },
      });
    });
    sendOk(res, serializeRevision(revision), 201);
  });

  router.put(
    '/:id/revisions/:childId',
    requirePermission(SECTION.revisions, 'update'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      const body = updateRevisionSchema.parse(req.body);
      const revision = await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, id);
        const { count } = await tx.projectRevision.updateMany({
          where: { id: childId, projectId: id },
          data: { code: body.code, title: body.title, notes: body.notes },
        });
        if (count === 0) throw notFound('Revision not found');
        return tx.projectRevision.findUniqueOrThrow({ where: { id: childId } });
      });
      sendOk(res, serializeRevision(revision));
    },
  );

  // I task della revisione restano nel progetto (revision_id impostato a null)
  router.delete(
    '/:id/revisions/:childId',
    requirePermission(SECTION.revisions, 'delete'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, id);
        const { count } = await tx.projectRevision.deleteMany({ where: { id: childId, projectId: id } });
        if (count === 0) throw notFound('Revision not found');
      });
      sendOk(res, { deleted: true });
    },
  );

  // --- Milestone ---

  router.get('/:id/milestones', requirePermission(SECTION.milestones, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await findProject(prisma, id);
    const milestones = await prisma.milestone.findMany({
      where: { projectId: id },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, milestones.map(serializeMilestone));
  });

  router.get(
    '/:id/milestones/:childId',
    requirePermission(SECTION.milestones, 'read'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      const milestone = await prisma.milestone.findFirst({ where: { id: childId, projectId: id } });
      if (!milestone) throw notFound('Milestone not found');
      sendOk(res, serializeMilestone(milestone));
    },
  );

  router.post(
    '/:id/milestones',
    requirePermission(SECTION.milestones, 'create'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const body = createMilestoneSchema.parse(req.body);
      const milestone = await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, id);
        return tx.milestone.create({
          data: {
            projectId: id,
            name: body.name,
            date: toDbDate(body.date),
            notes: body.notes ?? null,
            completed: body.completed ?? false,
          },
        });
      });
      sendOk(res, serializeMilestone(milestone), 201);
    },
  );

  router.put(
    '/:id/milestones/:childId',
    requirePermission(SECTION.milestones, 'update'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      const body = updateMilestoneSchema.parse(req.body);
      const milestone = await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, id);
        const { count } = await tx.milestone.updateMany({
          where: { id: childId, projectId: id },
          data: {
            name: body.name,
            date: body.date !== undefined ? toDbDate(body.date) : undefined,
            notes: body.notes,
            completed: body.completed,
          },
        });
        if (count === 0) throw notFound('Milestone not found');
        return tx.milestone.findUniqueOrThrow({ where: { id: childId } });
      });
      sendOk(res, serializeMilestone(milestone));
    },
  );

  router.delete(
    '/:id/milestones/:childId',
    requirePermission(SECTION.milestones, 'delete'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, id);
        const { count } = await tx.milestone.deleteMany({ where: { id: childId, projectId: id } });
        if (count === 0) throw notFound('Milestone not found');
      });
      sendOk(res, { deleted: true });
    },
  );

  return router;
}
