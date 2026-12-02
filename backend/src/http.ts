import { createServer, type Server } from 'node:http';
import type { Express } from 'express';
import type { AppDeps } from './deps';
import { attachWebSocketServer } from './services/websocket';

/** Server HTTP dell'app con il WebSocket delle notifiche (/api/v1/ws) sullo stesso listener. */
export function createHttpServer(app: Express): Server {
  const server = createServer(app);
  attachWebSocketServer(server, app.locals.deps as AppDeps);
  return server;
}
