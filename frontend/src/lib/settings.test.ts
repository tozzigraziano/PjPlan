import { describe, expect, it } from 'vitest';
import { parseDailyHours, rootsFromText, rootsToText } from './settings';

describe('allowed source folders text', () => {
  it('parses one folder per line, ignoring blanks, surrounding spaces and duplicates', () => {
    expect(rootsFromText('C:\\docs\\ \r\n\n  D:\\share\\files\nC:\\docs\\\n   ')).toEqual(['C:\\docs\\', 'D:\\share\\files']);
    expect(rootsFromText('')).toEqual([]);
  });

  it('round-trips through the textarea', () => {
    const roots = ['C:\\a', 'D:\\b'];
    expect(rootsFromText(rootsToText(roots))).toEqual(roots);
    expect(rootsToText([])).toBe('');
  });
});

describe('daily hours input', () => {
  it('accepts numbers between 0.5 and 24 with comma or dot', () => {
    expect(parseDailyHours('8')).toBe(8);
    expect(parseDailyHours(' 7,5 ')).toBe(7.5);
    expect(parseDailyHours('24')).toBe(24);
  });

  it('rejects empty, out of range or malformed values', () => {
    for (const text of ['', '0', '0,4', '24.5', 'abc', '-8', '8h']) expect(parseDailyHours(text)).toBeNull();
  });
});
