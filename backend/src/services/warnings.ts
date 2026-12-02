// Avvisi correnti (GET /utils/warnings): aggregazione in sola lettura su task, slot e calendari delle risorse.
import type { Task, TaskStatus } from '@prisma/client';
import type { Env } from '../config/env';
import {
  EPSILON,
  computeSlotDays,
  distributeHours,
  resourceDayCapacity,
  type SlotParams,
} from '../lib/capacity';
import { addDays, daysBetweenInclusive, toDbDate, toISODate } from '../lib/dates';
import { computeExcess, round2 } from '../lib/progress';
import { loadResourceCalendar, type Db } from './calendar';

export interface WarningsOptions {
  /** Data di riferimento (YYYY-MM-DD), default oggi. */
  from: string;
  /** Giorni di anticipo: finestra [from, from + days] per scadenze e conflitti. */
  days: number;
  /** Con data_scope 'own': solo i task dell'utente o della sua risorsa. */
  ownUserId?: number;
  ownResourceId?: number;
}

// Task ancora aperti: tutti gli stati tranne completed/cancelled
const OPEN_STATUSES: TaskStatus[] = ['open', 'in_progress', 'paused'];

const slotParams = (slot: {
  startDate: Date;
  endDate: Date;
  loadPct: number;
  allowSaturday: boolean;
  allowSunday: boolean;
  allowHolidays: boolean;
  task: Pick<Task, 'plantId'>;
}): SlotParams => ({
  startDate: toISODate(slot.startDate),
  endDate: toISODate(slot.endDate),
  loadPct: slot.loadPct,
  allowSaturday: slot.allowSaturday,
  allowSunday: slot.allowSunday,
  allowHolidays: slot.allowHolidays,
  plantId: slot.task.plantId,
});

