import { useEffect } from 'react';
import { create } from 'zustand';
import { utilsApi } from '../api/endpoints';
import { countWarnings, DEFAULT_DAYS_AHEAD } from '../lib/alerts';
import { SECTION } from '../lib/permissions';
import { useAuthStore } from './auth';

/** Numero di avvisi correnti (finestra predefinita di 14 giorni) per il badge del menu; null = non ancora noto. */
interface AlertsState {
  count: number | null;
  refresh: () => Promise<void>;
  setCount: (count: number | null) => void;
}

export const useAlertsStore = create<AlertsState>((set) => ({
  count: null,
  refresh: async () => {
    try {
      const warnings = await utilsApi.warnings({ days: DEFAULT_DAYS_AHEAD });
      set({ count: countWarnings(warnings) });
    } catch {
      // il badge è accessorio: in caso di errore resta l'ultimo valore noto
    }
  },
  setCount: (count) => set({ count }),
}));

useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) useAlertsStore.setState({ count: null });
});

const REFRESH_MS = 5 * 60_000;

/** Tiene aggiornato il conteggio (all'ingresso, al ritorno sulla finestra e ogni 5 minuti) se l'utente può leggere gli avvisi. */
export function useAlertsBadge(): number | null {
  const permissions = useAuthStore((state) => state.permissions);
  const refresh = useAlertsStore((state) => state.refresh);
  const count = useAlertsStore((state) => state.count);
  const allowed = permissions[SECTION.tasks]?.can_read === true && permissions[SECTION.allocationSlots]?.can_read === true;

  useEffect(() => {
    if (!allowed) return undefined;
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [allowed, refresh]);

  return allowed ? count : null;
}
