// Avvisi (notifiche) derivati dallo stato di task e slot, creati solo dove la regola è chiara e deterministica.
import type { Task } from '@prisma/client';
import type { SlotIssue } from '../lib/capacity';
import { recipientsExcept, type NotificationInput } from './notifier';
import type { Db } from './calendar';

const EPSILON = 1e-6;

export const isOverPlanned = (task: Pick<Task, 'plannedHours' | 'loggedHours'>): boolean =>
  task.loggedHours > task.plannedHours + EPSILON;

/** Responsabile del task e project manager del progetto (escluso chi ha eseguito l'azione). */
async function taskSupervisors(db: Db, task: Pick<Task, 'projectId' | 'taskOwnerId'>, actorId: number) {
  const project = await db.project.findUnique({ where: { id: task.projectId }, select: { projectManagerId: true } });
  return recipientsExcept([task.taskOwnerId, project?.projectManagerId], actorId);
}

/** Notifica "ore pianificate superate": da chiamare solo quando un consuntivo fa passare il task oltre planned_hours. */
export async function overPlannedNotifications(
  db: Db,
  task: Pick<Task, 'id' | 'name' | 'projectId' | 'taskOwnerId' | 'plannedHours' | 'loggedHours'>,
  actorId: number,
): Promise<NotificationInput[]> {
  const recipients = await taskSupervisors(db, task, actorId);
  return recipients.map((userId) => ({
    userId,
    type: 'task_over_planned',
    message: `Task "${task.name}" exceeded its planned hours (${task.loggedHours} logged of ${task.plannedHours} planned)`,
    link: `/tasks/${task.id}`,
  }));
}

/** Codici degli avvisi di valutazione slot che meritano una notifica (non bloccanti). */
const CONFLICT_CODES = new Set(['RESOURCE_OVERLOAD']);

/**
 * Notifica "conflitto di assegnazione" dopo il salvataggio di uno slot con RESOURCE_OVERLOAD (somma delle ore
 * oltre la capacità, straordinario incluso; la semplice sovrapposizione non notifica):
 * destinatari il responsabile del task, il project manager e gli utenti collegati alla risorsa assegnata.
 */
export async function slotConflictNotifications(
  db: Db,
  task: Pick<Task, 'id' | 'name' | 'projectId' | 'taskOwnerId'>,
  resourceId: number,
  warnings: SlotIssue[],
  actorId: number,
): Promise<NotificationInput[]> {
  const conflicts = warnings.filter((warning) => CONFLICT_CODES.has(warning.code));
  if (conflicts.length === 0) return [];
  const resourceUsers = await db.user.findMany({ where: { resourceId, isActive: true }, select: { id: true } });
  const recipients = recipientsExcept(
    [...(await taskSupervisors(db, task, actorId)), ...resourceUsers.map((user) => user.id)],
    actorId,
  );
  const detail = conflicts.map((warning) => warning.message).join('; ');
  return recipients.map((userId) => ({
    userId,
    type: 'assignment_conflict',
    message: `Assignment conflict on task "${task.name}": ${detail}`,
    link: `/tasks/${task.id}`,
  }));
}
