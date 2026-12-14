import { useCallback, useEffect } from 'react';
import { create } from 'zustand';
import { onApiMutation } from '../api/http';
import type { Task } from '../api/types';
import { applyBoardEffect, boardEffect, type BoardEffect } from '../lib/boardInvalidation';
import { SECTION } from '../lib/permissions';
import { loadBoard, type Board } from '../pages/planning/usePlanningData';
import { useAuthStore } from './auth';

/**
 * Dati condivisi dalle viste avanzate (dashboard, Gantt, Kanban, carico risorse, revisione, annotazioni, mappa,
 * calendario): progetti, task e slot sono caricati una volta (con concorrenza limitata, come il planner) e riusati
 * passando da una vista all'altra. Tornando su una vista i dati in cache compaiono subito e, se più vecchi di
 * STALE_MS o invalidati da una scrittura, vengono riallineati in background.
 *
 * Ogni scrittura riuscita (POST/PUT/DELETE, vedi `onApiMutation`) passa da `applyEffect`: l'eliminazione di un
 * progetto o di un task li toglie subito dalla cache; creazione, copia e modifiche di progetti, task, slot e
 * consuntivi invalidano la cache. Un caricamento in corso quando arriva una scrittura viene ripetuto.
 */
export const STALE_MS = 30_000;
const MAX_ATTEMPTS = 3;

interface BoardState {
  data: Board | undefined;
  loadedAt: number;
  loading: boolean;
  error: unknown;
  load: (force?: boolean) => Promise<void>;
  patchTask: (task: Task) => void;
  /** Applica l'effetto di una scrittura (rimozione immediata e/o invalidazione). */
  applyEffect: (effect: BoardEffect) => void;
  invalidate: () => void;
  reset: () => void;
}

let pending: Promise<void> | null = null;
/** Cresce a ogni invalidazione: un caricamento iniziato prima potrebbe non riflettere l'ultima scrittura. */
let epoch = 0;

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
      pending = (async () => {
        let board: Board | undefined;
        let startEpoch = epoch;
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
          startEpoch = epoch;
          board = await loadBoard({ resources: can(SECTION.resources), slots: can(SECTION.allocationSlots) });
          if (epoch === startEpoch) break;
        }
        set({ data: board, loadedAt: epoch === startEpoch ? Date.now() : 0, loading: false });
      })()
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
  applyEffect: (effect) => {
    if (effect.kind === 'none') return;
    epoch += 1;
    set((state) => ({ data: state.data ? applyBoardEffect(state.data, effect) : state.data, loadedAt: 0 }));
  },
  invalidate: () => get().applyEffect({ kind: 'stale' }),
  reset: () => {
    pending = null;
    epoch += 1;
    set({ data: undefined, loadedAt: 0, loading: false, error: null });
  },
}));

// Al cambio di utente (login/logout) la cache non è più valida
useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) useBoardStore.getState().reset();
});

// Ogni scrittura riuscita aggiorna/invalida la cache: le viste non mostrano mai progetti o task eliminati
onApiMutation((method, url) => useBoardStore.getState().applyEffect(boardEffect(method, url)));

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
