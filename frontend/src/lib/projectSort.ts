import type { Project } from '../api/types';

export const PROJECT_SORT_KEYS = ['code', 'name', 'client', 'manager', 'manual'] as const;
export type ProjectSortKey = (typeof PROJECT_SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';

export interface ProjectSort {
  key: ProjectSortKey;
  dir: SortDirection;
}

export const DEFAULT_PROJECT_SORT: ProjectSort = { key: 'code', dir: 'asc' };

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Confronto "naturale" alfanumerico: P-2 < P-10, senza distinguere maiuscole/minuscole. */
export function naturalCompare(a: string, b: string): number {
  return collator.compare(a.trim(), b.trim());
}

const clean = (value: string | null | undefined): string => value?.trim() ?? '';

/** Confronto che mette i valori vuoti sempre in fondo, qualunque sia il verso dell'ordinamento. */
function compareText(a: string, b: string, dir: SortDirection): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const result = naturalCompare(a, b);
  return dir === 'asc' ? result : -result;
}

export interface ProjectSortContext {
  clientName: (clientId: number | null) => string;
  managerLabel: (userId: number | null) => string;
}

/** Ordinamento di default dei selettori: per codice (naturale, codici vuoti in fondo) poi per nome. */
export function compareProjects(a: Pick<Project, 'code' | 'name' | 'id'>, b: Pick<Project, 'code' | 'name' | 'id'>): number {
  return compareText(clean(a.code), clean(b.code), 'asc') || naturalCompare(a.name, b.name) || a.id - b.id;
}

/**
 * Ordina i progetti della lista. `code` = codice progetto (naturale, vuoti in fondo), `manual` = ordine manuale
 * salvato (`sort_order`, poi creazione). A parità si ordina per codice, nome e id.
 */
export function sortProjects(projects: readonly Project[], sort: ProjectSort, context: ProjectSortContext): Project[] {
  const text = (project: Project): string => {
    switch (sort.key) {
      case 'code':
        return clean(project.code);
      case 'name':
        return clean(project.name);
      case 'client':
        return clean(context.clientName(project.client_id));
      case 'manager':
        return clean(context.managerLabel(project.project_manager_id));
      default:
        return '';
    }
  };
  return [...projects].sort((a, b) => {
    if (sort.key === 'manual') {
      const result = a.sort_order - b.sort_order || a.id - b.id;
      return sort.dir === 'asc' ? result : -result;
    }
    return compareText(text(a), text(b), sort.dir) || compareProjects(a, b);
  });
}

/** Chiave di confronto del codice progetto (stessa regola del backend: senza spazi e maiuscole/minuscole). */
export const projectCodeKey = (code: string | null | undefined): string => clean(code).toLowerCase();

/** Chiavi dei codici usati da più di un progetto (dati preesistenti: il backend non permette di crearne di nuovi). */
export function duplicateProjectCodes(projects: readonly Pick<Project, 'code'>[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const project of projects) {
    const key = projectCodeKey(project.code);
    if (!key) continue;
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  return duplicates;
}

const storageKey = (userId: number | null | undefined) => `pjplan.projects.sort.${userId ?? 'anon'}`;

function isSort(value: unknown): value is ProjectSort {
  if (typeof value !== 'object' || value === null) return false;
  const { key, dir } = value as Partial<ProjectSort>;
  return PROJECT_SORT_KEYS.includes(key as ProjectSortKey) && (dir === 'asc' || dir === 'desc');
}

/** Ordinamento salvato nel browser per utente; valori mancanti o non validi ripristinano il default (codice, A→Z). */
export function loadProjectSort(userId: number | null | undefined, storage: Pick<Storage, 'getItem'> = localStorage): ProjectSort {
  try {
    const raw = storage.getItem(storageKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isSort(parsed) ? { key: parsed.key, dir: parsed.dir } : DEFAULT_PROJECT_SORT;
  } catch {
    return DEFAULT_PROJECT_SORT;
  }
}

export function saveProjectSort(
  userId: number | null | undefined,
  sort: ProjectSort,
  storage: Pick<Storage, 'setItem'> = localStorage,
): void {
  try {
    storage.setItem(storageKey(userId), JSON.stringify(sort));
  } catch {
    // archiviazione non disponibile: l'ordinamento vale solo per la sessione
  }
}
