// Builder dei report di risorsa, progetto e task (contenuti selezionabili con `sections`) e destinatari delle email.
import type { Prisma } from '@prisma/client';
import { addDays, toDbDate, toISODate } from '../lib/dates';
import { notFound } from '../lib/errors';
import { round2 } from '../lib/progress';
import type { Report, ReportBlock, ReportLang } from '../lib/report';
import { labelsFor, type LabelKey } from '../lib/reportLabels';
import type { Db } from './calendar';
import { allocatedHoursByTask, projectHoursByProject } from './tasks';

export const PROJECT_SECTIONS = ['hours', 'tasks', 'assignments', 'comments', 'attachments'] as const;
export const TASK_SECTIONS = ['hours', 'assignments', 'comments', 'attachments'] as const;
export const RESOURCE_SECTIONS = ['hours', 'assignments', 'absences', 'travel_blocks'] as const;

export type ProjectSection = (typeof PROJECT_SECTIONS)[number];
export type TaskSection = (typeof TASK_SECTIONS)[number];
export type ResourceSection = (typeof RESOURCE_SECTIONS)[number];

export interface BuiltReport {
  report: Report;
  subject: string;
  recipients: string[];
}

const day = (value: Date | null): string => (value ? toISODate(value) : '');
const hoursText = (value: number): string => String(round2(value));
const personName = (person: { firstName: string; lastName: string }): string => `${person.firstName} ${person.lastName}`;

const emptyOr = (blocks: ReportBlock[], rows: unknown[], none: string): ReportBlock[] =>
  rows.length === 0 ? [{ type: 'text', text: none }] : blocks;

/** Periodo di default dell'export di una risorsa: 90 giorni a partire da oggi. */
export function defaultResourceRange(): { from: string; to: string } {
  const from = toISODate(new Date());
  return { from, to: addDays(from, 89) };
}

// --- Destinatari email -------------------------------------------------------------------------------------

/**
 * Team di progetto: project manager, responsabili dei task del progetto e utenti collegati (users.resource_id)
 * alle risorse che hanno slot su task del progetto.
 */
function projectTeamFilters(projectId: number, projectManagerId: number | null): Prisma.UserWhereInput[] {
  return [
    ...(projectManagerId !== null ? [{ id: projectManagerId }] : []),
    { ownedTasks: { some: { projectId } } },
    { resource: { allocationSlots: { some: { task: { projectId } } } } },
  ];
}

const uniqueEmails = (emails: (string | null | undefined)[]): string[] => {
  const seen = new Map<string, string>();
  for (const email of emails) {
    const trimmed = email?.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) seen.set(trimmed.toLowerCase(), trimmed);
  }
  return [...seen.values()].sort();
};

/** Email degli utenti attivi che soddisfano uno dei filtri, più quelle (opzionali) delle risorse indicate. */
async function emailsOf(
  db: Db,
  filters: Prisma.UserWhereInput[],
  resourceFilters: Prisma.ResourceWhereInput[] = [],
): Promise<string[]> {
  const [users, resources] = await Promise.all([
    db.user.findMany({ where: { isActive: true, OR: filters }, select: { email: true } }),
    resourceFilters.length > 0
      ? db.resource.findMany({ where: { email: { not: null }, OR: resourceFilters }, select: { email: true } })
      : Promise.resolve([]),
  ]);
  return uniqueEmails([...users.map((user) => user.email), ...resources.map((resource) => resource.email)]);
}

export async function projectRecipients(db: Db, projectId: number, projectManagerId: number | null): Promise<string[]> {
  return emailsOf(db, projectTeamFilters(projectId, projectManagerId), [{ allocationSlots: { some: { task: { projectId } } } }]);
}

/** Team di task: team del progetto + responsabile del task + utenti delle risorse con slot sul task. */
export async function taskRecipients(
  db: Db,
  task: { id: number; projectId: number; taskOwnerId: number | null },
  projectManagerId: number | null,
): Promise<string[]> {
  return emailsOf(
    db,
    [
      ...projectTeamFilters(task.projectId, projectManagerId),
      ...(task.taskOwnerId !== null ? [{ id: task.taskOwnerId }] : []),
      { resource: { allocationSlots: { some: { taskId: task.id } } } },
    ],
    [{ allocationSlots: { some: { task: { projectId: task.projectId } } } }],
  );
}

