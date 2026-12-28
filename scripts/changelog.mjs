// Logica pura per CHANGELOG.md (formato Keep a Changelog), condivisa da release.mjs e changelog-section.mjs.

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const SECTIONS = ['Aggiunto', 'Modificato', 'Corretto', 'Rimosso'];
const LINK_LINE = /^\[[^\]]+\]:\s*\S+/;

export function isSemver(value) {
  return SEMVER.test(value);
}

export function isPrerelease(version) {
  return SEMVER.exec(version)?.[4] !== undefined;
}

// Ordine semver: negativo se a < b
export function compareSemver(a, b) {
  const pa = SEMVER.exec(a);
  const pb = SEMVER.exec(b);
  if (!pa || !pb) throw new Error(`Versione non valida: ${!pa ? a : b}`);
  for (let i = 1; i <= 3; i += 1) {
    const diff = Number(pa[i]) - Number(pb[i]);
    if (diff !== 0) return diff;
  }
  if (pa[4] === undefined && pb[4] === undefined) return 0;
  if (pa[4] === undefined) return 1;
  if (pb[4] === undefined) return -1;
  const ia = pa[4].split('.');
  const ib = pb[4].split('.');
  for (let i = 0; i < Math.max(ia.length, ib.length); i += 1) {
    if (ia[i] === undefined) return -1;
    if (ib[i] === undefined) return 1;
    const na = /^\d+$/.test(ia[i]);
    const nb = /^\d+$/.test(ib[i]);
    if (na && nb) {
      const diff = Number(ia[i]) - Number(ib[i]);
      if (diff !== 0) return diff;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (ia[i] !== ib[i]) {
      return ia[i] < ib[i] ? -1 : 1;
    }
  }
  return 0;
}

function normalizeEol(text) {
  return text.replace(/\r\n/g, '\n');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Intestazione "## [versione]" con eventuale " - data"
function headingRegex(version) {
  return new RegExp(`^## \\[${escapeRegExp(version)}\\](?:\\s.*)?$`, 'm');
}

/** Corpo della sezione `version` (senza intestazione, senza link in fondo), oppure null se manca. */
export function extractSection(text, version) {
  const source = normalizeEol(text);
  const start = headingRegex(version).exec(source);
  if (!start) return null;
  const rest = source.slice(start.index + start[0].length);
  const lines = rest.split('\n');
  const body = [];
  for (const line of lines.slice(1)) {
    if (/^## /.test(line) || LINK_LINE.test(line)) break;
    body.push(line);
  }
  return body.join('\n').trim();
}

/** Vero se il corpo non contiene voci (solo intestazioni "###" e righe vuote). */
export function isEmptyBody(body) {
  return !body.split('\n').some((line) => line.trim() !== '' && !/^###\s/.test(line.trim()) && line.trim() !== '-');
}

// Toglie le sottosezioni "###" senza voci
export function pruneEmptySubsections(body) {
  const blocks = body.split(/^(?=### )/m);
  return blocks
    .filter((block) => !block.startsWith('### ') || !isEmptyBody(block))
    .join('')
    .trim();
}

/** Versioni rilasciate presenti nel changelog, nell'ordine in cui compaiono. */
export function listReleasedVersions(text) {
  return [...normalizeEol(text).matchAll(/^## \[(\d+\.\d+\.\d+[^\]]*)\]/gm)].map((match) => match[1]);
}

function freshUnreleased() {
  return `## [Unreleased]\n\n${SECTIONS.map((name) => `### ${name}\n`).join('\n')}`;
}

/**
 * Sposta [Unreleased] in `## [version] - date` e ripristina un [Unreleased] vuoto.
 * Aggiorna i link in fondo se presenti. Lancia un Error se la versione non è valida/nuova o Unreleased è vuoto.
 */
export function applyRelease(text, version, date) {
  if (!isSemver(version)) throw new Error(`"${version}" non è una versione semver valida (es. 1.2.0).`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Data non valida: ${date}`);
  const source = normalizeEol(text);
  const unreleased = extractSection(source, 'Unreleased');
  if (unreleased === null) throw new Error('Sezione "## [Unreleased]" non trovata in CHANGELOG.md.');
  if (isEmptyBody(unreleased)) {
    throw new Error('La sezione [Unreleased] di CHANGELOG.md è vuota: aggiungi le novità prima di fare la release.');
  }
  if (headingRegex(version).test(source)) throw new Error(`CHANGELOG.md contiene già la versione ${version}.`);
  const released = listReleasedVersions(source).filter((candidate) => isSemver(candidate));
  const newest = released.sort(compareSemver).at(-1);
  if (newest !== undefined && compareSemver(version, newest) <= 0) {
    throw new Error(`La versione ${version} non è successiva all'ultima già rilasciata (${newest}).`);
  }

  const heading = headingRegex('Unreleased').exec(source);
  const head = source.slice(0, heading.index).trimEnd();
  const lines = source.slice(heading.index + heading[0].length).split('\n');
  let end = lines.length;
  for (let i = 1; i < lines.length; i += 1) {
    if (/^## /.test(lines[i]) || LINK_LINE.test(lines[i])) {
      end = i;
      break;
    }
  }
  const tail = lines.slice(end).join('\n');
  const notes = pruneEmptySubsections(unreleased);
  const result = `${head}\n\n${freshUnreleased()}\n## [${version}] - ${date}\n\n${notes}\n\n${tail}`
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
  return `${updateLinks(result, version)}\n`;
}

function updateLinks(text, version) {
  const unreleasedLink = /^\[Unreleased\]:\s*(\S+?)\/compare\/(\S+?)\.\.\.(\S+)\s*$/m.exec(text);
  if (!unreleasedLink) return text;
  const [line, repo, previousTag] = unreleasedLink;
  const lines = `[Unreleased]: ${repo}/compare/v${version}...HEAD\n[${version}]: ${repo}/compare/${previousTag}...v${version}`;
  return text.replace(line, lines);
}
