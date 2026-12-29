import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { SCREENSHOT_EXTENSIONS, TEMP_SUFFIX, resolveScreenshot } from '../lib/bugReportFiles';
import { AppError, badRequest, notFound, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { idParamSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { assertStorageDirUsable, removeStoredFiles } from '../services/attachmentStorage';
import {
  bugReportInclude,
  finalizeScreenshot,
  getScreenshotDir,
  notifyAdmins,
  serializeBugReport,
  type StoredScreenshot,
} from '../services/bugReports';

const MB = 1024 * 1024;
/** Dimensione massima del contesto tecnico (JSON serializzato). */
const MAX_CONTEXT_CHARS = 16_000;
const NULLABLE_FIELDS = new Set(['page_url', 'page_title']);
const ALLOWED_DECLARED_MIMES = new Set(Object.keys(SCREENSHOT_EXTENSIONS));

const contextSchema = z
  .record(z.string(), z.unknown())
  .refine((value) => JSON.stringify(value).length <= MAX_CONTEXT_CHARS, `The context exceeds ${MAX_CONTEXT_CHARS} characters`);

const createSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(10_000),
  page_url: z.string().trim().max(2000).nullable().optional(),
  page_title: z.string().trim().max(300).nullable().optional(),
  context: contextSchema.nullable().optional(),
});

const updateSchema = z.strictObject({ status: z.enum(['open', 'closed']) });
const listQuerySchema = z.object({
  status: z.enum(['open', 'closed']).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
  offset: z.coerce.number().int().min(0).default(0),
});

/** Corpo JSON oppure multipart: nel secondo caso i campi sono stringhe e `context` è un JSON serializzato. */
function readBody(req: Request): unknown {
  if (!req.is('multipart/form-data')) return req.body ?? {};
  const raw = (req.body ?? {}) as Record<string, unknown>;
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string') throw badRequest(`${key} must be a text field`, 'VALIDATION_ERROR');
    if (key === 'context') {
      if (value.trim() === '') continue;
      if (value.length > MAX_CONTEXT_CHARS) throw badRequest('The context is too large', 'VALIDATION_ERROR');
      try {
        body[key] = JSON.parse(value) as unknown;
      } catch {
        throw badRequest('context must be valid JSON', 'VALIDATION_ERROR');
      }
    } else {
      body[key] = NULLABLE_FIELDS.has(key) && value.trim() === '' ? null : value;
    }
  }
  return body;
}

/** Interpreta il multipart (un solo file nel campo "file"): il file è salvato con nome temporaneo e verificato dopo. */
function createUploadMiddleware(deps: AppDeps): RequestHandler {
  const { env, prisma } = deps;
  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, done) => {
        getScreenshotDir(prisma, env)
          .then(async (dir) => {
            await assertStorageDirUsable(dir);
            return dir;
          })
          .then((dir) => done(null, dir), (error: unknown) => done(error as Error, ''));
      },
      filename: (_req, _file, done) => done(null, `${randomUUID()}${TEMP_SUFFIX}`),
    }),
    // Il mime dichiarato è solo un primo filtro: il formato reale è verificato dai magic bytes
    fileFilter: (_req, file, done) =>
      ALLOWED_DECLARED_MIMES.has(file.mimetype)
        ? done(null, true)
        : done(unprocessable('The screenshot must be a PNG, JPEG or WebP image', 'INVALID_SCREENSHOT')),
    limits: {
      fileSize: Math.floor(env.BUG_REPORT_SCREENSHOT_MAX_MB * MB),
      files: 1,
      fields: 8,
      fieldSize: 64 * 1024,
    },
    defParamCharset: 'utf8',
  }).single('file');

  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.is('multipart/form-data')) {
      next();
      return;
    }
    upload(req, res, (error: unknown) => {
      if (!error) {
        next();
        return;
      }
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          next(new AppError(413, 'FILE_TOO_LARGE', `The screenshot exceeds the ${env.BUG_REPORT_SCREENSHOT_MAX_MB} MB limit`));
        } else {
          next(badRequest(`Invalid upload: ${error.message}`, 'INVALID_UPLOAD'));
        }
        return;
      }
      next(error);
    });
  };
}

