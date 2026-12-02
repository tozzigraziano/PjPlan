// Server WebSocket (libreria `ws`) per le notifiche in tempo reale, agganciato allo stesso server HTTP dell'API.
//
// Endpoint: ws(s)://<host>/api/v1/ws
// Autenticazione con l'access token JWT, in due modi alternativi:
//  1. query string: /api/v1/ws?token=<access_token> — il token è verificato durante l'upgrade; se non valido la
//     connessione è rifiutata con HTTP 401 (il token in URL può finire nei log di proxy: preferire il punto 2
//     dietro reverse proxy che registrano gli URL);
//  2. primo messaggio: senza `token` in query il client deve inviare entro WS_AUTH_TIMEOUT_MS il messaggio
//     {"type":"auth","token":"<access_token>"}; altrimenti (o con token non valido) il server chiude con codice 4401.
// Messaggi server → client (JSON):
//   {"type":"ready","data":{"user_id":<id>}}              autenticazione riuscita
//   {"type":"notification","data":<notifica serializzata>} nuova notifica per l'utente
// Il token è verificato solo alla connessione: alla scadenza dell'access token la connessione resta aperta
// e il client si riconnette con un token nuovo quando necessario.
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import type { AppDeps } from '../deps';
import { serializeNotification } from '../lib/serializers';
import { verifyAccessToken } from '../lib/tokens';

export const WS_PATH = '/api/v1/ws';
export const WS_AUTH_TIMEOUT_MS = 5000;
const HEARTBEAT_MS = 30_000;
export const WS_CLOSE_UNAUTHORIZED = 4401;

type WsDeps = Pick<AppDeps, 'env' | 'prisma' | 'notifier'>;

/** Restituisce l'id dell'utente attivo titolare del token, oppure null. */
async function authenticate(deps: WsDeps, token: string): Promise<number | null> {
  const payload = verifyAccessToken(deps.env, token);
  if (!payload) return null;
  const user = await deps.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, isActive: true } });
  return user?.isActive ? user.id : null;
}

function rejectUpgrade(socket: Duplex): void {
  socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  socket.destroy();
}

export function attachWebSocketServer(server: Server, deps: WsDeps): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  const alive = new WeakSet<WebSocket>();

  const startSession = (ws: WebSocket, userId: number) => {
    const unsubscribe = deps.notifier.subscribe(userId, (notification) => {
      ws.send(JSON.stringify({ type: 'notification', data: serializeNotification(notification) }));
    });
    ws.once('close', unsubscribe);
    ws.send(JSON.stringify({ type: 'ready', data: { user_id: userId } }));
  };

  const handleConnection = (ws: WebSocket, userId: number | null) => {
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    ws.on('error', () => ws.terminate());
    if (userId !== null) {
      startSession(ws, userId);
      return;
    }

    const timer = setTimeout(() => ws.close(WS_CLOSE_UNAUTHORIZED, 'Authentication timeout'), WS_AUTH_TIMEOUT_MS);
    ws.once('close', () => clearTimeout(timer));
    ws.once('message', (raw) => {
      clearTimeout(timer);
      let token: unknown;
      try {
        const message = JSON.parse(raw.toString()) as { type?: unknown; token?: unknown };
        token = message.type === 'auth' ? message.token : undefined;
      } catch {
        token = undefined;
      }
      if (typeof token !== 'string') {
        ws.close(WS_CLOSE_UNAUTHORIZED, 'Invalid token');
        return;
      }
      authenticate(deps, token)
        .then((id) => (id === null ? ws.close(WS_CLOSE_UNAUTHORIZED, 'Invalid token') : startSession(ws, id)))
        .catch(() => ws.close(1011, 'Internal error'));
    });
  };

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== WS_PATH) {
      socket.destroy();
      return;
    }
    const token = url.searchParams.get('token');
    const upgrade = async () => {
      let userId: number | null = null;
      if (token !== null) {
        userId = await authenticate(deps, token);
        if (userId === null) {
          rejectUpgrade(socket);
          return;
        }
      }
      wss.handleUpgrade(req, socket, head, (ws) => handleConnection(ws, userId));
    };
    upgrade().catch(() => socket.destroy());
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  server.once('close', () => {
    clearInterval(heartbeat);
    for (const ws of wss.clients) ws.terminate();
    wss.close();
  });

  return wss;
}