export async function computeWarnings(db: Db, env: Pick<Env, 'DEFAULT_COUNTRY'>, options: WarningsOptions) {
  const { from, days } = options;
  const to = addDays(from, days);
  const own =
    options.ownUserId !== undefined
      ? { OR: [{ taskOwnerId: options.ownUserId }, { allocationSlots: { some: { resourceId: options.ownResourceId ?? -1 } } }] }
      : {};
  const openTask = { status: { in: [...OPEN_STATUSES] }, project: { status: 'open' as const }, ...own };
  const taskSelect = {
    id: true,
    name: true,
    status: true,
    dueDate: true,
    plannedHours: true,
    loggedHours: true,
    remainingHours: true,
    taskOwnerId: true,
    projectId: true,
    project: { select: { name: true } },
  } as const;

  const [deadlineTasks, overPlannedTasks] = await Promise.all([
    db.task.findMany({
      where: { ...openTask, dueDate: { not: null, lte: toDbDate(to) }, remainingHours: { gt: 0 } },
      select: taskSelect,
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    }),
    db.task.findMany({
      where: { ...openTask, loggedHours: { gt: db.task.fields.plannedHours } },
      select: taskSelect,
      orderBy: [{ id: 'asc' }],
    }),
  ]);

  // --- Conflitti di assegnazione e blocchi trasferte, per risorsa ---
  const slots = await db.allocationSlot.findMany({
    where: {
      startDate: { lte: toDbDate(to) },
      endDate: { gte: toDbDate(from) },
      resourceId: options.ownResourceId,
      task: { status: { in: [...OPEN_STATUSES] }, project: { status: 'open' } },
    },
    include: {
      resource: { select: { firstName: true, lastName: true } },
      task: { select: { id: true, name: true, plantId: true, locationType: true } },
    },
    orderBy: [{ resourceId: 'asc' }, { startDate: 'asc' }, { id: 'asc' }],
  });

  const byResource = new Map<number, typeof slots>();
  for (const slot of slots) byResource.set(slot.resourceId, [...(byResource.get(slot.resourceId) ?? []), slot]);

  const slotConflicts: {
    type: 'SLOT_OVERLAP' | 'RESOURCE_OVERLOAD';
    resource_id: number;
    resource_name: string;
    dates: string[];
    slot_ids: number[];
  }[] = [];
  const travelConflicts: {
    resource_id: number;
    resource_name: string;
    slot_id: number;
    task_id: number;
    task_name: string;
    dates: string[];
  }[] = [];

  for (const [resourceId, resourceSlots] of byResource) {
    const calendarFrom = resourceSlots.reduce((min, s) => (toISODate(s.startDate) < min ? toISODate(s.startDate) : min), from);
    const calendarTo = resourceSlots.reduce((max, s) => (toISODate(s.endDate) > max ? toISODate(s.endDate) : max), to);
    // Evita calendari enormi per slot molto lunghi: oltre il limite la valutazione si restringe alla finestra
    const wide = daysBetweenInclusive(calendarFrom, calendarTo) > 1100;
    const calendar = await loadResourceCalendar(db, env, resourceId, wide ? from : calendarFrom, wide ? to : calendarTo);
    if (!calendar) continue;
    const resourceName = `${resourceSlots[0].resource.firstName} ${resourceSlots[0].resource.lastName}`;

    const loadByDate = new Map<string, { slotId: number; hours: number }[]>();
    for (const slot of resourceSlots) {
      const params = slotParams(slot);
      const slotDays = computeSlotDays(params, calendar);
      for (const [date, hours] of distributeHours(slotDays, slot.allocatedHours)) {
        if (date < from || date > to || hours <= EPSILON) continue;
        loadByDate.set(date, [...(loadByDate.get(date) ?? []), { slotId: slot.id, hours }]);
      }
      if (slot.task.locationType === 'cliente') {
        const blocked = slotDays
          .filter((d) => d.status === 'usable' && d.travelBlocked && d.date >= from && d.date <= to)
          .map((d) => d.date);
        if (blocked.length > 0) {
          travelConflicts.push({
            resource_id: resourceId,
            resource_name: resourceName,
            slot_id: slot.id,
            task_id: slot.task.id,
            task_name: slot.task.name,
            dates: blocked,
          });
        }
      }
    }

    const overlapDates: string[] = [];
    const overloadDates: string[] = [];
    const overlapSlots = new Set<number>();
    const overloadSlots = new Set<number>();
    for (const [date, entries] of [...loadByDate].sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (entries.length >= 2) {
        overlapDates.push(date);
        entries.forEach((e) => overlapSlots.add(e.slotId));
      }
      const total = entries.reduce((sum, e) => sum + e.hours, 0);
      if (total > resourceDayCapacity(calendar, date) + EPSILON) {
        overloadDates.push(date);
        entries.forEach((e) => overloadSlots.add(e.slotId));
      }
    }
    const base = { resource_id: resourceId, resource_name: resourceName };
    if (overlapDates.length > 0) {
      slotConflicts.push({ type: 'SLOT_OVERLAP', ...base, dates: overlapDates, slot_ids: [...overlapSlots].sort((a, b) => a - b) });
    }
    if (overloadDates.length > 0) {
      slotConflicts.push({ type: 'RESOURCE_OVERLOAD', ...base, dates: overloadDates, slot_ids: [...overloadSlots].sort((a, b) => a - b) });
    }
  }

  const base = (task: (typeof deadlineTasks)[number]) => ({
    task_id: task.id,
    task_name: task.name,
    project_id: task.projectId,
    project_name: task.project.name,
    status: task.status,
    task_owner_id: task.taskOwnerId,
  });

  return {
    from,
    to,
    days,
    imminent_deadlines: deadlineTasks.map((task) => {
      const dueDate = toISODate(task.dueDate!);
      return {
        ...base(task),
        due_date: dueDate,
        days_left: daysBetweenInclusive(from, dueDate) - 1,
        overdue: dueDate < from,
        remaining_hours: round2(task.remainingHours),
      };
    }),
    over_planned_tasks: overPlannedTasks.map((task) => ({
      ...base(task),
      planned_hours: task.plannedHours,
      logged_hours: task.loggedHours,
      excess_hours: computeExcess(task.plannedHours, task.loggedHours).excess_hours,
    })),
    slot_conflicts: slotConflicts,
    travel_conflicts: travelConflicts,
  };
}
