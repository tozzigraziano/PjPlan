import { Router, type Request, type Response } from 'express';
import { LocationType } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { addDays, timeToMinutes, toDbDate, toDbTime, toISODate } from '../lib/dates';
import { notFound, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { computeProgress } from '../lib/progress';
import { sendOk } from '../lib/response';
import { serializeProject, serializeTemplate } from '../lib/serializers';
import {
  dateSchema,
  hoursSchema,
  idParamSchema,
  markdownSchema,
  nameSchema,
  textSchema,
  timeSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { createProjectRecord, projectFields } from '../services/projects';
import { projectHours } from '../services/tasks';

/**
 * Contenuto JSON di templates.tasks: task senza date, risorse né riferimenti (la pianificazione avviene
 * dopo la creazione del progetto).
 */
export const templateTaskSchema = z
  .strictObject({
    name: nameSchema,
    description: markdownSchema.optional(),
    planned_hours: hoursSchema.optional(),
    location_type: z.enum(LocationType).optional(),
    time_slot_start: timeSchema.nullable().optional(),
    time_slot_end: timeSchema.nullable().optional(),
    flexible_date: z.boolean().optional(),
    saturday_work: z.boolean().optional(),
    sunday_work: z.boolean().optional(),
    holiday_work: z.boolean().optional(),
    annotation: textSchema(10_000).optional(),
    notes: markdownSchema.optional(),
  })
  .refine(
    (task) =>
      !task.time_slot_start ||
      !task.time_slot_end ||
      timeToMinutes(toDbTime(task.time_slot_start)) < timeToMinutes(toDbTime(task.time_slot_end)),
    { message: 'time_slot_start must be before time_slot_end', path: ['time_slot_start'] },
  );

/** Contenuto JSON di templates.milestones: la data è relativa all'inizio del progetto (offset in giorni). */
export const templateMilestoneSchema = z.strictObject({
  name: nameSchema,
  offset_days: z.number().int().min(0).max(3650).optional(),
  notes: textSchema(10_000).optional(),
});

const templateTasksSchema = z.array(templateTaskSchema).max(1000);
const templateMilestonesSchema = z.array(templateMilestoneSchema).max(500);

const templateFields = {
  name: nameSchema,
  description: textSchema(10_000).optional(),
  tasks: templateTasksSchema.optional(),
  milestones: templateMilestonesSchema.optional(),
};
// base_date: data da cui contare gli scostamenti delle milestone del template (default oggi)
const applyTemplateSchema = z.strictObject({ ...projectFields, base_date: dateSchema.optional() });
const createSchema = z.strictObject(templateFields);
const updateSchema = z.strictObject({ ...templateFields, name: nameSchema.optional() });

export function createTemplatesRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const findTemplate = async (id: number) => {
    const template = await prisma.template.findUnique({ where: { id } });
    if (!template) throw notFound('Template not found');
    return template;
  };

  router.get('/', requirePermission(SECTION.templates, 'read'), async (_req: Request, res: Response) => {
    const templates = await prisma.template.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] });
    sendOk(res, templates.map(serializeTemplate));
  });

  router.get('/:id', requirePermission(SECTION.templates, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    sendOk(res, serializeTemplate(await findTemplate(id)));
  });

  router.post('/', requirePermission(SECTION.templates, 'create'), async (req: Request, res: Response) => {
    const body = createSchema.parse(req.body);
    const template = await prisma.template.create({
      data: {
        name: body.name,
        description: body.description ?? null,
        tasks: body.tasks ?? [],
        milestones: body.milestones ?? [],
      },
    });
    sendOk(res, serializeTemplate(template), 201);
  });

  router.put('/:id', requirePermission(SECTION.templates, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    await findTemplate(id);
    const template = await prisma.template.update({
      where: { id },
      data: { name: body.name, description: body.description, tasks: body.tasks, milestones: body.milestones },
    });
    sendOk(res, serializeTemplate(template));
  });

  router.delete('/:id', requirePermission(SECTION.templates, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await findTemplate(id);
    await prisma.template.delete({ where: { id } });
    sendOk(res, { deleted: true });
  });

  // Crea un nuovo progetto (dati nel body, come POST /projects) con i task e le milestone del template
  router.post(
    '/:id/apply',
    requirePermission(SECTION.templates, 'read'),
    requirePermission(SECTION.projects, 'create'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const { base_date: baseDateInput, ...body } = applyTemplateSchema.parse(req.body);
      const template = await findTemplate(id);
      const tasks = templateTasksSchema.safeParse(template.tasks);
      const milestones = templateMilestonesSchema.safeParse(template.milestones);
      if (!tasks.success || !milestones.success) {
        throw unprocessable('The template content is not valid', 'INVALID_TEMPLATE');
      }

      const project = await prisma.$transaction(async (tx) => {
        const created = await createProjectRecord(tx, body);
        const baseDate = baseDateInput ?? toISODate(new Date());
        if (milestones.data.length > 0) {
          await tx.milestone.createMany({
            data: milestones.data.map((milestone) => ({
              projectId: created.id,
              name: milestone.name,
              date: toDbDate(addDays(baseDate, milestone.offset_days ?? 0)),
              notes: milestone.notes ?? null,
            })),
          });
        }
        if (tasks.data.length > 0) {
          await tx.task.createMany({
            data: tasks.data.map((task, index) => {
              const plannedHours = task.planned_hours ?? 0;
              const progress = computeProgress(plannedHours, 0, 'open');
              return {
                projectId: created.id,
                name: task.name,
                description: task.description ?? null,
                timeSlotStart: task.time_slot_start ? toDbTime(task.time_slot_start) : null,
                timeSlotEnd: task.time_slot_end ? toDbTime(task.time_slot_end) : null,
                plannedHours,
                loggedHours: 0,
                remainingHours: progress.remaining_hours,
                completionPct: progress.completion_pct,
                status: 'open' as const,
                locationType: task.location_type ?? 'sede',
                flexibleDate: task.flexible_date ?? false,
                saturdayWork: task.saturday_work ?? false,
                sundayWork: task.sunday_work ?? false,
                holidayWork: task.holiday_work ?? false,
                annotation: task.annotation ?? null,
                notes: task.notes ?? null,
                sortOrder: index,
              };
            }),
          });
        }
        return created;
      });
      sendOk(res, serializeProject(project, await projectHours(prisma, project.id)), 201);
    },
  );

  return router;
}
