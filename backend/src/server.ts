import 'dotenv/config';
import { loadEnv } from './config/env';
import { createApp } from './app';
import { createHttpServer } from './http';
import { logger } from './lib/logger';
import { announceVersion } from './services/versionAnnouncement';

const env = loadEnv();
const app = createApp();

createHttpServer(app).listen(env.PORT, () => {
  logger.info(`API server listening on port ${env.PORT} (prefix /api/v1, WebSocket /api/v1/ws)`);
  void announceVersion(app.locals.deps);
});
