import cookieParser from 'cookie-parser';
import express, { type Express, Router } from 'express';
import morgan from 'morgan';
import { loadEnv } from './config/env';
import type { AppDeps } from './deps';
import { defaultFrontendDist, mountFrontend } from './lib/frontend';
import { httpLogStream } from './lib/logger';
import { prisma as defaultPrisma } from './lib/prisma';
import { sendError } from './lib/response';
import { errorHandler } from './middleware/errorHandler';
import { createAuthRouter } from './routes/auth';
import { createAttachmentsConfigRouter, createAttachmentsRouter } from './routes/attachments';
import { createBugReportsRouter } from './routes/bugReports';
import { createCommentsRouter, createTaskCommentsRouter } from './routes/comments';
import { createClientsRouter } from './routes/clients';
import { createExportsRouter, createSlotsExportRouter } from './routes/exports';
import { healthRouter } from './routes/health';
import { createFoldersRouter, createProjectFoldersRouter } from './routes/folders';
import { createHolidaysRouter } from './routes/holidays';
import { createImportExportRouter } from './routes/importExport';
import { createInterventionsRouter } from './routes/interventions';
import { createIssuesRouter, createProjectIssuesRouter } from './routes/issues';
import { createLeaveRequestsRouter } from './routes/leaveRequests';
import { createMeetingsRouter } from './routes/meetings';
import { createNotificationsRouter } from './routes/notifications';
import { createOffersRouter, createProjectOffersRouter } from './routes/offers';
import { createPermissionsRouter } from './routes/permissions';
import { createPlantsRouter } from './routes/plants';
import { createProjectUpdatesRouter } from './routes/projectUpdates';
import { createProjectsRouter } from './routes/projects';
import { createResourcesRouter } from './routes/resources';
import { createResourceTypesRouter } from './routes/resourceTypes';
import { createSettingsRouter } from './routes/settings';
import { createSlotsRouter } from './routes/slots';
import { createSystemRouter } from './routes/system';
import { createProjectTasksRouter, createTasksRouter } from './routes/tasks';
import { createTemplatesRouter } from './routes/templates';
import { createTimeLogsRouter } from './routes/timeLogs';
import { createUsersRouter } from './routes/users';
import { createUtilsRouter } from './routes/utils';
import { Notifier } from './services/notifier';

export function createApp(overrides: Partial<AppDeps> = {}): Express {
  const prisma = overrides.prisma ?? defaultPrisma;
  const deps: AppDeps = {
    env: overrides.env ?? loadEnv(),
    prisma,
    notifier: overrides.notifier ?? new Notifier(prisma),
    fetchFn: overrides.fetchFn,
  };

  const app = express();
  // Usato da createHttpServer per agganciare il WebSocket delle notifiche allo stesso notifier delle rotte
  app.locals.deps = deps;

  app.disable('x-powered-by');
  app.set('trust proxy', deps.env.TRUST_PROXY);
  // Il dump di POST /import può essere molto più grande del limite di default: il parser dedicato va prima di quello globale
  app.use('/api/v1/import', express.json({ limit: `${deps.env.IMPORT_MAX_BODY_MB}mb` }));
  // 100 KB (default) non basterebbero per i campi Markdown da 100.000 caratteri con testo non ASCII
  app.use(express.json({ limit: '1mb' }));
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
  // Export (PDF/Markdown/email) di risorse, progetti e task, export slot e Import/Export JSON
  api.use(createExportsRouter(deps));
  api.use(createImportExportRouter(deps));
  api.use('/slots', createSlotsExportRouter(deps));
  api.use('/resources', createResourcesRouter(deps));
  api.use('/leave-requests', createLeaveRequestsRouter(deps));
  api.use('/holidays', createHolidaysRouter(deps));
  api.use('/templates', createTemplatesRouter(deps));
  api.use('/projects/:projectId/tasks', createProjectTasksRouter(deps));
  api.use('/projects/:projectId/folders', createProjectFoldersRouter(deps));
  api.use('/projects/:projectId/interventions', createInterventionsRouter(deps));
  api.use('/projects/:projectId/issues', createProjectIssuesRouter(deps));
  api.use('/attachments', createAttachmentsConfigRouter(deps));
  api.use('/projects/:projectId/attachments', createAttachmentsRouter(deps));
  api.use('/projects/:projectId/updates', createProjectUpdatesRouter(deps));
  api.use('/projects/:projectId/offers', createProjectOffersRouter(deps));
  api.use('/projects', createProjectsRouter(deps));
  api.use('/issues', createIssuesRouter(deps));
  api.use('/offers', createOffersRouter(deps));
  api.use('/meetings', createMeetingsRouter(deps));
  api.use('/tasks/:taskId/slots', createSlotsRouter(deps));
  api.use('/tasks/:taskId/time-logs', createTimeLogsRouter(deps));
  api.use('/tasks/:taskId/comments', createTaskCommentsRouter(deps));
  api.use('/tasks', createTasksRouter(deps));
  api.use('/folders', createFoldersRouter(deps));
  api.use('/comments', createCommentsRouter(deps));
  api.use('/notifications', createNotificationsRouter(deps));
  api.use('/bug-reports', createBugReportsRouter(deps));
  api.use('/settings', createSettingsRouter(deps));
  api.use('/system', createSystemRouter(deps));
  api.use('/utils', createUtilsRouter(deps));
  app.use('/api/v1', api);

  if (deps.env.SERVE_FRONTEND) {
    mountFrontend(app, deps.env.FRONTEND_DIST ?? defaultFrontendDist());
  }

  app.use((_req, res) => {
    sendError(res, 404, 'Resource not found', 'NOT_FOUND');
  });

  app.use(errorHandler);

  return app;
}