/**
 * Segnalazioni di bug (feedback 52). L'invio (POST) è consentito a ogni utente autenticato; lettura, chiusura/riapertura
 * ed eliminazione richiedono la sezione `bug_reports`. Ogni nuova segnalazione notifica tutti gli admin attivi.
 */
export function createBugReportsRouter(deps: AppDeps): Router {
  const { env, notifier, prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);
  const uploadScreenshot = createUploadMiddleware(deps);

  router.use(authenticate);

  router.post('/', uploadScreenshot, async (req: Request, res: Response) => {
    const tempPath = req.file?.path;
    let stored: StoredScreenshot | null = null;
    try {
      const body = createSchema.parse(readBody(req));
      if (req.file) stored = await finalizeScreenshot(req.file);
      const { report, notifications } = await prisma.$transaction(async (tx) => {
        const created = await tx.bugReport.create({
          data: {
            reporterUserId: req.user!.id,
            title: body.title,
            description: body.description,
            pageUrl: body.page_url ?? null,
            pageTitle: body.page_title ?? null,
            context: (body.context ?? undefined) as Prisma.InputJsonValue | undefined,
            screenshotPath: stored?.path ?? null,
            screenshotMime: stored?.mime ?? null,
            screenshotSize: stored?.size ?? null,
          },
          include: bugReportInclude,
        });
        return { report: created, notifications: await notifyAdmins(tx, notifier, created, req.user!.email) };
      });
      notifier.publish(notifications);
      sendOk(res, serializeBugReport(report, true), 201);
    } catch (error) {
      await removeStoredFiles([stored?.path, tempPath]);
      throw error;
    }
  });

  router.get('/', requirePermission(SECTION.bugReports, 'read'), async (req: Request, res: Response) => {
    const query = listQuerySchema.parse(req.query);
    const reports = await prisma.bugReport.findMany({
      where: { status: query.status },
      include: bugReportInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit,
      skip: query.offset,
    });
    sendOk(res, reports.map((report) => serializeBugReport(report)));
  });

  router.get('/:id', requirePermission(SECTION.bugReports, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const report = await prisma.bugReport.findUnique({ where: { id }, include: bugReportInclude });
    if (!report) throw notFound('Bug report not found');
    sendOk(res, serializeBugReport(report, true));
  });

  // Download autenticato dello screenshot: solo immagini png/jpeg/webp, mai interpretate come pagina
  router.get('/:id/screenshot', requirePermission(SECTION.bugReports, 'read'), async (req: Request, res: Response, next: NextFunction) => {
    const { id } = idParamSchema.parse(req.params);
    const report = await prisma.bugReport.findUnique({ where: { id } });
    if (!report) throw notFound('Bug report not found');
    if (!report.screenshotPath) throw notFound('This bug report has no screenshot', 'NO_SCREENSHOT');
    const file = await resolveScreenshot(report.screenshotPath);
    const mime = report.screenshotMime;
    if (!file || !mime || !Object.hasOwn(SCREENSHOT_EXTENSIONS, mime)) {
      throw notFound('The screenshot is no longer available', 'FILE_UNAVAILABLE');
    }
    res.attachment(`bug-report-${report.id}.${SCREENSHOT_EXTENSIONS[mime as keyof typeof SCREENSHOT_EXTENSIONS]}`);
    res.type(mime);
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    res.sendFile(file, { dotfiles: 'allow', cacheControl: false }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });

  router.put('/:id', requirePermission(SECTION.bugReports, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { status } = updateSchema.parse(req.body);
    const existing = await prisma.bugReport.findUnique({ where: { id } });
    if (!existing) throw notFound('Bug report not found');
    const report = await prisma.bugReport.update({
      where: { id },
      data: { status, closedAt: status === 'closed' ? (existing.status === 'closed' ? existing.closedAt : new Date()) : null },
      include: bugReportInclude,
    });
    sendOk(res, serializeBugReport(report, true));
  });

  router.delete('/:id', requirePermission(SECTION.bugReports, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const existing = await prisma.bugReport.findUnique({ where: { id } });
    if (!existing) throw notFound('Bug report not found');
    await prisma.bugReport.delete({ where: { id } });
    await removeStoredFiles([existing.screenshotPath]);
    sendOk(res, { deleted: true });
  });

  return router;
}
