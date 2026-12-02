// Campi e validazioni dei progetti, condivisi tra /projects e /templates/:id/apply.
import { ProjectStatus, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { toDbDate } from '../lib/dates';
import { unprocessable } from '../lib/errors';
import { dateSchema, idSchema, markdownSchema, nameSchema, sortOrderSchema, textSchema } from '../lib/validate';
import type { Db } from './calendar';

export const projectFields = {
  client_id: idSchema.nullable().optional(),
  project_manager_id: idSchema.nullable().optional(),
  name: nameSchema,
  description: textSchema(10_000).optional(),
  code: textSchema(50).optional(),
  start_date: dateSchema.nullable().optional(),
  end_date: dateSchema.nullable().optional(),
  status: z.enum(ProjectStatus).optional(),
  notes: markdownSchema.optional(),
  general_info: markdownSchema.optional(),
  sort_order: sortOrderSchema.optional(),
};

export const createProjectSchema = z.strictObject(projectFields);
export const updateProjectSchema = z.strictObject({ ...projectFields, name: nameSchema.optional() });
export type CreateProjectBody = z.infer<typeof createProjectSchema>;

export const nullableDate = (value: string | null | undefined): Date | null | undefined =>
  value === undefined ? undefined : value === null ? null : toDbDate(value);

export async function validateProjectRefs(
  db: Db,
  refs: { clientId: number | null; projectManagerId: number | null; startDate: Date | null; endDate: Date | null },
): Promise<void> {
  if (refs.startDate && refs.endDate && refs.startDate > refs.endDate) {
    throw unprocessable('start_date must be on or before end_date', 'INVALID_DATE_RANGE');
  }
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

export async function createProjectRecord(db: Db, body: CreateProjectBody) {
  const data = {
    clientId: body.client_id ?? null,
    projectManagerId: body.project_manager_id ?? null,
    startDate: nullableDate(body.start_date) ?? null,
    endDate: nullableDate(body.end_date) ?? null,
  };
  await validateProjectRefs(db, data);
  const create: Prisma.ProjectUncheckedCreateInput = {
    ...data,
    name: body.name,
    description: body.description ?? null,
    code: body.code ?? null,
    status: body.status ?? 'open',
    notes: body.notes ?? null,
    generalInfo: body.general_info ?? null,
    sortOrder: body.sort_order ?? (await nextProjectSortOrder(db)),
  };
  return db.project.create({ data: create });
}
