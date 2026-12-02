import 'dotenv/config';
import { createApp } from './app';
import { loadEnv } from './config/env';
import { logger } from './lib/logger';

const env = loadEnv();
const app = createApp();

app.listen(env.PORT, () => {
  logger.info(`API server listening on port ${env.PORT} (prefix /api/v1)`);
});
