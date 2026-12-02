import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { sendError } from '../lib/response';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.set(err.headers);
    sendError(res, err.status, err.message, err.code);
    return;
  }

  if (err instanceof ZodError) {
    const message = err.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; ');
    sendError(res, 400, message, 'VALIDATION_ERROR');
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      sendError(res, 409, 'A record with the same unique value already exists', 'CONFLICT');
      return;
    }
    if (err.code === 'P2003') {
      sendError(res, 409, 'The operation conflicts with a related record', 'CONFLICT');
      return;
    }
    if (err.code === 'P2025') {
      sendError(res, 404, 'Resource not found', 'NOT_FOUND');
      return;
    }
  }

  // Errori di body-parser (JSON malformato, payload troppo grande, ...)
  const parserError = err as { type?: string; status?: number };
  if (parserError.type === 'entity.too.large') {
    sendError(res, 413, 'Request body too large', 'PAYLOAD_TOO_LARGE');
    return;
  }
  if (typeof parserError.type === 'string' && parserError.status === 400) {
    sendError(res, 400, 'Malformed request body', 'BAD_REQUEST');
    return;
  }

  logger.error('Unhandled error', { error: err });
  sendError(res, 500, 'Internal server error', 'INTERNAL_ERROR');
};
