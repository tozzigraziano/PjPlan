# Commenti, menzioni e notifiche

## Commenti sui task {#comments}

Ogni task ha una discussione nella propria pagina, sezione «Commenti».

1. Scrivi nel campo «Nuovo commento» e premi «Pubblica commento».
2. L'autore (o chi ha il permesso di modifica/eliminazione sui commenti) può modificare un commento con «Modifica commento» (compare l'etichetta «modificato») o eliminarlo con «Elimina commento».
3. I commenti sono **testo semplice**, non Markdown; le @menzioni vengono evidenziate.
4. Se il progetto è chiuso i commenti si leggono ma non si possono scrivere.

La tab «Commenti» del progetto li raccoglie tutti in sola lettura ([Commenti del progetto](#project-modules-comments)).

## Menzioni (@) {#mentions}

Per attirare l'attenzione di un collega scrivi `@` seguito dalla parte della sua email prima della chiocciola: per `mario.rossi@azienda.it` scrivi `@mario.rossi`; vale anche l'email completa.

- Durante la digitazione l'applicazione propone gli utenti attivi: l'autocompletamento richiede il permesso di lettura sugli utenti. Senza quel permesso la regola vale ugualmente, ma devi digitare il nome per intero.
- Se la parte locale è **ambigua** (due utenti la condividono) la menzione viene ignorata e nessuno riceve la notifica: usa l'email completa.
- Ogni utente menzionato, **escluso l'autore**, riceve una notifica.
- Le menzioni riconosciute dal sistema sono evidenziate in modo più marcato nel commento.

## La campanella delle notifiche {#bell}

L'icona a campana nell'header mostra il numero delle notifiche non lette (dalle ultime 100 caricate; oltre 99 compare "99+").

1. Clicca la campanella per aprire il pannello con l'elenco, dalla più recente; le non lette sono evidenziate.
2. Clicca una notifica per aprire la pagina collegata: la notifica viene segnata come letta (serve il permesso di modifica sulle notifiche).
3. «Segna tutte come lette» azzera il contatore.
4. Il pannello si chiude con <kbd>Esc</kbd> o cliccando fuori.

**Tempo reale.** Le notifiche arrivano **senza ricaricare la pagina**, tramite una connessione WebSocket tenuta aperta mentre usi l'applicazione. Se la connessione cade viene ripristinata automaticamente con tentativi a distanza crescente e, dopo la riconnessione, l'elenco viene ricaricato. Se non vedi la campanella, il tuo ruolo non ha il permesso di lettura sulle notifiche.

**Lingua.** Il server genera i testi in inglese: l'interfaccia li mostra nella lingua che hai scelto (IT o EN). Per un tipo di notifica sconosciuto o dal formato inatteso viene mostrato il testo originale.

## Quando arriva una notifica {#types}

| Tipo | Chi la riceve | Quando | Dove porta |
| --- | --- | --- | --- |
| Menzione | L'utente menzionato (non l'autore) | Un commento di un task lo cita con @ | Task |
| Ferie/permessi approvati o respinti | Chi ha fatto la richiesta (non chi ha deciso) | Un approvatore decide la richiesta | «Ferie e permessi» |
| Segnalazione assegnata | L'utente assegnatario | Una segnalazione cliente gli viene assegnata | Tab «Segnalazioni cliente» del progetto |
| Ore pianificate superate | Responsabile del task e project manager del progetto (non l'autore) | Un consuntivo porta le ore registrate oltre le pianificate | Task |
| Conflitto di assegnazione | Responsabile del task, project manager e utenti collegati alla risorsa (non l'autore) | Si salva uno slot con avviso `RESOURCE_OVERLOAD` (somma delle ore oltre la capacità; la semplice sovrapposizione non notifica) | Task |
| Applicazione aggiornata | Tutti gli utenti attivi | L'applicazione si avvia con una versione più recente dell'ultima annunciata, cioè dopo un aggiornamento (alla prima installazione non c'è nessuna notifica) | «Novità» |
| Segnalazione bug | Tutti gli amministratori attivi (anche l'autore, se è un amministratore) | Un utente invia una segnalazione con «Invia segnalazione» ([Segnalare un bug](#getting-started-report-bug)) | «Segnalazioni bug» |

Le notifiche sono personali: ognuno vede solo le proprie.

## Notifiche e vista Avvisi {#vs-alerts}

Le notifiche sono **eventi** che ti raggiungono nel momento in cui accadono. La vista «Avvisi» è invece una **fotografia sempre aggiornata** della situazione (scadenze imminenti, ore oltre il pianificato, conflitti di slot e trasferte): vedi [Avvisi](#advanced-views-alerts).
