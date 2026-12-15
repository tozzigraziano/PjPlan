import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { isFilesystemRoot, isInside } from '../lib/attachmentFiles';
import { badRequest, unprocessable } from '../lib/errors';
import { SUPPORTED_COUNTRIES } from '../lib/holidays';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { countryCodeSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import {
  ATTACHMENTS_DIR_SETTING,
  ATTACHMENTS_MODE_SETTING,
  ATTACHMENTS_ROOTS_SETTING,
  assertStorageDirUsable,
  getAttachmentSettings,
} from '../services/attachmentStorage';
import { DEFAULT_COUNTRY_SETTING, getDefaultCountry } from '../services/calendar';
import { dailyHoursSchema, getTaskDailyHours, TASK_DAILY_HOURS_SETTING } from '../services/taskDailyHours';

interface SettingHandler {
  /** Leggibile da qualunque utente autenticato (valore non sensibile): le altre chiavi richiedono `settings`/read. */
  public: boolean;
  /** Valore effettivo (con i default) e se è quello di default (nessuna riga salvata o riga azzerata). */
  read: (deps: AppDeps) => Promise<{ value: unknown; isDefault: boolean }>;
  /** Valida e salva il corpo `{ value }`; con `null` la riga è rimossa (ritorno al default). */
  write: (deps: AppDeps, body: unknown) => Promise<void>;
}

const bodySchema = <T extends z.ZodType>(value: T) => z.strictObject({ value });

const requireAbsolute = (value: string, code: string): string => {
  if (!path.isAbsolute(value)) throw unprocessable(`"${value}" is not an absolute path`, code);
  return path.resolve(value);
};

const save = async (deps: AppDeps, key: string, value: Prisma.InputJsonValue | null): Promise<void> => {
  if (value === null) await deps.prisma.setting.deleteMany({ where: { key } });
  else await deps.prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
};

/**
 * Chiavi di `settings` gestite dall'API (allow-list: ogni altra chiave è rifiutata con 400 UNKNOWN_SETTING).
 * La scrittura richiede sempre `settings`/update (di default solo admin).
 */
const SETTINGS: Record<string, SettingHandler> = {
  [DEFAULT_COUNTRY_SETTING]: {
    public: true,
    read: async ({ env, prisma }) => ({
      value: await getDefaultCountry(prisma, env),
      isDefault: (await prisma.setting.findUnique({ where: { key: DEFAULT_COUNTRY_SETTING } })) === null,
    }),
    write: async (deps, body) => {
      const { value } = bodySchema(countryCodeSchema).parse(body);
      if (!SUPPORTED_COUNTRIES.includes(value)) {
        throw unprocessable(
          `National holidays are not available for "${value}" (supported: ${SUPPORTED_COUNTRIES.join(', ')})`,
          'UNSUPPORTED_COUNTRY',
        );
      }
      await save(deps, DEFAULT_COUNTRY_SETTING, value);
    },
  },

  // Ore giornaliere per luogo di esecuzione (sede/remoto/cliente), usate per calcolare le date dei task collegati
  [TASK_DAILY_HOURS_SETTING]: {
    public: false,
    read: async ({ prisma }) => {
      const { value, isDefault } = await getTaskDailyHours(prisma);
      return { value, isDefault };
    },
    write: async (deps, body) => {
      const { value } = bodySchema(dailyHoursSchema.nullable()).parse(body);
      await save(deps, TASK_DAILY_HOURS_SETTING, value);
    },
  },

  // link (default): i percorsi digitati restano collegamenti; copy: i percorsi locali digitati sono copiati nella
  // cartella dedicata se stanno in una delle cartelle sorgente consentite
  [ATTACHMENTS_MODE_SETTING]: {
    public: false,
    read: async ({ env, prisma }) => ({
      value: (await getAttachmentSettings(prisma, env)).mode,
      isDefault: (await prisma.setting.findUnique({ where: { key: ATTACHMENTS_MODE_SETTING } })) === null,
    }),
    write: async (deps, body) => {
      const { value } = bodySchema(z.enum(['link', 'copy'])).parse(body);
      await save(deps, ATTACHMENTS_MODE_SETTING, value);
    },
  },

  // Cartella assoluta dei file conservati; stringa vuota = default (env ATTACHMENTS_DIR o backend/storage/attachments)
  [ATTACHMENTS_DIR_SETTING]: {
    public: false,
    read: async ({ env, prisma }) => {
      const settings = await getAttachmentSettings(prisma, env);
      return { value: settings.storageDir, isDefault: !settings.storageDirCustom };
    },
    write: async (deps, body) => {
      const { value } = bodySchema(z.string().trim().max(500)).parse(body);
      if (value === '') {
        await save(deps, ATTACHMENTS_DIR_SETTING, null);
        return;
      }
      const dir = requireAbsolute(value, 'INVALID_STORAGE_DIR');
      if (isFilesystemRoot(dir)) throw unprocessable('The storage folder cannot be a filesystem root', 'INVALID_STORAGE_DIR');
      const { sourceRoots } = await getAttachmentSettings(deps.prisma, deps.env);
      if (sourceRoots.some((root) => isInside(root, dir) || isInside(dir, root))) {
        throw unprocessable('The storage folder cannot overlap an allowed source folder', 'SOURCE_ROOT_OVERLAPS_STORAGE');
      }
      await assertStorageDirUsable(dir);
      await save(deps, ATTACHMENTS_DIR_SETTING, dir);
    },
  },

  // Elenco di cartelle assolute da cui la modalità "copy" può copiare percorsi digitati; vuoto = non si copia nulla
  [ATTACHMENTS_ROOTS_SETTING]: {
    public: false,
    read: async ({ env, prisma }) => {
      const settings = await getAttachmentSettings(prisma, env);
      return { value: settings.sourceRoots, isDefault: settings.sourceRoots.length === 0 };
    },
    write: async (deps, body) => {
      const { value } = bodySchema(z.array(z.string().trim().max(500)).max(50)).parse(body);
      const { storageDir } = await getAttachmentSettings(deps.prisma, deps.env);
      const roots: string[] = [];
      for (const entry of value.filter((item) => item !== '')) {
        const root = requireAbsolute(entry, 'INVALID_SOURCE_ROOT');
        if (isFilesystemRoot(root)) throw unprocessable(`"${entry}" is too broad (filesystem root)`, 'SOURCE_ROOT_TOO_BROAD');
        const info = await stat(root).catch(() => null);
        if (!info?.isDirectory()) throw unprocessable(`"${entry}" is not an existing folder`, 'SOURCE_ROOT_NOT_FOUND');
        if (isInside(root, storageDir) || isInside(storageDir, root)) {
          throw unprocessable(`"${entry}" overlaps the storage folder`, 'SOURCE_ROOT_OVERLAPS_STORAGE');
        }
        if (!roots.includes(root)) roots.push(root);
      }
      await save(deps, ATTACHMENTS_ROOTS_SETTING, roots.length === 0 ? null : roots);
    },
  },
};

const isSettingKey = (key: string): boolean => Object.hasOwn(SETTINGS, key);

function parseKey(params: Request['params']): string {
  const key = String(params.key);
  if (!isSettingKey(key)) throw badRequest(`Unknown setting "${key}"`, 'UNKNOWN_SETTING');
  return key;
}

/**
 * GET/PUT /settings/:key — impostazioni applicative: `default_country` (codice ISO 3166-1 alpha-2) e quelle degli
 * allegati (`attachments_mode`, `attachments_storage_dir`, `attachments_source_roots`) e `task_daily_hours`.
 */
export function createSettingsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);
  const requireRead = requirePermission(SECTION.settings, 'read');

  router.use(authenticate);

  const describe = async (key: string) => {
    const [{ value, isDefault }, row] = await Promise.all([SETTINGS[key].read(deps), prisma.setting.findUnique({ where: { key } })]);
    return { key, value, is_default: isDefault, updated_at: row?.updatedAt ?? null };
  };

  const readGuard: RequestHandler = (req, res, next) =>
    SETTINGS[parseKey(req.params)].public ? next() : requireRead(req, res, next);

  router.get('/:key', readGuard, async (req: Request, res: Response) => {
    sendOk(res, await describe(parseKey(req.params)));
  });

  router.put(
    '/:key',
    (req, _res, next) => {
      parseKey(req.params);
      next();
    },
    requirePermission(SECTION.settings, 'update'),
    async (req: Request, res: Response) => {
      const key = parseKey(req.params);
      await SETTINGS[key].write(deps, req.body);
      sendOk(res, await describe(key));
    },
  );

  return router;
}
