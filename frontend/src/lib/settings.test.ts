import { describe, expect, it } from 'vitest';
import { rootsFromText, rootsToText } from './settings';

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
