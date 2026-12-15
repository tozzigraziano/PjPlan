import { describe, expect, it } from 'vitest';
import { clipboardToMarkdown, htmlToMarkdown, pasteInto, tsvToMarkdown } from './pasteMarkdown';

describe('htmlToMarkdown', () => {
  it('converts an Excel selection (HTML table) into a Markdown table', () => {
    const html =
      '<html><head><style>td{mso-number-format:General}</style></head><body><!--StartFragment--><table><col width=64><tr><td>Voce</td><td>Ore</td></tr><tr><td>Montaggio</td><td>8</td></tr><tr><td>Collaudo | finale</td><td></td></tr></table><!--EndFragment--></body></html>';
    expect(htmlToMarkdown(html)).toBe('| Voce | Ore |\n| --- | --- |\n| Montaggio | 8 |\n| Collaudo \\| finale |  |');
  });

  it('converts an email: headings, emphasis, links, lists and quotes', () => {
    const html =
      '<div><h2>Verbale</h2><p>Ciao <b>team</b>, vedi <a href="https://example.com/doc">il documento</a> e <i>conferma</i>.</p>' +
      '<ul><li>Primo</li><li>Secondo<ol><li>Annidato</li></ol></li></ul><blockquote><p>Citazione</p></blockquote></div>';
    expect(htmlToMarkdown(html)).toBe(
      '## Verbale\n\nCiao **team**, vedi [il documento](https://example.com/doc) e *conferma*.\n\n- Primo\n- Secondo\n  1. Annidato\n\n> Citazione',
    );
  });

  it('keeps layout tables of emails as plain text and drops unsafe links', () => {
    const html = '<table><tr><td><p>Prima riga</p></td></tr><tr><td><a href="javascript:alert(1)">clicca</a></td></tr></table><b>x</b>';
    const markdown = htmlToMarkdown(html);
    expect(markdown).toBe('Prima riga\n\nclicca\n\n**x**');
  });

  it('understands styled spans (Google Docs, Word) and ignores bold:normal wrappers', () => {
    const html = '<b style="font-weight:normal"><span style="font-weight:700">grassetto</span> e <span style="font-style:italic">corsivo</span> normale</b>';
    expect(htmlToMarkdown(html)).toBe('**grassetto** e *corsivo* normale');
  });

  it('renders code blocks and escapes characters that would become Markdown', () => {
    expect(htmlToMarkdown('<pre>a *b*\nc</pre>')).toBe('```\na *b*\nc\n```');
    expect(htmlToMarkdown('<p>2 * 3 <em>ok</em></p>')).toBe('2 \\* 3 *ok*');
  });

  it('returns null for HTML without formatting so the plain text is pasted untouched', () => {
    expect(htmlToMarkdown('<div style="font-weight:normal"><div><span>riga 1</span></div><div><span>riga 2</span></div></div>')).toBeNull();
    expect(htmlToMarkdown('')).toBeNull();
  });
});

describe('tsvToMarkdown / clipboardToMarkdown', () => {
  it('turns tab-separated text into a table, but only when every row has the same columns', () => {
    expect(tsvToMarkdown('A\tB\r\n1\t2\r\n')).toBe('| A | B |\n| --- | --- |\n| 1 | 2 |');
    expect(tsvToMarkdown('A\tB\n1')).toBeNull();
    expect(tsvToMarkdown('solo testo\naltra riga')).toBeNull();
    expect(tsvToMarkdown('A\tB')).toBeNull();
  });

  it('prefers the HTML and falls back to tab-separated text', () => {
    expect(clipboardToMarkdown({ html: '<b>x</b>', text: 'x' })).toBe('**x**');
    expect(clipboardToMarkdown({ html: '', text: 'A\tB\n1\t2' })).toBe('| A | B |\n| --- | --- |\n| 1 | 2 |');
    expect(clipboardToMarkdown({ html: '', text: 'testo normale' })).toBeNull();
  });
});

describe('pasteInto', () => {
  it('replaces the selection and separates multi-line blocks with blank lines', () => {
    expect(pasteInto('ciao', 4, 4, '**x**')).toEqual({ text: 'ciao**x**', caret: 9 });
    const table = '| A |\n| --- |';
    expect(pasteInto('Intro\nFine', 5, 5, table).text).toBe(`Intro\n\n${table}\n\nFine`);
    expect(pasteInto('', 0, 0, table)).toEqual({ text: table, caret: table.length });
  });
});
