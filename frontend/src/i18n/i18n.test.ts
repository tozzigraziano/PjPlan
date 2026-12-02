import { describe, expect, it } from 'vitest';
import { en } from './en';
import { it as itDict } from './it';
import { translate } from './index';

describe('translate', () => {
  const dictionaries = {
    it: { greeting: 'Ciao {name}', onlyIt: 'Solo italiano' },
    en: { greeting: 'Hello {name}' },
  };

  it('uses the requested language and interpolates parameters', () => {
    expect(translate(dictionaries, 'en', 'greeting', { name: 'Ada' })).toBe('Hello Ada');
    expect(translate(dictionaries, 'it', 'greeting', { name: 'Ada' })).toBe('Ciao Ada');
  });

  it('falls back to Italian, then to the key itself', () => {
    expect(translate(dictionaries, 'en', 'onlyIt')).toBe('Solo italiano');
    expect(translate(dictionaries, 'en', 'missing.key')).toBe('missing.key');
    expect(translate(dictionaries, 'fr', 'greeting', { name: 'Ada' })).toBe('Ciao Ada');
  });

  it('leaves unknown placeholders untouched', () => {
    expect(translate(dictionaries, 'en', 'greeting', { other: 1 })).toBe('Hello {name}');
  });

  it('keeps the IT and EN dictionaries aligned with non-empty strings', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(itDict).sort());
    expect(Object.values(en).every((value) => value.trim().length > 0)).toBe(true);
  });
});
