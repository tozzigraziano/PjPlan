import { describe, expect, it, vi } from 'vitest';
import { slotExportParams } from './slots';
import { parseImportFile } from './importFile';
import { lineCost, offerTotals } from './offers';
import {
  buildMailto,
  copyHtmlToClipboard,
  htmlToPlainText,
  prepareEmail,
  REPORT_SECTIONS,
  reportParams,
} from './report';

describe('reportParams', () => {
  it('serialises the selected sections in canonical order, keeping only those allowed for the report kind', () => {
    expect(reportParams('projects', { sections: ['comments', 'hours', 'absences'], lang: 'en' })).toEqual({ sections: 'hours,comments', lang: 'en' });
    expect(reportParams('tasks', { sections: [...REPORT_SECTIONS.tasks], lang: 'it' })).toEqual({ sections: 'hours,assignments,comments,attachments', lang: 'it' });
  });

  it('adds the date range only for resource reports and returns null without any content', () => {
    expect(reportParams('resources', { sections: ['assignments', 'travel_blocks'], lang: 'it', from: '2027-03-01', to: '2027-03-31' })).toEqual({
      sections: 'assignments,travel_blocks',
      lang: 'it',
      from: '2027-03-01',
      to: '2027-03-31',
    });
    expect(reportParams('projects', { sections: ['hours'], lang: 'it', from: '2027-03-01' })).toEqual({ sections: 'hours', lang: 'it' });
    expect(reportParams('projects', { sections: [], lang: 'it' })).toBeNull();
    expect(reportParams('resources', { sections: ['tasks'], lang: 'it' })).toBeNull();
  });
});

describe('mailto and clipboard helpers', () => {
  it('builds a mailto with comma separated recipients and an encoded subject', () => {
    expect(buildMailto(['a@x.it', 'b.c@y.com'], 'Progetto: Impianto & test')).toBe('mailto:a@x.it,b.c@y.com?subject=Progetto%3A%20Impianto%20%26%20test');
    expect(buildMailto([], 'S')).toBe('mailto:?subject=S');
  });

  it('derives a readable plain text from the report HTML', () => {
    const text = htmlToPlainText('<h1>Titolo</h1><table><tr><th>A</th><td>1</td></tr></table><p>Fine<br>riga</p>');
    expect(text).toContain('Titolo');
    expect(text).toMatch(/A\s+1/);
    expect(text).toContain('Fine\nriga');
  });

  it('writes text/html with a text/plain fallback to the clipboard', async () => {
    const items: Record<string, Blob>[] = [];
    vi.stubGlobal(
      'ClipboardItem',
      class {
        constructor(data: Record<string, Blob>) {
          items.push(data);
        }
      },
    );
    const write = vi.fn().mockResolvedValue(undefined);
    expect(await copyHtmlToClipboard('<p>Ciao</p>', { write })).toBe(true);
    expect(Object.keys(items[0]).sort()).toEqual(['text/html', 'text/plain']);
    expect(await items[0]['text/html'].text()).toBe('<p>Ciao</p>');
    expect((await items[0]['text/plain'].text()).trim()).toBe('Ciao');
    vi.unstubAllGlobals();
  });

  it('falls back to writeText, and reports failure when the clipboard is unavailable or denied', async () => {
    vi.stubGlobal('ClipboardItem', undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyHtmlToClipboard('<p>Ciao</p>', { writeText })).toBe(true);
    expect(writeText).toHaveBeenCalledWith('Ciao');
    expect(await copyHtmlToClipboard('<p>x</p>', { writeText: vi.fn().mockRejectedValue(new Error('denied')) })).toBe(false);
    expect(await copyHtmlToClipboard('<p>x</p>', undefined)).toBe(false);
    vi.unstubAllGlobals();
  });

  it('prepareEmail copies the HTML and opens the mailto even when the clipboard fails', async () => {
    const open = vi.fn();
    const payload = { subject: 'Report: P', recipients: ['a@x.it'], html: '<p>x</p>' };
    const failed = await prepareEmail(payload, { clipboard: undefined, open });
    expect(failed).toEqual({ copied: false, mailto: 'mailto:a@x.it?subject=Report%3A%20P', recipients: 1 });
    expect(open).toHaveBeenCalledWith('mailto:a@x.it?subject=Report%3A%20P');
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('ClipboardItem', undefined);
    expect((await prepareEmail(payload, { clipboard: { writeText }, open })).copied).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe('offer totals', () => {
  it('computes line costs and totals rounded to 2 decimals', () => {
    expect(lineCost({ estimated_hours: 3, unit_cost: 12.35 })).toBe(37.05);
    const totals = offerTotals([
      { estimated_hours: 10, unit_cost: 50 },
      { estimated_hours: 2.5, unit_cost: 33.3 },
      { estimated_hours: 0, unit_cost: 99 },
    ]);
    expect(totals).toEqual({ hours: 12.5, cost: 583.25 });
    expect(offerTotals([])).toEqual({ hours: 0, cost: 0 });
  });
});

describe('slot export parameters', () => {
  const range = { start: '2027-03-01', end: '2027-03-07' };
  it('maps the planner filters to the export query', () => {
    expect(slotExportParams({ project: '4', resources: [9], range, onlyVisibleRange: true })).toEqual({ project_id: 4, resource_id: 9, from: '2027-03-01', to: '2027-03-07' });
    expect(slotExportParams({ project: '', resources: [1, 2], range, onlyVisibleRange: false })).toEqual({});
  });
});

describe('parseImportFile', () => {
  const dump = { format: 'pjplan-export', version: 1, projects: [{}, {}], clients: [{}], exported_at: 'x' };
  it('accepts an export dump (also wrapped in the API envelope) and counts its entities', () => {
    for (const text of [JSON.stringify(dump), JSON.stringify({ data: dump, error: null })]) {
      const parsed = parseImportFile(text);
      expect(parsed).toMatchObject({ ok: true, version: 1, entities: { projects: 2, clients: 1 } });
    }
  });

  it('rejects invalid JSON, non objects, other formats and unsupported versions', () => {
    expect(parseImportFile('{oops')).toEqual({ ok: false, error: 'invalid_json' });
    expect(parseImportFile('[1]')).toEqual({ ok: false, error: 'not_object' });
    expect(parseImportFile(JSON.stringify({ format: 'other', version: 1 }))).toEqual({ ok: false, error: 'bad_format' });
    expect(parseImportFile(JSON.stringify({ ...dump, version: 2 }))).toEqual({ ok: false, error: 'bad_version' });
  });
});
