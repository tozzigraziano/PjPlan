// Prepara una release: node scripts/release.mjs 1.2.0 [--dry-run]
//  - sposta [Unreleased] di CHANGELOG.md in "## [1.2.0] - AAAA-MM-GG"
//  - imposta la versione nei package.json (radice, backend, frontend) e nei relativi package-lock.json
//  - crea il commit "Release v1.2.0" e il tag annotato v1.2.0 (NON fa push)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyRelease, isSemver } from './changelog.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES = ['package.json', 'backend/package.json', 'frontend/package.json'];

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function fail(message) {
  console.error(`Errore: ${message}`);
  process.exit(1);
}

// Sostituzione testuale per non alterare la formattazione. package.json: la riga "version" di primo livello;
// package-lock.json: la versione del pacchetto stesso (riga "name" seguita da "version"), in testa e in packages[""].
export function setPackageVersion(text, name, version, isLockfile) {
  let count = 0;
  const pattern = isLockfile
    ? new RegExp(`("name":\\s*"${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}",\\s*"version":\\s*")[^"]*(")`, 'g')
    : /^(  "version":\s*")[^"]*(")/m;
  const updated = text.replace(pattern, (_match, before, after) => {
    count += 1;
    return `${before}${version}${after}`;
  });
  return { updated, count };
}

function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const version = args.find((arg) => !arg.startsWith('--'))?.replace(/^v/, '');
  if (!version || !isSemver(version)) {
    fail('indica una versione semver valida, ad esempio: node scripts/release.mjs 1.2.0 [--dry-run]');
  }
  const tag = `v${version}`;

  const dirty = git('status', '--porcelain');
  if (dirty) {
    if (!dryRun) fail(`l'albero git non è pulito: fai commit o stash prima della release.\n${dirty}`);
    console.warn('Attenzione: l\'albero git non è pulito (con --dry-run si procede comunque).');
  }
  if (git('tag', '--list', tag)) fail(`il tag ${tag} esiste già.`);

  const changelogPath = join(root, 'CHANGELOG.md');
  const today = new Date().toISOString().slice(0, 10);
  let changelog;
  try {
    const original = readFileSync(changelogPath, 'utf8');
    changelog = applyRelease(original, version, today);
    if (original.includes('\r\n')) changelog = changelog.replace(/\n/g, '\r\n');
  } catch (error) {
    fail(error.message);
  }

  const changes = [{ path: changelogPath, content: changelog }];
  for (const manifest of PACKAGES) {
    const manifestPath = join(root, manifest);
    const { name } = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const lockPath = manifestPath.replace(/package\.json$/, 'package-lock.json');
    const targets = existsSync(lockPath) ? [manifestPath, lockPath] : [manifestPath];
    for (const file of targets) {
      const { updated, count } = setPackageVersion(
        readFileSync(file, 'utf8'),
        name,
        version,
        file === lockPath,
      );
      if (count === 0) fail(`versione del pacchetto "${name}" non trovata in ${relative(root, file)}.`);
      changes.push({ path: file, content: updated });
    }
  }

  const files = changes.map((change) => relative(root, change.path));
  if (dryRun) {
    console.log(`[dry-run] Release ${tag} del ${today}. Verrebbero modificati:\n  ${files.join('\n  ')}`);
    console.log(`[dry-run] Poi: git commit -m "Release ${tag}" && git tag -a ${tag} -m "Release ${tag}"`);
    return;
  }

  for (const change of changes) writeFileSync(change.path, change.content);
  git('add', '--', ...files);
  git('commit', '-m', `Release ${tag}`);
  git('tag', '-a', tag, '-m', `Release ${tag}`);
  console.log(`Release ${tag} pronta (commit e tag creati in locale).`);
  console.log('Per pubblicarla (immagine Docker e GitHub Release) esegui:\n\n  git push --follow-tags\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
