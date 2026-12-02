import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { badRequest, unprocessable } from '../lib/errors';
import { SUPPORTED_COUNTRIES } from '../lib/holidays';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { countryCodeSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { DEFAULT_COUNTRY_SETTING, getDefaultCountry } from '../services/calendar';

const valueSchema = z.strictObject({ value: countryCodeSchema });

/**
 * Chiavi di `settings` gestite dall'API (allow-list: ogni altra chiave è rifiutata con 400 UNKNOWN_SETTING).
 *  - public: leggibile da qualunque utente autenticato (valore non sensibile); le altre chiavi richiedono
 *    il permesso `settings`/read. La scrittura richiede sempre `settings`/update (di default solo admin).
 */
const SETTINGS = {
  [DEFAULT_COUNTRY_SETTING]: { public: true },
} as const;

type SettingKey = keyof typeof SETTINGS;

const isSettingKey = (key: string): key is SettingKey => Object.hasOwn(SETTINGS, key);

function parseKey(params: Request['params']): SettingKey {
  const key = String(params.key);
  if (!isSettingKey(key)) throw badRequest(`Unknown setting "${key}"`, 'UNKNOWN_SETTING');
  return key;
}

/** GET/PUT /settings/:key — impostazioni applicative (oggi: `default_country`, codice ISO 3166-1 alpha-2). */
export function createSettingsRouter(deps: AppDeps): Router {
  const { env, prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);
  const requireRead = requirePermission(SECTION.settings, 'read');

  router.use(authenticate);

  // Il valore restituito è quello effettivo: senza riga salvata vale DEFAULT_COUNTRY dell'ambiente
  const describe = async (key: SettingKey) => {
    const row = await prisma.setting.findUnique({ where: { key } });
    return { key, value: await getDefaultCountry(prisma, env), is_default: row === null, updated_at: row?.updatedAt ?? null };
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
      const { value } = valueSchema.parse(req.body);
      if (!SUPPORTED_COUNTRIES.includes(value)) {
        throw unprocessable(
          `National holidays are not available for "${value}" (supported: ${SUPPORTED_COUNTRIES.join(', ')})`,
          'UNSUPPORTED_COUNTRY',
        );
      }
      await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
      sendOk(res, await describe(key));
    },
  );

  return router;
}
