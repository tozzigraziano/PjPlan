// Import/Export JSON dell'intero archivio di pianificazione.
//
// Formato (versione 1):
//   { format: "pjplan-export", version: 1, exported_at, settings[], resource_types[], resources[] (con absences,
//     permits, travel_blocks), clients[] (con addresses), plants[], local_holidays[], templates[], projects[]
//     (con revisions, milestones, tasks → slots/time_logs/comments, interventions, issues, attachments, offers →
//     lines, updates), meetings[] }
// - Gli `id` presenti nel file servono solo a collegare tra loro le righe del file (es. slot.resource_id).
// - Gli utenti non sono esportati (nessun hash password, token o segreto): i riferimenti a utenti viaggiano come
//   email (`*_email`) e in import sono risolti con gli utenti già presenti nella destinazione.
// - Non sono esportati: users, role_permissions, refresh_tokens, leave_requests, notifications.
// Semantica dell'import: CREA NUOVE righe con rimappatura degli id (mai sovrascritture né merge), in un'unica
// transazione (tutto o niente). Eccezioni: i tipi risorsa con lo stesso nome e le impostazioni (settings) con la
// stessa chiave già presenti vengono riutilizzati/saltati. Importare due volte lo stesso file duplica i dati.
// Le ore consuntivate dei task sono sempre ricalcolate dai time_logs importati.
import { LocationType, OfferStatus, Prisma, TaskStatus, type Attachment } from '@prisma/client';
import { z } from 'zod';
import { toDbDate, toDbTime, toISODate, formatTime } from '../lib/dates';
import { conflict, unprocessable } from '../lib/errors';
import { findLinkCycle, type LinkEdge } from '../lib/taskLinks';
import { ROLES, resourceTypeKey } from '../lib/permissions';
import { computeProgress } from '../lib/progress';
import {
  dateSchema,
  hoursSchema,
  sortOrderSchema,
  timeSchema,
  latSchema,
  lngSchema,
} from '../lib/validate';
import { templateMilestoneSchema, templateTaskSchema } from '../routes/templates';
import { workingDaysSchema, type Db } from './calendar';
import { lockProjectCodes, normalizeProjectCode, projectCodeKey } from './projects';
import { syncProjectStatus } from './revisions';
import { recalcTaskProgress } from './tasks';

export const EXPORT_FORMAT = 'pjplan-export';
export const EXPORT_VERSION = 1;

const day = (value: Date | null): string | null => (value ? toISODate(value) : null);
const time = (value: Date | null): string | null => (value ? formatTime(value) : null);

// --- Export ------------------------------------------------------------------------------------------------

