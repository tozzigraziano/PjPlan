/**
 * Stack di sviluppo locale senza Docker né PostgreSQL installato:
 * avvia un PostgreSQL reale (embedded-postgres, come i test), applica lo schema (prisma db push),
 * esegue il seed (admin + permessi di default) e avvia l'API Express.
 *
 *   npm run dev:stack                                   (dati persistenti in backend/.dev-db)
 *   npm run dev:stack -- --fresh                        (riparte da un DB vuoto)
 *   npm run dev:stack -- --data-dir .e2e-db --port 3100 --fresh   (usato dagli e2e Playwright)
 *
 * Variabili opzionali: ADMIN_EMAIL / ADMIN_PASSWORD (seed), JWT_ACCESS_SECRET / JWT_REFRESH_SECRET,
 * ATTACHMENTS_DIR (default: <cartella dati>/attachments).
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const backendDir = path.resolve(__dirname, '..');

interface Options {
  dataDir: string;
  port: number;
  fresh: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { dataDir: path.join(backendDir, '.dev-db'), port: 3000, fresh: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--fresh') options.fresh = true;
    else if (arg === '--data-dir') options.dataDir = path.resolve(backendDir, argv[++i]);
    else if (arg === '--port') options.port = Number(argv[++i]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isInteger(options.port) || options.port <= 0) throw new Error('--port must be a positive integer');
  return options;
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

const DB_USER = 'pjplan_dev';
const DB_NAME = 'pjplan';

/** I dati creati con una versione precedente possono stare in un database non UTF-8: va segnalato, non si può correggere al volo. */
async function warnIfNotUtf8(pg: EmbeddedPostgres): Promise<void> {
  const client = pg.getPgClient('postgres');
  await client.connect();
  try {
    const { rows } = await client.query('SELECT pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname = $1', [DB_NAME]);
    const encoding = rows[0]?.encoding as string | undefined;
    if (encoding && encoding !== 'UTF8') {
      console.warn(
        `\n[dev-stack] ATTENZIONE: il database di sviluppo usa la codifica ${encoding}: i testi con caratteri fuori da quella codifica ` +
          '(per esempio «→», «≈», zero-width space) non si salvano (errore 500).\n' +
          '[dev-stack] Per convertirlo in UTF-8 conservando i dati: ferma lo stack ed esegui «npm run dev:migrate-utf8» (dalla cartella backend).\n',
      );
    }
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.fresh) rmSync(options.dataDir, { recursive: true, force: true });
  mkdirSync(options.dataDir, { recursive: true });

  // Password del cluster generata una volta e conservata accanto ai dati (cartella ignorata da git)
  const secretFile = path.join(options.dataDir, 'db-password');
  if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(16).toString('hex'));
  const password = readFileSync(secretFile, 'utf8').trim();

  const pgDir = path.join(options.dataDir, 'pg');
  const initialised = existsSync(path.join(pgDir, 'PG_VERSION'));
  const dbPort = await getFreePort();
  const pg = new EmbeddedPostgres({
    databaseDir: pgDir,
    user: DB_USER,
    password,
    port: dbPort,
    persistent: true,
    // Su Windows initdb userebbe la codifica del sistema (WIN1252): caratteri comuni nelle email come «→» non si salverebbero
    initdbFlags: ['--encoding=UTF8'],
    onLog: () => undefined,
    onError: (message) => console.error('[postgres]', message),
  });

  if (!initialised) await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase(DB_NAME);
  } catch {
    // il database esiste già (dati persistenti)
  }
  await warnIfNotUtf8(pg);

  const databaseUrl = `postgresql://${DB_USER}:${password}@127.0.0.1:${dbPort}/${DB_NAME}?schema=public`;
  Object.assign(process.env, {
    DATABASE_URL: databaseUrl,
    NODE_ENV: process.env.NODE_ENV ?? 'development',
    PORT: String(options.port),
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET ?? 'dev-stack-access-secret',
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET ?? 'dev-stack-refresh-secret',
    // Lo stack di sviluppo gira su http: il cookie di refresh non può essere Secure
    COOKIE_SECURE: 'false',
    // I file degli allegati vivono accanto ai dati (e spariscono con --fresh), salvo diversa indicazione
    ATTACHMENTS_DIR: process.env.ATTACHMENTS_DIR || path.join(options.dataDir, 'attachments'),
    LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn',
  });

  const prismaCli = createRequire(__filename).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'db', 'push', '--skip-generate'], {
    cwd: backendDir,
    env: process.env,
    stdio: 'pipe',
  });

  // Import dinamici: env.ts (dotenv) e il client Prisma devono vedere DATABASE_URL appena impostata
  const { PrismaClient } = await import('@prisma/client');
  const { seedDatabase, DEV_DEFAULT_ADMIN_PASSWORD } = await import('../prisma/seed.js');
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || DEV_DEFAULT_ADMIN_PASSWORD;
  const seedClient = new PrismaClient();
  try {
    await seedDatabase(seedClient, { adminEmail, adminPassword, bcryptCost: 12 });
  } finally {
    await seedClient.$disconnect();
  }

  const { createApp } = await import('../src/app.js');
  const { createHttpServer } = await import('../src/http.js');
  const { announceVersion } = await import('../src/services/versionAnnouncement.js');
  const app = createApp();
  const server = createHttpServer(app).listen(options.port, () => {
    void announceVersion(app.locals.deps);
    console.log(`PjPlan dev stack ready: API http://localhost:${options.port}/api/v1 (PostgreSQL on port ${dbPort})`);
    console.log(`Data directory: ${options.dataDir}`);
    console.log(`Admin login: ${adminEmail}${process.env.ADMIN_PASSWORD ? '' : ` / ${DEV_DEFAULT_ADMIN_PASSWORD}`}`);
  });

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    server.close();
    await pg.stop().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
