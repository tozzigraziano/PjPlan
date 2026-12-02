// Logica di presentazione delle tre barre visive del task e dello stato rispetto alla scadenza (specifica, sezione 6).
import type { ISODate, Task } from '../api/types';
import { diffDays } from './dates';

export interface BarInput {
  planned: number;
  allocated: number;
  logged: number;
}

/**
 * Percentuali (0-100) di ogni segmento sulla larghezza della traccia.
 * La traccia è scalata su max(pianificate, assegnate, consuntivate): così le barre 2 e 3 possono superare
 * il 100% del monte ore e l'eccedenza resta visibile oltre il marcatore delle ore pianificate.
 */
export interface BarScale {
  /** Valore (ore) corrispondente al 100% della traccia. */
  scaleMax: number;
  /** Posizione del marcatore delle ore pianificate (= larghezza della barra 1). */
  plannedPct: number;
  /** Barra 2: quota assegnata entro il pianificato, residuo non assegnato, quota assegnata oltre il pianificato. */
  allocatedPct: number;
  unallocatedPct: number;
  overAllocatedPct: number;
  /** Barra 3: quota consuntivata entro il pianificato ed eccedenza oltre il pianificato. */
  loggedPct: number;
  excessPct: number;
}

const clamp = (value: number) => Math.max(0, Number.isFinite(value) ? value : 0);

export function computeBarScale(input: BarInput): BarScale {
  const planned = clamp(input.planned);
  const allocated = clamp(input.allocated);
  const logged = clamp(input.logged);
  const scaleMax = Math.max(planned, allocated, logged);
  if (scaleMax <= 0) {
    return { scaleMax: 0, plannedPct: 0, allocatedPct: 0, unallocatedPct: 0, overAllocatedPct: 0, loggedPct: 0, excessPct: 0 };
  }
  const pct = (value: number) => (value / scaleMax) * 100;
  return {
    scaleMax,
    plannedPct: pct(planned),
    allocatedPct: pct(Math.min(allocated, planned)),
    unallocatedPct: pct(Math.max(0, planned - allocated)),
    overAllocatedPct: pct(Math.max(0, allocated - planned)),
    loggedPct: pct(Math.min(logged, planned)),
    excessPct: pct(Math.max(0, logged - planned)),
  };
}

/** Percentuale di una quota rispetto al monte ore pianificato (può superare 100). */
export function shareOfPlanned(value: number, planned: number): number {
  return planned > 0 ? Math.round((value / planned) * 100) : 0;
}

export type DeadlineStatus = 'closed' | 'no_deadline' | 'on_track' | 'at_risk' | 'late';

/** Giorni prima della scadenza entro cui ore ancora non assegnate rendono il task "a rischio". */
export const AT_RISK_WINDOW_DAYS = 14;

export type DeadlineInput = Pick<Task, 'status' | 'due_date' | 'remaining_hours' | 'unallocated_hours'>;

/**
 * Stato del task rispetto alla scadenza prevista (regola volutamente semplice):
 * 1. completed / cancelled → "closed" (nessuna valutazione);
 * 2. senza due_date → "no_deadline" (pianificazione flessibile);
 * 3. nessuna ora residua → "on_track";
 * 4. oggi oltre la scadenza con ore residue → "late";
 * 5. ultimo slot assegnato che termina dopo la scadenza → "at_risk";
 * 6. ore ancora non assegnate a meno di AT_RISK_WINDOW_DAYS giorni dalla scadenza → "at_risk";
 * 7. altrimenti → "on_track".
 */
export function deadlineStatus(task: DeadlineInput, today: ISODate, lastSlotEnd?: ISODate | null): DeadlineStatus {
  if (task.status === 'completed' || task.status === 'cancelled') return 'closed';
  if (!task.due_date) return 'no_deadline';
  if (task.remaining_hours <= 0) return 'on_track';
  if (today > task.due_date) return 'late';
  if (lastSlotEnd && lastSlotEnd > task.due_date) return 'at_risk';
  if (task.unallocated_hours > 0 && diffDays(today, task.due_date) <= AT_RISK_WINDOW_DAYS) return 'at_risk';
  return 'on_track';
}

export interface TaskWindow {
  start: ISODate | null;
  due: ISODate | null;
  /** Fine dell'ultimo slot assegnato (fine prevista dalla pianificazione). */
  plannedEnd: ISODate | null;
}

/** Finestra temporale del task: dalla data di inizio (o primo slot) alla scadenza, con la fine pianificata dagli slot. */
export function taskWindow(
  task: Pick<Task, 'start_date' | 'due_date'>,
  slots: readonly { start_date: ISODate; end_date: ISODate }[],
): TaskWindow {
  const firstStart = slots.reduce<ISODate | null>((min, s) => (min === null || s.start_date < min ? s.start_date : min), null);
  const lastEnd = slots.reduce<ISODate | null>((max, s) => (max === null || s.end_date > max ? s.end_date : max), null);
  return { start: task.start_date ?? firstStart, due: task.due_date, plannedEnd: lastEnd };
}