export async function buildExport(db: Db) {
  const users = await db.user.findMany({ select: { id: true, email: true } });
  const emailOf = new Map(users.map((user) => [user.id, user.email]));
  const email = (id: number | null): string | null => (id === null ? null : (emailOf.get(id) ?? null));
  const byId = { orderBy: { id: 'asc' as const } };
  const exportAttachment = (a: Attachment) => ({
    task_id: a.taskId,
    title: a.title,
    file_name: a.fileName,
    // I file conservati dal server non fanno parte del dump (e il loro percorso è del server): restano i metadati
    file_url: a.storedPath ? null : a.fileUrl,
    file_stored: a.storedPath !== null,
    notes: a.notes,
    uploaded_by_email: email(a.uploadedBy),
  });

  const [settings, resourceTypes, resources, clients, plants, localHolidays, templates, projects, meetings] =
    await Promise.all([
      db.setting.findMany({ orderBy: { key: 'asc' } }),
      db.resourceType.findMany(byId),
      db.resource.findMany({
        include: { absences: byId, permits: byId, travelBlocks: byId },
        orderBy: { id: 'asc' },
      }),
      db.client.findMany({ include: { addresses: byId }, orderBy: { id: 'asc' } }),
      db.plant.findMany(byId),
      db.localHoliday.findMany(byId),
      db.template.findMany(byId),
      db.project.findMany({
        include: {
          revisions: byId,
          folders: byId,
          milestones: byId,
          tasks: {
            include: {
              allocationSlots: byId,
              links: { orderBy: { id: 'asc' } },
              timeLogs: byId,
              comments: { include: { mentions: { select: { userId: true } } }, orderBy: { id: 'asc' } },
            },
            orderBy: { id: 'asc' },
          },
          interventions: byId,
          issues: byId,
          attachments: byId,
          offers: { include: { lines: byId, attachments: byId }, orderBy: { id: 'asc' } },
          updates: byId,
        },
        orderBy: { id: 'asc' },
      }),
      db.meeting.findMany({ include: { participants: { select: { resourceId: true } } }, orderBy: { id: 'asc' } }),
    ]);

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exported_at: new Date().toISOString(),
    settings: settings.map((s) => ({ key: s.key, value: s.value })),
    resource_types: resourceTypes.map((t) => ({ id: t.id, name: t.name, color: t.color, description: t.description })),
    resources: resources.map((r) => ({
      id: r.id,
      resource_type_id: r.resourceTypeId,
      first_name: r.firstName,
      last_name: r.lastName,
      role_label: r.roleLabel,
      email: r.email,
      department: r.department,
      color: r.color,
      icon: r.icon,
      hidden: r.hidden,
      sort_order: r.sortOrder,
      hours_per_day: r.hoursPerDay,
      working_days: r.workingDays,
      absences: r.absences.map((a) => ({
        start_date: day(a.startDate),
        end_date: day(a.endDate),
        type: a.type,
        approved: a.approved,
        requested_by_email: email(a.requestedBy),
        approved_by_email: email(a.approvedBy),
        notes: a.notes,
      })),
      permits: r.permits.map((p) => ({
        date: day(p.date),
        start_time: time(p.startTime),
        end_time: time(p.endTime),
        approved: p.approved,
        requested_by_email: email(p.requestedBy),
        approved_by_email: email(p.approvedBy),
        notes: p.notes,
      })),
      travel_blocks: r.travelBlocks.map((b) => ({ start_date: day(b.startDate), end_date: day(b.endDate), notes: b.notes })),
    })),
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      contacts: c.contacts,
      notes: c.notes,
      addresses: c.addresses.map((a) => ({
        id: a.id,
        label: a.label,
        address: a.address,
        city: a.city,
        postal_code: a.postalCode,
        province: a.province,
        country: a.country,
        lat: a.lat,
        lng: a.lng,
        notes: a.notes,
      })),
    })),
    plants: plants.map((p) => ({
      id: p.id,
      type: p.type,
      client_id: p.clientId,
      name: p.name,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      notes: p.notes,
    })),
    local_holidays: localHolidays.map((h) => ({
      country_code: h.countryCode,
      plant_id: h.plantId,
      date: day(h.date),
      name: h.name,
    })),
    templates: templates.map((t) => ({ name: t.name, description: t.description, tasks: t.tasks, milestones: t.milestones })),
    projects: projects.map((p) => ({
      id: p.id,
      client_id: p.clientId,
      project_manager_email: email(p.projectManagerId),
      name: p.name,
      description: p.description,
      code: p.code,
      client_code: p.clientCode,
      status: p.status,
      notes: p.notes,
      general_info: p.generalInfo,
      sort_order: p.sortOrder,
      revisions: p.revisions.map((r) => ({ id: r.id, code: r.code, title: r.title, notes: r.notes, status: r.status })),
      folders: p.folders.map((f) => ({
        id: f.id,
        revision_id: f.revisionId,
        parent_id: f.parentId,
        name: f.name,
        sort_order: f.sortOrder,
      })),
      milestones: p.milestones.map((m) => ({
        id: m.id,
        name: m.name,
        date: day(m.date),
        notes: m.notes,
        completed: m.completed,
      })),
      tasks: p.tasks.map((t) => ({
        id: t.id,
        revision_id: t.revisionId,
        folder_id: t.folderId,
        task_owner_email: email(t.taskOwnerId),
        name: t.name,
        description: t.description,
        start_date: day(t.startDate),
        due_date: day(t.dueDate),
        time_slot_start: time(t.timeSlotStart),
        time_slot_end: time(t.timeSlotEnd),
        planned_hours: t.plannedHours,
        logged_hours: t.loggedHours,
        remaining_hours: t.remainingHours,
        completion_pct: t.completionPct,
        status: t.status,
        location_type: t.locationType,
        address_id: t.addressId,
        plant_id: t.plantId,
        flexible_date: t.flexibleDate,
        saturday_work: t.saturdayWork,
        sunday_work: t.sundayWork,
        holiday_work: t.holidayWork,
        annotation: t.annotation,
        notes: t.notes,
        linked_milestone_id: t.linkedMilestoneId,
        start_linked_to_ids: t.links.filter((l) => l.kind === 'start').map((l) => l.linkedTaskId),
        end_linked_to_ids: t.links.filter((l) => l.kind === 'end').map((l) => l.linkedTaskId),
        sort_order: t.sortOrder,
        slots: t.allocationSlots.map((s) => ({
          id: s.id,
          resource_id: s.resourceId,
          start_date: day(s.startDate),
          end_date: day(s.endDate),
          allocated_hours: s.allocatedHours,
          load_pct: s.loadPct,
          overtime_hours_per_day: s.overtimeHoursPerDay,
          allow_saturday: s.allowSaturday,
          allow_sunday: s.allowSunday,
          allow_holidays: s.allowHolidays,
          notes: s.notes,
        })),
        time_logs: t.timeLogs.map((l) => ({
          resource_id: l.resourceId,
          slot_id: l.slotId,
          date: day(l.date),
          hours: l.hours,
          notes: l.notes,
          created_by_email: email(l.createdBy),
        })),
        comments: t.comments.map((c) => ({
          author_email: email(c.authorId),
          content: c.content,
          mention_emails: c.mentions.map((m) => email(m.userId)).filter((e): e is string => e !== null),
        })),
      })),
      interventions: p.interventions.map((i) => ({
        resource_id: i.resourceId,
        date: day(i.date),
        description: i.description,
        hours: i.hours,
        notes: i.notes,
      })),
      issues: p.issues.map((i) => ({
        title: i.title,
        description: i.description,
        source: i.source,
        severity: i.severity,
        status: i.status === 'in_corso' ? 'in-corso' : i.status,
        assigned_to_email: email(i.assignedToUserId),
        linked_task_id: i.linkedTaskId,
        due_date: day(i.dueDate),
      })),
      attachments: p.attachments.filter((a) => a.offerId === null).map(exportAttachment),
      offers: p.offers.map((o) => ({
        title: o.title,
        code: o.code,
        status: o.status === 'in_corso' ? 'in-corso' : o.status,
        execution_start: day(o.executionStart),
        execution_end: day(o.executionEnd),
        notes: o.notes,
        attachments: o.attachments.map(exportAttachment),
        lines: o.lines.map((l) => ({
          phase: l.phase,
          estimated_hours: l.estimatedHours,
          unit_cost: l.unitCost.toNumber(),
          sort_order: l.sortOrder,
          notes: l.notes,
        })),
      })),
      updates: p.updates.map((u) => ({
        author_email: email(u.authorId),
        title: u.title,
        content: u.content,
      })),
    })),
    meetings: meetings.map((m) => ({
      project_id: m.projectId,
      title: m.title,
      date: day(m.date),
      start_time: time(m.startTime),
      end_time: time(m.endTime),
      recurrent: m.recurrent,
      day_of_week: m.dayOfWeek,
      agenda: m.agenda,
      minutes: m.minutes,
      notes: m.notes,
      resource_ids: m.participants.map((p) => p.resourceId),
    })),
  };
}

