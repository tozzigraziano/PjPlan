// Formule del modello orario del task (specifica, sezione 6).
import type { TaskStatus } from '@prisma/client';

export const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

// Stati che rappresentano una "chiusura esplicita" del task: niente ore residue né nuove ore/assegnazioni
export const CLOSED_TASK_STATUSES: readonly TaskStatus[] = ['completed', 'cancelled'];

export interface TaskProgress {
  remaining_hours: number;
  completion_pct: number;
}

/**
 * remaining_hours = max(0, planned - logged), salvo chiusura anticipata esplicita (task completed/cancelled → 0);
 * completion_pct = min(100, round(logged / planned * 100)) se planned > 0, altrimenti 0.
 */
export function computeProgress(plannedHours: number, loggedHours: number, status?: TaskStatus): TaskProgress {
  const closed = status !== undefined && CLOSED_TASK_STATUSES.includes(status);
  return {
    remaining_hours: closed ? 0 : round2(Math.max(0, plannedHours - loggedHours)),
    completion_pct: plannedHours > 0 ? Math.min(100, Math.round((loggedHours / plannedHours) * 100)) : 0,
  };
}

/** Eccedenza: un task aperto può superare il monte ore pianificato, che viene evidenziato. */
export function computeExcess(plannedHours: number, loggedHours: number) {
  const excess = round2(Math.max(0, loggedHours - plannedHours));
  return { over_planned: excess > 0, excess_hours: excess };
}

/** Ore assegnate = somma delle ore degli slot (sempre derivata); il resto torna "non assegnato". */
export function computeAllocation(plannedHours: number, allocatedHours: number) {
  return {
    allocated_hours: round2(allocatedHours),
    unallocated_hours: round2(Math.max(0, plannedHours - allocatedHours)),
  };
}
