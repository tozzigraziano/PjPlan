// Parser puro di CHANGELOG.md (formato Keep a Changelog) per le note di versione mostrate nell'app.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isSemver } from './semver';

export type ChangelogSectionType = 'added' | 'changed' | 'fixed' | 'removed' | 'other';

export interface ChangelogSection {
  type: ChangelogSectionType;
  title: string;
  items: string[];
}

export interface ChangelogEntry {
  version: string;
  date: string | null;
  sections: ChangelogSection[];
}

const SECTION_TYPES: Record<string, ChangelogSectionType> = {
  aggiunto: 'added',
  added: 'added',
  modificato: 'changed',
  changed: 'changed',
  corretto: 'fixed',
  fixed: 'fixed',
  rimosso: 'removed',
  removed: 'removed',
};

const VERSION_HEADING = /^##\s+\[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/;
const LINK_LINE = /^\[[^\]]+\]:\s*\S+/;
const BULLET = /^[-*]\s+(.*)$/;

/** Voci per versione, dalla piu' recente nell'ordine del file; "[Unreleased]" e le versioni non semver sono ignorate. */
export function parseChangelog(text: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let entry: ChangelogEntry | null = null;
  let section: ChangelogSection | null = null;
  let lastItem = false;

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const heading = VERSION_HEADING.exec(rawLine);
    if (heading) {
      const version = heading[1].trim();
      entry = isSemver(version) ? { version, date: heading[2] ?? null, sections: [] } : null;
      if (entry) entries.push(entry);
      section = null;
      lastItem = false;
      continue;
    }
    if (!entry) continue;
    if (LINK_LINE.test(rawLine)) {
      entry = null;
      section = null;
      continue;
    }
    const sectionHeading = /^###\s+(.+?)\s*$/.exec(rawLine);
    if (sectionHeading) {
      const title = sectionHeading[1];
      section = { type: SECTION_TYPES[title.toLowerCase()] ?? 'other', title, items: [] };
      entry.sections.push(section);
      lastItem = false;
      continue;
    }
    if (!section) continue;
    const bullet = BULLET.exec(rawLine.trim());
    if (bullet && !/^\s/.test(rawLine)) {
      if (bullet[1]) section.items.push(bullet[1].trim());
      lastItem = bullet[1].length > 0;
    } else if (lastItem && /^\s+\S/.test(rawLine)) {
      // riga di continuazione di una voce su piu' righe
      section.items[section.items.length - 1] += ` ${rawLine.trim()}`;
    } else {
      lastItem = false;
    }
  }

  return entries
    .map((item) => ({ ...item, sections: item.sections.filter((s) => s.items.length > 0) }))
    .filter((item, index, all) => all.findIndex((other) => other.version === item.version) === index);
}

/** Legge e analizza il changelog; un file mancante o illeggibile dà un elenco vuoto (mai eccezioni). */
export async function loadChangelog(file: string): Promise<ChangelogEntry[]> {
  try {
    return parseChangelog(await readFile(file, 'utf8'));
  } catch {
    return [];
  }
}

/** Percorso predefinito: la radice del repository da backend/src/lib e da backend/dist/lib (nell'immagine: /app). */
export function defaultChangelogPath(): string {
  return path.resolve(__dirname, '../../../CHANGELOG.md');
}
