/**
 * Converte in UTF-8 il database dello stack di sviluppo creato da versioni precedenti, quando initdb ha scelto la
 * codifica del sistema (su Windows WIN1252): in quel database i testi con caratteri fuori da WIN1252 (per esempio «→»)
 * non si salvano.
 *
 *   npm run dev:migrate-utf8                       (cartella dati: backend/.dev-db)
 *   npm run dev:migrate-utf8 -- --data-dir .altro
 *
 * Fermare prima lo stack di sviluppo. Crea un database UTF-8, vi applica lo schema (prisma db push), copia tutte le righe,
 * confronta i conteggi e solo allora rinomina: il database originale resta nel cluster come `pjplan_win1252_backup`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const backendDir = path.resolve(__dirname, '..');
const DB_USER = 'pjplan_dev';
const DB_NAME = 'pjplan';
const NEW_DB = 'pjplan_utf8';
const BACKUP_DB = 'pjplan_win1252_backup';
const BATCH_PARAMS = 30_000;

// Ogni valore resta una stringa (date, json, array, numeric...): si reinserisce così com'è e Postgres lo converte
const RAW = { getTypeParser: () => (value: string) => value };
const quote = (identifier: string): string => `"${identifier.replace(/"/g, '""')}"`;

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

async function connect(pg: EmbeddedPostgres, database: string) {
  const client = pg.getPgClient(database);
  await client.connect();
  await client.query("SET client_encoding TO 'UTF8'");
  return client;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dataDirArg = args.indexOf('--data-dir');
  const dataDir = dataDirArg >= 0 ? path.resolve(backendDir, args[dataDirArg + 1]) : path.join(backendDir, '.dev-db');
  const pgDir = path.join(dataDir, 'pg');
  if (!existsSync(path.join(pgDir, 'PG_VERSION'))) throw new Error(`Nessun cluster PostgreSQL in ${pgDir}`);
  const password = readFileSync(path.join(dataDir, 'db-password'), 'utf8').trim();
  const port = await getFreePort();

  const pg = new EmbeddedPostgres({ databaseDir: pgDir, user: DB_USER, password, port, persistent: true, onLog: () => undefined, onError: (m) => console.error('[postgres]', m) });
  await pg.start();
  try {
    const admin = await connect(pg, 'postgres');
    const { rows } = await admin.query('SELECT datname, pg_encoding_to_char(encoding) AS encoding FROM pg_database');
    const encodingOf = (name: string) => rows.find((row: { datname: string }) => row.datname === name)?.encoding as string | undefined;
    if (!encodingOf(DB_NAME)) throw new Error(`Il database ${DB_NAME} non esiste in ${dataDir}`);
    if (encodingOf(DB_NAME) === 'UTF8') {
      console.log(`Il database ${DB_NAME} usa già UTF8: nulla da fare.`);
      await admin.end();
      return;
    }
    if (encodingOf(BACKUP_DB) || encodingOf(NEW_DB)) {
      throw new Error(`Esistono già ${BACKUP_DB} o ${NEW_DB}: eliminali (DROP DATABASE) prima di ripetere la conversione.`);
    }
    console.log(`Il database ${DB_NAME} usa ${encodingOf(DB_NAME)}: lo converto in UTF8 (${NEW_DB}).`);
    try {
      await admin.query(`CREATE DATABASE ${NEW_DB} ENCODING 'UTF8' TEMPLATE template0`);
    } catch {
      await admin.query(`CREATE DATABASE ${NEW_DB} ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'`);
    }
    await admin.end();

    const prismaCli = createRequire(__filename).resolve('prisma/build/index.js');
    execFileSync(process.execPath, [prismaCli, 'db', 'push', '--skip-generate'], {
      cwd: backendDir,
      env: { ...process.env, DATABASE_URL: `postgresql://${DB_USER}:${password}@127.0.0.1:${port}/${NEW_DB}?schema=public` },
      stdio: 'pipe',
    });

    const source = await connect(pg, DB_NAME);
    const target = await connect(pg, NEW_DB);
    // Come pg_restore: nessun controllo delle chiavi esterne durante la copia (l'ordine delle tabelle non conta)
    await target.query("SET session_replication_role = 'replica'");

    const tables = (
      await target.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name")
    ).rows.map((row: { table_name: string }) => row.table_name);

    for (const table of tables) {
      const columns: string[] = (
        await target.query("SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position", [table])
      ).rows.map((row: { column_name: string }) => row.column_name);
      const { rows: data } = await source.query({ text: `SELECT ${columns.map(quote).join(', ')} FROM public.${quote(table)}`, types: RAW });
      const perBatch = Math.max(1, Math.floor(BATCH_PARAMS / columns.length));
      for (let start = 0; start < data.length; start += perBatch) {
        const batch = data.slice(start, start + perBatch);
        const values: unknown[] = [];
        const tuples = batch.map((row: Record<string, unknown>, rowIndex: number) => {
          for (const column of columns) values.push(row[column]);
          return `(${columns.map((_, columnIndex) => `$${rowIndex * columns.length + columnIndex + 1}`).join(', ')})`;
        });
        await target.query(`INSERT INTO public.${quote(table)} (${columns.map(quote).join(', ')}) VALUES ${tuples.join(', ')}`, values);
      }
      console.log(`  ${table}: ${data.length} righe`);
    }

    // Le sequenze ripartono dopo il valore massimo copiato
    const serials = (
      await target.query(
        `SELECT table_name, column_name, pg_get_serial_sequence(format('%I.%I', table_schema, table_name), column_name) AS sequence
           FROM information_schema.columns WHERE table_schema = 'public'`,
      )
    ).rows.filter((row: { sequence: string | null }) => row.sequence);
    for (const { table_name: table, column_name: column, sequence } of serials) {
      await target.query(`SELECT setval($1, COALESCE((SELECT MAX(${quote(column)}) FROM public.${quote(table)}), 0) + 1, false)`, [sequence]);
    }

    for (const table of tables) {
      const count = async (client: typeof source) => (await client.query(`SELECT COUNT(*)::text AS n FROM public.${quote(table)}`)).rows[0].n as string;
      const [before, after] = [await count(source), await count(target)];
      if (before !== after) throw new Error(`Conteggio diverso in ${table}: ${before} → ${after}. Il database ${DB_NAME} non è stato modificato.`);
    }
    await source.end();
    await target.end();

    const swap = await connect(pg, 'postgres');
    await swap.query(`ALTER DATABASE ${DB_NAME} RENAME TO ${BACKUP_DB}`);
    await swap.query(`ALTER DATABASE ${NEW_DB} RENAME TO ${DB_NAME}`);
    await swap.end();
    console.log(`Fatto: ${DB_NAME} ora è UTF8. L'originale resta come ${BACKUP_DB} nello stesso cluster.`);
  } finally {
    await pg.stop().catch(() => undefined);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
