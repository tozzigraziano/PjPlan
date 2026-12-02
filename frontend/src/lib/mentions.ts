// Regola delle @menzioni (la stessa del backend, backend/src/lib/mentions.ts): "@" seguito dalla parte locale
// dell'email dell'utente ("@mario.rossi" per mario.rossi@azienda.it) o dall'email completa, senza distinzione di
// maiuscole. "@" deve essere a inizio testo o dopo spazio/punteggiatura; la punteggiatura finale non fa parte della
// menzione. Una parte locale condivisa da più utenti è ambigua: il backend la ignora.
const MENTION_SOURCE = String.raw`(?<![A-Za-z0-9._+@-])@([A-Za-z0-9][A-Za-z0-9._+-]*(?:@[A-Za-z0-9][A-Za-z0-9.-]*[A-Za-z0-9])?)`;

export interface TextPart {
  type: 'text' | 'mention';
  /** Testo così come digitato (per le menzioni include la "@"). */
  text: string;
  /** Solo per le menzioni: true se corrisponde a un utente realmente menzionato dal backend. */
  resolved?: boolean;
}

/** Token normalizzato (minuscolo, senza punteggiatura finale) di una menzione trovata nel testo. */
function normalizeToken(raw: string): string {
  return raw.replace(/[._+-]+(?=$|@)/g, '').toLowerCase();
}

/**
 * Divide il testo in parti normali e menzioni. `resolvedEmails` sono le email degli utenti menzionati restituite
 * dal backend: una menzione è "risolta" se il token coincide con l'email o con la sua parte locale.
 */
export function splitMentions(content: string, resolvedEmails: readonly string[] = []): TextPart[] {
  const resolved = new Set(resolvedEmails.map((email) => email.toLowerCase()));
  const resolvedLocals = new Set([...resolved].map((email) => email.split('@')[0]));
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of content.matchAll(new RegExp(MENTION_SOURCE, 'g'))) {
    const token = normalizeToken(match[1]);
    if (!token) continue;
    // La punteggiatura finale resta testo normale: la menzione termina alla fine del token normalizzato
    const trailing = match[1].includes('@') ? 0 : /[._+-]*$/.exec(match[1])![0].length;
    const mentionLength = 1 + match[1].length - trailing;
    const start = match.index;
    if (start > last) parts.push({ type: 'text', text: content.slice(last, start) });
    parts.push({
      type: 'mention',
      text: content.slice(start, start + mentionLength),
      resolved: token.includes('@') ? resolved.has(token) : resolvedLocals.has(token),
    });
    last = start + mentionLength;
  }
  if (last < content.length) parts.push({ type: 'text', text: content.slice(last) });
  return parts;
}

/** Parte locale dell'email, usata per digitare la menzione ("@" + parte locale). */
export const mentionHandle = (email: string): string => email.split('@')[0];

export interface MentionQuery {
  /** Testo digitato dopo la "@" (può essere vuoto). */
  query: string;
  /** Posizione della "@" nel testo. */
  start: number;
}

/** Menzione in corso di digitazione subito prima del cursore (per l'autocompletamento), se presente. */
export function activeMentionQuery(text: string, caret: number): MentionQuery | null {
  const before = text.slice(0, caret);
  const match = /(?:^|[\s([{,;:!?"'])@([A-Za-z0-9._+-]*)$/.exec(before);
  if (!match) return null;
  return { query: match[1], start: caret - match[1].length - 1 };
}

/** Sostituisce la menzione in corso con "@handle " e restituisce testo e nuova posizione del cursore. */
export function insertMention(text: string, caret: number, query: MentionQuery, handle: string): { text: string; caret: number } {
  const inserted = `@${handle} `;
  return { text: text.slice(0, query.start) + inserted + text.slice(caret), caret: query.start + inserted.length };
}

/** Utenti suggeriti per una menzione: la parte locale dell'email inizia (o contiene) il testo digitato. */
export function suggestMentions<T extends { email: string }>(users: readonly T[], query: string, limit = 6): T[] {
  const needle = query.toLowerCase();
  const scored = users
    .map((user) => ({ user, index: user.email.toLowerCase().indexOf(needle) }))
    .filter(({ index }) => needle === '' || index >= 0)
    .sort((a, b) => (a.index === 0 ? 0 : 1) - (b.index === 0 ? 0 : 1) || a.user.email.localeCompare(b.user.email));
  return scored.slice(0, limit).map(({ user }) => user);
}
