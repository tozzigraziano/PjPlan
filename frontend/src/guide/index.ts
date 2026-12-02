import type { Lang } from '../stores/ui';
import { parseSections, type ParsedSection } from './parse';

export interface GuideSection extends ParsedSection {
  /** true se la sezione manca nella lingua richiesta ed è mostrata nella lingua di riserva (italiano). */
  fallback: boolean;
}

export interface Guide {
  lang: Lang;
  sections: GuideSection[];
  /** true se almeno una sezione è in lingua di riserva. */
  hasFallback: boolean;
}

const FALLBACK_LANG: Lang = 'it';

/** Sezioni nella lingua richiesta; quelle mancanti vengono prese dalla lingua di riserva (italiano), mantenendo l'ordine. */
export function buildGuide(lang: Lang, files: Record<string, string>, fallbackFiles: Record<string, string> = files): Guide {
  const own = new Map(parseSections(files).map((section) => [section.id, section]));
  const sections = parseSections(fallbackFiles).map((base): GuideSection => {
    const translated = own.get(base.id);
    return translated ? { ...translated, order: base.order, fallback: false } : { ...base, fallback: lang !== FALLBACK_LANG };
  });
  return { lang, sections, hasFallback: sections.some((section) => section.fallback) };
}

/** Carica i sorgenti della lingua (chunk separato) e costruisce la guida. */
export async function loadGuide(lang: Lang): Promise<Guide> {
  const fallback = (await import('./content.it')).default;
  if (lang === FALLBACK_LANG) return buildGuide(lang, fallback);
  const files = (await import('./content.en')).default;
  return buildGuide(lang, files, fallback);
}
