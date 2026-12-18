import type { Board } from '../pages/planning/usePlanningData';

/**
 * Effetto di una scrittura sulla cache condivisa delle viste (stores/board.ts): eliminazioni di progetti e task
 * tolgono subito le righe dalla cache; le altre scritture che toccano progetti, task, slot o risorse la segnano
 * come obsoleta (al prossimo ingresso in una vista viene ricaricata dal server).
 */
export type BoardEffect =
  | { kind: 'none' }
  | { kind: 'stale' }
  | { kind: 'remove-project'; id: number }
  | { kind: 'remove-task'; id: number };

const NONE: BoardEffect = { kind: 'none' };

/** Percorsi (relativi a /api/v1) le cui scritture cambiano i dati della cache. */
const STALE_PATHS = [
  /^\/projects\/\d+\/(revisions|milestones|tasks|folders|copy)(\/|$)/,
  /^\/projects(\/\d+(\/order)?)?$/,
  /^\/folders\/\d+$/,
  /^\/tasks\/\d+(\/(slots|time-logs|copy|order|move)(\/\d+)?)?$/,
  /^\/templates\/\d+\/apply$/,
  /^\/issues\/\d+\/create-task$/,
  /^\/resources(\/\d+(\/order)?)?$/,
  /^\/utils\/calculate-dates$/,
  /^\/import$/,
];

export function boardEffect(method: string, url: string): BoardEffect {
  const verb = method.toLowerCase();
  if (verb === 'get') return NONE;
  const path = url.split('?')[0].replace(/\/+$/, '');
  if (verb === 'delete') {
    const project = /^\/projects\/(\d+)$/.exec(path);
    if (project) return { kind: 'remove-project', id: Number(project[1]) };
    const task = /^\/tasks\/(\d+)$/.exec(path);
    if (task) return { kind: 'remove-task', id: Number(task[1]) };
  }
  return STALE_PATHS.some((pattern) => pattern.test(path)) ? { kind: 'stale' } : NONE;
}

/** Toglie progetto o task (e ciò che ne dipende: task e slot del progetto, slot del task) dai dati caricati. */
export function applyBoardEffect(board: Board, effect: BoardEffect): Board {
  if (effect.kind === 'remove-project') {
    const tasks = board.tasks.filter((task) => task.project_id !== effect.id);
    const taskIds = new Set(tasks.map((task) => task.id));
    return {
      ...board,
      projects: board.projects.filter((project) => project.id !== effect.id),
      tasks,
      slots: board.slots.filter((slot) => taskIds.has(slot.task_id)),
    };
  }
  if (effect.kind === 'remove-task') {
    return {
      ...board,
      tasks: board.tasks.filter((task) => task.id !== effect.id),
      slots: board.slots.filter((slot) => slot.task_id !== effect.id),
    };
  }
  return board;
}