/** Destinatari dell'email di una risorsa: gli utenti attivi collegati e l'email della risorsa (se presente). */
export async function resourceRecipients(db: Db, resourceId: number): Promise<string[]> {
  return emailsOf(db, [{ resourceId }], [{ id: resourceId }]);
}

// --- Progetto ------------------------------------------------------------------------------------------------

export async function buildProjectReport(
  db: Db,
  projectId: number,
  sections: readonly ProjectSection[],
  lang: ReportLang,
): Promise<BuiltReport> {
  const t = labelsFor(lang);
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: { client: { select: { name: true } }, projectManager: { select: { email: true } } },
  });
  if (!project) throw notFound('Project not found');
  const [dates, tasks] = await Promise.all([
    projectHoursByProject(db, [projectId]),
    db.task.findMany({
      where: { projectId },
      include: { taskOwner: { select: { email: true } } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const computed = dates.get(projectId);
  const taskIds = tasks.map((task) => task.id);

  const blocks: ReportBlock[] = [
    {
      type: 'fields',
      rows: [
        [t.code, project.code ?? ''],
        ...(project.clientCode ? [[t.clientCode, project.clientCode] as [string, string]] : []),
        [t.client, project.client?.name ?? ''],
        [t.manager, project.projectManager?.email ?? ''],
        [t.status, project.status === 'open' ? t.open : t.closed],
        [t.period, [day(computed?.startDate ?? null), day(computed?.endDate ?? null)].filter(Boolean).join(' - ')],
      ],
    },
  ];
  if (project.description) blocks.push({ type: 'text', text: project.description });

  if (sections.includes('hours')) {
    const planned = tasks.reduce((sum, task) => sum + task.plannedHours, 0);
    const logged = tasks.reduce((sum, task) => sum + task.loggedHours, 0);
    const remaining = tasks.reduce((sum, task) => sum + task.remainingHours, 0);
    const allocated = [...(await allocatedHoursByTask(db, taskIds)).values()].reduce((sum, hours) => sum + hours, 0);
    blocks.push(
      { type: 'heading', text: t.hours },
      {
        type: 'fields',
        rows: [
          [t.plannedHours, hoursText(planned)],
          [t.allocatedHours, hoursText(allocated)],
          [t.loggedHours, hoursText(logged)],
          [t.remainingHours, hoursText(remaining)],
          [t.completion, `${planned > 0 ? Math.min(100, Math.round((logged / planned) * 100)) : 0}%`],
        ],
      },
    );
  }

  if (sections.includes('tasks')) {
    blocks.push(
      { type: 'heading', text: t.tasks },
      ...emptyOr(
        [
          {
            type: 'table',
            columns: [t.name, t.status, t.owner, t.due, t.plannedHours, t.loggedHours, t.remainingHours, t.completion],
            rows: tasks.map((task) => [
              task.name,
              task.status,
              task.taskOwner?.email ?? '',
              day(task.dueDate),
              hoursText(task.plannedHours),
              hoursText(task.loggedHours),
              hoursText(task.remainingHours),
              `${task.completionPct}%`,
            ]),
          },
        ],
        tasks,
        t.none,
      ),
    );
  }

  if (sections.includes('assignments')) blocks.push(...(await slotsBlocks(db, { task: { projectId } }, t, true)));
  if (sections.includes('comments')) blocks.push(...(await commentsBlocks(db, { task: { projectId } }, t, true)));
  if (sections.includes('attachments')) {
    blocks.push(...(await attachmentsBlocks(db, { projectId }, t, tasks)));
  }

  const subjectPrefix = t.subjectProject;
  return {
    report: { title: `${t.project}: ${project.name}`, subtitle: generatedLine(t), blocks },
    subject: `${subjectPrefix}: ${project.name}`,
    recipients: await projectRecipients(db, projectId, project.projectManagerId),
  };
}

// --- Task ----------------------------------------------------------------------------------------------------

export async function buildTaskReport(
  db: Db,
  taskId: number,
  sections: readonly TaskSection[],
  lang: ReportLang,
): Promise<BuiltReport> {
  const t = labelsFor(lang);
  const task = await db.task.findUnique({
    where: { id: taskId },
    include: {
      taskOwner: { select: { email: true } },
      project: { select: { id: true, name: true, projectManagerId: true } },
    },
  });
  if (!task) throw notFound('Task not found');

  const blocks: ReportBlock[] = [
    {
      type: 'fields',
      rows: [
        [t.project, task.project.name],
        [t.status, task.status],
        [t.owner, task.taskOwner?.email ?? ''],
        [t.start, day(task.startDate)],
        [t.due, day(task.dueDate)],
      ],
    },
  ];
  if (task.description) blocks.push({ type: 'text', text: task.description });

  if (sections.includes('hours')) {
    const allocated = (await allocatedHoursByTask(db, [taskId])).get(taskId) ?? 0;
    blocks.push(
      { type: 'heading', text: t.hours },
      {
        type: 'fields',
        rows: [
          [t.plannedHours, hoursText(task.plannedHours)],
          [t.allocatedHours, hoursText(allocated)],
          [t.loggedHours, hoursText(task.loggedHours)],
          [t.remainingHours, hoursText(task.remainingHours)],
          [t.completion, `${task.completionPct}%`],
        ],
      },
    );
  }
  if (sections.includes('assignments')) blocks.push(...(await slotsBlocks(db, { taskId }, t, false)));
  if (sections.includes('comments')) blocks.push(...(await commentsBlocks(db, { taskId }, t, false)));
  if (sections.includes('attachments')) blocks.push(...(await attachmentsBlocks(db, { taskId }, t, [task])));

  return {
    report: { title: `${t.task}: ${task.name}`, subtitle: `${t.project}: ${task.project.name} - ${generatedLine(t)}`, blocks },
    subject: `${t.subjectTask}: ${task.name} (${task.project.name})`,
    recipients: await taskRecipients(db, task, task.project.projectManagerId),
  };
}

// --- Risorsa -------------------------------------------------------------------------------------------------

export async function buildResourceReport(
  db: Db,
  resourceId: number,
  range: { from: string; to: string },
  sections: readonly ResourceSection[],
  lang: ReportLang,
): Promise<BuiltReport> {
  const t = labelsFor(lang);
  const resource = await db.resource.findUnique({ where: { id: resourceId } });
  if (!resource) throw notFound('Resource not found');
  const from = toDbDate(range.from);
  const to = toDbDate(range.to);
  const overlap = { startDate: { lte: to }, endDate: { gte: from } };
  const name = personName(resource);

  const blocks: ReportBlock[] = [
    {
      type: 'fields',
      rows: [
        [t.roleLabel, resource.roleLabel ?? ''],
        [t.department, resource.department ?? ''],
        [t.period, `${range.from} - ${range.to}`],
      ],
    },
  ];

  const slots =
    sections.includes('hours') || sections.includes('assignments')
      ? await db.allocationSlot.findMany({
          where: { resourceId, ...overlap },
          include: { task: { select: { name: true, project: { select: { name: true } } } } },
          orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
        })
      : [];

  if (sections.includes('hours')) {
    const { _sum } = await db.timeLog.aggregate({
      where: { resourceId, date: { gte: from, lte: to } },
      _sum: { hours: true },
    });
    blocks.push(
      { type: 'heading', text: t.hours },
      {
        type: 'fields',
        rows: [
          [t.allocatedHours, hoursText(slots.reduce((sum, slot) => sum + slot.allocatedHours, 0))],
          [t.loggedHours, hoursText(_sum.hours ?? 0)],
        ],
      },
    );
  }

  if (sections.includes('assignments')) {
    blocks.push(
      { type: 'heading', text: t.assignments },
      ...emptyOr(
        [
          {
            type: 'table',
            columns: [t.project, t.task, t.start, t.end, t.allocatedHours, t.load, t.notes],
            rows: slots.map((slot) => [
              slot.task.project.name,
              slot.task.name,
              day(slot.startDate),
              day(slot.endDate),
              hoursText(slot.allocatedHours),
              loadText(slot),
              slot.notes ?? '',
            ]),
          },
        ],
        slots,
        t.none,
      ),
    );
  }

  if (sections.includes('absences')) {
    const [absences, permits] = await Promise.all([
      db.absence.findMany({ where: { resourceId, ...overlap }, orderBy: [{ startDate: 'asc' }, { id: 'asc' }] }),
      db.permit.findMany({
        where: { resourceId, date: { gte: from, lte: to } },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
      }),
    ]);
    const yesNo = (value: boolean) => (value ? t.yes : t.no);
    const rows = [
      ...absences.map((a) => [a.type, day(a.startDate), day(a.endDate), yesNo(a.approved)]),
      ...permits.map((p) => [
        t.permit,
        `${day(p.date)} ${p.startTime.toISOString().slice(11, 16)}`,
        `${day(p.date)} ${p.endTime.toISOString().slice(11, 16)}`,
        yesNo(p.approved),
      ]),
    ];
    blocks.push(
      { type: 'heading', text: t.absences },
      ...emptyOr([{ type: 'table', columns: [t.type, t.start, t.end, t.approved], rows }], rows, t.none),
    );
  }

  if (sections.includes('travel_blocks')) {
    const blockRows = await db.resourceTravelBlock.findMany({
      where: { resourceId, ...overlap },
      orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
    });
    blocks.push(
      { type: 'heading', text: t.travelBlocks },
      ...emptyOr(
        [
          {
            type: 'table',
            columns: [t.start, t.end, t.notes],
            rows: blockRows.map((b) => [day(b.startDate), day(b.endDate), b.notes ?? '']),
          },
        ],
        blockRows,
        t.none,
      ),
    );
  }

  return {
    report: { title: `${t.scheduleOf}: ${name}`, subtitle: `${range.from} - ${range.to} - ${generatedLine(t)}`, blocks },
    subject: `${t.subjectResource}: ${name} (${range.from} - ${range.to})`,
    recipients: await resourceRecipients(db, resourceId),
  };
}

// --- Blocchi condivisi ---------------------------------------------------------------------------------------

type Labels = Record<LabelKey, string>;

const generatedLine = (t: Labels): string => `${t.generated} ${toISODate(new Date())}`;

async function slotsBlocks(
  db: Db,
  where: Prisma.AllocationSlotWhereInput,
  t: Labels,
  withTask: boolean,
): Promise<ReportBlock[]> {
  const slots = await db.allocationSlot.findMany({
    where,
    include: { resource: { select: { firstName: true, lastName: true } }, task: { select: { name: true } } },
    orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
  });
  const columns = [...(withTask ? [t.task] : []), t.resource, t.start, t.end, t.allocatedHours, t.load, t.notes];
  return [
    { type: 'heading', text: t.assignments },
    ...emptyOr(
      [
        {
          type: 'table',
          columns,
          rows: slots.map((slot) => [
            ...(withTask ? [slot.task.name] : []),
            personName(slot.resource),
            day(slot.startDate),
            day(slot.endDate),
            hoursText(slot.allocatedHours),
            loadText(slot),
            slot.notes ?? '',
          ]),
        },
      ],
      slots,
      t.none,
    ),
  ];
}

/** Carico dello slot; con straordinario dichiarato aggiunge "+Nh" (ore extra al giorno). */
const loadText = (slot: { loadPct: number; overtimeHoursPerDay: number }): string =>
  slot.overtimeHoursPerDay > 0 ? `${slot.loadPct}% (+${hoursText(slot.overtimeHoursPerDay)}h)` : `${slot.loadPct}%`;

async function commentsBlocks(
  db: Db,
  where: Prisma.TaskCommentWhereInput,
  t: Labels,
  withTask: boolean,
): Promise<ReportBlock[]> {
  const comments = await db.taskComment.findMany({
    where,
    include: { author: { select: { email: true } }, task: { select: { name: true } } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return [
    { type: 'heading', text: t.comments },
    ...emptyOr(
      [
        {
          type: 'table',
          columns: [...(withTask ? [t.task] : []), t.author, t.date, t.text],
          rows: comments.map((comment) => [
            ...(withTask ? [comment.task.name] : []),
            comment.author.email,
            toISODate(comment.createdAt),
            comment.content,
          ]),
        },
      ],
      comments,
      t.none,
    ),
  ];
}

async function attachmentsBlocks(
  db: Db,
  where: Prisma.AttachmentWhereInput,
  t: Labels,
  tasks: { id: number; name: string }[],
): Promise<ReportBlock[]> {
  const attachments = await db.attachment.findMany({ where, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  const taskNames = new Map(tasks.map((task) => [task.id, task.name]));
  return [
    { type: 'heading', text: t.attachments },
    ...emptyOr(
      [
        {
          type: 'table',
          columns: [t.title, t.file, t.link, t.task, t.notes],
          rows: attachments.map((a) => [
            a.title,
            a.fileName ?? '',
            a.fileUrl ?? '',
            a.taskId !== null ? (taskNames.get(a.taskId) ?? '') : '',
            a.notes ?? '',
          ]),
        },
      ],
      attachments,
      t.none,
    ),
  ];
}
