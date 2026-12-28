import { useEffect } from 'react';
import { create } from 'zustand';
import { systemApi } from '../api/endpoints';
import type { SystemVersion, UpdateInfo } from '../api/types';
import { SECTION } from '../lib/permissions';
import { readDismissedVersion, shouldShowBanner, writeDismissedVersion } from '../lib/updates';
import { useAuthStore } from './auth';

interface SystemState {
  version: SystemVersion | null;
  update: UpdateInfo | null;
  dismissed: string | null;
  loadVersion: () => Promise<void>;
  refreshUpdate: () => Promise<void>;
  dismiss: (userId: number, version: string) => void;
}

export const useSystemStore = create<SystemState>((set, get) => ({
  version: null,
  update: null,
  dismissed: null,
  loadVersion: async () => {
    if (get().version) return;
    try {
      set({ version: await systemApi.version() });
    } catch {
      // la versione e' accessoria: nessun errore mostrato
    }
  },
  refreshUpdate: async () => {
    try {
      set({ update: await systemApi.update() });
    } catch {
      // controllo accessorio: errori ignorati
    }
  },
  dismiss: (userId, version) => {
    writeDismissedVersion(localStorage, userId, version);
    set({ dismissed: version });
  },
}));

useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) useSystemStore.setState({ version: null, update: null, dismissed: null });
});

/** Versione corrente dell'app (null finche' non nota), caricata una volta per utente. */
export function useAppVersion(): SystemVersion | null {
  const userId = useAuthStore((state) => state.user?.id);
  const version = useSystemStore((state) => state.version);
  const loadVersion = useSystemStore((state) => state.loadVersion);
  useEffect(() => {
    if (userId !== undefined) void loadVersion();
  }, [userId, loadVersion]);
  return version;
}

export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60_000;

/**
 * Avviso di nuova versione per chi puo' leggere le impostazioni: controllo all'accesso e ogni 6 ore.
 * Chi non ha il permesso non genera alcuna chiamata a /system/update.
 */
export function useUpdateNotice(): { info: UpdateInfo | null; visible: boolean; dismiss: () => void } {
  const userId = useAuthStore((state) => state.user?.id);
  const allowed = useAuthStore((state) => state.permissions[SECTION.settings]?.can_read === true);
  const info = useSystemStore((state) => state.update);
  const dismissed = useSystemStore((state) => state.dismissed);
  const refreshUpdate = useSystemStore((state) => state.refreshUpdate);

  useEffect(() => {
    if (!allowed || userId === undefined) return undefined;
    useSystemStore.setState({ dismissed: readDismissedVersion(localStorage, userId) });
    void refreshUpdate();
    const timer = setInterval(() => void refreshUpdate(), UPDATE_CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [allowed, userId, refreshUpdate]);

  return {
    info: allowed ? info : null,
    visible: allowed && shouldShowBanner(info, dismissed),
    dismiss: () => {
      if (userId !== undefined && info?.latest) useSystemStore.getState().dismiss(userId, info.latest.version);
    },
  };
}
