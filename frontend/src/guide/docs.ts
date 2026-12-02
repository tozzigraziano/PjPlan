// Generazione del manuale come singolo file Markdown (docs/user-guide.<lingua>.md) dagli stessi sorgenti della guida in-app.
import { HEADING_ID_SUFFIX, parseSections, anchorId, type ParsedSection } from './parse.ts';

export type GuideLanguage = 'it' | 'en';

const HEADER: Record<GuideLanguage, { title: string; toc: string; note: string }> = {
  it: {
    title: 'Project Planner – Guida utente e manuale applicativo',
    toc: 'Indice',
    note: 'Documento generato da `frontend/src/guide/it/*.md` con `npm run guide:build` (cartella `frontend/`): non modificarlo a mano, modifica i sorgenti. La stessa guida è consultabile nell\'applicazione alla pagina `/guide`.',
  },
  en: {
    title: 'Project Planner – User Guide and Application Manual',
    toc: 'Contents',
    note: 'Document generated from `frontend/src/guide/en/*.md` with `npm run guide:build` (in the `frontend/` folder): do not edit it by hand, edit the sources. The same guide is available inside the application at the `/guide` page.',
  },
};

const FENCE = /^\s*(```|~~~)/;
const ATX = /^(#{1,6})(\s+.*)$/;

/** Sezione → Markdown con intestazioni abbassate di un livello e ancore HTML esplicite al posto dei `{#id}`. */
function renderSection(section: ParsedSection): string {
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of section.source.replace(/\r\n/g, '\n').split('\n')) {
    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) fence = fence === null ? fenceMatch[1] : fence === fenceMatch[1] ? null : fence;
    const heading = fence === null ? ATX.exec(line) : null;
    if (!heading) {
      out.push(line);
      continue;
    }
    const level = heading[1].length;
    const idMatch = HEADING_ID_SUFFIX.exec(heading[2]);
    const anchor = level === 1 ? section.id : idMatch ? anchorId(section.id, idMatch[1]) : null;
    if (anchor) out.push(`<a id="${anchor}"></a>`, '');
    out.push(`${'#'.repeat(Math.min(6, level + 1))}${heading[2].replace(HEADING_ID_SUFFIX, '')}`);
  }
  return out.join('\n').trim();
}

export function buildGuideDocument(lang: GuideLanguage, files: Record<string, string>): string {
  const labels = HEADER[lang];
  const sections = parseSections(files);
  const toc = sections.map((section) => `- [${section.title}](#${section.id})`).join('\n');
  return `${[`# ${labels.title}`, `> ${labels.note}`, `## ${labels.toc}`, toc, ...sections.map(renderSection)].join('\n\n')}\n`;
}
