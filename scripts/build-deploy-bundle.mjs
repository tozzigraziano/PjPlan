// Costruisce il bundle di deploy di una release (solo file per l'installazione, non il codice sorgente):
//   node scripts/build-deploy-bundle.mjs [--version 1.2.3] [--out dist-deploy]
// Produce in <out>:  pjplan-deploy-X.Y.Z.tar.gz, pjplan-deploy-X.Y.Z.zip e SHA256SUMS.
// Contenuto: docker-compose.yml, docker-compose.build.yml, .env.example, CHANGELOG.md, VERSION, deploy/ (script,
// caddy, truenas; senza i test degli script). Mai .env, updater/ o backups/: il bundle si estrae sopra
// un'installazione esistente senza toccare configurazione e dati.
// Nessuna dipendenza: tar (ustar) e zip sono scritti qui con solo i moduli di Node.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, gzipSync } from 'node:zlib';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOP_FILES = ['docker-compose.yml', 'docker-compose.build.yml', '.env.example', 'CHANGELOG.md'];
const REQUIRED = ['docker-compose.yml', '.env.example', 'CHANGELOG.md', 'deploy/install.sh', 'deploy/updater/updater.sh'];
const EXCLUDED_NAME = /^(test-.*|.*\.test\..*|\.DS_Store|Thumbs\.db)$/;

export function isSemver(value) {
  return /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(value);
}

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

function isExecutable(path) {
  return path.endsWith('.sh');
}

// Script, YAML e documenti hanno fine riga LF anche se il checkout è su Windows (i .ps1 restano come sono).
// Il compose TrueNAS non ha un .env: il tag di default dell'immagine diventa la versione del bundle.
function normalize(name, data, version) {
  if (name.endsWith('.ps1') || data.includes(0)) return data;
  let text = data.toString('utf8').replace(/\r\n/g, '\n');
  if (name === 'deploy/truenas/docker-compose.yml') text = text.replace('${PJPLAN_TAG:-latest}', `\${PJPLAN_TAG:-${version}}`);
  return Buffer.from(text);
}

// Elenco dei file del bundle: [{ name: 'deploy/x.sh', data: Buffer, mode }]
export function collectEntries(root, version) {
  const entries = [];
  for (const file of TOP_FILES) {
    const full = join(root, file);
    if (existsSync(full)) entries.push({ name: file, data: normalize(file, readFileSync(full), version), mode: 0o644 });
  }
  entries.push({ name: 'VERSION', data: Buffer.from(`${version}\n`), mode: 0o644 });
  const deployDir = join(root, 'deploy');
  for (const full of walk(deployDir)) {
    const name = relative(root, full).split(sep).join('/');
    if (EXCLUDED_NAME.test(name.split('/').pop())) continue;
    entries.push({ name, data: normalize(name, readFileSync(full), version), mode: isExecutable(name) ? 0o755 : 0o644 });
  }
  const names = new Set(entries.map((entry) => entry.name));
  for (const required of REQUIRED) {
    if (!names.has(required)) throw new Error(`file obbligatorio mancante nel bundle: ${required}`);
  }
  for (const entry of entries) {
    if (/(^|\/)\.env$/.test(entry.name) || entry.name.startsWith('updater/') || entry.name.startsWith('backups/')) {
      throw new Error(`file non ammesso nel bundle: ${entry.name}`);
    }
  }
  return entries;
}

function octal(value, length) {
  return value.toString(8).padStart(length - 1, '0') + '\0';
}

function tarHeader(name, size, mode, mtime) {
  const header = Buffer.alloc(512);
  let prefix = '';
  let shortName = name;
  if (Buffer.byteLength(name) > 100) {
    const cut = name.lastIndexOf('/', 155);
    if (cut <= 0 || Buffer.byteLength(name.slice(cut + 1)) > 100) throw new Error(`percorso troppo lungo: ${name}`);
    prefix = name.slice(0, cut);
    shortName = name.slice(cut + 1);
  }
  header.write(shortName, 0, 100, 'utf8');
  header.write(octal(mode, 8), 100, 8, 'ascii');
  header.write(octal(0, 8), 108, 8, 'ascii');
  header.write(octal(0, 8), 116, 8, 'ascii');
  header.write(octal(size, 12), 124, 12, 'ascii');
  header.write(octal(mtime, 12), 136, 12, 'ascii');
  header.write('        ', 148, 8, 'ascii');
  header.write('0', 156, 1, 'ascii');
  header.write('ustar\0', 257, 6, 'ascii');
  header.write('00', 263, 2, 'ascii');
  header.write('root', 265, 32, 'ascii');
  header.write('root', 297, 32, 'ascii');
  header.write(prefix, 345, 155, 'utf8');
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
  return header;
}

export function buildTar(entries, mtime) {
  const parts = [];
  for (const entry of entries) {
    parts.push(tarHeader(entry.name, entry.data.length, entry.mode, mtime), entry.data);
    const padding = (512 - (entry.data.length % 512)) % 512;
    if (padding) parts.push(Buffer.alloc(padding));
  }
  parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(epochSeconds) {
  const d = new Date(epochSeconds * 1000);
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  const date = ((Math.max(d.getUTCFullYear(), 1980) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  return { time, date };
}

export function buildZip(entries, mtime) {
  const { time, date } = dosDateTime(mtime);
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const compressed = deflateRawSync(entry.data, { level: 9 });
    const crc = crc32(entry.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(((0o100000 | entry.mode) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const centralBuffer = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuffer, end]);
}

export function buildBundle({ root = defaultRoot, version, outDir, mtime }) {
  if (!version || !isSemver(version)) throw new Error('indica una versione semver valida (--version X.Y.Z)');
  const epoch = mtime ?? Number(process.env.SOURCE_DATE_EPOCH ?? Math.floor(Date.now() / 1000));
  const entries = collectEntries(root, version);
  mkdirSync(outDir, { recursive: true });
  const base = `pjplan-deploy-${version}`;
  const outputs = [
    [`${base}.tar.gz`, gzipSync(buildTar(entries, epoch), { level: 9 })],
    [`${base}.zip`, buildZip(entries, epoch)],
  ];
  const sums = [];
  for (const [name, data] of outputs) {
    writeFileSync(join(outDir, name), data);
    sums.push(`${createHash('sha256').update(data).digest('hex')}  ${name}`);
  }
  writeFileSync(join(outDir, 'SHA256SUMS'), `${sums.join('\n')}\n`);
  return { files: outputs.map(([name]) => join(outDir, name)), entries: entries.map((entry) => entry.name) };
}

function main() {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const version = (option('--version') ?? JSON.parse(readFileSync(join(defaultRoot, 'package.json'), 'utf8')).version).replace(/^v/, '');
  const outDir = option('--out') ?? join(defaultRoot, 'dist-deploy');
  try {
    const result = buildBundle({ version, outDir });
    console.log(`Bundle ${version}: ${result.entries.length} file`);
    for (const file of result.files) console.log(`  ${file}`);
  } catch (error) {
    console.error(`Errore: ${error.message}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
