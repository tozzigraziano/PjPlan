import express, { type ErrorRequestHandler, type Express, Router } from 'express';
import morgan from 'morgan';
import { httpLogStream, logger } from './lib/logger';
import { sendError } from './lib/response';
import { healthRouter } from './routes/health';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(morgan('combined', { stream: httpLogStream }));

  const api = Router();
  api.use('/health', healthRouter);
  app.use('/api/v1', api);

  app.use((_req, res) => {
    sendError(res, 404, 'Resource not found', 'NOT_FOUND');
  });

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    logger.error('Unhandled error', { error: err });
    sendError(res, 500, 'Internal server error', 'INTERNAL_ERROR');
  };
  app.use(errorHandler);

  return app;
}
