# Introduzione e primi passi

## A cosa serve {#overview}

Project Planner è un'applicazione web condivisa per pianificare progetti, task e risorse. Tutti gli utenti autorizzati lavorano sugli stessi dati e vedono gli aggiornamenti degli altri. Funziona da computer, tablet e smartphone, con tema chiaro o scuro e interfaccia in italiano o in inglese.

L'idea centrale è il **monte ore**: ogni task nasce con le ore pianificate, le risorse vengono assegnate a periodi di calendario (gli *slot*) e le ore realmente lavorate vengono registrate nel consuntivo. L'avanzamento si legge confrontando queste tre quantità ([Task e modello orario](#tasks-hours)).

## Accesso e sessione {#login}

1. Apri l'indirizzo dell'applicazione: se non hai una sessione valida vieni portato alla pagina di accesso.
2. Inserisci email e password e premi «Accedi». Dopo l'accesso arrivi alla Dashboard; gli utenti con ruolo «Risorsa» che hanno una risorsa collegata arrivano a «Le mie assegnazioni».
3. Se i dati sono errati compare il messaggio «Email o password non validi.»: l'applicazione non rivela se l'email esiste.

**Blocco dopo tentativi falliti.** Dopo 5 tentativi consecutivi falliti l'account viene bloccato temporaneamente (15 minuti per impostazione predefinita; il valore è configurato sul server). Durante il blocco anche la password corretta viene rifiutata e il messaggio indica i minuti di attesa. Per sbloccare subito un utente, un amministratore usa «Reimposta password» nella pagina «Utenti»: l'account viene sbloccato e tutte le sue sessioni vengono chiuse ([Gestione utenti](#roles-permissions-users)).

**Sessione.** La sessione si rinnova da sola; se non è più valida vieni riportato alla pagina di accesso con il messaggio «La sessione è scaduta: accedi di nuovo.». Ricaricare la pagina non ti disconnette. Il pulsante «Esci» (icona in alto a destra) chiude la sessione.

**Cambiare password.** Clicca sul tuo indirizzo email in alto a destra e scegli «Cambia password». La nuova password deve avere almeno 8 caratteri. Dopo il cambio le altre sessioni aperte con il tuo utente vengono chiuse. Al primo avvio dell'installazione esiste un amministratore iniziale con una password di partenza: cambiala subito.

## Tema e lingua {#theme-language}

- **Lingua:** i pulsanti IT / EN nell'header (presenti anche nella pagina di accesso) cambiano la lingua dell'interfaccia, di questa guida e dei testi delle notifiche. La lingua dei report PDF/email si sceglie a parte nel pannello «Report».
- **Tema:** il pulsante con sole/luna passa dal tema chiaro a quello scuro.
- Le due preferenze sono salvate nel browser. Alla prima visita il tema segue l'impostazione del sistema operativo e la lingua è inglese se il browser è in inglese, italiana altrimenti.

## Struttura dell'interfaccia {#layout}

- **Fisso in alto (header):** nome dell'applicazione (riporta alla pagina iniziale) con accanto la versione installata (per esempio `v1.2.0`, che apre la pagina «Novità»), selettore lingua, tema, campanella delle notifiche ([Notifiche](#comments-notifications-bell)), menu utente, «Esci», il pulsante «Segnala un bug» (icona insetto, [Segnalare un bug](#getting-started-report-bug)) e il collegamento alla guida (icona libro).
- **Menu laterale**, organizzato in gruppi: «Lavoro» (Dashboard, Le mie assegnazioni, Pianificazione, Progetti), «Viste» (Gantt, Bacheca Kanban, Carico risorse, Calendario controlli, Avvisi, Revisione attività, Annotazioni, Mappa attività), «Anagrafiche» (Clienti, Risorse, Ferie e permessi, Festività, Template) e «Amministrazione» (Utenti, Permessi, Tipi risorsa, Import/Export, Segnalazioni bug). Un gruppo senza voci utilizzabili non compare.
- **Percorso (breadcrumb)** sopra il titolo: mostra dove ti trovi (ad esempio Clienti › cliente › progetto › task) e permette di risalire.
- **Tablet e smartphone:** il menu si apre con il pulsante a tre righe nell'header e si richiude dopo ogni scelta; tabelle e pianificazione scorrono in orizzontale.
- **Accessibilità:** il primo collegamento raggiungibile con il tasto Tab è «Vai al contenuto»; gli stati sono indicati da etichette di testo oltre che dal colore; le barre dei task hanno un'alternativa testuale.

**Il menu dipende dai permessi.** Vedi solo le voci per cui il tuo ruolo ha almeno il permesso di lettura sulle sezioni coinvolte. I permessi vengono riletti quando la finestra torna in primo piano. Se apri a mano un indirizzo non consentito compare «Accesso negato»; se il ruolo non ha alcuna sezione compare un avviso che invita a contattare un amministratore. Il server resta comunque l'autorità: nascondere una voce non è l'unica protezione.

## Novità e versione installata {#whats-new}

La versione installata compare nell'header, accanto al nome dell'applicazione (sugli schermi stretti, in fondo al menu laterale). Cliccandola, o aprendo l'indirizzo `/whats-new`, si apre la pagina «Novità»: è disponibile a **ogni utente autenticato**, senza permessi particolari, e mostra la versione in uso («In uso») e le note delle ultime versioni, divise per sezioni («Aggiunto», «Modificato», «Corretto», «Rimosso»).

- Quando l'applicazione viene aggiornata a una versione più recente, **tutti gli utenti attivi** ricevono una notifica che rimanda a questa pagina ([Quando arriva una notifica](#comments-notifications-types)). La notifica arriva una sola volta per versione: riavviare l'applicazione non la ripete.
- Le note sono scritte in italiano, anche se usi l'interfaccia in inglese.
- Chi amministra l'installazione trova in più gli aggiornamenti disponibili: vedi [Aggiornamenti](#admin-data-updates).

## Segnalare un bug {#report-bug}

Da **qualsiasi pagina** puoi segnalare un problema agli amministratori, senza email né altri canali esterni: l'icona a insetto nell'header («Segnala un bug», raggiungibile anche con il tasto Tab) è disponibile a **ogni utente autenticato**, senza permessi particolari.

1. Clicca l'icona e compila «Titolo» e «Descrizione»: cosa stavi facendo, cosa è successo e cosa ti aspettavi.
2. Espandi «Dati tecnici inclusi» per vedere che cosa viaggia con la segnalazione: indirizzo della pagina (percorso e parametri, senza frammento; i parametri che sembrano segreti, come token o password, sono oscurati), titolo della pagina, lingua, tema, dimensione della finestra, browser, versione dell'applicazione e, nella Pianificazione, i filtri attivi (vista, data, progetto, risorse, solo conflitti, risorse nascoste). Sono **in sola lettura** e non includono mai password, token, cookie né il contenuto dei campi.
3. Facoltativamente allega uno screenshot: scegli un file con «Scegli immagine…» oppure incollalo (<kbd>Ctrl</kbd> + <kbd>V</kbd>) nel modulo. Sono ammessi solo PNG, JPEG e WebP. **Non c'è nessuna cattura automatica**: l'immagine viene allegata solo se la scegli tu, ne vedi l'anteprima e puoi toglierla con «Rimuovi screenshot» prima dell'invio. Controlla che non mostri dati riservati. Il limite di dimensione lo imposta l'amministratore (variabile d'ambiente `BUG_REPORT_SCREENSHOT_MAX_MB`, 5 MB per impostazione predefinita).
4. Premi «Invia segnalazione»: compare la conferma «Segnalazione inviata agli amministratori. Grazie!».

Gli amministratori ricevono una notifica ([Quando arriva una notifica](#comments-notifications-types)) e gestiscono le segnalazioni nella pagina «Segnalazioni bug» ([Segnalazioni bug](#admin-data-bug-reports)).

## Scorciatoie da tastiera {#shortcuts}

Premi <kbd>g</kbd> e, entro circa un secondo, una seconda lettera per andare a una sezione. Premi <kbd>?</kbd> per aprire l'elenco delle scorciatoie.

| Scorciatoia | Destinazione |
| --- | --- |
| <kbd>g</kbd> <kbd>d</kbd> | Dashboard |
| <kbd>g</kbd> <kbd>m</kbd> | Le mie assegnazioni |
| <kbd>g</kbd> <kbd>l</kbd> | Pianificazione |
| <kbd>g</kbd> <kbd>p</kbd> | Progetti |
| <kbd>g</kbd> <kbd>t</kbd> | Gantt |
| <kbd>g</kbd> <kbd>k</kbd> | Bacheca Kanban |
| <kbd>g</kbd> <kbd>a</kbd> | Avvisi |
| <kbd>g</kbd> <kbd>c</kbd> | Clienti |
| <kbd>g</kbd> <kbd>r</kbd> | Risorse |
| <kbd>g</kbd> <kbd>f</kbd> | Ferie e permessi |
| <kbd>g</kbd> <kbd>h</kbd> | Festività |

Le scorciatoie funzionano solo per le voci che il tuo ruolo può usare e non sono attive mentre scrivi in un campo o quando è aperta una finestra di dialogo. Altre azioni da tastiera sono descritte nei capitoli della pianificazione ([Da tastiera](#slot-planning-keyboard)) e del Kanban ([Bacheca Kanban](#advanced-views-kanban)). Il tasto <kbd>Esc</kbd> chiude le finestre di dialogo e il pannello delle notifiche.

## Ricerca e filtri {#search}

**Non esiste una ricerca globale.** Ogni elenco ha il proprio campo di ricerca o i propri filtri: Progetti, Clienti, Risorse, Revisione attività, Annotazioni e il pannello dei task da assegnare nella Pianificazione. Le viste avanzate offrono filtri per progetto, risorsa, responsabile o stato. In molte pagine (Pianificazione, Gantt, Kanban, Revisione attività, Annotazioni) i filtri finiscono nell'indirizzo della pagina: puoi salvarlo tra i preferiti o condividerlo. Questa guida ha una ricerca propria, nella colonna a sinistra, che filtra le sezioni e evidenzia le parole trovate; la guida si apre dall'icona a libro nell'header, segue la lingua scelta e il pulsante «Stampa» permette di stamparla o di salvarla in PDF dal browser.

## Campi Markdown e incolla da altre applicazioni {#markdown-paste}

Nei campi che supportano il Markdown (informazioni generali del progetto, descrizione e note del task, descrizione delle segnalazioni, minute delle riunioni, aggiornamenti di progetto e note delle offerte) il testo incollato da altre applicazioni viene **convertito automaticamente in Markdown**, così il formato si mantiene:

- da **email, pagine web e Word**: titoli, grassetto, corsivo, barrato, collegamenti, elenchi puntati e numerati (anche annidati), citazioni, blocchi di codice e tabelle;
- da **Excel e fogli di calcolo**: un intervallo di celle diventa una tabella Markdown (la prima riga è l'intestazione), anche quando negli appunti c'è solo testo con colonne separate da tabulazioni;
- il **testo semplice** (per esempio copiato da un editor di codice) viene incollato com'è.

Nei campi senza Markdown, come i commenti, l'incolla non cambia. Il risultato si può correggere a mano prima di salvare; sono conservate la struttura e la formattazione di base, non colori, caratteri o immagini.
