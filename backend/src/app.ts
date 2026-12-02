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
import { createClientsRouter } from './routes/clients';
import { healthRouter } from './routes/health';
import { createHolidaysRouter } from './routes/holidays';
import { createLeaveRequestsRouter } from './routes/leaveRequests';
import { createPermissionsRouter } from './routes/permissions';
import { createPlantsRouter } from './routes/plants';
import { createProjectsRouter } from './routes/projects';
import { createResourcesRouter } from './routes/resources';
import { createResourceTypesRouter } from './routes/resourceTypes';
import { createSlotsRouter } from './routes/slots';
import { createProjectTasksRouter, createTasksRouter } from './routes/tasks';
import { createTemplatesRouter } from './routes/templates';
import { createTimeLogsRouter } from './routes/timeLogs';
import { createUsersRouter } from './routes/users';
import { createUtilsRouter } from './routes/utils';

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
  api.use('/clients', createClientsRouter(deps));
  api.use('/plants', createPlantsRouter(deps));
  api.use('/resources', createResourcesRouter(deps));
  api.use('/leave-requests', createLeaveRequestsRouter(deps));
  api.use('/holidays', createHolidaysRouter(deps));
  api.use('/templates', createTemplatesRouter(deps));
  api.use('/projects/:projectId/tasks', createProjectTasksRouter(deps));
  api.use('/projects', createProjectsRouter(deps));
  api.use('/tasks/:taskId/slots', createSlotsRouter(deps));
  api.use('/tasks/:taskId/time-logs', createTimeLogsRouter(deps));
  api.use('/tasks', createTasksRouter(deps));
  api.use('/utils', createUtilsRouter(deps));
  app.use('/api/v1', api);

  app.use((_req, res) => {
    sendError(res, 404, 'Resource not found', 'NOT_FOUND');
  });

  app.use(errorHandler);

  return app;
}
