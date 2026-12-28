// Stampa le note di una versione prese da CHANGELOG.md (per le GitHub Release).
//   node scripts/changelog-section.mjs 1.2.0 [--file CHANGELOG.md]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractSection, isEmptyBody, isSemver, pruneEmptySubsections } from './changelog.mjs';

function main(argv) {
  const args = [...argv];
  let file = resolve(fileURLToPath(new URL('..', import.meta.url)), 'CHANGELOG.md');
  const fileIndex = args.indexOf('--file');
  if (fileIndex !== -1) {
    file = resolve(args[fileIndex + 1] ?? '');
    args.splice(fileIndex, 2);
  }
  const version = (args[0] ?? '').replace(/^v/, '');
  if (!isSemver(version)) {
    console.error('Uso: node scripts/changelog-section.mjs <versione> [--file CHANGELOG.md]');
    return 2;
  }
  const body = extractSection(readFileSync(file, 'utf8'), version);
  if (body === null || isEmptyBody(body)) {
    console.error(`Nessuna nota trovata per la versione ${version} in ${file}.`);
    return 1;
  }
  process.stdout.write(`${pruneEmptySubsections(body)}\n`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
