import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('renders GFM markdown', () => {
    const html = renderMarkdown('# Titolo\n\n- uno\n- due\n\n**forte**');
    expect(html).toContain('<h1>');
    expect(html).toContain('<li>uno</li>');
    expect(html).toContain('<strong>forte</strong>');
  });

  it('returns an empty string for empty input', () => {
    expect(renderMarkdown(null)).toBe('');
    expect(renderMarkdown('   ')).toBe('');
  });

  it('strips scripts, event handlers, iframes and remote images', () => {
    const html = renderMarkdown(
      'ok <script>alert(1)</script> <img src="http://evil/x.png" onerror="alert(2)"> <iframe src="http://evil"></iframe> <b onclick="alert(3)">b</b>',
    );
    expect(html).not.toMatch(/<script|<img|<iframe|onerror|onclick|alert\(/i);
    expect(html).toContain('<b>b</b>');
  });

  it('keeps in-app anchors and routes in the same tab only when internal links are enabled', () => {
    const source = '[ancora](#sezione) [pagina](/planning) [fuori](https://example.com)';
    const plain = renderMarkdown(source);
    expect(plain).toMatch(/<a href="#sezione" target="_blank"/);
    const internal = renderMarkdown(source, { internalLinks: true });
    expect(internal).toContain('<a href="#sezione">ancora</a>');
    expect(internal).toContain('<a href="/planning">pagina</a>');
    expect(internal).toMatch(/<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">fuori<\/a>/);
    // il flag non resta attivo per le chiamate successive
    expect(renderMarkdown(source)).toMatch(/<a href="#sezione" target="_blank"/);
  });

  it('drops javascript: links and opens safe links in a new tab without referrer', () => {
    const html = renderMarkdown('[bad](javascript:alert(1)) e [ok](https://example.com/x)');
    expect(html).not.toMatch(/javascript:/i);
    expect(html).toMatch(/<a href="https:\/\/example\.com\/x" target="_blank" rel="noopener noreferrer">ok<\/a>/);
  });
});
