import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import path from 'node:path';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { resolveStoredFile, originalNameOf, storedFileName } from '../lib/attachmentFiles';
import { AppError, badRequest, notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeAttachment } from '../lib/serializers';
import { idSchema, nameSchema, paramIdSchema, textSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import {
  assertStorageDirUsable,
  copyTypedPathIfAllowed,
  getAttachmentSettings,
  removeStoredFiles,
  type StoredFile,
} from '../services/attachmentStorage';
import { assertOfferOfProject, assertTaskOfProject } from '../services/refs';
import { findOpenProject, findProject } from '../services/tasks';

const ALLOWED_URL_SCHEMES = new Set(['http', 'https', 'file']);

/**
 * file_url è un riferimento al documento (URL http/https/file o percorso di rete/locale). Gli altri schemi
 * (javascript:, data:, ...) sono rifiutati; "C:\..." è un percorso. Per i file conservati dal server (caricati con il
 * selettore o copiati in modalità "copy") è il percorso del file nella cartella dedicata, scritto solo dal backend.
 */
export const fileUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((value) => {
    const scheme = /^([a-z][a-z0-9+.-]+):/i.exec(value)?.[1];
    return scheme === undefined || ALLOWED_URL_SCHEMES.has(scheme.toLowerCase());
  }, 'Expected an http(s)/file URL or a file path');

const attachmentFields = {
  title: nameSchema,
  file_name: textSchema(255).optional(),
  file_url: fileUrlSchema.nullable().optional(),
  notes: textSchema(10_000).optional(),
  // Senza task_id/offer_id l'allegato è del progetto; con task_id è un documento di quel task, con offer_id di quella
  // offerta (entrambi devono essere del progetto; non si possono indicare insieme)
  task_id: idSchema.nullable().optional(),
  offer_id: idSchema.nullable().optional(),
};
const refinements = (body: { task_id?: number | null; offer_id?: number | null }, ctx: z.RefinementCtx) => {
  if (body.task_id != null && body.offer_id != null) {
    ctx.addIssue({ code: 'custom', message: 'Provide either task_id or offer_id, not both', path: ['offer_id'] });
  }
};
const createSchema = z.strictObject(attachmentFields).superRefine(refinements);
const updateSchema = z.strictObject({ ...attachmentFields, title: nameSchema.optional() }).superRefine(refinements);

const listQuerySchema = z.object({ task_id: paramIdSchema.optional(), offer_id: paramIdSchema.optional() });
const projectParamsSchema = z.object({ projectId: paramIdSchema });
const childParamsSchema = z.object({ projectId: paramIdSchema, childId: paramIdSchema });

const MB = 1024 * 1024;
const MULTIPART_FIELDS = ['title', 'file_name', 'notes', 'task_id', 'offer_id'] as const;

/**
 * Corpo della richiesta: JSON oppure multipart (campi di testo + file). I campi multipart sono stringhe:
 * quelli presenti ma vuoti diventano null (cancellano il valore), quelli assenti restano undefined (invariati).
 * Con un file caricato il percorso digitato (`file_url`) non è ammesso: il percorso è quello del file conservato.
 */
function readBody(req: Request): Record<string, unknown> {
  if (!req.is('multipart/form-data')) return (req.body ?? {}) as Record<string, unknown>;
  const raw = (req.body ?? {}) as Record<string, unknown>;
  const body: Record<string, unknown> = {};
  for (const field of MULTIPART_FIELDS) {
    const value = raw[field];
    if (value === undefined) continue;
    if (typeof value !== 'string') throw badRequest(`${field} must be a text field`, 'VALIDATION_ERROR');
    const trimmed = value.trim();
    if (field === 'title') body[field] = trimmed;
    else if (field === 'task_id' || field === 'offer_id') body[field] = trimmed === '' || trimmed === 'null' ? null : Number(trimmed);
    else body[field] = trimmed === '' ? null : trimmed;
  }
  if (raw.file_url !== undefined && !(typeof raw.file_url === 'string' && raw.file_url.trim() === '')) {
    throw badRequest('file_url cannot be combined with an uploaded file', 'VALIDATION_ERROR');
  }
  return body;
}

/** Interpreta il corpo multipart (un solo file nel campo "file") salvando il file nella cartella allegati. */
function createUploadMiddleware(deps: AppDeps): RequestHandler {
  const { env, prisma } = deps;
  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, done) => {
        getAttachmentSettings(prisma, env)
          .then(async (settings) => {
            await assertStorageDirUsable(settings.storageDir);
            return settings.storageDir;
          })
          .then((dir) => done(null, dir), (error: unknown) => done(error as Error, ''));
      },
      filename: (_req, file, done) => done(null, storedFileName(file.originalname)),
    }),
    limits: { fileSize: Math.floor(env.ATTACHMENTS_MAX_MB * MB), files: 1, fields: 8, fieldSize: 128 * 1024 },
    // I browser inviano il nome file in UTF-8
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
          next(new AppError(413, 'FILE_TOO_LARGE', `The file exceeds the ${env.ATTACHMENTS_MAX_MB} MB limit`));
        } else {
          next(badRequest(`Invalid upload: ${error.message}`, 'INVALID_UPLOAD'));
        }
        return;
      }
      next(error);
    });
  };
}

