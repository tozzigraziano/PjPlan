import { create } from 'zustand';
import { authApi } from '../api/endpoints';
import { api, onAuthFailure, setAccessToken } from '../api/http';
import type { PermissionAction, User } from '../api/types';
import { hasPermission, toPermissionMap, type PermissionMap } from '../lib/permissions';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';
/** Motivo dell'ultima uscita forzata, mostrato nella pagina di login. */
export type LogoutReason = 'session_expired' | null;

interface AuthState {
  status: AuthStatus;
  user: User | null;
  permissions: PermissionMap;
  logoutReason: LogoutReason;
  /** Ripristina la sessione dal cookie di refresh (avvio dell'app / reload). */
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  forceLogout: () => void;
  reloadPermissions: () => Promise<void>;
  reloadUser: () => Promise<void>;
  can: (key: string, action?: PermissionAction) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => {
  const loadSession = async () => {
    const [user, rows] = await Promise.all([authApi.me(), authApi.myPermissions()]);
    set({ user, permissions: toPermissionMap(rows), status: 'authenticated', logoutReason: null });
  };

  const clear = (logoutReason: LogoutReason) => {
    setAccessToken(null);
    set({ status: 'anonymous', user: null, permissions: {}, logoutReason });
  };

  return {
    status: 'loading',
    user: null,
    permissions: {},
    logoutReason: null,

    bootstrap: async () => {
      try {
        await api.refresh();
        await loadSession();
      } catch {
        clear(null);
      }
    },

    login: async (email, password) => {
      const { access_token } = await authApi.login(email, password);
      setAccessToken(access_token);
      await loadSession();
    },

    logout: async () => {
      try {
        await authApi.logout();
      } finally {
        clear(null);
      }
    },

    forceLogout: () => {
      if (get().status === 'anonymous') return;
      clear('session_expired');
    },

    reloadPermissions: async () => {
      if (get().status !== 'authenticated') return;
      const rows = await authApi.myPermissions();
      set({ permissions: toPermissionMap(rows) });
    },

    reloadUser: async () => {
      if (get().status !== 'authenticated') return;
      await loadSession();
    },

    can: (key, action = 'read') => hasPermission(get().permissions, key, action),
  };
});

onAuthFailure(() => useAuthStore.getState().forceLogout());

/** Hook di comodo: verifica un permesso con re-render quando cambiano i permessi. */
export function useCan(key: string, action: PermissionAction = 'read'): boolean {
  return useAuthStore((state) => hasPermission(state.permissions, key, action));
}
