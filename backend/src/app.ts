import cookieParser from 'cookie-parser';
import express, { type Express, Router } from 'express';
import morgan from 'morgan';
import { loadEnv } from './config/env';
import type { AppDeps } from './deps';
import { httpLogStream } from './lib/logger';
import { prisma as defaultPrisma } from './lib/prisma';
import { sendError } from './lib/response';
import { errorHandler } from './middleware/errorHandler';
import { createAuthRouter } from './routes/auth';
import { healthRouter } from './routes/health';
import { createPermissionsRouter } from './routes/permissions';
import { createResourceTypesRouter } from './routes/resourceTypes';
import { createUsersRouter } from './routes/users';

export function createApp(overrides: Partial<AppDeps> = {}): Express {
  const deps: AppDeps = {
    env: overrides.env ?? loadEnv(),
    prisma: overrides.prisma ?? defaultPrisma,
  };

  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(cookieParser());
  app.use(morgan('combined', { stream: httpLogStream }));

  const api = Router();
  api.use('/health', healthRouter);
  api.use('/auth', createAuthRouter(deps));
  api.use('/users', createUsersRouter(deps));
  api.use('/permissions', createPermissionsRouter(deps));
  api.use('/resource-types', createResourceTypesRouter(deps));
  app.use('/api/v1', api);

  app.use((_req, res) => {
    sendError(res, 404, 'Resource not found', 'NOT_FOUND');
  });

  app.use(errorHandler);

  return app;
}