/** Nome da mostrare per un file caricato: nome originale senza caratteri di controllo né cartelle. */
const uploadedName = (original: string): string =>
  path.basename(original.replace(/\\/g, '/')).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 255) || 'file';

/** GET /attachments/config — come verrà gestito un allegato (modalità, limite, cartella): per il dialog dell'allegato. */
export function createAttachmentsConfigRouter(deps: AppDeps): Router {
  const { env, prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission, assertPermission } = createAuthMiddleware(deps);

  router.get('/config', authenticate, requirePermission(SECTION.attachments, 'read'), async (req: Request, res: Response) => {
    const settings = await getAttachmentSettings(prisma, env);
    // Il percorso della cartella del server è mostrato solo a chi può leggere le impostazioni
    const canSeeFolder = await assertPermission(req.user!, SECTION.settings, 'read').then(
      () => true,
      () => false,
    );
    sendOk(res, {
      mode: settings.mode,
      // La copia dei percorsi digitati avviene solo in modalità "copy" con almeno una cartella sorgente consentita
      copy_enabled: settings.mode === 'copy' && settings.sourceRoots.length > 0,
      max_mb: env.ATTACHMENTS_MAX_MB,
      storage_dir: canSeeFolder ? settings.storageDir : null,
    });
  });

  return router;
}