// --- Validazione del file di import --------------------------------------------------------------------------

const fileId = z.number().int().positive();
const text = (max = 20_000) => z.string().max(max).nullable().optional();
const longText = z.string().max(200_000).nullable().optional();
const label = z.string().trim().min(1).max(200);
const emailRef = z.string().max(254).nullable().optional();
const withRange = <S extends z.ZodType<{ start_date: string; end_date: string }>>(schema: S) =>
  schema.refine((value) => value.start_date <= value.end_date, { message: 'start_date must be on or before end_date' });

const absenceSchema = withRange(
  z.object({
    start_date: dateSchema,
    end_date: dateSchema,
    type: z.enum(['ferie', 'malattia', 'permesso', 'altro']),
    approved: z.boolean().optional(),
    requested_by_email: emailRef,
    approved_by_email: emailRef,
    notes: text(),
  }),
);
const permitSchema = z.object({
  date: dateSchema,
  start_time: timeSchema,
  end_time: timeSchema,
  approved: z.boolean().optional(),
  requested_by_email: emailRef,
  approved_by_email: emailRef,
  notes: text(),
});
const travelBlockSchema = withRange(z.object({ start_date: dateSchema, end_date: dateSchema, notes: text() }));

const resourceSchema = z.object({
  id: fileId,
  resource_type_id: fileId,
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().min(1).max(100),
  role_label: text(100),
  email: z.string().trim().max(254).nullable().optional(),
  department: text(100),
  color: text(30),
  icon: text(100),
  hidden: z.boolean().optional(),
  sort_order: sortOrderSchema.optional(),
  hours_per_day: z.number().finite().gt(0).max(24).optional(),
  working_days: workingDaysSchema.optional(),
  absences: z.array(absenceSchema).default([]),
  permits: z.array(permitSchema).default([]),
  travel_blocks: z.array(travelBlockSchema).default([]),
});

const addressSchema = z.object({
  id: fileId,
  label: text(200),
  address: z.string().trim().min(1).max(500),
  city: text(200),
  postal_code: text(30),
  province: text(100),
  country: text(100),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  notes: text(),
});

const clientSchema = z.object({
  id: fileId,
  name: label,
  contacts: z.json().nullable().optional(),
  notes: text(),
  addresses: z.array(addressSchema).default([]),
});

const plantSchema = z.object({
  id: fileId,
  type: z.enum(['sede_aziendale', 'cliente']),
  client_id: fileId.nullable().optional(),
  name: label,
  address: text(500),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  notes: text(),
});

const slotSchema = withRange(
  z.object({
    id: fileId,
    resource_id: fileId,
    start_date: dateSchema,
    end_date: dateSchema,
    allocated_hours: z.number().finite().gt(0).max(100_000),
    load_pct: z.number().int().min(1).max(100).optional(),
    overtime_hours_per_day: z.number().finite().min(0).max(24).optional(),
    allow_saturday: z.boolean().optional(),
    allow_sunday: z.boolean().optional(),
    allow_holidays: z.boolean().optional(),
    notes: text(),
  }),
);

const timeLogSchema = z.object({
  resource_id: fileId,
  slot_id: fileId.nullable().optional(),
  date: dateSchema,
  hours: z.number().finite().gt(0).max(24),
  notes: text(),
  created_by_email: emailRef,
});

const commentSchema = z.object({
  author_email: emailRef,
  content: z.string().min(1).max(20_000),
  mention_emails: z.array(z.string().max(254)).default([]),
});

const taskSchema = z.object({
  id: fileId,
  revision_id: fileId.nullable().optional(),
  folder_id: fileId.nullable().optional(),
  task_owner_email: emailRef,
  name: label,
  description: longText,
  start_date: dateSchema.nullable().optional(),
  due_date: dateSchema.nullable().optional(),
  time_slot_start: timeSchema.nullable().optional(),
  time_slot_end: timeSchema.nullable().optional(),
  planned_hours: hoursSchema.optional(),
  status: z.enum(TaskStatus).optional(),
  location_type: z.enum(LocationType).optional(),
  address_id: fileId.nullable().optional(),
  plant_id: fileId.nullable().optional(),
  flexible_date: z.boolean().optional(),
  saturday_work: z.boolean().optional(),
  sunday_work: z.boolean().optional(),
  holiday_work: z.boolean().optional(),
  annotation: text(),
  notes: longText,
  linked_milestone_id: fileId.nullable().optional(),
  start_linked_to: fileId.nullable().optional(),
  end_linked_to: fileId.nullable().optional(),
  start_linked_to_ids: z.array(fileId).default([]),
  end_linked_to_ids: z.array(fileId).default([]),
  sort_order: sortOrderSchema.optional(),
  slots: z.array(slotSchema).default([]),
  time_logs: z.array(timeLogSchema).default([]),
  comments: z.array(commentSchema).default([]),
});

