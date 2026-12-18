import { create } from 'zustand';
import { clipboardFromTask, readClipboard, writeClipboard, type ClipboardTask } from '../lib/taskClipboard';
import type { Task } from '../api/types';
import { useAuthStore } from './auth';

interface TaskClipboardState {
  clip: ClipboardTask | null;
  copy: (task: Task, projectName: string) => void;
  clear: () => void;
}

/** Memoria interna del task copiato (sessionStorage: sopravvive al ricaricamento ma non alla chiusura della scheda). */
export const useTaskClipboard = create<TaskClipboardState>((set) => ({
  clip: readClipboard(),
  copy: (task, projectName) => {
    const clip = clipboardFromTask(task, projectName);
    writeClipboard(clip);
    set({ clip });
  },
  clear: () => {
    writeClipboard(null);
    set({ clip: null });
  },
}));

// Al cambio di utente la memoria non deve passare a un altro utente della stessa scheda
useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) useTaskClipboard.getState().clear();
});
