// Regola delle @menzioni nei commenti dei task.
//
// Una menzione è "@" seguito dalla parte locale dell'email di un utente (es. "@mario.rossi" per
// mario.rossi@azienda.it) oppure dall'email completa ("@mario.rossi@azienda.it"). Il confronto non distingue
// maiuscole/minuscole. "@" deve essere all'inizio del testo o preceduto da uno spazio/punteggiatura (così
// "scrivi a mario@azienda.it" non è una menzione). La punteggiatura finale (".", "-", "_", "+") non fa parte
// della menzione. Una parte locale condivisa da più utenti attivi è ambigua e viene ignorata (usare l'email
// completa o l'elenco esplicito `mentions` di id utente). Solo gli utenti attivi possono essere menzionati.
const MENTION_RE = /(?<![A-Za-z0-9._+@-])@([A-Za-z0-9][A-Za-z0-9._+-]*(?:@[A-Za-z0-9][A-Za-z0-9.-]*[A-Za-z0-9])?)/g;

/** Token (minuscoli, senza duplicati) menzionati nel testo: parte locale o email completa. */
export function parseMentionTokens(content: string): string[] {
  const tokens = new Set<string>();
  for (const match of content.matchAll(MENTION_RE)) {
    const token = match[1].replace(/[._+-]+(?=$|@)/g, '').toLowerCase();
    if (token) tokens.add(token);
  }
  return [...tokens];
}