const attachmentImportSchema = z.object({
  task_id: fileId.nullable().optional(),
  title: label,
  file_name: text(255),
  file_url: text(2000),
  // Informativo: nel file originale c'era un file conservato dal server, non incluso nel dump
  file_stored: z.boolean().optional(),
  notes: text(),
  uploaded_by_email: emailRef,
});

const projectSchema = z.object({
  id: fileId,
  client_id: fileId.nullable().optional(),
  project_manager_email: emailRef,
  name: label,
  description: text(),
  code: text(50),
  client_code: text(100),
  // Le date del progetto sono calcolate da task e milestone: i vecchi file le contengono ancora e vengono ignorate
  start_date: dateSchema.nullable().optional(),
  end_date: dateSchema.nullable().optional(),
  status: z.enum(['open', 'closed']).optional(),
  notes: longText,
  general_info: longText,
  sort_order: sortOrderSchema.optional(),
  revisions: z
    .array(
      z.object({
        id: fileId,
        code: z.string().trim().min(1).max(50),
        title: text(200),
        notes: text(),
        // I file precedenti non avevano lo stato delle revisioni: ereditano quello del progetto
        status: z.enum(['open', 'closed']).optional(),
      }),
    )
    .default([]),
  folders: z
    .array(
      z.object({
        id: fileId,
        revision_id: fileId.nullable().optional(),
        parent_id: fileId.nullable().optional(),
        name: label,
        sort_order: sortOrderSchema.optional(),
      }),
    )
    .default([]),
  milestones: z
    .array(z.object({ id: fileId, name: label, date: dateSchema, notes: text(), completed: z.boolean().optional() }))
    .default([]),
  tasks: z.array(taskSchema).default([]),
  interventions: z
    .array(
      z.object({
        resource_id: fileId.nullable().optional(),
        date: dateSchema,
        description: z.string().min(1).max(10_000),
        hours: hoursSchema.nullable().optional(),
        notes: text(),
      }),
    )
    .default([]),
  issues: z
    .array(
      z.object({
        title: label,
        description: longText,
        source: z.enum(['client', 'internal']).optional(),
        severity: z.enum(['bassa', 'media', 'alta', 'critica']).optional(),
        status: z.enum(['aperta', 'in-corso', 'chiusa']).optional(),
        assigned_to_email: emailRef,
        linked_task_id: fileId.nullable().optional(),
        due_date: dateSchema.nullable().optional(),
      }),
    )
    .default([]),
  attachments: z.array(attachmentImportSchema).default([]),
  offers: z
    .array(
      z.object({
        title: label,
        code: text(100),
        status: z.enum(['in-corso', 'inviata', 'accettata', 'rifiutata']).optional(),
        execution_start: dateSchema.nullable().optional(),
        execution_end: dateSchema.nullable().optional(),
        notes: longText,
        attachments: z.array(attachmentImportSchema.omit({ task_id: true })).default([]),
        lines: z
          .array(
            z.object({
              phase: label,
              estimated_hours: hoursSchema.optional(),
              unit_cost: z.number().finite().min(0).max(1_000_000_000).optional(),
              sort_order: sortOrderSchema.optional(),
              notes: text(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
  updates: z
    .array(z.object({ author_email: emailRef, title: label, content: longText }))
    .default([]),
});

const meetingSchema = z.object({
  project_id: fileId.nullable().optional(),
  title: label,
  date: dateSchema,
  start_time: timeSchema.nullable().optional(),
  end_time: timeSchema.nullable().optional(),
  recurrent: z.boolean().optional(),
  day_of_week: z.number().int().min(0).max(6).nullable().optional(),
  agenda: text(),
  minutes: longText,
  notes: text(),
  resource_ids: z.array(fileId).default([]),
});

export const importSchema = z.object({
  settings: z.array(z.object({ key: z.string().min(1).max(200), value: z.json().nullable().optional() })).default([]),
  resource_types: z
    .array(z.object({ id: fileId, name: z.string().trim().min(1).max(100), color: text(30), description: text(1000) }))
    .default([]),
  resources: z.array(resourceSchema).default([]),
  clients: z.array(clientSchema).default([]),
  plants: z.array(plantSchema).default([]),
  local_holidays: z
    .array(
      z.object({
        country_code: text(2),
        plant_id: fileId.nullable().optional(),
        date: dateSchema,
        name: label,
      }),
    )
    .default([]),
  templates: z
    .array(
      z.object({
        name: label,
        description: text(),
        tasks: z.array(templateTaskSchema).max(1000).default([]),
        milestones: z.array(templateMilestoneSchema).max(500).default([]),
      }),
    )
    .default([]),
  projects: z.array(projectSchema).default([]),
  meetings: z.array(meetingSchema).default([]),
});

export type ImportData = z.infer<typeof importSchema>;

// --- Import ------------------------------------------------------------------------------------------------

type IdMap = Map<number, number>;

function register(map: IdMap, fileIdValue: number, newId: number, what: string): void {
  if (map.has(fileIdValue)) throw unprocessable(`Duplicate ${what} id ${fileIdValue} in the import file`, 'DUPLICATE_IMPORT_ID');
  map.set(fileIdValue, newId);
}

function lookup(map: IdMap, id: number, what: string): number {
  const value = map.get(id);
  if (value === undefined) {
    throw unprocessable(`The import file references an unknown ${what} (id ${id})`, 'INVALID_IMPORT_REFERENCE');
  }
  return value;
}

const lookupOptional = (map: IdMap, id: number | null | undefined, what: string): number | null =>
  id === null || id === undefined ? null : lookup(map, id, what);

const nullIfEmpty = <T>(value: T | null | undefined): T | null => value ?? null;
const toDate = (value: string | null | undefined): Date | null => (value ? toDbDate(value) : null);
const toTime = (value: string | null | undefined): Date | null => (value ? toDbTime(value) : null);

export type ImportSummary = Record<string, number>;

/** Il codice progetto è univoco: l'import (tutto o niente) fallisce con 409 se un codice è doppio nel file o già in uso. */
async function assertImportedProjectCodesFree(tx: Prisma.TransactionClient, codes: (string | null | undefined)[]): Promise<void> {
  const wanted = codes.map(normalizeProjectCode).filter((code): code is string => code !== null);
  if (wanted.length === 0) return;
  await lockProjectCodes(tx);
  const existing = new Set(
    (await tx.project.findMany({ where: { code: { not: null } }, select: { code: true } })).map((row) => projectCodeKey(row.code!)),
  );
  const seen = new Set<string>();
  const clashes = new Set<string>();
  for (const code of wanted) {
    const key = projectCodeKey(code);
    if (existing.has(key) || seen.has(key)) clashes.add(code);
    seen.add(key);
  }
  if (clashes.size > 0) {
    const list = [...clashes].slice(0, 10).join(', ');
    throw conflict(
      `Project codes already in use or repeated in the file (nothing was imported): ${list}${clashes.size > 10 ? ', ...' : ''}`,
      'PROJECT_CODE_EXISTS',
    );
  }
}

export async function importData(tx: Prisma.TransactionClient, data: ImportData, importerId: number): Promise<ImportSummary> {
  const summary: ImportSummary = {};
  const count = (key: string, n = 1) => {
    summary[key] = (summary[key] ?? 0) + n;
  };

  const users = await tx.user.findMany({ select: { id: true, email: true } });
  const userIdByEmail = new Map(users.map((user) => [user.email.toLowerCase(), user.id] as const));
  const userId = (email: string | null | undefined): number | null =>
    email ? (userIdByEmail.get(email.toLowerCase()) ?? null) : null;
  const userIdOrImporter = (email: string | null | undefined): number => userId(email) ?? importerId;

  // Impostazioni: le chiavi già presenti non vengono sovrascritte
  for (const setting of data.settings) {
    const existing = await tx.setting.findUnique({ where: { key: setting.key }, select: { key: true } });
    if (existing) {
      count('settings_skipped');
      continue;
    }
    await tx.setting.create({ data: { key: setting.key, value: setting.value ?? Prisma.DbNull } });
    count('settings');
  }

  // Tipi risorsa: stesso nome = stessa riga; i nuovi tipi ricevono le righe di permesso (tutte false) per ruolo
  const resourceTypeIds: IdMap = new Map();
  for (const type of data.resource_types) {
    let row = await tx.resourceType.findUnique({ where: { name: type.name } });
    if (!row) {
      row = await tx.resourceType.create({
        data: { name: type.name, color: nullIfEmpty(type.color), description: nullIfEmpty(type.description) },
      });
      await tx.rolePermission.createMany({
        data: ROLES.map((role) => ({ role, resourceKey: resourceTypeKey(row!.id) })),
        skipDuplicates: true,
      });
      count('resource_types');
    }
    register(resourceTypeIds, type.id, row.id, 'resource type');
  }

  const resourceIds: IdMap = new Map();
  for (const resource of data.resources) {
    const created = await tx.resource.create({
      data: {
        resourceTypeId: lookup(resourceTypeIds, resource.resource_type_id, 'resource type'),
        firstName: resource.first_name,
        lastName: resource.last_name,
        roleLabel: nullIfEmpty(resource.role_label),
        email: resource.email?.trim() || null,
        department: nullIfEmpty(resource.department),
        color: nullIfEmpty(resource.color),
        icon: nullIfEmpty(resource.icon),
        hidden: resource.hidden ?? false,
        sortOrder: resource.sort_order ?? 0,
        hoursPerDay: resource.hours_per_day ?? 8,
        workingDays: resource.working_days ?? [1, 2, 3, 4, 5],
        absences: {
          create: resource.absences.map((a) => ({
            startDate: toDbDate(a.start_date),
            endDate: toDbDate(a.end_date),
            type: a.type,
            approved: a.approved ?? false,
            requestedBy: userId(a.requested_by_email),
            approvedBy: userId(a.approved_by_email),
            notes: nullIfEmpty(a.notes),
          })),
        },
        permits: {
          create: resource.permits.map((p) => ({
            date: toDbDate(p.date),
            startTime: toDbTime(p.start_time),
            endTime: toDbTime(p.end_time),
            approved: p.approved ?? false,
            requestedBy: userId(p.requested_by_email),
            approvedBy: userId(p.approved_by_email),
            notes: nullIfEmpty(p.notes),
          })),
        },
        travelBlocks: {
          create: resource.travel_blocks.map((b) => ({
            startDate: toDbDate(b.start_date),
            endDate: toDbDate(b.end_date),
            notes: nullIfEmpty(b.notes),
          })),
        },
      },
    });
    register(resourceIds, resource.id, created.id, 'resource');
    count('resources');
    count('absences', resource.absences.length);
    count('permits', resource.permits.length);
    count('travel_blocks', resource.travel_blocks.length);
  }

  const clientIds: IdMap = new Map();
  const addressIds: IdMap = new Map();
  for (const client of data.clients) {
    const created = await tx.client.create({
      data: { name: client.name, contacts: client.contacts ?? Prisma.DbNull, notes: nullIfEmpty(client.notes) },
    });
    register(clientIds, client.id, created.id, 'client');
    count('clients');
    for (const address of client.addresses) {
      const row = await tx.clientAddress.create({
        data: {
          clientId: created.id,
          label: nullIfEmpty(address.label),
          address: address.address,
          city: nullIfEmpty(address.city),
          postalCode: nullIfEmpty(address.postal_code),
          province: nullIfEmpty(address.province),
          country: nullIfEmpty(address.country),
          lat: nullIfEmpty(address.lat),
          lng: nullIfEmpty(address.lng),
          notes: nullIfEmpty(address.notes),
        },
      });
      register(addressIds, address.id, row.id, 'client address');
      count('client_addresses');
    }
  }

  const plantIds: IdMap = new Map();
  for (const plant of data.plants) {
    const created = await tx.plant.create({
      data: {
        type: plant.type,
        clientId: lookupOptional(clientIds, plant.client_id, 'client'),
        name: plant.name,
        address: nullIfEmpty(plant.address),
        lat: nullIfEmpty(plant.lat),
        lng: nullIfEmpty(plant.lng),
        notes: nullIfEmpty(plant.notes),
      },
    });
    register(plantIds, plant.id, created.id, 'plant');
    count('plants');
  }

  for (const holiday of data.local_holidays) {
    await tx.localHoliday.create({
      data: {
        countryCode: nullIfEmpty(holiday.country_code)?.toUpperCase() ?? null,
        plantId: lookupOptional(plantIds, holiday.plant_id, 'plant'),
        date: toDbDate(holiday.date),
        name: holiday.name,
      },
    });
    count('local_holidays');
  }

  for (const template of data.templates) {
    await tx.template.create({
      data: {
        name: template.name,
        description: nullIfEmpty(template.description),
        tasks: template.tasks,
        milestones: template.milestones,
      },
    });
    count('templates');
  }

  const projectIds: IdMap = new Map();
  const taskIds: IdMap = new Map();
  const tasksWithLogs = new Set<number>();
  const pendingLinks: { id: number; projectId: number; start: number[]; end: number[] }[] = [];
  const pendingIssueLinks: { id: number; taskFileId: number }[] = [];

  await assertImportedProjectCodesFree(tx, data.projects.map((project) => project.code));

  for (const project of data.projects) {
    const created = await tx.project.create({
      data: {
        clientId: lookupOptional(clientIds, project.client_id, 'client'),
        projectManagerId: userId(project.project_manager_email),
        name: project.name,
        description: nullIfEmpty(project.description),
        code: normalizeProjectCode(project.code),
        clientCode: normalizeProjectCode(project.client_code),
        status: project.status ?? 'open',
        notes: nullIfEmpty(project.notes),
        generalInfo: nullIfEmpty(project.general_info),
        sortOrder: project.sort_order ?? 0,
      },
    });
    register(projectIds, project.id, created.id, 'project');
    count('projects');

    const revisionIds: IdMap = new Map();
    for (const revision of project.revisions) {
      const row = await tx.projectRevision.create({
        data: {
          projectId: created.id,
          code: revision.code,
          title: nullIfEmpty(revision.title),
          notes: nullIfEmpty(revision.notes),
          status: revision.status ?? project.status ?? 'open',
        },
      });
      register(revisionIds, revision.id, row.id, 'revision');
      count('revisions');
    }
    // Con revisioni lo stato del progetto deriva da esse (anche per i file senza stato delle revisioni)
    if (project.revisions.length > 0) await syncProjectStatus(tx, created.id);

    const folderIds: IdMap = new Map();
    const folderRevision = new Map<number, number | null>();
    for (const folder of project.folders) {
      const revisionId = lookupOptional(revisionIds, folder.revision_id, 'revision');
      const row = await tx.taskFolder.create({
        data: { projectId: created.id, revisionId, name: folder.name, sortOrder: folder.sort_order ?? 0 },
      });
      register(folderIds, folder.id, row.id, 'folder');
      folderRevision.set(folder.id, revisionId);
      count('folders');
    }
    for (const folder of project.folders) {
      if (folder.parent_id == null) continue;
      const parentRevision = folderRevision.get(folder.parent_id);
      if (parentRevision !== folderRevision.get(folder.id)) {
        throw unprocessable('A subfolder in the import file belongs to a different revision than its parent', 'INVALID_IMPORT_REFERENCE');
      }
      await tx.taskFolder.update({
        where: { id: lookup(folderIds, folder.id, 'folder') },
        data: { parentId: lookup(folderIds, folder.parent_id, 'folder') },
      });
    }
    const milestoneIds: IdMap = new Map();
    for (const milestone of project.milestones) {
      const row = await tx.milestone.create({
        data: {
          projectId: created.id,
          name: milestone.name,
          date: toDbDate(milestone.date),
          notes: nullIfEmpty(milestone.notes),
          completed: milestone.completed ?? false,
        },
      });
      register(milestoneIds, milestone.id, row.id, 'milestone');
      count('milestones');
    }

    const projectTaskIds: IdMap = new Map();
    for (const task of project.tasks) {
      const plannedHours = task.planned_hours ?? 0;
      const status = task.status ?? 'open';
      const progress = computeProgress(plannedHours, 0, status);
      const revisionId = lookupOptional(revisionIds, task.revision_id, 'revision');
      const folderId = lookupOptional(folderIds, task.folder_id, 'folder');
      if (task.folder_id != null && folderRevision.get(task.folder_id) !== revisionId) {
        throw unprocessable('A task in the import file belongs to a different revision than its folder', 'INVALID_IMPORT_REFERENCE');
      }
      const row = await tx.task.create({
        data: {
          projectId: created.id,
          revisionId,
          folderId,
          taskOwnerId: userId(task.task_owner_email),
          name: task.name,
          description: nullIfEmpty(task.description),
          startDate: toDate(task.start_date),
          dueDate: toDate(task.due_date),
          timeSlotStart: toTime(task.time_slot_start),
          timeSlotEnd: toTime(task.time_slot_end),
          plannedHours,
          loggedHours: 0,
          remainingHours: progress.remaining_hours,
          completionPct: progress.completion_pct,
          status,
          locationType: task.location_type ?? 'sede',
          addressId: lookupOptional(addressIds, task.address_id, 'client address'),
          plantId: lookupOptional(plantIds, task.plant_id, 'plant'),
          flexibleDate: task.flexible_date ?? false,
          saturdayWork: task.saturday_work ?? false,
          sundayWork: task.sunday_work ?? false,
          holidayWork: task.holiday_work ?? false,
          annotation: nullIfEmpty(task.annotation),
          notes: nullIfEmpty(task.notes),
          linkedMilestoneId: lookupOptional(milestoneIds, task.linked_milestone_id, 'milestone'),
          sortOrder: task.sort_order ?? 0,
        },
      });
      register(taskIds, task.id, row.id, 'task');
      projectTaskIds.set(task.id, row.id);
      count('tasks');
      // Il formato precedente aveva un solo collegamento per tipo (start_linked_to / end_linked_to)
      const startLinks = [...task.start_linked_to_ids, ...(task.start_linked_to != null ? [task.start_linked_to] : [])];
      const endLinks = [...task.end_linked_to_ids, ...(task.end_linked_to != null ? [task.end_linked_to] : [])];
      if (startLinks.length > 0 || endLinks.length > 0) {
        pendingLinks.push({ id: row.id, projectId: created.id, start: startLinks, end: endLinks });
      }

      const slotIds: IdMap = new Map();
      for (const slot of task.slots) {
        const slotRow = await tx.allocationSlot.create({
          data: {
            taskId: row.id,
            resourceId: lookup(resourceIds, slot.resource_id, 'resource'),
            startDate: toDbDate(slot.start_date),
            endDate: toDbDate(slot.end_date),
            allocatedHours: slot.allocated_hours,
            loadPct: slot.load_pct ?? 100,
            overtimeHoursPerDay: slot.overtime_hours_per_day ?? 0,
            allowSaturday: slot.allow_saturday ?? false,
            allowSunday: slot.allow_sunday ?? false,
            allowHolidays: slot.allow_holidays ?? false,
            notes: nullIfEmpty(slot.notes),
          },
        });
        register(slotIds, slot.id, slotRow.id, 'slot');
        count('slots');
      }
      for (const log of task.time_logs) {
        await tx.timeLog.create({
          data: {
            taskId: row.id,
            resourceId: lookup(resourceIds, log.resource_id, 'resource'),
            slotId: lookupOptional(slotIds, log.slot_id, 'slot'),
            date: toDbDate(log.date),
            hours: log.hours,
            notes: nullIfEmpty(log.notes),
            createdBy: userIdOrImporter(log.created_by_email),
          },
        });
        tasksWithLogs.add(row.id);
        count('time_logs');
      }
      for (const comment of task.comments) {
        const mentions = [...new Set(comment.mention_emails.map(userId).filter((id): id is number => id !== null))];
        await tx.taskComment.create({
          data: {
            taskId: row.id,
            authorId: userIdOrImporter(comment.author_email),
            content: comment.content,
            mentions: { create: mentions.map((id) => ({ userId: id })) },
          },
        });
        count('comments');
      }
    }

    for (const item of project.interventions) {
      await tx.projectIntervention.create({
        data: {
          projectId: created.id,
          resourceId: lookupOptional(resourceIds, item.resource_id, 'resource'),
          date: toDbDate(item.date),
          description: item.description,
          hours: nullIfEmpty(item.hours),
          notes: nullIfEmpty(item.notes),
        },
      });
      count('interventions');
    }
    for (const issue of project.issues) {
      const row = await tx.clientIssue.create({
        data: {
          projectId: created.id,
          title: issue.title,
          description: nullIfEmpty(issue.description),
          source: issue.source ?? 'client',
          severity: issue.severity ?? 'media',
          status: issue.status === 'in-corso' ? 'in_corso' : (issue.status ?? 'aperta'),
          assignedToUserId: userId(issue.assigned_to_email),
          dueDate: toDate(issue.due_date),
        },
      });
      if (issue.linked_task_id != null) pendingIssueLinks.push({ id: row.id, taskFileId: issue.linked_task_id });
      count('issues');
    }
    for (const attachment of project.attachments) {
      await tx.attachment.create({
        data: {
          projectId: created.id,
          taskId: lookupOptional(projectTaskIds, attachment.task_id, 'task of the project'),
          title: attachment.title,
          fileName: nullIfEmpty(attachment.file_name),
          fileUrl: nullIfEmpty(attachment.file_url),
          notes: nullIfEmpty(attachment.notes),
          uploadedBy: userIdOrImporter(attachment.uploaded_by_email),
        },
      });
      count('attachments');
    }
    for (const offer of project.offers) {
      if (offer.execution_start && offer.execution_end && offer.execution_start > offer.execution_end) {
        throw unprocessable('Offer execution_start must be on or before execution_end', 'INVALID_DATE_RANGE');
      }
      const createdOffer = await tx.offer.create({
        data: {
          projectId: created.id,
          title: offer.title,
          code: nullIfEmpty(offer.code) || null,
          status: offer.status === 'in-corso' || offer.status === undefined ? OfferStatus.in_corso : offer.status,
          executionStart: toDate(offer.execution_start),
          executionEnd: toDate(offer.execution_end),
          notes: nullIfEmpty(offer.notes),
          lines: {
            create: offer.lines.map((line, index) => ({
              phase: line.phase,
              estimatedHours: line.estimated_hours ?? 0,
              unitCost: line.unit_cost ?? 0,
              sortOrder: line.sort_order ?? index,
              notes: nullIfEmpty(line.notes),
            })),
          },
        },
      });
      for (const attachment of offer.attachments) {
        await tx.attachment.create({
          data: {
            projectId: created.id,
            offerId: createdOffer.id,
            title: attachment.title,
            fileName: nullIfEmpty(attachment.file_name),
            fileUrl: nullIfEmpty(attachment.file_url),
            notes: nullIfEmpty(attachment.notes),
            uploadedBy: userIdOrImporter(attachment.uploaded_by_email),
          },
        });
        count('attachments');
      }
      count('offers');
      count('offer_lines', offer.lines.length);
    }
    for (const update of project.updates) {
      await tx.projectUpdate.create({
        data: {
          projectId: created.id,
          authorId: userIdOrImporter(update.author_email),
          title: update.title,
          content: nullIfEmpty(update.content),
        },
      });
      count('project_updates');
    }
  }

  // Collegamenti tra task e segnalazioni → task: richiedono che tutti i task siano già stati creati
  const importedLinks: LinkEdge[] = [];
  for (const link of pendingLinks) {
    for (const [kind, fileIds] of [
      ['start', link.start],
      ['end', link.end],
    ] as const) {
      for (const linkedFileId of new Set(fileIds)) {
        const linkedTaskId = lookup(taskIds, linkedFileId, 'task');
        if (linkedTaskId === link.id) continue;
        const sameProject = (await tx.task.findUnique({ where: { id: linkedTaskId }, select: { projectId: true } }))?.projectId === link.projectId;
        if (sameProject) importedLinks.push({ taskId: link.id, linkedTaskId, kind });
      }
    }
  }
  if (findLinkCycle(importedLinks)) {
    throw unprocessable('The import file contains a dependency cycle between task links', 'TASK_LINK_CYCLE');
  }
  await tx.taskLink.createMany({ data: importedLinks, skipDuplicates: true });
  for (const link of pendingIssueLinks) {
    await tx.clientIssue.update({ where: { id: link.id }, data: { linkedTaskId: lookup(taskIds, link.taskFileId, 'task') } });
  }

  for (const meeting of data.meetings) {
    const resources = [...new Set(meeting.resource_ids.map((id) => lookup(resourceIds, id, 'resource')))];
    await tx.meeting.create({
      data: {
        projectId: lookupOptional(projectIds, meeting.project_id, 'project'),
        title: meeting.title,
        date: toDbDate(meeting.date),
        startTime: toTime(meeting.start_time),
        endTime: toTime(meeting.end_time),
        recurrent: meeting.recurrent ?? false,
        dayOfWeek: meeting.recurrent ? nullIfEmpty(meeting.day_of_week) : null,
        agenda: nullIfEmpty(meeting.agenda),
        minutes: nullIfEmpty(meeting.minutes),
        notes: nullIfEmpty(meeting.notes),
        participants: { create: resources.map((resourceId) => ({ resourceId })) },
      },
    });
    count('meetings');
  }

  for (const taskId of tasksWithLogs) await recalcTaskProgress(tx, taskId);

  return summary;
}
