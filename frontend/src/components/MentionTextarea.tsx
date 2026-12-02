import { useRef, useState, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n';
import { activeMentionQuery, insertMention, mentionHandle, suggestMentions } from '../lib/mentions';

interface MentionTextareaProps {
  value: string;
  onChange: (value: string) => void;
  /** Utenti menzionabili (attivi): senza elenco non c'è autocompletamento ma la regola di digitazione resta valida. */
  users: readonly { id: number; email: string }[];
  label: string;
  hint?: string;
  rows?: number;
  autoFocus?: boolean;
  id?: string;
}

/** Textarea con autocompletamento delle @menzioni: digitando "@" + inizio dell'email si propongono gli utenti. */
export function MentionTextarea({ value, onChange, users, label, hint, rows = 3, autoFocus, id }: MentionTextareaProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const query = dismissed ? null : activeMentionQuery(value, caret);
  const suggestions = query ? suggestMentions(users, query.query) : [];
  const listId = `${id ?? 'mention'}-suggestions`;
  const active = Math.min(highlight, Math.max(0, suggestions.length - 1));

  const pick = (email: string) => {
    if (!query) return;
    const next = insertMention(value, caret, query, mentionHandle(email));
    onChange(next.text);
    setCaret(next.caret);
    setHighlight(0);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlight((active + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight((active - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      pick(suggestions[active].email);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      setDismissed(true);
    }
  };

  return (
    <div className="field mention-field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        ref={ref}
        value={value}
        rows={rows}
        autoFocus={autoFocus}
        aria-controls={suggestions.length > 0 ? listId : undefined}
        aria-autocomplete="list"
        onChange={(event) => {
          onChange(event.target.value);
          setCaret(event.target.selectionStart);
          setDismissed(false);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={onKeyDown}
      />
      {suggestions.length > 0 && (
        <ul className="mention-suggestions" id={listId} role="listbox" aria-label={t('comments.mentionSuggestions')}>
          {suggestions.map((user, index) => (
            <li key={user.id} role="option" aria-selected={index === active}>
              <button type="button" className={index === active ? 'active' : undefined} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(user.email)}>
                <strong>@{mentionHandle(user.email)}</strong> <span className="text-muted">{user.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}
