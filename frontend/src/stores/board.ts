import { useCallback, useEffect } from 'react';
import { create } from 'zustand';
import type { Task } from '../api/types';
import { SECTION } from '../lib/permissions';
import { loadBoard, type Board } from '../pages/planning/usePlanningData';
import { useAuthStore } from './auth';

/**
 * Dati condivisi dalle viste avanzate (dashboard, Gantt, Kanban, carico risorse, revisione, annotazioni, mappa,
 * calendario): progetti, task e slot sono caricati una volta (con concorrenza limitata, come il planner) e riusati
 * passando da una vista all'altra. Tornando su una vista i dati in cache compaiono subito e, se più vecchi di
 * STALE_MS, vengono riallineati in background.
 */
export const STALE_MS = 30_000;

interface BoardState {
  data: Board | undefined;
  loadedAt: number;
  loading: boolean;
  error: unknown;
  load: (force?: boolean) => Promise<void>;
  patchTask: (task: Task) => void;
  reset: () => void;
}

let pending: Promise<void> | null = null;

export const useBoardStore = create<BoardState>((set, get) => ({
  data: undefined,
  loadedAt: 0,
  loading: false,
  error: null,
  load: async (force = false) => {
    const { data, loadedAt } = get();
    if (!force && data && Date.now() - loadedAt < STALE_MS) return;
    if (!pending) {
      const permissions = useAuthStore.getState().permissions;
      const can = (key: string) => permissions[key]?.can_read === true;
      set({ loading: true, error: null });
      pending = loadBoard({ resources: can(SECTION.resources), slots: can(SECTION.allocationSlots) })
        .then((board) => set({ data: board, loadedAt: Date.now(), loading: false }))
        .catch((error: unknown) => set({ error, loading: false }))
        .finally(() => {
          pending = null;
        });
    }
    await pending;
  },
  patchTask: (task) =>
    set((state) =>
      state.data ? { data: { ...state.data, tasks: state.data.tasks.map((item) => (item.id === task.id ? task : item)) } } : state,
    ),
  reset: () => {
    pending = null;
    set({ data: undefined, loadedAt: 0, loading: false, error: null });
  },
}));

// Al cambio di utente (login/logout) la cache non è più valida
useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) useBoardStore.getState().reset();
});

/** Dati condivisi con caricamento all'ingresso nella vista; `reload` forza il ricaricamento dal server. */
export function useBoardData() {
  const data = useBoardStore((state) => state.data);
  const loading = useBoardStore((state) => state.loading);
  const error = useBoardStore((state) => state.error);
  const load = useBoardStore((state) => state.load);
  useEffect(() => {
    void load();
  }, [load]);
  const reload = useCallback(() => load(true), [load]);
  return { data, loading, error, reload };
}
