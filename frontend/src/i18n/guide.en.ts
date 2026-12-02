import type { guideIt } from './guide.it';

// Dizionario inglese della pagina "Guida utente": deve contenere tutte le chiavi di guide.it.ts (verificato dal compilatore).
export const guideEn: Record<keyof typeof guideIt, string> = {
  'guide.open': 'Open the user guide',
  'guide.title': 'User guide',
  'guide.subtitle': 'Application manual: operating flows, roles, slot planning, time logging and reports.',
  'guide.search': 'Search the guide',
  'guide.searchPlaceholder': 'Search the guide…',
  'guide.clearSearch': 'Clear search',
  'guide.resultsCount': 'Sections found: {count}',
  'guide.noResults': 'No section matches "{query}".',
  'guide.toc': 'Guide contents',
  'guide.tocToggle': 'Contents',
  'guide.sectionToc': 'In this section',
  'guide.print': 'Print',
  'guide.backToTop': 'Back to top',
  'guide.fallbackNotice': 'Some sections are not yet available in this language and are shown in Italian.',
  'guide.loadError': 'Unable to load the guide.',
};
