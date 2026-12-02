import { describe, expect, it } from 'vitest';
import { findRanges, highlightHtml, normalize, searchGuide, searchTerms } from './search';
import { parseSection } from './parse';

const sections = [
  parseSection('01-alpha.md', '# Pianificazione degli slot\n\n## Eccezioni {#exceptions}\n\nPer lavorare di sabato attiva l\'eccezione.\n'),
  parseSection('02-beta.md', '# Consuntivo\n\n## Ore {#hours}\n\nLe ore lavorate si registrano nel consuntivo.\n'),
];

describe('guide search', () => {
  it('ignores case and accents', () => {
    expect(normalize('Pianificazióne')).toBe('pianificazione');
    expect(searchTerms('  Slot  Eccezioni ')).toEqual(['slot', 'eccezioni']);
  });

  it('requires every term and puts title hits first', () => {
    expect(searchGuide(sections, 'sabato eccezione').map((result) => result.id)).toEqual(['alpha']);
    expect(searchGuide(sections, 'consuntivo').map((result) => result.id)).toEqual(['beta']);
    expect(searchGuide(sections, 'xyz')).toEqual([]);
    expect(searchGuide(sections, '   ')).toEqual([]);
  });

  it('reports the matching sub-headings and a snippet', () => {
    const [result] = searchGuide(sections, 'eccezioni');
    expect(result.headings).toEqual([{ anchor: 'alpha-exceptions', text: 'Eccezioni' }]);
    expect(result.snippet).toContain('eccezione');
  });

  it('highlights matches in text nodes only', () => {
    const html = highlightHtml('<p>Slot e <code>slot_id</code> in <a href="#slot">Slotted</a></p>', ['slot']);
    expect(html).toContain('<mark>Slot</mark> e');
    expect(html).toContain('<mark>slot</mark>_id');
    expect(html).toContain('href="#slot"');
    expect(findRanges('Città città', ['citta'])).toEqual([
      { start: 0, end: 5 },
      { start: 6, end: 11 },
    ]);
  });
});
