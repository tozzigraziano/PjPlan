import 'dotenv/config';
import { z } from 'zod';
import { DURATION_PATTERN } from '../lib/duration';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(1, 'JWT_ACCESS_SECRET is required'),
  JWT_REFRESH_SECRET: z.string().min(1, 'JWT_REFRESH_SECRET is required'),
  JWT_ACCESS_TTL: z.string().regex(DURATION_PATTERN, 'Use a duration such as 15m').default('15m'),
  JWT_REFRESH_TTL: z.string().regex(DURATION_PATTERN, 'Use a duration such as 7d').default('7d'),
  BCRYPT_COST: z.coerce.number().int().min(12).default(12),
  // Blocco temporaneo dopo LOGIN_MAX_ATTEMPTS tentativi falliti consecutivi
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).default(15),
  // Flag Secure del cookie di refresh: se assente vale true solo con NODE_ENV=production
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  // Paese delle festività nazionali di default (ISO 3166-1 alpha-2), se non impostato nel setting "default_country"
  DEFAULT_COUNTRY: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use an ISO 3166-1 alpha-2 country code such as IT')
    .default('IT'),
  // Dimensione massima (MB) del body di POST /import (dump JSON); le altre rotte usano il limite di default di Express
  IMPORT_MAX_BODY_MB: z.coerce.number().positive().max(500).default(50),
  // Allegati: dimensione massima (MB) dei file caricati/copiati e cartella di default dei file conservati
  // (se assente: backend/storage/attachments); il setting "attachments_storage_dir" ha la precedenza
  ATTACHMENTS_MAX_MB: z.coerce.number().positive().max(500).default(25),
  ATTACHMENTS_DIR: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  // Segnalazioni di bug: dimensione massima (MB) dello screenshot facoltativo (png/jpeg/webp)
  BUG_REPORT_SCREENSHOT_MAX_MB: z.coerce.number().positive().max(50).default(5),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly']).default('info'),
  // Distribuzione: il backend serve anche frontend/dist (con fallback SPA) quando SERVE_FRONTEND=true
  SERVE_FRONTEND: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  // Cartella del build del frontend (default: ../frontend/dist rispetto al backend)
  FRONTEND_DIST: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  // Express "trust proxy" (dietro Caddy): false | true | numero di hop | elenco di subnet/IP separati da virgola
  TRUST_PROXY: z
    .string()
    .trim()
    .default('false')
    .transform((value): boolean | number | string => {
      const lower = value.toLowerCase();
      if (lower === '' || lower === 'false') return false;
      if (lower === 'true') return true;
      return /^\d+$/.test(value) ? Number(value) : value;
    }),
  // Aggiornamenti: "agent" = un agente sull'host esegue l'aggiornamento (protocollo a file in UPDATER_DIR); "none" = solo avviso
  UPDATER_MODE: z
    .string()
    .trim()
    .toLowerCase()
    .default('none')
    .pipe(z.enum(['none', 'agent']))
    .catch('none'),
  // Repository GitHub (owner/nome) da cui leggere l'ultima release
  GITHUB_REPO: z
    .string()
    .trim()
    .default('')
    .transform((value) => value || 'tozzigraziano/PjPlan')
    .pipe(z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, 'Use the owner/name format')),
  // Token GitHub di sola lettura, solo per repository privati
  UPDATE_CHECK_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  // Cartella condivisa con l'agente di aggiornamento dell'host (richieste, stato, heartbeat, log)
  UPDATER_DIR: z
    .string()
    .trim()
    .default('')
    .transform((value) => value || '/updater'),
  // CHANGELOG.md da cui leggere le note di versione (default: radice del repository / /app nell'immagine)
  CHANGELOG_PATH: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export type Env = z.infer<typeof envSchema>;

export function isCookieSecure(env: Pick<Env, 'NODE_ENV' | 'COOKIE_SECURE'>): boolean {
  return env.COOKIE_SECURE !== undefined ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production';
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}
