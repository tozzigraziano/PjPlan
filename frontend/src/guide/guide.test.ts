import { describe, expect, it } from 'vitest';
import appSource from '../App.tsx?raw';
import docEn from '../../../docs/user-guide.en.md?raw';
import docIt from '../../../docs/user-guide.it.md?raw';
import { DICTIONARIES } from '../i18n';
import { MENU, SECTION } from '../lib/permissions';
import { SHORTCUTS } from '../lib/shortcuts';
import enFiles from './content.en';
import itFiles from './content.it';
import { buildGuideDocument } from './docs';
import { buildGuide } from './index';
import { parseSections, type ParsedSection } from './parse';
import { renderGuideSection } from './render';

// Sicurezza di allineamento tra guida e interfaccia: se una di queste verifiche fallisce, la guida (o l'interfaccia) va aggiornata.
// Le regole di scrittura sono in .github/copilot-instructions.md (sezione 4).

const LANGS = { it: itFiles, en: enFiles } as const;
const sectionsOf = (lang: 'it' | 'en') => parseSections(LANGS[lang]);
const byId = (sections: ParsedSection[], id: string) => {
  const section = sections.find((item) => item.id === id);
  if (!section) throw new Error(`Guide section "${id}" not found`);
  return section;
};
const links = (source: string) => [...source.matchAll(/\]\(#([a-z0-9-]+)\)/g)].map((match) => match[1]);

describe('guide: IT and EN stay aligned', () => {
  it('has the same section files', () => {
    const names = (files: Record<string, string>) => Object.keys(files).map((path) => path.split('/').pop()).sort();
    expect(names(enFiles)).toEqual(names(itFiles));
    expect(names(itFiles).length).toBeGreaterThan(10);
  });

  it('has the same heading structure, ids, internal links and tables in every section', () => {
    const en = sectionsOf('en');
    for (const section of sectionsOf('it')) {
      const other = byId(en, section.id);
      const shape = (item: ParsedSection) => item.headings.map((heading) => `${heading.level}:${heading.localId ?? '-'}`);
      expect(shape(other), `headings of "${section.id}"`).toEqual(shape(section));
      expect(links(other.source).sort(), `internal links of "${section.id}"`).toEqual(links(section.source).sort());
      const tableRows = (item: ParsedSection) => item.source.split(/\r?\n/).filter((line) => line.startsWith('|')).length;
      expect(tableRows(other), `table rows of "${section.id}"`).toBe(tableRows(section));
    }
  });

  it.each(['it', 'en'] as const)('(%s) uses one h1 per file, at most h3, and an explicit id on every sub-heading', (lang) => {
    for (const section of sectionsOf(lang)) {
      const h1 = section.headings.filter((heading) => heading.level === 1);
      expect(h1, `h1 of "${section.id}"`).toHaveLength(1);
      expect(section.headings[0].level, `first heading of "${section.id}"`).toBe(1);
      expect(h1[0].localId, `h1 of "${section.id}" must not carry an id`).toBeNull();
      for (const heading of section.headings.filter((item) => item.level > 1)) {
        expect(heading.level, `${section.id}: "${heading.text}"`).toBeLessThanOrEqual(3);
        expect(heading.localId, `${section.id}: "${heading.text}" needs {#id}`).not.toBeNull();
      }
    }
  });

  it.each(['it', 'en'] as const)('(%s) uses unique anchors and only links to anchors that exist', (lang) => {
    const sections = sectionsOf(lang);
    const anchors = sections.flatMap((section) => section.headings.map((heading) => heading.anchor));
    expect(new Set(anchors).size).toBe(anchors.length);
    for (const section of sections) {
      for (const target of links(section.source)) {
        expect(anchors, `${section.id} links to #${target}`).toContain(target);
      }
    }
  });
});

describe('guide: screens index and references follow the interface', () => {
  // Percorsi dichiarati nel router (App.tsx); i segmenti opzionali (`:tab?`) producono entrambe le varianti
  const normalizeRoute = (path: string) =>
    '/' +
    path
      .split('/')
      .filter(Boolean)
      .map((part) => (part.startsWith(':') ? ':p' : part))
      .join('/');
  const routerPaths = new Set<string>();
  for (const match of appSource.matchAll(/<Route\s+path="([^"]+)"/g)) {
    if (match[1] === '*') continue;
    let variants: string[][] = [[]];
    for (const part of match[1].split('/').filter(Boolean)) {
      const optional = part.endsWith('?');
      const name = optional ? part.slice(0, -1) : part;
      const next = variants.map((variant) => [...variant, name]);
      variants = optional ? [...variants, ...next] : next;
    }
    for (const variant of variants) routerPaths.add(normalizeRoute(variant.join('/')));
  }

  it('finds the routes in the router', () => {
    expect(routerPaths.has('/planning')).toBe(true);
    expect(routerPaths.has('/projects/:p')).toBe(true);
    expect(routerPaths.has('/guide')).toBe(true);
  });

  it.each(['it', 'en'] as const)('(%s) only lists routes that exist in the router', (lang) => {
    const index = byId(sectionsOf(lang), 'screens-index');
    const mentioned = [...index.source.matchAll(/`(\/[A-Za-z0-9:_/-]*)`/g)].map((match) => match[1]);
    expect(mentioned.length).toBeGreaterThan(20);
    for (const route of mentioned) expect(routerPaths, `route ${route} of the screens index`).toContain(normalizeRoute(route));
  });

  it.each(['it', 'en'] as const)('(%s) documents every menu entry with its required permissions', (lang) => {
    const index = byId(sectionsOf(lang), 'screens-index');
    for (const item of MENU) {
      const row = index.source.split(/\r?\n/).find((line) => line.startsWith('|') && line.includes(`\`${item.to}\``));
      expect(row, `menu entry ${item.id} (${item.to}) missing from the screens index`).toBeDefined();
      for (const requirement of [...item.requires, ...(item.requiresAny ?? [])]) {
        expect(row, `permission ${requirement.key} of ${item.to}`).toContain(`\`${requirement.key}\``);
      }
    }
  });

  it.each(['it', 'en'] as const)('(%s) describes every permission key', (lang) => {
    const keys = byId(sectionsOf(lang), 'roles-permissions').source;
    for (const key of Object.values(SECTION)) expect(keys, `permission key ${key}`).toContain(`\`${key}\``);
  });

  it.each(['it', 'en'] as const)('(%s) lists every keyboard shortcut', (lang) => {
    const source = byId(sectionsOf(lang), 'getting-started').source;
    for (const key of Object.keys(SHORTCUTS)) expect(source, `shortcut g ${key}`).toContain(`<kbd>g</kbd> <kbd>${key}</kbd>`);
  });

  it.each(['it', 'en'] as const)('(%s) quotes UI labels («…») that exist in the interface dictionary', (lang) => {
    const labels = new Set(Object.values(DICTIONARIES[lang]).filter((value): value is string => typeof value === 'string'));
    for (const section of sectionsOf(lang)) {
      for (const match of section.source.matchAll(/«([^»\n]+)»/g)) {
        expect(labels.has(match[1]), `${section.id}: «${match[1]}» is not an interface label (${lang})`).toBe(true);
      }
    }
  });
});

describe('guide: rendering', () => {
  it.each(['it', 'en'] as const)('(%s) renders and sanitizes every section with its heading ids', (lang) => {
    for (const section of sectionsOf(lang)) {
      const html = renderGuideSection(section);
      expect(html.length, section.id).toBeGreaterThan(200);
      expect(html).not.toMatch(/<script|onerror=|onclick=|javascript:|\{#/i);
      for (const heading of section.headings) {
        expect(html, `${section.id}: ${heading.text}`).toContain(`id="${heading.anchor}"`);
      }
      // i collegamenti interni restano nella stessa scheda
      expect(html).not.toMatch(/href="#[^"]*"[^>]*target="_blank"/);
    }
  });

  it('removes scripts, handlers and unsafe links from guide Markdown', () => {
    const html = renderGuideSection({
      id: 'x',
      source: '# T\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1)) <b onclick="x()">ok</b> [web](https://example.com) [here](#x)',
    });
    expect(html).not.toMatch(/<script|onclick|javascript:/i);
    expect(html).toContain('<h2 id="x">T</h2>');
    expect(html).toMatch(/<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">web<\/a>/);
    expect(html).toContain('<a href="#x">here</a>');
  });
});

describe('guide: loading and fallback', () => {
  it('falls back to the Italian section when a translation is missing', () => {
    const total = Object.keys(itFiles).length;
    const partial = Object.fromEntries(Object.entries(enFiles).slice(0, 2));
    const guide = buildGuide('en', partial, itFiles);
    expect(guide.sections).toHaveLength(total);
    expect(guide.sections.filter((section) => section.fallback)).toHaveLength(total - 2);
    expect(guide.hasFallback).toBe(true);
    expect(buildGuide('it', itFiles).hasFallback).toBe(false);
  });
});

describe('guide: markdown copies under docs/', () => {
  // Rigenerare con `npm run guide:build` (cartella frontend) dopo ogni modifica ai sorgenti della guida
  const normalize = (text: string) => text.replace(/\r\n/g, '\n');
  it('docs/user-guide.it.md is up to date', () => {
    expect(normalize(docIt)).toBe(buildGuideDocument('it', itFiles));
  });
  it('docs/user-guide.en.md is up to date', () => {
    expect(normalize(docEn)).toBe(buildGuideDocument('en', enFiles));
  });
});
