import { useMemo } from 'react';
import { renderMarkdown } from '../lib/markdown';

/** Markdown renderizzato e sanificato (vedi lib/markdown.ts). */
export function Markdown({ source, className }: { source: string | null | undefined; className?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  if (!html) return <span className="text-muted">—</span>;
  return <div className={className ? `markdown ${className}` : 'markdown'} dangerouslySetInnerHTML={{ __html: html }} />;
}
