import PDFDocument from 'pdfkit';
import { describe, expect, it } from 'vitest';
import { columnWidths, pdfSafeText, renderPdf, wrapText } from '../src/lib/pdf';
import type { ReportLang } from '../src/lib/report';
import { stressReports } from './pdfFixtures';
import { extractLayout, findOutsideMargins, findOverlaps } from './pdfLayout';

describe('PDF layout (stress data)', () => {
  const cases = (['resource', 'project', 'task'] as const).flatMap((kind) =>
    (['it', 'en'] as ReportLang[]).map((lang) => [kind, lang] as const),
  );

  it.each(cases)('%s report (%s): no overlapping text, everything inside the margins', async (kind, lang) => {
    const pdf = await renderPdf(stressReports()[kind], lang);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

    const layout = await extractLayout(pdf);
    expect(layout.pageCount).toBeGreaterThan(3);
    expect(layout.runs.length).toBeGreaterThan(200);
    expect(findOverlaps(layout.runs).map(([a, b]) => `p${a.page}: "${a.text}" x "${b.text}"`)).toEqual([]);
    expect(findOutsideMargins(layout, 40).map((run) => `p${run.page}: "${run.text}"`)).toEqual([]);

    // Ogni pagina ha un contenuto oltre al piè di pagina (nessuna pagina bianca) e il piè di pagina numera "N / M"
    const label = lang === 'it' ? 'Pagina' : 'Page';
    for (let page = 1; page <= layout.pageCount; page += 1) {
      const texts = layout.runs.filter((run) => run.page === page).map((run) => run.text);
      expect(texts.length).toBeGreaterThan(2);
      expect(texts.join(' ')).toContain(`${label} ${page} / ${layout.pageCount}`);
    }
    const all = layout.runs.map((run) => run.text).join(' ');
    expect(all).toContain('città');
  });

  it('repeats the table header on each page the table spans', async () => {
    const layout = await extractLayout(await renderPdf(stressReports().project, 'it'));
    const pagesWithHeader = new Set(layout.runs.filter((run) => run.text === 'Completamento').map((run) => run.page));
    expect(pagesWithHeader.size).toBeGreaterThan(1);
  });

  it('copes with empty reports, a single huge cell and characters outside the font alphabet', async () => {
    const huge = 'parola '.repeat(5000);
    const pdf = await renderPdf(
      {
        title: 'Titolo ✓ 日本語',
        blocks: [
          { type: 'table', columns: ['A', 'B'], rows: [[huge, 'x'.repeat(2000)]] },
          { type: 'table', columns: ['A'], rows: [] },
          { type: 'text', text: '' },
        ],
      },
      'en',
    );
    const layout = await extractLayout(pdf);
    expect(findOverlaps(layout.runs)).toEqual([]);
    expect(findOutsideMargins(layout, 40)).toEqual([]);
    expect(layout.runs.some((run) => run.text.includes('Titolo ? ???'))).toBe(true);
  });
});

describe('PDF text helpers', () => {
  const doc = new PDFDocument({ size: 'A4' });
  doc.font('Helvetica').fontSize(8);

  it('replaces characters outside WinAnsi and removes control characters', () => {
    expect(pdfSafeText('à€\u0000x\u00ady😀')).toBe('à€ xy?');
    expect(pdfSafeText('a\r\nb\tc')).toBe('a\nb    c');
  });

  it('wraps on spaces and breaks words wider than the column', () => {
    const width = 60;
    const lines = wrapText(doc, `uno due tre ${'x'.repeat(80)} fine\n\nultima`, width);
    expect(lines.length).toBeGreaterThan(4);
    for (const line of lines) expect(doc.widthOfString(line)).toBeLessThanOrEqual(width + 0.01);
    expect(lines).toContain('');
    expect(lines.join('').replace(/ /g, '')).toBe(`unoduetre${'x'.repeat(80)}fineultima`);
  });

  it('assigns column widths that add up to the table width and never shrink short columns', () => {
    const widths = columnWidths(doc, ['Data', 'Testo'], [['2027-03-01', 'lorem ipsum '.repeat(40)]], 500);
    expect(widths.reduce((sum, w) => sum + w, 0)).toBeCloseTo(500, 3);
    expect(widths[0]).toBeGreaterThanOrEqual(doc.widthOfString('2027-03-01') + 6);
  });
});
