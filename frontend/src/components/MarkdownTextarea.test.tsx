import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownTextarea } from './MarkdownTextarea';

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <MarkdownTextarea aria-label="notes" value={value} onValueChange={setValue} />;
}

const paste = (field: HTMLElement, data: Record<string, string>) =>
  fireEvent.paste(field, { clipboardData: { getData: (type: string) => data[type] ?? '' } });

describe('MarkdownTextarea', () => {
  it('converts pasted HTML tables and formatting to Markdown', () => {
    render(<Harness initial="Note:" />);
    const field = screen.getByLabelText('notes') as HTMLTextAreaElement;
    field.setSelectionRange(5, 5);
    paste(field, { 'text/html': '<table><tr><td>A</td><td>B</td></tr><tr><td>1</td><td>2</td></tr></table>', 'text/plain': 'A\tB\n1\t2' });
    expect(field.value).toBe('Note:\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
  });

  it('leaves plain text to the browser and keeps typing working', () => {
    render(<Harness />);
    const field = screen.getByLabelText('notes') as HTMLTextAreaElement;
    expect(paste(field, { 'text/plain': 'solo testo' })).toBe(true);
    fireEvent.change(field, { target: { value: 'abc' } });
    expect(field.value).toBe('abc');
  });
});
