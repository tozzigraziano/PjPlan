import { useRef, type ClipboardEvent, type TextareaHTMLAttributes } from 'react';
import { clipboardToMarkdown, pasteInto } from '../lib/pasteMarkdown';

interface MarkdownTextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  value: string;
  onValueChange: (value: string) => void;
}

/**
 * Textarea per campi Markdown: incollando da applicazioni esterne (email, Excel, Word, pagine web) il contenuto
 * formattato è convertito in Markdown (titoli, elenchi, tabelle, grassetto, link); il testo semplice resta invariato.
 */
export function MarkdownTextarea({ value, onValueChange, onPaste, maxLength, ...rest }: MarkdownTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    onPaste?.(event);
    if (event.defaultPrevented || !event.clipboardData) return;
    const markdown = clipboardToMarkdown({ html: event.clipboardData.getData('text/html'), text: event.clipboardData.getData('text/plain') });
    if (markdown === null) return;
    const field = event.currentTarget;
    const { text, caret } = pasteInto(value, field.selectionStart, field.selectionEnd, markdown);
    if (maxLength !== undefined && text.length > maxLength) return;
    event.preventDefault();
    onValueChange(text);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(caret, caret);
    });
  };

  return <textarea {...rest} ref={ref} value={value} maxLength={maxLength} onChange={(event) => onValueChange(event.target.value)} onPaste={handlePaste} />;
}
