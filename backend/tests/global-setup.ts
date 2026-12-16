import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const backendDir = path.resolve(__dirname, '..');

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

/**
 * Avvia un PostgreSQL reale (pacchetto npm embedded-postgres, senza Docker) su una porta libera,
 * applica lo schema Prisma con `prisma db push` ed espone DATABASE_URL ai test.
 */
export default async function setup(): Promise<() => Promise<void>> {
  const dataRoot = path.join(backendDir, '.test-db');
  const dataDir = path.join(dataRoot, `pg-${process.pid}-${randomBytes(4).toString('hex')}`);
  mkdirSync(dataRoot, { recursive: true });

  const port = await getFreePort();
  const user = 'pjplan_test';
  const password = randomBytes(12).toString('hex');
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user,
    password,
    port,
    persistent: false,
    initdbFlags: ['--encoding=UTF8'],
    onLog: () => undefined,
    onError: () => undefined,
  });

  await pg.initialise();
  await pg.start();
  await pg.createDatabase('pjplan_test');

  const databaseUrl = `postgresql://${user}:${password}@127.0.0.1:${port}/pjplan_test?schema=public`;
  process.env.DATABASE_URL = databaseUrl;

  const prismaCli = createRequire(__filename).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'db', 'push', '--skip-generate', '--accept-data-loss'], {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
  });

  return async () => {
    await pg.stop();
    rmSync(dataDir, { recursive: true, force: true });
  };
}
