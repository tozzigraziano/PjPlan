// Ricerca e filtri della pianificazione (feedback 31 e 32): logica pura, senza accesso a rete o stato.
import type { Client, Project, Task } from '../api/types';
import { isAssignable } from './planner';

/** Minuscolo e senza accenti/segni diacritici ("Città" → "citta"), per confronti tolleranti. */
export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Parole chiave di una ricerca: separate da spazi, normalizzate, senza doppioni. */
export function searchKeywords(query: string): string[] {
  return [...new Set(normalizeText(query).split(/\s+/).filter(Boolean))];
}

/** Ogni parola chiave deve comparire (come sottostringa) da qualche parte nel testo: ricerca AND, ordine libero. */
export function matchesKeywords(haystack: string, keywords: readonly string[]): boolean {
  if (keywords.length === 0) return true;
  const text = normalizeText(haystack);
  return keywords.every((word) => text.includes(word));
}

/** Contesto di un task per la ricerca: progetto, cliente e testi localizzati che non stanno nel task. */
export interface TaskSearchContext {
  project?: Pick<Project, 'name' | 'code' | 'client_code'>;
  clientName?: string | null;
  ownerLabel?: string | null;
  statusLabel?: string;
  locationLabel?: string;
}

/**
 * Testo in cui cercare un task: dati del task (nome, descrizione, annotazione, note, stato, luogo, responsabile) e del
 * suo progetto (nome, codice interno, codice cliente) e cliente (nome).
 */
export function taskSearchText(task: Task, context: TaskSearchContext = {}): string {
  return [
    task.name,
    task.description,
    task.annotation,
    task.notes,
    context.statusLabel,
    context.locationLabel,
    context.ownerLabel,
    context.project?.name,
    context.project?.code,
    context.project?.client_code,
    context.clientName,
  ]
    .filter((part): part is string => typeof part === 'string' && part !== '')
    .join('\n');
}

/**
 * «Non assegnato» (feedback 32) = stessa regola del pannello «Task da assegnare»: task non completato né annullato di un
 * progetto aperto con ore pianificate ancora non coperte da slot (`unallocated_hours > 0`). Un task assegnato solo in
 * parte conta ancora; un progetto chiuso non ha task da assegnare.
 */
export function isUnassigned(task: Task, project: Pick<Project, 'status'> | undefined): boolean {
  return project?.status === 'open' && isAssignable(task);
}

/** Numero di task non assegnati per progetto (solo i progetti con almeno uno compaiono nella mappa). */
export function unassignedCounts(tasks: readonly Task[], projects: readonly Project[]): Map<number, number> {
  const byId = new Map(projects.map((project) => [project.id, project]));
  const counts = new Map<number, number>();
  for (const task of tasks) {
    if (isUnassigned(task, byId.get(task.project_id))) counts.set(task.project_id, (counts.get(task.project_id) ?? 0) + 1);
  }
  return counts;
}

export function clientNameOf(project: Pick<Project, 'client_id'>, clients: readonly Pick<Client, 'id' | 'name'>[]): string | null {
  return project.client_id === null ? null : (clients.find((client) => client.id === project.client_id)?.name ?? null);
}

export interface ProjectOptionLabels {
  clientCode: string;
  closed: string;
  unassigned: (count: number) => string;
}

/**
 * Testo di una voce del filtro progetti: «CODICE · Nome — Cliente · Cod. cliente: X · N da assegnare». Le parti mancanti
 * (codice, cliente, codice cliente) sono omesse; i progetti chiusi sono segnalati al posto del conteggio.
 */
export function projectOptionLabel(
  project: Pick<Project, 'name' | 'code' | 'client_code' | 'status'>,
  clientName: string | null,
  unassigned: number,
  labels: ProjectOptionLabels,
): string {
  const title = project.code ? `${project.code} · ${project.name}` : project.name;
  const parts = [clientName ? `${title} — ${clientName}` : title];
  if (project.client_code) parts.push(`${labels.clientCode}: ${project.client_code}`);
  parts.push(project.status === 'closed' ? labels.closed : labels.unassigned(unassigned));
  return parts.join(' · ');
}
