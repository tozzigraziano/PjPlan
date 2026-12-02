import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CommentText } from './CommentText';
import { Markdown } from './Markdown';

describe('CommentText', () => {
  it('highlights @mentions and distinguishes the ones resolved to users', () => {
    render(<CommentText content="Ciao @mario.rossi e @fantasma, grazie" mentions={[{ user_id: 2, email: 'mario.rossi@x.it' }]} />);
    const marks = screen.getAllByTestId('mention');
    expect(marks.map((mark) => mark.textContent)).toEqual(['@mario.rossi', '@fantasma']);
    expect(marks[0]).toHaveClass('mention-resolved');
    expect(marks[1]).not.toHaveClass('mention-resolved');
  });

  it('renders user text as text, never as HTML', () => {
    render(<CommentText content={'<img src=x onerror=alert(1)> @a'} mentions={[]} />);
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText(/<img src=x/)).toBeInTheDocument();
  });
});

describe('Markdown', () => {
  it('renders sanitized markdown and a dash when empty', () => {
    const { container, rerender } = render(<Markdown source={'**ok** <script>window.hacked = 1</script>'} />);
    expect(container.querySelector('strong')).toHaveTextContent('ok');
    expect(container.querySelector('script')).toBeNull();
    rerender(<Markdown source="" />);
    expect(container).toHaveTextContent('—');
  });
});
