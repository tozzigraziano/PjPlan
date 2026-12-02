// Genera docs/user-guide.it.md e docs/user-guide.en.md dai sorgenti della guida (src/guide/<lingua>/*.md).
//   npm run guide:build            scrive i file
//   npm run guide:build -- --check verifica che siano aggiornati (exit 1 altrimenti)
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGuideDocument, type GuideLanguage } from '../src/guide/docs.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = resolve(root, '..', 'docs');
const check = process.argv.includes('--check');
let stale = false;

for (const lang of ['it', 'en'] as const satisfies readonly GuideLanguage[]) {
  const dir = join(root, 'src', 'guide', lang);
  const files = Object.fromEntries(
    readdirSync(dir)
      .filter((name) => name.endsWith('.md'))
      .map((name) => [name, readFileSync(join(dir, name), 'utf8')]),
  );
  const target = join(docsDir, `user-guide.${lang}.md`);
  const output = buildGuideDocument(lang, files);
  if (check) {
    let current = '';
    try {
      current = readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
    } catch {
      // file mancante: risulta non aggiornato
    }
    if (current !== output) {
      stale = true;
      console.error(`${target} non è aggiornato: esegui "npm run guide:build".`);
    }
  } else {
    mkdirSync(docsDir, { recursive: true });
    writeFileSync(target, output, 'utf8');
    console.log(`Scritto ${target} (${output.length} caratteri)`);
  }
}

if (stale) process.exit(1);
