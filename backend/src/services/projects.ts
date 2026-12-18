// Campi e validazioni dei progetti, condivisi tra /projects e /templates/:id/apply; codice progetto univoco e copia.
import { ProjectStatus, type Prisma, type Project } from '@prisma/client';
import { z } from 'zod';
import { conflict, unprocessable } from '../lib/errors';
import { computeProgress } from '../lib/progress';
import { idSchema, markdownSchema, nameSchema, sortOrderSchema, textSchema } from '../lib/validate';
import type { Db } from './calendar';
import { findProject } from './tasks';

// start_date/end_date del progetto non sono più campi di input: sono calcolati da task e milestone
export const projectFields = {
  client_id: idSchema.nullable().optional(),
  project_manager_id: idSchema.nullable().optional(),
  name: nameSchema,
  description: textSchema(10_000).optional(),
  code: textSchema(50).optional(),
  client_code: textSchema(100).optional(),
  status: z.enum(ProjectStatus).optional(),
  notes: markdownSchema.optional(),
  general_info: markdownSchema.optional(),
  sort_order: sortOrderSchema.optional(),
};

export const createProjectSchema = z.strictObject(projectFields);
export const updateProjectSchema = z.strictObject({ ...projectFields, name: nameSchema.optional() });
export type CreateProjectBody = z.infer<typeof createProjectSchema>;

export const copyProjectSchema = z.strictObject({
  name: nameSchema,
  code: textSchema(50).optional(),
  client_code: textSchema(100).optional(),
  include_slots: z.boolean().optional(),
});

/** Codice vuoto o di soli spazi = nessun codice. */
export const normalizeProjectCode = (code: string | null | undefined): string | null => code?.trim() || null;

const PROJECT_CODE_LOCK = 4_815_001;