/** GET/POST/PUT/DELETE /projects/:projectId/attachments (note e riferimenti a documenti del progetto o dei suoi task). */
export function createAttachmentsRouter(deps: AppDeps): Router {
  const { env, prisma } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);
  const uploadFile = createUploadMiddleware(deps);
  const maxBytes = Math.floor(env.ATTACHMENTS_MAX_MB * MB);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.attachments, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const query = listQuerySchema.parse(req.query);
    await findProject(prisma, projectId);
    const attachments = await prisma.attachment.findMany({
      where: { projectId, taskId: query.task_id, offerId: query.offer_id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    sendOk(res, attachments.map(serializeAttachment));
  });

  router.get('/:childId', requirePermission(SECTION.attachments, 'read'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const attachment = await prisma.attachment.findFirst({ where: { id: childId, projectId } });
    if (!attachment) throw notFound('Attachment not found');
    sendOk(res, serializeAttachment(attachment));
  });

  // Scarico del file conservato: sempre come allegato binario (mai interpretato dal browser)
  router.get('/:childId/content', requirePermission(SECTION.attachments, 'read'), async (req: Request, res: Response, next: NextFunction) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const attachment = await prisma.attachment.findFirst({ where: { id: childId, projectId } });
    if (!attachment) throw notFound('Attachment not found');
    if (!attachment.storedPath) throw notFound('This attachment has no stored file', 'NO_STORED_FILE');
    const file = await resolveStoredFile(attachment.storedPath);
    if (!file) throw notFound('The stored file is no longer available', 'FILE_UNAVAILABLE');
    res.attachment(attachment.fileName ?? originalNameOf(attachment.storedPath));
    res.type('application/octet-stream');
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    res.sendFile(file, { dotfiles: 'allow', cacheControl: false }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });

  router.post('/', requirePermission(SECTION.attachments, 'create'), uploadFile, async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const uploaded = req.file;
    // File scritto da questa richiesta (caricato o copiato): va rimosso se il salvataggio fallisce
    let stored: StoredFile | null = uploaded ? { path: uploaded.path, size: uploaded.size } : null;
    try {
      const body = createSchema.parse(readBody(req));
      const settings = await getAttachmentSettings(prisma, env);
      const attachment = await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, projectId);
        if (body.task_id != null) await assertTaskOfProject(tx, body.task_id, projectId);
        if (body.offer_id != null) await assertOfferOfProject(tx, body.offer_id, projectId);
        const typed = body.file_url ?? null;
        if (!stored && typed) stored = await copyTypedPathIfAllowed(settings, typed, maxBytes);
        return tx.attachment.create({
          data: {
            projectId,
            taskId: body.task_id ?? null,
            offerId: body.offer_id ?? null,
            title: body.title,
            fileName: body.file_name ?? (uploaded ? uploadedName(uploaded.originalname) : stored ? originalNameOf(stored.path) : null),
            fileUrl: stored ? stored.path : typed,
            storedPath: stored?.path ?? null,
            sizeBytes: stored?.size ?? null,
            notes: body.notes ?? null,
            uploadedBy: req.user!.id,
          },
        });
      });
      sendOk(res, serializeAttachment(attachment), 201);
    } catch (error) {
      await removeStoredFiles([stored?.path]);
      throw error;
    }
  });

  // Aggiornamento dei metadati. `file_url` cambiato = nuovo collegamento/percorso (l'eventuale file conservato è
  // eliminato; in modalità "copy" un percorso consentito viene copiato); invariato = nessuna modifica al file.
  // Un nuovo file caricato sostituisce quello conservato. Il percorso del file conservato non è mai modificabile.
  router.put('/:childId', requirePermission(SECTION.attachments, 'update'), uploadFile, async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const uploaded = req.file;
    let created: StoredFile | null = uploaded ? { path: uploaded.path, size: uploaded.size } : null;
    let replaced: string | null = null;
    try {
      const body = updateSchema.parse(readBody(req));
      const settings = await getAttachmentSettings(prisma, env);
      const attachment = await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, projectId);
        if (body.task_id != null) await assertTaskOfProject(tx, body.task_id, projectId);
        if (body.offer_id != null) await assertOfferOfProject(tx, body.offer_id, projectId);
        const existing = await tx.attachment.findFirst({ where: { id: childId, projectId } });
        if (!existing) throw notFound('Attachment not found');

        const data: Prisma.AttachmentUncheckedUpdateInput = {
          // Spostare l'allegato su un task o su un'offerta lo toglie dall'altro riferimento
          taskId: body.task_id !== undefined ? body.task_id : body.offer_id != null ? null : undefined,
          offerId: body.offer_id !== undefined ? body.offer_id : body.task_id != null ? null : undefined,
          title: body.title,
          fileName: body.file_name,
          notes: body.notes,
        };
        if (uploaded && created) {
          data.fileUrl = created.path;
          data.storedPath = created.path;
          data.sizeBytes = created.size;
          data.fileName = body.file_name ?? uploadedName(uploaded.originalname);
          replaced = existing.storedPath;
        } else if (body.file_url !== undefined && body.file_url !== existing.fileUrl) {
          created = body.file_url ? await copyTypedPathIfAllowed(settings, body.file_url, maxBytes) : null;
          data.fileUrl = created ? created.path : body.file_url;
          data.storedPath = created?.path ?? null;
          data.sizeBytes = created?.size ?? null;
          if (created && body.file_name === undefined && existing.fileName === null) data.fileName = originalNameOf(created.path);
          replaced = existing.storedPath;
        }
        return tx.attachment.update({ where: { id: childId }, data });
      });
      await removeStoredFiles([replaced]);
      sendOk(res, serializeAttachment(attachment));
    } catch (error) {
      await removeStoredFiles([created?.path]);
      throw error;
    }
  });

  router.delete('/:childId', requirePermission(SECTION.attachments, 'delete'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const storedPath = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const existing = await tx.attachment.findFirst({ where: { id: childId, projectId } });
      if (!existing) throw notFound('Attachment not found');
      await tx.attachment.delete({ where: { id: existing.id } });
      return existing.storedPath;
    });
    await removeStoredFiles([storedPath]);
    sendOk(res, { deleted: true });
  });

  return router;
}
