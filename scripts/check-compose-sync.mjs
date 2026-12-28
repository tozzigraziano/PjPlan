// Verifica che deploy/truenas/docker-compose.yml resti allineato a docker-compose.yml:
//   node scripts/check-compose-sync.mjs
// Controlla servizi, variabili d'ambiente, entrypoint/healthcheck/dipendenze, percorsi nei contenitori, sezione
// "configs" (Caddy) e che il file TrueNAS non usi percorsi relativi né porte 80/443 né segreti veri.
// Controlla anche che ogni variabile usata dal compose principale sia documentata in .env.example.
// Parser volutamente minimale (il compose del progetto ha una forma regolare): nessuna dipendenza.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAME_KEYS = ['restart', 'entrypoint', 'command', 'profiles', 'depends_on', 'healthcheck', 'security_opt', 'cap_drop', 'user', 'configs', 'image'];
// Percorsi nel contenitore presenti solo nel compose principale (agente di aggiornamento)
const MAIN_ONLY_MOUNTS = new Set(['/updater']);
// Il comando di init-perms cambia di proposito: sul NAS non c'è la cartella /updater
const SKIP_COMMAND = new Set(['init-perms']);
const NAS_ONLY_MOUNTS = { 'init-perms': new Set(['/data/attachments']) };

const isComment = (line) => /^\s*#/.test(line);
const clean = (lines) => lines.filter((line) => !isComment(line) && line.trim() !== '').map((line) => line.replace(/\s+$/, ''));

function section(text, name) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line === `${name}:`);
  if (start < 0) return [];
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (/^[A-Za-z0-9_-]+:/.test(line)) break;
    body.push(line);
  }
  return body;
}

// { nome: { chiave: [righe del blocco] } }
export function parseServices(text) {
  const services = {};
  let current = null;
  let key = null;
  for (const line of section(text, 'services')) {
    const header = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (header) {
      current = {};
      services[header[1]] = current;
      key = null;
      continue;
    }
    if (!current) continue;
    const sub = /^ {4}([A-Za-z_]+):(.*)$/.exec(line);
    if (sub) {
      key = sub[1];
      current[key] = [`${sub[1]}:${sub[2]}`];
    } else if (key && (line.trim() === '' || /^ {5,}/.test(line) || isComment(line))) {
      current[key].push(line);
    }
  }
  return services;
}

const stripVars = (value) => value.replace(/\$\{[^}]*\}/g, 'VAR');

function envKeys(block = []) {
  return clean(block.slice(1)).map((line) => /^ {6}([A-Za-z0-9_]+):/.exec(line)?.[1]).filter(Boolean).sort();
}

function mounts(block = []) {
  return clean(block.slice(1))
    .map((line) => stripVars(line.replace(/^\s*-\s*/, '').replace(/^["']|["']$/g, '')).split(':'))
    .map((parts) => ({ host: parts[0], target: parts.slice(1).join(':') }));
}

export function checkSync(mainText, nasText) {
  const problems = [];
  const main = parseServices(mainText);
  const nas = parseServices(nasText);
  const mainNames = Object.keys(main).sort();
  const nasNames = Object.keys(nas).sort();
  if (mainNames.join() !== nasNames.join()) {
    problems.push(`servizi diversi: principale [${mainNames}] / TrueNAS [${nasNames}]`);
  }
  for (const name of mainNames.filter((n) => nas[n])) {
    for (const key of SAME_KEYS) {
      if (key === 'command' && SKIP_COMMAND.has(name)) continue;
      const a = clean(main[name][key] ?? []).join('\n');
      const b = clean(nas[name][key] ?? []).join('\n');
      if (a !== b) problems.push(`${name}.${key} diverge tra i due compose`);
    }
    const a = envKeys(main[name].environment);
    const b = envKeys(nas[name].environment);
    if (a.join() !== b.join()) problems.push(`${name}.environment: variabili diverse (principale [${a}] / TrueNAS [${b}])`);
    const targets = (block, ignore) => mounts(block).map((m) => m.target).filter((t) => !ignore.has(t.split(':')[0])).sort();
    const ma = targets(main[name].volumes, MAIN_ONLY_MOUNTS);
    const mb = targets(nas[name].volumes, new Set([...MAIN_ONLY_MOUNTS, ...(NAS_ONLY_MOUNTS[name] ?? [])]));
    if (ma.join() !== mb.join()) problems.push(`${name}.volumes: percorsi nel contenitore diversi (principale [${ma}] / TrueNAS [${mb}])`);
    const pa = mounts(main[name].ports).map((m) => m.target.replace(/"/g, '')).sort();
    const pb = mounts(nas[name].ports).map((m) => m.target.replace(/"/g, '')).sort();
    if (pa.join() !== pb.join()) problems.push(`${name}.ports: porte nel contenitore diverse`);
  }

  if (clean(section(mainText, 'configs')).join('\n') !== clean(section(nasText, 'configs')).join('\n')) {
    problems.push('la sezione "configs" (Caddy) diverge tra i due compose');
  }

  // Regole proprie del file TrueNAS
  const nasLines = nasText.split(/\r?\n/).filter((line) => !isComment(line));
  for (const line of nasLines) {
    if (/(^|[\s"'=:(-])\.{1,2}\//.test(line)) problems.push(`percorso relativo nel file TrueNAS: ${line.trim()}`);
    if (/\/updater\b/.test(line)) problems.push(`il file TrueNAS non deve montare /updater: ${line.trim()}`);
  }
  for (const name of nasNames) {
    for (const m of mounts(nas[name].ports)) {
      if (/^"?(80|443)$/.test(m.host)) problems.push(`${name}: la porta host ${m.host} è occupata dall'interfaccia di TrueNAS`);
    }
  }
  const appEnv = clean(nas.app?.environment ?? []).join('\n');
  if (!/^ {6}UPDATER_MODE: none$/m.test(appEnv)) problems.push('app.UPDATER_MODE deve essere "none" nel file TrueNAS');
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'ADMIN_PASSWORD']) {
    const value = new RegExp(`^ {6}${key}: (.*)$`, 'm').exec(appEnv)?.[1];
    if (!value?.startsWith('CAMBIA_')) problems.push(`app.${key} deve restare un segnaposto CAMBIA_... (nessun segreto nel repository)`);
  }
  if (!/CAMBIA_PASSWORD_DB/.test(nasText)) problems.push('manca il segnaposto CAMBIA_PASSWORD_DB');
  return problems;
}

// Variabili ${NOME...} del compose principale non documentate in .env.example (attive o commentate)
export function undocumentedVariables(mainText, envExample) {
  const used = new Set([...mainText.matchAll(/\$\{([A-Z][A-Z0-9_]*)/g)].map((m) => m[1]));
  const documented = new Set([...envExample.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]));
  return [...used].filter((name) => !documented.has(name)).sort();
}

function main() {
  const read = (path) => readFileSync(join(root, path), 'utf8');
  const problems = checkSync(read('docker-compose.yml'), read('deploy/truenas/docker-compose.yml'));
  for (const name of undocumentedVariables(read('docker-compose.yml'), read('.env.example'))) {
    problems.push(`la variabile ${name} del compose non è documentata in .env.example`);
  }
  if (problems.length > 0) {
    console.error('Compose non allineati:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log('OK: deploy/truenas/docker-compose.yml è allineato a docker-compose.yml.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
