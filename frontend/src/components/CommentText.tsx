import { splitMentions } from '../lib/mentions';
import type { CommentMention } from '../api/types';

/** Testo di un commento (non Markdown) con le @menzioni evidenziate; quelle risolte dal backend sono marcate. */
export function CommentText({ content, mentions }: { content: string; mentions: readonly CommentMention[] }) {
  const parts = splitMentions(
    content,
    mentions.map((mention) => mention.email),
  );
  return (
    <p className="pre-wrap comment-text">
      {parts.map((part, index) =>
        part.type === 'mention' ? (
          <mark key={index} className={part.resolved ? 'mention mention-resolved' : 'mention'} data-testid="mention">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </p>
  );
}
