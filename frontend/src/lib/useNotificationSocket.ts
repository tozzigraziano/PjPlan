import { useEffect } from 'react';
import { api, getAccessToken } from '../api/http';
import { createNotificationSocket } from './notificationSocket';
import { useNotificationStore } from '../stores/notifications';

/** URL del WebSocket delle notifiche, relativo alla pagina (il dev server di Vite lo inoltra con `ws: true`). */
export function notificationSocketUrl(token: string, location: Pick<Location, 'protocol' | 'host'> = window.location): string {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${location.host}/api/v1/ws?token=${encodeURIComponent(token)}`;
}

/**
 * Mantiene aperta la connessione real-time mentre `enabled` è vero (utente autenticato con permesso sulle notifiche).
 * Alla disattivazione (logout) la connessione viene chiusa e non si riconnette; dopo ogni (ri)connessione
 * l'elenco viene riallineato dal server per recuperare le notifiche perse.
 */
export function useNotificationSocket(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return undefined;
    const store = useNotificationStore.getState();
    void store.load();
    let connectedBefore = false;
    const socket = createNotificationSocket({
      buildUrl: notificationSocketUrl,
      getToken: async (refresh) => (refresh ? api.refresh() : getAccessToken()),
      onNotification: (notification) => useNotificationStore.getState().receive(notification),
      onReady: () => {
        if (connectedBefore) void useNotificationStore.getState().load();
        connectedBefore = true;
      },
    });
    socket.start();
    return () => {
      socket.stop();
      useNotificationStore.getState().reset();
    };
  }, [enabled]);
}
