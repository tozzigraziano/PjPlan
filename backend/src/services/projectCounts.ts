// Contatori del dettaglio progetto (feedback 28): una sola chiamata leggera per i badge delle tab.
import { CLOSED_TASK_STATUSES } from '../lib/progress';
import type { Db } from './calendar';

export interface CountAccess {
  tasks: boolean;
  interventions: boolean;
  issues: boolean;
  attachments: boolean;
  /** Con data_scope "own" solo le riunioni a cui partecipa la risorsa indicata (-1 = utente senza risorsa). */
  meetings: { resourceId?: number } | false;
  offers: boolean;
  updates: boolean;
  comments: boolean;
}

export interface ProjectCounts {
  open_tasks: number | null;
  tasks: number | null;
  interventions: number | null;
  active_issues: number | null;
  attachments: number | null;
  meetings: number | null;
  offers: number | null;
  updates: number | null;
  comments: number | null;
}

/** Ogni contatore è null se l'utente non può leggere la relativa sezione. */
export async function projectCounts(db: Db, projectId: number, access: CountAccess): Promise<ProjectCounts> {
  const when = <T>(allowed: boolean, count: () => Promise<T>): Promise<T | null> => (allowed ? count() : Promise.resolve(null));
  const [tasks, openTasks, interventions, activeIssues, attachments, meetings, offers, updates, comments] = await Promise.all([
    when(access.tasks, () => db.task.count({ where: { projectId } })),
    when(access.tasks, () => db.task.count({ where: { projectId, status: { notIn: [...CLOSED_TASK_STATUSES] } } })),
    when(access.interventions, () => db.projectIntervention.count({ where: { projectId } })),
    when(access.issues, () => db.clientIssue.count({ where: { projectId, status: { not: 'chiusa' } } })),
    when(access.attachments, () => db.attachment.count({ where: { projectId } })),
    when(access.meetings !== false, () =>
      db.meeting.count({
        where: {
          projectId,
          ...(access.meetings && access.meetings.resourceId !== undefined
            ? { participants: { some: { resourceId: access.meetings.resourceId } } }
            : {}),
        },
      }),
    ),
    when(access.offers, () => db.offer.count({ where: { projectId } })),
    when(access.updates, () => db.projectUpdate.count({ where: { projectId } })),
    when(access.comments && access.tasks, () => db.taskComment.count({ where: { task: { projectId } } })),
  ]);
  return {
    open_tasks: openTasks,
    tasks,
    interventions,
    active_issues: activeIssues,
    attachments,
    meetings,
    offers,
    updates,
    comments,
  };
}
