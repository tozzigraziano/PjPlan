import type { TaskCopyTarget } from '../api/endpoints';
import type { Task } from '../api/types';

/** Task messo in memoria dal pulsante «Copia task»: si incolla con «Incolla task» dove si desidera. */
export interface ClipboardTask {
  task_id: number;
  name: string;
  project_id: number;
  project_name: string;
}

export interface PasteDestination {
  projectId: number;
  revisionId: number | null;
  folderId: number | null;
}

export const clipboardFromTask = (task: Task, projectName: string): ClipboardTask => ({
  task_id: task.id,
  name: task.name,
  project_id: task.project_id,
  project_name: projectName,
});

/**
 * Richiesta di copia per l'incolla: nello stesso progetto il nome riceve il suffisso «copia» (come la duplicazione
 * classica), in un altro progetto resta invariato. Revisione e cartella sono sempre quelle in cui ci si trova.
 */
export function pasteRequest(clip: ClipboardTask, destination: PasteDestination, copySuffix: string): { id: number; body: TaskCopyTarget } {
  return {
    id: clip.task_id,
    body: {
      name: destination.projectId === clip.project_id ? `${clip.name} (${copySuffix})` : clip.name,
      project_id: destination.projectId,
      revision_id: destination.revisionId,
      folder_id: destination.folderId,
    },
  };
}

const STORAGE_KEY = 'pjplan.taskClipboard';

export function parseClipboard(raw: string | null): ClipboardTask | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ClipboardTask> | null;
    if (
      value &&
      typeof value.task_id === 'number' &&
      typeof value.project_id === 'number' &&
      typeof value.name === 'string' &&
      typeof value.project_name === 'string'
    ) {
      return { task_id: value.task_id, name: value.name, project_id: value.project_id, project_name: value.project_name };
    }
  } catch {
    // contenuto non valido: come se la memoria fosse vuota
  }
  return null;
}

export function readClipboard(): ClipboardTask | null {
  try {
    return parseClipboard(sessionStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeClipboard(clip: ClipboardTask | null): void {
  try {
    if (clip) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(clip));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage non disponibile: la memoria vale solo finché la pagina resta aperta
  }
}
