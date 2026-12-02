// Avvisi (GET /utils/warnings): raggruppamento per tipo e testi localizzabili per voce.
// Il backend restituisce dati strutturati (senza testo): qui si assegnano chiavi i18n, parametri e collegamenti.
import type { ISODate, Warnings } from '../api/types';
import type { MessageKey } from '../i18n';

export type AlertGroupType = 'imminent_deadlines' | 'over_planned_tasks' | 'slot_conflicts' | 'travel_conflicts';
export const ALERT_GROUP_ORDER: readonly AlertGroupType[] = ['imminent_deadlines', 'over_planned_tasks', 'slot_conflicts', 'travel_conflicts'];

export type AlertSeverity = 'danger' | 'warning';

export interface AlertItem {
  key: string;
  severity: AlertSeverity;
  /** Chiave i18n del testo e parametri da interpolare. */
  messageKey: MessageKey;
  params: Record<string, string | number>;
  /** Etichetta del tipo di voce (es. sovrapposizione vs sovraccarico), mostrata come badge. */
  kindKey?: MessageKey;
  to: string;
  /** Link secondari (progetto, risorsa, task) oltre a quello principale. */
  extraLinks: { to: string; kind: 'project' | 'resource' | 'task' }[];
}

export interface AlertGroup {
  type: AlertGroupType;
  titleKey: MessageKey;
  items: AlertItem[];
}

const GROUP_TITLE: Record<AlertGroupType, MessageKey> = {
  imminent_deadlines: 'alerts.group.imminent_deadlines',
  over_planned_tasks: 'alerts.group.over_planned_tasks',
  slot_conflicts: 'alerts.group.slot_conflicts',
  travel_conflicts: 'alerts.group.travel_conflicts',
};

const taskLink = (projectId: number, taskId: number) => `/projects/${projectId}/tasks/${taskId}`;
const planningLink = (resourceId: number, date: ISODate) => `/planning?view=day&date=${date}&resources=${resourceId}`;
const preview = (dates: readonly string[]) => dates.slice(0, 5).join(', ') + (dates.length > 5 ? ` (+${dates.length - 5})` : '');

/** Gruppi non vuoti nell'ordine fisso (scadenze, ore eccedenti, conflitti slot, trasferte). */
export function groupWarnings(warnings: Warnings): AlertGroup[] {
  const groups: Record<AlertGroupType, AlertItem[]> = {
    imminent_deadlines: warnings.imminent_deadlines.map((w) => ({
      key: `deadline-${w.task_id}`,
      severity: w.overdue ? 'danger' : 'warning',
      messageKey: w.overdue ? 'alerts.deadline.overdue' : w.days_left === 0 ? 'alerts.deadline.today' : 'alerts.deadline.upcoming',
      params: { task: w.task_name, project: w.project_name, date: w.due_date, days: Math.abs(w.days_left), hours: w.remaining_hours },
      to: taskLink(w.project_id, w.task_id),
      extraLinks: [{ to: `/projects/${w.project_id}`, kind: 'project' }],
    })),
    over_planned_tasks: warnings.over_planned_tasks.map((w) => ({
      key: `over-${w.task_id}`,
      severity: 'danger',
      messageKey: 'alerts.overPlanned',
      params: { task: w.task_name, project: w.project_name, planned: w.planned_hours, logged: w.logged_hours, excess: w.excess_hours },
      to: taskLink(w.project_id, w.task_id),
      extraLinks: [{ to: `/projects/${w.project_id}`, kind: 'project' }],
    })),
    slot_conflicts: warnings.slot_conflicts.map((w) => ({
      key: `slot-${w.type}-${w.resource_id}`,
      severity: 'warning',
      messageKey: w.type === 'SLOT_OVERLAP' ? 'alerts.slot.overlap' : 'alerts.slot.overload',
      kindKey: w.type === 'SLOT_OVERLAP' ? 'alerts.kind.SLOT_OVERLAP' : 'alerts.kind.RESOURCE_OVERLOAD',
      params: { resource: w.resource_name, dates: preview(w.dates), days: w.dates.length },
      to: planningLink(w.resource_id, w.dates[0]),
      extraLinks: [{ to: `/resources/${w.resource_id}`, kind: 'resource' }],
    })),
    travel_conflicts: warnings.travel_conflicts.map((w) => ({
      key: `travel-${w.slot_id}`,
      severity: 'warning',
      messageKey: 'alerts.travel',
      params: { resource: w.resource_name, task: w.task_name, dates: preview(w.dates), days: w.dates.length },
      to: planningLink(w.resource_id, w.dates[0]),
      extraLinks: [
        { to: `/resources/${w.resource_id}`, kind: 'resource' },
        { to: `/tasks/${w.task_id}`, kind: 'task' },
      ],
    })),
  };
  return ALERT_GROUP_ORDER.map((type) => ({ type, titleKey: GROUP_TITLE[type], items: groups[type] })).filter((group) => group.items.length > 0);
}

/** Numero totale di voci (badge del menu e widget della dashboard). */
export function countWarnings(warnings: Pick<Warnings, 'imminent_deadlines' | 'over_planned_tasks' | 'slot_conflicts' | 'travel_conflicts'>): number {
  return (
    warnings.imminent_deadlines.length + warnings.over_planned_tasks.length + warnings.slot_conflicts.length + warnings.travel_conflicts.length
  );
}

export function countsByGroup(warnings: Warnings): Record<AlertGroupType, number> {
  return {
    imminent_deadlines: warnings.imminent_deadlines.length,
    over_planned_tasks: warnings.over_planned_tasks.length,
    slot_conflicts: warnings.slot_conflicts.length,
    travel_conflicts: warnings.travel_conflicts.length,
  };
}

export const DAYS_AHEAD_OPTIONS = [7, 14, 30, 60] as const;
export const DEFAULT_DAYS_AHEAD = 14;
