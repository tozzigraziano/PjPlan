import type { NotificationItem } from '../api/types';

export type SocketStatus = 'connecting' | 'open' | 'closed';

/** Sottoinsieme dell'API WebSocket usato dal client (permette un WebSocket finto nei test). */
export interface SocketLike {
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  close: (code?: number, reason?: string) => void;
}

export interface NotificationSocketOptions {
  /** URL del server WebSocket per il token indicato (es. /api/v1/ws?token=...). */
  buildUrl: (token: string) => string;
  /** Token di accesso: con `refresh` = true va ottenuto un token nuovo (il precedente è scaduto o rifiutato). */
  getToken: (refresh: boolean) => Promise<string | null>;
  onNotification: (notification: NotificationItem) => void;
  onStatus?: (status: SocketStatus) => void;
  /** Chiamata a ogni connessione autenticata (messaggio `ready`): utile per riallineare le notifiche perse. */
  onReady?: () => void;
  createSocket?: (url: string) => SocketLike;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

export interface NotificationSocket {
  start: () => void;
  stop: () => void;
}

/** Attesa prima del tentativo successivo: raddoppia a ogni fallimento consecutivo fino a un massimo. */
export function backoffDelay(failures: number, baseMs = 1000, maxMs = 30_000): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, failures - 1));
}

/**
 * Client WebSocket delle notifiche (server: backend/src/services/websocket.ts): autenticazione con ?token=,
 * riconnessione automatica con backoff esponenziale. Se la connessione cade prima di essere autenticata il
 * token viene rinnovato (refresh) per il tentativo successivo; `stop()` chiude e non riconnette più (logout).
 */
export function createNotificationSocket(options: NotificationSocketOptions): NotificationSocket {
  const create = options.createSocket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike);
  const setTimer = options.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let socket: SocketLike | null = null;
  let timer: unknown = null;
  let stopped = true;
  let failures = 0;
  let refreshToken = false;
  let generation = 0;

  const status = (value: SocketStatus) => options.onStatus?.(value);

  const scheduleReconnect = () => {
    if (stopped) return;
    failures += 1;
    status('closed');
    timer = setTimer(() => void connect(), backoffDelay(failures, options.baseDelayMs, options.maxDelayMs));
  };

  const connect = async () => {
    timer = null;
    if (stopped) return;
    const current = ++generation;
    status('connecting');
    let token: string | null;
    try {
      token = await options.getToken(refreshToken);
    } catch {
      token = null;
    }
    if (stopped || current !== generation) return;
    if (!token) {
      // Nessun token valido (sessione scaduta): si riprova più tardi con un refresh
      refreshToken = true;
      scheduleReconnect();
      return;
    }
    let authenticated = false;
    const ws = create(options.buildUrl(token));
    socket = ws;
    ws.onmessage = (event) => {
      let message: { type?: string; data?: unknown };
      try {
        message = JSON.parse(String(event.data)) as { type?: string; data?: unknown };
      } catch {
        return;
      }
      if (message.type === 'ready') {
        authenticated = true;
        failures = 0;
        refreshToken = false;
        status('open');
        options.onReady?.();
      } else if (message.type === 'notification' && message.data) {
        options.onNotification(message.data as NotificationItem);
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (!authenticated) refreshToken = true;
      scheduleReconnect();
    };
    ws.onerror = () => undefined; // l'evento close che segue gestisce la riconnessione
  };

  return {
    start: () => {
      if (!stopped) return;
      stopped = false;
      failures = 0;
      refreshToken = false;
      void connect();
    },
    stop: () => {
      stopped = true;
      generation += 1;
      if (timer !== null) clearTimer(timer);
      timer = null;
      const ws = socket;
      socket = null;
      if (ws) {
        ws.onclose = null;
        ws.onmessage = null;
        ws.close(1000, 'logout');
      }
      status('closed');
    },
  };
}