/** Serializza i controlli di unicità del codice tra transazioni concorrenti (nessun vincolo UNIQUE sul DB). */
export async function lockProjectCodes(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PROJECT_CODE_LOCK})`;
}

export function projectCodeKey(code: string): string {
  return code.trim().toLowerCase();
}

/** 409 PROJECT_CODE_EXISTS se un altro progetto usa già il codice (senza distinguere maiuscole/minuscole né spazi). */
export async function assertProjectCodeFree(db: Db, code: string | null, excludeId?: number): Promise<void> {
  if (code === null) return;
  const rows = await db.$queryRaw<{ id: number }[]>`
    SELECT id FROM projects
    WHERE lower(btrim(code)) = ${projectCodeKey(code)} AND id <> ${excludeId ?? 0}
    LIMIT 1`;
  if (rows.length > 0) {
    throw conflict(`The project code "${code}" is already used by another project`, 'PROJECT_CODE_EXISTS');
  }
}

export async function validateProjectRefs(
  db: Db,
  refs: { clientId: number | null; projectManagerId: number | null },
): Promise<void> {
  if (refs.clientId !== null) {
    const client = await db.client.findUnique({ where: { id: refs.clientId }, select: { id: true } });
    if (!client) throw unprocessable('client_id does not reference an existing client', 'INVALID_CLIENT');
  }
  if (refs.projectManagerId !== null) {
    const user = await db.user.findUnique({ where: { id: refs.projectManagerId }, select: { id: true } });
    if (!user) throw unprocessable('project_manager_id does not reference an existing user', 'INVALID_USER');
  }
}

/** Nuovi progetti in coda all'ordinamento, salvo sort_order esplicito. */
export async function nextProjectSortOrder(db: Db): Promise<number> {
  const { _max } = await db.project.aggregate({ _max: { sortOrder: true } });
  return (_max.sortOrder ?? -1) + 1;
}

export async function createProjectRecord(tx: Prisma.TransactionClient, body: CreateProjectBody): Promise<Project> {
  const data = { clientId: body.client_id ?? null, projectManagerId: body.project_manager_id ?? null };
  await validateProjectRefs(tx, data);
  const code = normalizeProjectCode(body.code);
  await lockProjectCodes(tx);
  await assertProjectCodeFree(tx, code);
  const create: Prisma.ProjectUncheckedCreateInput = {
    ...data,
    name: body.name,
    description: body.description ?? null,
    code,
    clientCode: normalizeProjectCode(body.client_code),
    status: body.status ?? 'open',
    notes: body.notes ?? null,
    generalInfo: body.general_info ?? null,
    sortOrder: body.sort_order ?? (await nextProjectSortOrder(tx)),
  };
  return tx.project.create({ data: create });
}

/**
 * Copia di un progetto in un nuovo progetto aperto: revisioni (riaperte), cartelle, milestone e task (ore consuntivate azzerate, stato
 * "open", nessun consuntivo/commento/allegato), collegamenti tra task rimappati e, a richiesta, gli slot di assegnazione.
 * Il codice non viene copiato: va indicato nel body (e deve essere univoco).
 */
export async function copyProject(
  tx: Prisma.TransactionClient,
  sourceId: number,
  body: z.infer<typeof copyProjectSchema>,
): Promise<Project> {
  const source = await findProject(tx, sourceId);
  const code = normalizeProjectCode(body.code);
  await lockProjectCodes(tx);
  await assertProjectCodeFree(tx, code);
  const project = await tx.project.create({
    data: {
      clientId: source.clientId,
      projectManagerId: source.projectManagerId,
      name: body.name,
      description: source.description,
      code,
      clientCode: normalizeProjectCode(body.client_code),
      status: 'open',
      notes: source.notes,
      generalInfo: source.generalInfo,
      sortOrder: await nextProjectSortOrder(tx),
    },
  });

  const byId = { orderBy: { id: 'asc' as const } };
  const revisionIds = new Map<number, number>();
  for (const revision of await tx.projectRevision.findMany({ where: { projectId: sourceId }, ...byId })) {
    const created = await tx.projectRevision.create({
      data: { projectId: project.id, code: revision.code, title: revision.title, notes: revision.notes },
    });
    revisionIds.set(revision.id, created.id);
  }
  const milestoneIds = new Map<number, number>();
  for (const milestone of await tx.milestone.findMany({ where: { projectId: sourceId }, ...byId })) {
    const created = await tx.milestone.create({
      data: {
        projectId: project.id,
        name: milestone.name,
        date: milestone.date,
        notes: milestone.notes,
        completed: milestone.completed,
      },
    });
    milestoneIds.set(milestone.id, created.id);
  }

  const folderIds = new Map<number, number>();
  const sourceFolders = await tx.taskFolder.findMany({ where: { projectId: sourceId }, ...byId });
  for (const folder of sourceFolders) {
    const created = await tx.taskFolder.create({
      data: {
        projectId: project.id,
        revisionId: folder.revisionId === null ? null : (revisionIds.get(folder.revisionId) ?? null),
        name: folder.name,
        sortOrder: folder.sortOrder,
      },
    });
    folderIds.set(folder.id, created.id);
  }
  for (const folder of sourceFolders) {
    if (folder.parentId === null) continue;
    await tx.taskFolder.update({ where: { id: folderIds.get(folder.id)! }, data: { parentId: folderIds.get(folder.parentId) ?? null } });
  }

  const taskIds = new Map<number, number>();
  const sourceTasks = await tx.task.findMany({ where: { projectId: sourceId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
  for (const task of sourceTasks) {
    const progress = computeProgress(task.plannedHours, 0, 'open');
    const created = await tx.task.create({
      data: {
        projectId: project.id,
        revisionId: task.revisionId === null ? null : (revisionIds.get(task.revisionId) ?? null),
        folderId: task.folderId === null ? null : (folderIds.get(task.folderId) ?? null),
        taskOwnerId: task.taskOwnerId,
        name: task.name,
        description: task.description,
        startDate: task.startDate,
        dueDate: task.dueDate,
        timeSlotStart: task.timeSlotStart,
        timeSlotEnd: task.timeSlotEnd,
        plannedHours: task.plannedHours,
        loggedHours: 0,
        remainingHours: progress.remaining_hours,
        completionPct: progress.completion_pct,
        status: 'open',
        locationType: task.locationType,
        addressId: task.addressId,
        plantId: task.plantId,
        flexibleDate: task.flexibleDate,
        saturdayWork: task.saturdayWork,
        sundayWork: task.sundayWork,
        holidayWork: task.holidayWork,
        annotation: task.annotation,
        notes: task.notes,
        linkedMilestoneId: task.linkedMilestoneId === null ? null : (milestoneIds.get(task.linkedMilestoneId) ?? null),
        sortOrder: task.sortOrder,
      },
    });
    taskIds.set(task.id, created.id);
  }

  const links = await tx.taskLink.findMany({ where: { task: { projectId: sourceId } }, ...byId });
  const linkRows = links.flatMap((link) => {
    const taskId = taskIds.get(link.taskId);
    const linkedTaskId = taskIds.get(link.linkedTaskId);
    return taskId !== undefined && linkedTaskId !== undefined ? [{ taskId, linkedTaskId, kind: link.kind }] : [];
  });
  if (linkRows.length > 0) await tx.taskLink.createMany({ data: linkRows });

  if (body.include_slots) {
    const slots = await tx.allocationSlot.findMany({ where: { task: { projectId: sourceId } }, ...byId });
    if (slots.length > 0) {
      await tx.allocationSlot.createMany({
        data: slots.map((slot) => ({
          taskId: taskIds.get(slot.taskId)!,
          resourceId: slot.resourceId,
          startDate: slot.startDate,
          endDate: slot.endDate,
          allocatedHours: slot.allocatedHours,
          loadPct: slot.loadPct,
          overtimeHoursPerDay: slot.overtimeHoursPerDay,
          allowSaturday: slot.allowSaturday,
          allowSunday: slot.allowSunday,
          allowHolidays: slot.allowHolidays,
          notes: slot.notes,
        })),
      });
    }
  }
  return project;
}
