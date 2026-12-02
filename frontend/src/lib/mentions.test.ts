import { describe, expect, it } from 'vitest';
import { activeMentionQuery, insertMention, mentionHandle, splitMentions, suggestMentions } from './mentions';

describe('splitMentions', () => {
  it('splits text into plain parts and @mentions, leaving trailing punctuation outside', () => {
    const parts = splitMentions('Ciao @Mario.Rossi, vedi con @anna. Scrivi a info@azienda.it', ['mario.rossi@x.it']);
    expect(parts.map((part) => [part.type, part.text])).toEqual([
      ['text', 'Ciao '],
      ['mention', '@Mario.Rossi'],
      ['text', ', vedi con '],
      ['mention', '@anna'],
      ['text', '. Scrivi a info@azienda.it'],
    ]);
  });

  it('marks as resolved only the mentions matching a user the backend resolved (local part or full email)', () => {
    const parts = splitMentions('@mario.rossi @sconosciuto @luca@azienda.it', ['Mario.Rossi@x.it', 'luca@azienda.it']);
    const mentions = parts.filter((part) => part.type === 'mention').map((part) => [part.text, part.resolved]);
    expect(mentions).toEqual([
      ['@mario.rossi', true],
      ['@sconosciuto', false],
      ['@luca@azienda.it', true],
    ]);
  });

  it('does not treat an email address as a mention', () => {
    expect(splitMentions('scrivi a mario@azienda.it').every((part) => part.type === 'text')).toBe(true);
  });
});

describe('mention autocomplete helpers', () => {
  it('detects the mention being typed before the caret', () => {
    expect(activeMentionQuery('Ciao @ma', 8)).toEqual({ query: 'ma', start: 5 });
    expect(activeMentionQuery('Ciao @', 6)).toEqual({ query: '', start: 5 });
    expect(activeMentionQuery('mail a@b', 8)).toBeNull();
    expect(activeMentionQuery('Ciao @ma rio', 12)).toBeNull();
  });

  it('inserts the chosen handle in place of the partial mention and moves the caret after it', () => {
    const text = 'Ciao @ma e basta';
    const query = activeMentionQuery(text, 8)!;
    expect(insertMention(text, 8, query, 'mario.rossi')).toEqual({ text: 'Ciao @mario.rossi  e basta', caret: 18 });
  });

  it('suggests users whose email starts with the typed text first', () => {
    const users = [{ email: 'anna.mario@x.it' }, { email: 'mario.rossi@x.it' }, { email: 'luca@x.it' }];
    expect(suggestMentions(users, 'mar').map((user) => user.email)).toEqual(['mario.rossi@x.it', 'anna.mario@x.it']);
    expect(suggestMentions(users, '').length).toBe(3);
    expect(mentionHandle('mario.rossi@x.it')).toBe('mario.rossi');
  });
});
