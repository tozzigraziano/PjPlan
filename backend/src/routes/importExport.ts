import { Router, type Request, type Response } from 'express';
import type { AppDeps } from '../deps';
import { badRequest, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { createAuthMiddleware } from '../middleware/auth';
import { EXPORT_FORMAT, EXPORT_VERSION, buildExport, importData, importSchema } from '../services/dataTransfer';

const IMPORT_TRANSACTION_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * GET /export: dump JSON (formato versionato, vedi services/dataTransfer.ts) senza password hash, token né segreti.
 * POST /import: crea nuove righe con rimappatura degli id, in un'unica transazione (tutto o niente).
 */
export function createImportExportRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.get('/export', authenticate, requirePermission(SECTION.importExport, 'export'), async (_req: Request, res: Response) => {
    sendOk(res, await buildExport(prisma));
  });

  router.post('/import', authenticate, requirePermission(SECTION.importExport, 'create'), async (req: Request, res: Response) => {
    const body: unknown = req.body;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw badRequest('The body must be a JSON object produced by GET /export', 'VALIDATION_ERROR');
    }
    const { format, version } = body as { format?: unknown; version?: unknown };
    if (format !== EXPORT_FORMAT) throw unprocessable(`Unsupported format: expected "${EXPORT_FORMAT}"`, 'INVALID_FORMAT');
    if (version !== EXPORT_VERSION) {
      throw unprocessable(`Unsupported format version: this server imports version ${EXPORT_VERSION}`, 'UNSUPPORTED_FORMAT_VERSION');
    }
    const data = importSchema.parse(body);
    const summary = await prisma.$transaction((tx) => importData(tx, data, req.user!.id), {
      timeout: IMPORT_TRANSACTION_TIMEOUT_MS,
      maxWait: 30_000,
    });
    sendOk(res, { imported: summary }, 201);
  });

  return router;
}
