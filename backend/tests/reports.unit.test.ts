import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/lib/csv';
import { renderHtml, renderMarkdown, type Report } from '../src/lib/report';

describe('toCsv', () => {
  it('adds a BOM, quotes special characters and neutralizes formulas but keeps numbers', () => {
    const csv = toCsv(['a', 'b'], [['x,"y"', -5], ['=1+1', null], ['@cmd', true]]);
    expect(csv).toBe('\uFEFFa,b\r\n"x,""y""",-5\r\n\'=1+1,\r\n\'@cmd,true\r\n');
  });
});

describe('report renderers', () => {
  const report: Report = {
    title: 'A <b>',
    blocks: [
      { type: 'table', columns: ['c|1'], rows: [['x\ny <i>']] },
      { type: 'text', text: 'riga1\nriga2' },
    ],
  };

  it('escapes HTML in the email body', () => {
    const html = renderHtml(report);
    expect(html).toContain('A &lt;b&gt;');
    expect(html).toContain('x\ny &lt;i&gt;');
    expect(html).toContain('riga1<br>riga2');
    expect(html).not.toContain('<i>');
  });

  it('keeps Markdown tables on a single line per row', () => {
    expect(renderMarkdown(report)).toContain('| c\\|1 |\n| --- |\n| x y <i> |');
  });
});
