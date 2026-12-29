# Project Planner – Guida utente e manuale applicativo

> Documento generato da `frontend/src/guide/it/*.md` con `npm run guide:build` (cartella `frontend/`): non modificarlo a mano, modifica i sorgenti. La stessa guida è consultabile nell'applicazione alla pagina `/guide`.

## Indice

- [Avvio rapido](#quick-start)
- [Introduzione e primi passi](#getting-started)
- [Ruoli e permessi](#roles-permissions)
- [Clienti, indirizzi e sedi](#registries)
- [Risorse e disponibilità](#resources)
- [Festività e paese predefinito](#holidays)
- [Progetti](#projects)
- [Task e modello orario](#tasks-hours)
- [Pianificazione a slot](#slot-planning)
- [Interruzioni del lavoro](#interruptions)
- [Consuntivo delle ore](#time-logging)
- [Archivi e sotto-moduli del progetto](#project-modules)
- [Commenti, menzioni e notifiche](#comments-notifications)
- [Viste avanzate](#advanced-views)
- [Report ed esportazioni](#reports-exports)
- [Import/Export JSON](#admin-data)
- [Indice delle schermate](#screens-index)
- [Domande frequenti e risoluzione dei problemi](#troubleshooting)
- [Glossario](#glossary)

<a id="quick-start"></a>

## Avvio rapido

Questa pagina porta dal primo accesso alla prima assegnazione in pochi minuti. Ogni passaggio rimanda al capitolo che lo approfondisce.

> I passaggi usano i permessi predefiniti di un amministratore. Se una voce di menu non compare, il tuo ruolo non ha il permesso necessario: vedi [Ruoli e permessi](#roles-permissions).

<a id="quick-start-steps"></a>

### Dal login alla prima assegnazione

1. **Accedi.** Inserisci email e password nella pagina di accesso e premi «Accedi». Dopo 5 tentativi falliti l'account si blocca per un po': vedi [Accesso e sessione](#getting-started-login).
2. **Scegli lingua e tema.** In alto a destra trovi il selettore IT/EN e il pulsante chiaro/scuro ([Tema e lingua](#getting-started-theme-language)).
3. **Crea un cliente.** Menu «Anagrafiche» › «Clienti» › «Nuovo cliente». Se il lavoro si svolge presso il cliente, aggiungi un indirizzo con «Nuovo indirizzo» ([Clienti, indirizzi e sedi](#registries)).
4. **Crea una risorsa.** «Risorse» › «Nuova risorsa»: nome, «Tipo risorsa», «Ore al giorno» e «Giorni lavorativi». Se l'elenco dei tipi è vuoto, l'amministratore ne crea uno in «Tipi risorsa» e lo abilita nella matrice dei permessi ([Tipi risorsa](#roles-permissions-resource-types)).
5. **Crea un progetto.** «Progetti» › «Nuovo progetto»: nome, cliente, responsabile; puoi partire da un progetto vuoto o da un template ([Progetti](#projects)).
6. **Crea un task.** Nella scheda del progetto premi «Nuovo task» e indica le «Ore pianificate»: è il monte ore del lavoro, che resta un solo task anche se verrà svolto in più periodi ([Task e modello orario](#tasks-hours)).
7. **Assegna il lavoro.** Apri «Pianificazione», trascina il task dal pannello «Task da assegnare» su una risorsa e un giorno, controlla l'anteprima e premi «Assegna». Da tastiera usa il pulsante «Assegna…» sulla scheda del task ([Pianificazione a slot](#slot-planning)).
8. **Registra le ore svolte.** Nel task, sezione «Consuntivo ore», compila il modulo e premi «Registra ore». La risorsa può farlo anche da «Le mie assegnazioni» ([Consuntivo](#time-logging)).
9. **Leggi l'avanzamento.** Le tre barre del task mostrano durata totale, durata assegnata e durata completata ([Le tre barre visive](#tasks-hours-bars)).

<a id="quick-start-changes"></a>

### Se qualcosa cambia

- **Un lavoro urgente interrompe un task?** Accorcia o sposta le date dello slot: le ore non più coperte tornano automaticamente tra le «Ore non assegnate» del task, senza toccare le ore consuntivate ([Interruzioni](#interruptions)).
- **Serve lavorare di sabato?** Attiva l'eccezione «Sabato» sullo slot: i giorni lavorativi della risorsa non cambiano ([Eccezioni](#slot-planning-exceptions)).
- **Lo slot viene rifiutato o segnalato?** Leggi [Conflitti, avvisi ed errori](#slot-planning-conflicts).
- **Vuoi condividere lo stato?** Usa i report PDF, l'email o gli export ([Report ed esportazioni](#reports-exports)).

<a id="getting-started"></a>

## Introduzione e primi passi

<a id="getting-started-overview"></a>

### A cosa serve

Project Planner è un'applicazione web condivisa per pianificare progetti, task e risorse. Tutti gli utenti autorizzati lavorano sugli stessi dati e vedono gli aggiornamenti degli altri. Funziona da computer, tablet e smartphone, con tema chiaro o scuro e interfaccia in italiano o in inglese.

L'idea centrale è il **monte ore**: ogni task nasce con le ore pianificate, le risorse vengono assegnate a periodi di calendario (gli *slot*) e le ore realmente lavorate vengono registrate nel consuntivo. L'avanzamento si legge confrontando queste tre quantità ([Task e modello orario](#tasks-hours)).

<a id="getting-started-login"></a>

### Accesso e sessione

1. Apri l'indirizzo dell'applicazione: se non hai una sessione valida vieni portato alla pagina di accesso.
2. Inserisci email e password e premi «Accedi». Dopo l'accesso arrivi alla Dashboard; gli utenti con ruolo «Risorsa» che hanno una risorsa collegata arrivano a «Le mie assegnazioni».
3. Se i dati sono errati compare il messaggio «Email o password non validi.»: l'applicazione non rivela se l'email esiste.

**Blocco dopo tentativi falliti.** Dopo 5 tentativi consecutivi falliti l'account viene bloccato temporaneamente (15 minuti per impostazione predefinita; il valore è configurato sul server). Durante il blocco anche la password corretta viene rifiutata e il messaggio indica i minuti di attesa. Per sbloccare subito un utente, un amministratore usa «Reimposta password» nella pagina «Utenti»: l'account viene sbloccato e tutte le sue sessioni vengono chiuse ([Gestione utenti](#roles-permissions-users)).

**Sessione.** La sessione si rinnova da sola; se non è più valida vieni riportato alla pagina di accesso con il messaggio «La sessione è scaduta: accedi di nuovo.». Ricaricare la pagina non ti disconnette. Il pulsante «Esci» (icona in alto a destra) chiude la sessione.

**Cambiare password.** Clicca sul tuo indirizzo email in alto a destra e scegli «Cambia password». La nuova password deve avere almeno 8 caratteri. Dopo il cambio le altre sessioni aperte con il tuo utente vengono chiuse. Al primo avvio dell'installazione esiste un amministratore iniziale con una password di partenza: cambiala subito.

<a id="getting-started-theme-language"></a>

### Tema e lingua

- **Lingua:** i pulsanti IT / EN nell'header (presenti anche nella pagina di accesso) cambiano la lingua dell'interfaccia, di questa guida e dei testi delle notifiche. La lingua dei report PDF/email si sceglie a parte nel pannello «Report».
- **Tema:** il pulsante con sole/luna passa dal tema chiaro a quello scuro.
- Le due preferenze sono salvate nel browser. Alla prima visita il tema segue l'impostazione del sistema operativo e la lingua è inglese se il browser è in inglese, italiana altrimenti.

<a id="getting-started-layout"></a>

### Struttura dell'interfaccia

- **Fisso in alto (header):** nome dell'applicazione (riporta alla pagina iniziale) con accanto la versione installata (per esempio `v1.2.0`, che apre la pagina «Novità»), selettore lingua, tema, campanella delle notifiche ([Notifiche](#comments-notifications-bell)), menu utente, «Esci», il pulsante «Segnala un bug» (icona insetto, [Segnalare un bug](#getting-started-report-bug)) e il collegamento alla guida (icona libro).
- **Menu laterale**, organizzato in gruppi: «Lavoro» (Dashboard, Le mie assegnazioni, Pianificazione, Progetti), «Viste» (Gantt, Bacheca Kanban, Carico risorse, Calendario controlli, Avvisi, Revisione attività, Annotazioni, Mappa attività), «Anagrafiche» (Clienti, Risorse, Ferie e permessi, Festività, Template) e «Amministrazione» (Utenti, Permessi, Tipi risorsa, Import/Export, Segnalazioni bug). Un gruppo senza voci utilizzabili non compare.
- **Percorso (breadcrumb)** sopra il titolo: mostra dove ti trovi (ad esempio Clienti › cliente › progetto › task) e permette di risalire.
- **Tablet e smartphone:** il menu si apre con il pulsante a tre righe nell'header e si richiude dopo ogni scelta; tabelle e pianificazione scorrono in orizzontale.
- **Accessibilità:** il primo collegamento raggiungibile con il tasto Tab è «Vai al contenuto»; gli stati sono indicati da etichette di testo oltre che dal colore; le barre dei task hanno un'alternativa testuale.

**Il menu dipende dai permessi.** Vedi solo le voci per cui il tuo ruolo ha almeno il permesso di lettura sulle sezioni coinvolte. I permessi vengono riletti quando la finestra torna in primo piano. Se apri a mano un indirizzo non consentito compare «Accesso negato»; se il ruolo non ha alcuna sezione compare un avviso che invita a contattare un amministratore. Il server resta comunque l'autorità: nascondere una voce non è l'unica protezione.

<a id="getting-started-whats-new"></a>

### Novità e versione installata

La versione installata compare nell'header, accanto al nome dell'applicazione (sugli schermi stretti, in fondo al menu laterale). Cliccandola, o aprendo l'indirizzo `/whats-new`, si apre la pagina «Novità»: è disponibile a **ogni utente autenticato**, senza permessi particolari, e mostra la versione in uso («In uso») e le note delle ultime versioni, divise per sezioni («Aggiunto», «Modificato», «Corretto», «Rimosso»).

- Quando l'applicazione viene aggiornata a una versione più recente, **tutti gli utenti attivi** ricevono una notifica che rimanda a questa pagina ([Quando arriva una notifica](#comments-notifications-types)). La notifica arriva una sola volta per versione: riavviare l'applicazione non la ripete.
- Le note sono scritte in italiano, anche se usi l'interfaccia in inglese.
- Chi amministra l'installazione trova in più gli aggiornamenti disponibili: vedi [Aggiornamenti](#admin-data-updates).

<a id="getting-started-report-bug"></a>

### Segnalare un bug

Da **qualsiasi pagina** puoi segnalare un problema agli amministratori, senza email né altri canali esterni: l'icona a insetto nell'header («Segnala un bug», raggiungibile anche con il tasto Tab) è disponibile a **ogni utente autenticato**, senza permessi particolari.

1. Clicca l'icona e compila «Titolo» e «Descrizione»: cosa stavi facendo, cosa è successo e cosa ti aspettavi.
2. Espandi «Dati tecnici inclusi» per vedere che cosa viaggia con la segnalazione: indirizzo della pagina (percorso e parametri, senza frammento; i parametri che sembrano segreti, come token o password, sono oscurati), titolo della pagina, lingua, tema, dimensione della finestra, browser, versione dell'applicazione e, nella Pianificazione, i filtri attivi (vista, data, progetto, risorse, solo conflitti, risorse nascoste). Sono **in sola lettura** e non includono mai password, token, cookie né il contenuto dei campi.
3. Facoltativamente allega uno screenshot: scegli un file con «Scegli immagine…» oppure incollalo (<kbd>Ctrl</kbd> + <kbd>V</kbd>) nel modulo. Sono ammessi solo PNG, JPEG e WebP. **Non c'è nessuna cattura automatica**: l'immagine viene allegata solo se la scegli tu, ne vedi l'anteprima e puoi toglierla con «Rimuovi screenshot» prima dell'invio. Controlla che non mostri dati riservati. Il limite di dimensione lo imposta l'amministratore (variabile d'ambiente `BUG_REPORT_SCREENSHOT_MAX_MB`, 5 MB per impostazione predefinita).
4. Premi «Invia segnalazione»: compare la conferma «Segnalazione inviata agli amministratori. Grazie!».

Gli amministratori ricevono una notifica ([Quando arriva una notifica](#comments-notifications-types)) e gestiscono le segnalazioni nella pagina «Segnalazioni bug» ([Segnalazioni bug](#admin-data-bug-reports)).

<a id="getting-started-shortcuts"></a>

### Scorciatoie da tastiera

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

<a id="getting-started-search"></a>

### Ricerca e filtri

**Non esiste una ricerca globale.** Ogni elenco ha il proprio campo di ricerca o i propri filtri: Progetti, Clienti, Risorse, Revisione attività, Annotazioni e il pannello dei task da assegnare nella Pianificazione. Le viste avanzate offrono filtri per progetto, risorsa, responsabile o stato. In molte pagine (Pianificazione, Gantt, Kanban, Revisione attività, Annotazioni) i filtri finiscono nell'indirizzo della pagina: puoi salvarlo tra i preferiti o condividerlo. Questa guida ha una ricerca propria, nella colonna a sinistra, che filtra le sezioni e evidenzia le parole trovate; la guida si apre dall'icona a libro nell'header, segue la lingua scelta e il pulsante «Stampa» permette di stamparla o di salvarla in PDF dal browser.

<a id="getting-started-markdown-paste"></a>

### Campi Markdown e incolla da altre applicazioni

Nei campi che supportano il Markdown (informazioni generali del progetto, descrizione e note del task, descrizione delle segnalazioni, minute delle riunioni, aggiornamenti di progetto e note delle offerte) il testo incollato da altre applicazioni viene **convertito automaticamente in Markdown**, così il formato si mantiene:

- da **email, pagine web e Word**: titoli, grassetto, corsivo, barrato, collegamenti, elenchi puntati e numerati (anche annidati), citazioni, blocchi di codice e tabelle;
- da **Excel e fogli di calcolo**: un intervallo di celle diventa una tabella Markdown (la prima riga è l'intestazione), anche quando negli appunti c'è solo testo con colonne separate da tabulazioni;
- il **testo semplice** (per esempio copiato da un editor di codice) viene incollato com'è.

Nei campi senza Markdown, come i commenti, l'incolla non cambia. Il risultato si può correggere a mano prima di salvare; sono conservate la struttura e la formattazione di base, non colori, caratteri o immagini.

<a id="roles-permissions"></a>

## Ruoli e permessi

<a id="roles-permissions-roles"></a>

### I quattro ruoli

Ogni utente ha un ruolo. I ruoli sono quattro e i loro permessi **predefiniti** (assegnati alle installazioni nuove) sono quelli della tabella. L'amministratore può cambiarli in qualsiasi momento senza modifiche al codice ([La matrice dei permessi](#roles-permissions-matrix)): se la tua installazione è stata personalizzata, valgono le impostazioni della matrice.

| Ruolo | Cosa fa di solito | Permessi predefiniti principali |
| --- | --- | --- |
| Amministratore (`admin`) | Configura l'applicazione e gestisce tutto | Tutte le azioni su tutte le sezioni, compresi utenti, permessi, impostazioni e import/export |
| Project manager (`project_manager`) | Gestisce clienti, progetti, task, slot e consuntivi | Lettura, creazione, modifica, eliminazione ed esportazione su clienti, progetti, task e slot; archivi di progetto (interventi, segnalazioni, allegati, riunioni, offerte, aggiornamenti), commenti e template; sola lettura sulle risorse (con esportazione) e sulle richieste di ferie |
| Responsabile di reparto (`department_manager`) | Gestisce le risorse, la loro disponibilità e gli slot | Gestione completa di risorse, assenze, permessi orari, blocchi trasferte e slot; approva le richieste di ferie e permessi; commenti; sola lettura sul resto |
| Risorsa (`resource`) | Lavora sui task assegnati | Sola lettura dei propri dati, richiesta di ferie e permessi, registrazione delle ore, commenti; ambito «Solo propri» |

Ogni utente vede solo i menu e i pulsanti consentiti dal suo ruolo; il server controlla comunque ogni richiesta.

<a id="roles-permissions-matrix"></a>

### La matrice dei permessi

La pagina «Amministrazione» › «Permessi» (percorso `/admin/permissions`) mostra, per ogni ruolo, una riga per ogni sezione dell'applicazione e una colonna per ogni azione: «Lettura», «Creazione», «Modifica», «Eliminazione», «Approvazione» ed «Esportazione», più «Ambito dati».

Per cambiare i permessi:

1. Scegli il ruolo con le schede in alto.
2. Spunta o togli le azioni della sezione desiderata e, se serve, cambia l'«Ambito dati».
3. Le righe modificate vengono evidenziate e il contatore indica quante modifiche sono da salvare; «Annulla modifiche» le scarta.
4. Premi «Salva». Se hai modificato il tuo stesso ruolo, i tuoi permessi vengono riletti subito; per gli altri utenti l'aggiornamento arriva alla riapertura della finestra o al successivo accesso.

Una sezione senza riga o con tutte le azioni disattivate equivale a nessun permesso. L'amministratore non può togliere al proprio ruolo la lettura e la modifica dei permessi, per non bloccarsi fuori dall'applicazione.

<a id="roles-permissions-keys"></a>

### Chiavi di sezione

Ogni sezione ha una chiave. La tabella spiega cosa controlla e a quali azioni si applica.

| Chiave | Sezione | Cosa controlla |
| --- | --- | --- |
| `users` | Utenti | Elenco e gestione degli utenti; serve la lettura anche per l'autocompletamento delle @menzioni |
| `permissions` | Permessi | La matrice dei permessi |
| `resource_types` | Tipi risorsa | Elenco e gestione dei tipi di risorsa |
| `resources` | Risorse | Anagrafica delle risorse; l'esportazione abilita il report di pianificazione della risorsa |
| `absences` | Assenze | Assenze delle risorse |
| `permits` | Permessi orari | Permessi a ore delle risorse |
| `travel_blocks` | Blocchi trasferte | Periodi in cui la risorsa non può fare trasferte |
| `leave_requests` | Richieste ferie/permessi | Richieste e loro workflow; «Approvazione» abilita «Approva» e «Respingi» |
| `clients` | Clienti | Clienti e indirizzi |
| `plants` | Sedi | Sedi aziendali e dei clienti (sola consultazione nell'interfaccia) |
| `holidays` | Festività | Festività locali e aziendali |
| `projects` | Progetti | Progetti; l'esportazione abilita il report e il Markdown del progetto |
| `revisions` | Revisioni | Revisioni del progetto |
| `milestones` | Milestone | Milestone del progetto |
| `tasks` | Task | Task; l'esportazione abilita il report del task |
| `allocation_slots` | Slot di assegnazione | Slot di pianificazione; l'esportazione abilita il CSV/Excel degli slot |
| `time_logs` | Consuntivo ore | Registrazioni delle ore lavorate |
| `templates` | Template | Template di progetto |
| `interventions` | Interventi | Interventi eseguiti sul progetto |
| `issues` | Segnalazioni cliente | Segnalazioni e loro collegamento ai task |
| `attachments` | Allegati | Allegati di progetto e task: file caricati sul server e collegamenti |
| `meetings` | Riunioni | Minute delle riunioni |
| `offers` | Offerte | Offerte e righe offerta |
| `project_updates` | Aggiornamenti progetto | Aggiornamenti di progetto |
| `task_comments` | Commenti task | Commenti ai task e @menzioni |
| `notifications` | Notifiche | Campanella; la modifica permette di segnare come lette |
| `settings` | Impostazioni | Pagina «Impostazioni applicazione» (ore giornaliere dei task, allegati) e paese predefinito delle festività (la modifica è riservata, di norma, all'amministratore) |
| `import_export` | Import/Export | Pagina Import/Export: «Esportazione» = esporta JSON, «Creazione» = importa |
| `bug_reports` | Segnalazioni bug | Pagina «Segnalazioni bug»: elenco e dettaglio (lettura), chiusura/riapertura (modifica), eliminazione. Inviare una segnalazione è consentito a ogni utente autenticato e non richiede questa chiave |

<a id="roles-permissions-resource-types"></a>

### Tipi risorsa e chiavi `resource_type:<id>`

Ogni risorsa appartiene a un tipo (ad esempio "Tecnico" o "Progettista"). La pagina «Amministrazione» › «Tipi risorsa» permette di creare, modificare ed eliminare i tipi (nome, colore, descrizione).

- Quando crei un tipo, nella matrice compare **automaticamente** una nuova riga per ogni ruolo, con la chiave `resource_type:<id>` e l'etichetta "Tipo risorsa:" seguita dal nome del tipo. La riga nasce con tutte le azioni disattivate, **anche per l'amministratore**: va abilitata a mano.
- Per creare, modificare o eliminare una risorsa servono **due** permessi: l'azione sulla sezione `resources` e la stessa azione sulla chiave del tipo della risorsa. Nel modulo risorsa i tipi per cui non hai il permesso sono contrassegnati «non autorizzato».
- Così puoi, per esempio, permettere a un responsabile di reparto di gestire solo le risorse di alcuni tipi.
- Un tipo usato da risorse esistenti non si può eliminare; eliminando un tipo vengono eliminate anche le sue righe di permesso.

<a id="roles-permissions-data-scope"></a>

### Ambito dati «Solo propri»

La colonna «Ambito dati» accetta «Tutti i dati», «Reparto» e «Solo propri». Oggi **solo «Solo propri» restringe i dati**: gli altri valori non filtrano nulla.

Con «Solo propri» l'utente vede e modifica solo i dati della risorsa collegata al suo utente, nelle sezioni in cui il limite è applicato: risorse, disponibilità (assenze, permessi, blocchi trasferte), richieste di ferie, slot (in lettura), consuntivo ore, riunioni a cui partecipa la risorsa e avvisi. Serve quindi che all'utente sia collegata una risorsa (campo «Risorsa collegata» in «Utenti»); senza collegamento «Le mie assegnazioni» mostra un avviso e il consuntivo richiede di scegliere una risorsa. Le notifiche sono sempre solo dell'utente corrente.

<a id="roles-permissions-users"></a>

### Gestione utenti

La pagina «Amministrazione» › «Utenti» elenca gli utenti con ruolo, risorsa collegata, stato e ultimo accesso.

1. Premi «Nuovo utente» e compila email, password (almeno 8 caratteri), «Ruolo» e, se serve, «Risorsa collegata».
2. Per cambiare ruolo o risorsa usa «Modifica».
3. «Disattiva» impedisce l'accesso senza cancellare l'utente; «Riattiva» lo ripristina.
4. «Reimposta password» assegna una nuova password, sblocca l'account e chiude tutte le sessioni dell'utente. Il badge «Bloccato» segnala un account temporaneamente bloccato.
5. Non puoi disattivare o eliminare il tuo account e non si può rimuovere l'ultimo amministratore attivo.

La risorsa collegata serve per «Le mie assegnazioni», per l'ambito «Solo propri», per la risorsa predefinita nelle richieste di ferie e nel consuntivo e per includere l'utente tra i destinatari delle email dei report.

<a id="registries"></a>

## Clienti, indirizzi e sedi

<a id="registries-clients"></a>

### Clienti

I clienti sono i soggetti per cui si pianificano i progetti. Si gestiscono in «Anagrafiche» › «Clienti».

1. Premi «Nuovo cliente» e compila nome, «Contatti» (testo libero: telefoni, email, referenti) e note.
2. La lista ha un campo di ricerca; cliccando un cliente si apre la sua scheda con le informazioni, gli indirizzi e i progetti collegati.
3. Dalla scheda puoi creare un progetto già associato al cliente con «Nuovo progetto».
4. Eliminando un cliente vengono eliminati i suoi indirizzi, mentre i progetti restano e diventano «Senza cliente». Se alcuni task usano indirizzi o sedi del cliente, l'applicazione chiede di aggiornarli prima di cambiare il cliente di un progetto.

<a id="registries-addresses"></a>

### Indirizzi

Nella scheda del cliente, sezione «Indirizzi», premi «Nuovo indirizzo» e indica «Etichetta» (ad esempio "Stabilimento di Bologna"), indirizzo, città, CAP, «Provincia», paese, «Latitudine», «Longitudine» e note.

«Latitudine» e «Longitudine» sono facoltative ma **servono per mostrare l'indirizzo sulla «Mappa attività»**: scrivili in gradi decimali (ad esempio `45,4642` e `9,19`; la virgola o il punto vanno bene). La latitudine deve essere tra -90 e 90 e la longitudine tra -180 e 180: se il valore non è valido il campo lo segnala e il salvataggio resta disattivato. Nell'elenco degli indirizzi la riga mostra le coordinate, oppure «Senza coordinate: non compare sulla mappa.». L'applicazione non cerca le coordinate da sola a partire dall'indirizzo.

Gli indirizzi servono quando pianifichi un task **presso il cliente**: nel modulo del task, scegliendo il luogo «Presso il cliente», il campo «Indirizzo del cliente» propone solo gli indirizzi del cliente del progetto. Se il progetto non ha un cliente, il campo è disattivato.

<a id="registries-plants"></a>

### Sedi e coordinate

Le sedi sono i luoghi di lavoro di due tipi: «Sede aziendale» e «Sede cliente». Si usano in due punti:

- nelle festività locali, per limitare una festività ai soli task di una sede ([Festività aziendali e locali](#holidays-local));
- nella «Mappa attività», insieme agli indirizzi dei clienti ([Mappa attività](#advanced-views-map)).

Nel modulo del task non si sceglie più la sede: il luogo di esecuzione si indica con «In sede», «Presso il cliente» (con l'«Indirizzo del cliente») o «Remoto». Un task che ha già una sede associata da dati precedenti la conserva, e la mappa continua a mostrarlo su quella sede.

> **Limite della versione attuale.** L'interfaccia non ha una schermata per creare o modificare le **sedi** né campi per le loro coordinate. Le sedi possono essere caricate tramite l'import JSON ([Import/Export](#admin-data)) o dall'API; una volta presenti compaiono nel selettore delle festività locali e nella mappa. Le coordinate degli **indirizzi dei clienti**, invece, si inseriscono dalla scheda del cliente ([Indirizzi](#registries-addresses)). I luoghi senza coordinate non possono essere posizionati sulla mappa e vengono elencati a parte.

<a id="resources"></a>

## Risorse e disponibilità

<a id="resources-list"></a>

### L'elenco delle risorse

Le risorse sono le persone (o i mezzi) a cui si assegna il lavoro. La pagina «Anagrafiche» › «Risorse» le elenca con tipo, reparto, ore al giorno e giorni lavorativi.

- Il campo di ricerca filtra per nome; «Mostra nascoste» include le risorse nascoste.
- Con il permesso di modifica puoi riordinare le risorse con le frecce su/giù (l'ordine vale anche nella pianificazione) e nascondere o mostrare una risorsa con l'icona occhio. Una risorsa nascosta non compare nella pianificazione, a meno di attivare «Risorse nascoste».
- Eliminare una risorsa elimina anche i suoi slot, le assenze e i permessi; non è possibile se ha ore consuntivate.
- Cliccando una risorsa si apre la sua scheda con disponibilità, richieste e report.

<a id="resources-create"></a>

### Creare una risorsa

1. Premi «Nuova risorsa».
2. Compila «Nome» e «Cognome» e scegli il «Tipo risorsa». Se l'elenco è vuoto, o un tipo è contrassegnato «non autorizzato», chiedi all'amministratore ([Tipi risorsa](#roles-permissions-resource-types)).
3. Facoltativi: «Ruolo / competenza» e «Reparto» (etichette descrittive, usate anche per filtrare), colore e icona. L'«Email» della risorsa è facoltativa: se la indichi diventa il destinatario di «Prepara email» dalla scheda della risorsa (si aggiunge agli utenti collegati alla risorsa, senza doppioni; vedi [Email con l'HTML negli appunti](#reports-exports-email)) e compare nella scheda.
4. Imposta le «Ore al giorno» (da 0,5 a 24) e i «Giorni lavorativi» con il selettore dei giorni: di default dal lunedì al venerdì.
5. Con «Nascondi nella pianificazione» la risorsa non appare nelle viste di pianificazione.

I giorni lavorativi descrivono la settimana normale della risorsa. Le eccezioni (sabato, domenica, festivi) **non** si registrano qui: si attivano sui singoli slot ([Eccezioni](#slot-planning-exceptions)).

<a id="resources-absences"></a>

### Assenze

Nella scheda della risorsa, sezione «Assenze», usa «Aggiungi assenza»: periodo, «Tipo» (Ferie, Malattia, Permesso, Altro), note e la spunta «Approvato».

- Solo le assenze **approvate** vengono considerate: escludono quei giorni dalla pianificazione. Quelle non approvate restano visibili con il badge «Non approvato» e non hanno effetto.
- Un'assenza approvata esclude sempre il giorno, anche se lo slot ha l'eccezione per il fine settimana o i festivi.
- Se uno slot copre giorni di assenza, viene salvato ma con l'avviso "Giorni esclusi per assenze approvate"; se tutti i giorni lavorativi dello slot sono assenze, lo slot viene rifiutato ([Conflitti, avvisi ed errori](#slot-planning-conflicts)).

<a id="resources-permits"></a>

### Permessi orari

La sezione «Permessi orari» registra assenze di poche ore in un singolo giorno: data, «Dalle», «Alle» e «Approvato». Un permesso approvato riduce la capacità di quel giorno delle ore del permesso. La capacità di un giorno per uno slot è `(ore al giorno − ore di permesso) × carico %`.

<a id="resources-travel-blocks"></a>

### Blocchi trasferte

I blocchi trasferte indicano le date in cui la risorsa **non è disponibile a trasferte o spostamenti**. Si aggiungono con «Aggiungi blocco trasferte» (data inizio, data fine, note).

- Valgono solo per i task con luogo «Presso il cliente»: uno slot di un task presso il cliente che include giorni di blocco viene rifiutato (errore `TRAVEL_BLOCKED`, spiegato in [Conflitti, avvisi ed errori](#slot-planning-conflicts)). I task «In sede» e «Remoto» non sono toccati.
- I blocchi appaiono in arancione nella pianificazione e, se uno slot già esistente li incrocia, nella vista «Avvisi».

<a id="resources-leave-requests"></a>

### Ferie e permessi: il flusso di richiesta

Il workflow permette a una risorsa di chiedere un'assenza e a chi ne ha il potere di approvarla.

1. **Richiesta.** Apri «Anagrafiche» › «Ferie e permessi» (oppure la scheda della risorsa) e premi «Nuova richiesta». Scegli il «Tipo» e la «Durata»: «Giorni» (data inizio e fine) oppure «Fascia oraria» (un solo giorno, dalle ore alle ore), aggiungi note e premi «Invia richiesta». La richiesta nasce «In attesa». Se il tuo ambito è «Solo propri» la richiesta è sempre per la tua risorsa.
2. **Decisione.** Chi ha il permesso di approvazione (di norma amministratore e responsabile di reparto) filtra per «In attesa», quindi sceglie «Approva» o «Respingi» e può scrivere le «Note dell'approvatore».
3. **Effetto.** Approvando, l'applicazione crea l'assenza o il permesso orario corrispondente, già approvato, che da quel momento incide sulla pianificazione. Respingendo non viene creato nulla.
4. **Notifica.** Chi ha fatto la richiesta riceve una notifica con l'esito, a meno che la decisione l'abbia presa lui stesso. Gli approvatori non ricevono una notifica per le nuove richieste: controlla periodicamente l'elenco «In attesa».
5. Una richiesta già approvata non si può più eliminare né rivalutare («La richiesta è già stata gestita.»).

<a id="resources-my-assignments"></a>

### Le mie assegnazioni

Gli utenti con una risorsa collegata hanno la pagina «Le mie assegnazioni»: elenca, per task, i propri slot con le tre barre del task. Il filtro «Periodo» alterna «In corso e future» e «Tutti»; il pulsante «Registra ore» permette di registrare subito il consuntivo ([Consuntivo](#time-logging)). Se l'utente non ha una risorsa collegata compare un avviso: chiedi a un amministratore di collegarla.

<a id="resources-report"></a>

### Report della risorsa

Nella scheda della risorsa il pannello «Report» esporta la pianificazione delle assegnazioni in PDF o prepara un'email, per condividerla con la risorsa o con altri ([Report ed esportazioni](#reports-exports)).

<a id="holidays"></a>

## Festività e paese predefinito

<a id="holidays-national"></a>

### Festività nazionali

La pagina «Anagrafiche» › «Festività» mostra, per l'anno scelto (frecce «Anno precedente» e «Anno successivo»), le **festività nazionali** del paese predefinito, calcolate automaticamente e in sola lettura, e sotto le festività aziendali e locali.

> **Limite della versione attuale.** Il calcolo automatico è disponibile solo per l'**Italia (`IT`)**. Impostando un altro paese l'applicazione risponde «Festività nazionali non disponibili per questo paese.». Per un altro paese puoi comunque inserire a mano le festività come festività locali.

<a id="holidays-default-country"></a>

### Paese predefinito

Il campo «Paese predefinito» (codice ISO di 2 lettere) stabilisce quali festività nazionali vengono usate dal calcolo delle assegnazioni. Può essere modificato solo da chi ha il permesso di modifica sulle impostazioni (di norma l'amministratore): scrivi il codice e premi «Salva». Finché non viene salvato, vale il valore predefinito del server, come ricorda il messaggio sotto il campo.

<a id="holidays-local"></a>

### Festività aziendali e locali

L'amministratore (o chi ha i permessi sulla sezione Festività) aggiunge con «Nuova festività» i giorni di chiusura propri del contesto aziendale, e può modificarli o eliminarli.

- «Data» e «Nome» sono obbligatori.
- «Paese»: vuoto significa che la festività vale per qualsiasi paese predefinito; con un codice vale solo quando coincide con il paese predefinito.
- «Sede»: se indicata, la festività vale solo per i task di quella sede (quelli a cui una sede è già associata da dati precedenti: il modulo del task non permette più di sceglierla); vuoto = «Tutte le sedi».

<a id="holidays-effects"></a>

### Come incidono sulla pianificazione

- Una festività (nazionale o locale applicabile al task) **esclude il giorno** dal calcolo di capacità di uno slot, e nella pianificazione la colonna è evidenziata.
- Per lavorare in una festività attiva l'eccezione «Festivi» sullo slot (oppure «Festivi lavorativi» sul task, come valore predefinito dei nuovi slot): i giorni lavorativi della risorsa non cambiano.
- L'eccezione «Festivi» rende utilizzabile solo un giorno che sarebbe comunque lavorativo per la risorsa: una festività che cade di sabato o di domenica richiede anche l'eccezione «Sabato» o «Domenica» ([Eccezioni](#slot-planning-exceptions)).
- Un'assenza approvata vince sempre: il giorno resta escluso anche con l'eccezione ([Assenze](#resources-absences)).

<a id="projects"></a>

## Progetti

<a id="projects-hierarchy"></a>

### La gerarchia: Cliente → Progetto → Revisione → Task

Il lavoro è organizzato su quattro livelli:

- **Cliente**: il soggetto per cui si lavora ([Clienti](#registries-clients)).
- **Progetto**: un incarico, con responsabile, date e archivi propri.
- **Revisione**: un raggruppamento dei task all'interno del progetto (ad esempio "Rev. A", "Rev. B"). È facoltativa e può essere aperta o chiusa ([Revisioni aperte e chiuse](#projects-revisions)).
- **Task**: l'unità di lavoro con il suo monte ore ([Task e modello orario](#tasks-hours)). Dentro una revisione i task si possono organizzare in **cartelle** annidate ([Cartelle dei task](#tasks-hours-folders)).

Si naviga dall'elenco «Progetti» (a sinistra il navigatore dei clienti, un filtro per stato e il campo di ricerca) o dalla scheda del cliente; il percorso in alto permette di risalire di livello. Per impostazione predefinita l'elenco mostra i progetti «Aperto»; il filtro stato permette di vedere anche i «Chiuso» o «Tutti».

<a id="projects-create"></a>

### Creare un progetto

1. In «Progetti» premi «Nuovo progetto» (oppure dalla scheda di un cliente).
2. In «Parti da» scegli «Progetto vuoto» oppure un template ([Template](#projects-templates)).
3. Compila nome, «Codice» (il **nostro** codice progetto, univoco), «Codice cliente» (l'eventuale codice identificativo assegnato dal cliente, facoltativo), «Cliente» (facoltativo), «Responsabile» (il project manager che supervisiona il progetto), descrizione, «Informazioni generali» (supporta Markdown) e note. Nella modifica compare anche lo stato (in sola lettura se il progetto ha revisioni: [Revisioni aperte e chiuse](#projects-revisions)).
4. Premi «Crea».

Le «Ore pianificate» del progetto non si inseriscono: sono sempre la **somma delle ore pianificate dei suoi task**. Neanche le date di inizio e fine si inseriscono: vedi [Date del progetto](#projects-dates).

<a id="projects-code"></a>

### Codice progetto univoco

Il «Codice» identifica il progetto nella tua organizzazione e **non può essere usato da due progetti**: il confronto ignora maiuscole/minuscole e gli spazi ai bordi ("abc-1" e " ABC-1 " sono lo stesso codice). Se provi a salvare un codice già in uso il campo mostra «Questo codice è già usato da un altro progetto: scegline uno diverso.» e il progetto non viene salvato. Il controllo vale anche per la creazione da template, per la copia di un progetto e per l'import. Un codice vuoto è ammesso e può ripetersi.

Il «Codice cliente» è un campo libero a parte: non è soggetto al controllo e può ripetersi. Compare nell'elenco e nella scheda del progetto, nell'elenco dei progetti della scheda del cliente (accanto al nome del progetto), nei report (PDF, email, Markdown) e nella ricerca dell'elenco progetti.

Se nei dati esistevano già progetti con lo stesso codice (inseriti prima di questo controllo), nell'elenco compare accanto al nome l'etichetta «Codice duplicato»: modifica il codice di uno dei due. Finché non cambi il codice puoi comunque modificare gli altri dati del progetto.

<a id="projects-dates"></a>

### Date del progetto

Un progetto non ha date proprie: nell'elenco («Inizio» e «Fine»), nella scheda (il «Periodo») e nei report le date sono **calcolate** da task e milestone. L'**inizio** è la prima fra le «Data inizio» dei task e le date delle milestone; la **fine** è l'ultima fra le «Scadenza» dei task e le date delle milestone. I task senza data sono ignorati; se non c'è nessuna data si vede "—". Cambiando le date di un task o di una milestone cambia anche il periodo del progetto.

<a id="projects-copy"></a>

### Copiare un progetto

Per creare rapidamente un progetto "gemello" usa «Copia progetto» (dalla scheda del progetto o dall'icona di copia nella riga dell'elenco; serve il permesso di creazione sui progetti).

1. Nella finestra di copia il «Nome del nuovo progetto» è precompilato con il nome seguito da "(copia)".
2. Indica il nuovo «Codice» (non viene copiato: deve essere libero, oppure lascialo vuoto) e, se serve, il «Codice cliente».
3. Spunta «Copia anche le assegnazioni (slot)» solo se vuoi portare con te anche gli slot (risorsa, date, ore e straordinario); di default è disattivato. La spunta compare solo con il permesso di creare slot.
4. Premi «Crea copia»: si apre il nuovo progetto, **aperto**.

Cosa viene copiato: cliente, responsabile, descrizione, informazioni generali e note; le revisioni (che nella copia ripartono **aperte**) e le cartelle dei task; le milestone (stesse date e stato); i task con ore pianificate, descrizione, note, date, fascia oraria, luogo, responsabile, impostazioni, posizione nelle cartelle e **collegamenti tra task** (rimappati sui task copiati). I task ripartono dallo stato «Aperto» con **ore consuntivate a zero**. **Non** vengono copiati consuntivi, commenti, allegati, interventi, segnalazioni, offerte, riunioni e aggiornamenti. L'operazione è tutto-o-niente.

<a id="projects-sorting"></a>

### Ordinare l'elenco progetti

Nell'elenco «Progetti» scegli l'ordine con «Ordina per»: «Codice progetto» (predefinito, con ordine naturale: P-2 prima di P-10, e i progetti senza codice in fondo), «Nome», «Cliente», «Project manager» oppure «Ordine manuale» (l'ordine di creazione salvato). Il pulsante accanto inverte il verso (crescente A→Z / decrescente Z→A). La scelta è salvata **solo nel browser**, per il tuo utente. I selettori di progetto delle viste (pianificazione, Gantt, Kanban, ecc.) elencano i progetti per codice e poi per nome.

<a id="projects-templates"></a>

### Template

I template permettono di riusare una struttura di lavoro.

- **Creare un template:** apri un progetto e premi «Salva come template», poi dai un nome. I task (con nome, descrizione, ore pianificate e impostazioni come luogo, fascia oraria ed eccezioni, ma senza date né risorse) e le milestone del progetto diventano un template riutilizzabile.
- **Usarlo:** nella creazione di un progetto scegli il template in «Parti da». Il progetto nasce con i task del template; le milestone prendono la «Data di riferimento delle milestone» (il campo compare se il template ha milestone; se non lo compili vale la data di oggi) più il numero di giorni previsto dal template.
- **Gestirli:** «Anagrafiche» › «Template» elenca i template con il riepilogo task e milestone e permette di modificarli o eliminarli. Servono i permessi della sezione template.

<a id="projects-overview"></a>

### La scheda del progetto

La scheda del progetto mostra in alto cliente, responsabile, «Ore pianificate», «Ore consuntivate», «Ore residue» e «Periodo» (calcolato: [Date del progetto](#projects-dates)); se è presente, accanto al nome compare il «Codice cliente». Sotto, le schede (tab) variano in base ai tuoi permessi: «Panoramica», «Interventi», «Segnalazioni cliente», «Allegati», «Minute riunioni», «Offerte», «Aggiornamenti», «Commenti» e «Report» ([Archivi e sotto-moduli del progetto](#project-modules)).

Sulla barra delle schede compaiono dei **badge con un contatore**, per vedere a colpo d'occhio cosa contiene il progetto senza aprire ogni scheda: sulla «Panoramica» le **attività aperte** (non completate né annullate), su «Interventi», «Allegati», «Minute riunioni», «Offerte», «Aggiornamenti» e «Commenti» il numero di elementi, su «Segnalazioni cliente» solo le segnalazioni **attive** (non chiuse). Un contatore a zero è mostrato in grigio; passando il mouse sul badge se ne legge il significato. I badge si aggiornano dopo ogni modifica e compaiono solo per le sezioni di cui hai il permesso di lettura (con l'ambito «Solo propri» le riunioni contate sono quelle a cui partecipa la tua risorsa); il «Report» non ha contatore.

Nella «Panoramica»:

- **Task:** elencati per revisione (e «Senza revisione») con responsabile, scadenza, completamento, ore residue e le tre barre. Da qui puoi creare («Nuovo task»), modificare, copiare ed eliminare un task e cambiarne l'ordine con le frecce su/giù o **trascinandolo** su un altro task, una cartella o una revisione ([Ordinare e spostare task e cartelle](#tasks-hours-reorder)). «Copia task» mette il task in memoria e «Incolla task» lo duplica dove ti trovi ([Copiare e incollare un task](#tasks-hours-copy-paste)). I task possono stare dentro **cartelle** («Nuova cartella»), che mostrano il monte ore totale dei task contenuti ([Cartelle dei task](#tasks-hours-folders)).
- **Risorse coinvolte:** l'elenco delle risorse che hanno contribuito al progetto, cioè con ore consuntivate o con slot sui suoi task. Per ogni risorsa vedi nome, tipo e «Ruolo», le «Ore consuntivate» (somma dei consuntivi sui task del progetto), le «Ore assegnate» (somma degli slot) e i task su cui ha consuntivo o assegnazioni, con il collegamento al task. Una risorsa con soli slot e nessuna ora lavorata compare con 0 h consuntivate. Serve il permesso di lettura delle risorse e di consuntivi o slot: senza uno dei due le relative ore sono "—"; con l'ambito «Solo propri» vedi solo la tua risorsa.
- **Revisioni:** «Nuova revisione» (codice, titolo, note e «Stato»). Ogni revisione è «Aperta» o «Chiusa» e si chiude o si riapre dal suo pulsante ([Revisioni aperte e chiuse](#projects-revisions)). Eliminando una revisione i suoi task restano nel progetto «Senza revisione».
- **Milestone:** «Nuova milestone» con nome, data, note e la spunta «Completata». Un task può essere collegato a una milestone.
- «Informazioni generali» è un testo Markdown libero, utile per riferimenti e note di contesto.

<a id="projects-revisions"></a>

### Revisioni aperte e chiuse

Lo stato del progetto (aperto/chiuso) si imposta **sulle revisioni**, non nei dati del progetto:

- Ogni revisione ha uno «Stato»: «Aperta» (predefinita) o «Chiusa». Lo cambi dal modulo della revisione oppure dai pulsanti «Chiudi revisione» e «Riapri revisione» nell'elenco «Revisioni» della panoramica.
- **Il progetto è aperto finché almeno una revisione è aperta** e diventa **chiuso quando tutte le revisioni sono chiuse**. Chiudendo l'ultima revisione aperta la conferma ti avvisa che il progetto diventerà di sola lettura.
- Un progetto chiuso dalle revisioni si riapre riaprendo **una** revisione (il pulsante «Riapri revisione» resta disponibile anche a progetto chiuso); il banner del progetto chiuso lo ricorda. Per un progetto chiuso non si possono aggiungere nuove revisioni né modificarle in altro modo.
- Se il progetto ha revisioni, «Chiudi progetto» non compare e il campo «Stato» nella modifica del progetto è in sola lettura; un tentativo di forzarlo è rifiutato con il messaggio «Lo stato del progetto segue le sue revisioni: aprile o chiudile al posto del progetto.».
- Un progetto **senza revisioni** continua a usare «Chiudi progetto» e «Riapri progetto» ([Chiudere e riaprire un progetto](#projects-closing)).
- Una revisione chiusa non blocca da sola i suoi task: la sola lettura scatta quando il progetto (cioè tutte le revisioni) è chiuso.
- Nei dati esistenti prima di questa funzione, un progetto chiuso con revisioni aveva le revisioni ancora senza stato: all'avvio vengono chiuse tutte, così il progetto resta chiuso.

<a id="projects-closing"></a>

### Chiudere e riaprire un progetto

Quando il lavoro è finito (o va congelato) premi «Chiudi progetto» e conferma. Questo pulsante c'è solo per i progetti **senza revisioni**: se il progetto ha revisioni lo stato deriva da esse ([Revisioni aperte e chiuse](#projects-revisions)).

- Il progetto diventa di **sola lettura**: compare il banner «Progetto chiuso: i contenuti sono in sola lettura.», i pulsanti di modifica scompaiono e ogni tentativo di scrittura viene rifiutato con il messaggio «Il progetto è chiuso: riaprilo prima di apportare modifiche.».
- I suoi task non compaiono più tra i «Task da assegnare» e i suoi slot non si possono modificare nella pianificazione.
- Restano consultabili la scheda, i report e gli export.
- Per modificarlo di nuovo usa «Riapri progetto» (se ha revisioni: «Riapri revisione» su una di esse).

L'eliminazione di un progetto (con conferma) rimuove anche revisioni, task, slot e consuntivi: è definitiva.

<a id="tasks-hours"></a>

## Task e modello orario

<a id="tasks-hours-container"></a>

### Il task come contenitore del monte ore

Ogni task nasce con un monte ore pianificato («Ore pianificate») e accumula le ore effettivamente lavorate («Ore consuntivate»). Il task è un **contenitore di ore**: anche se il lavoro verrà svolto in più periodi, da più persone o con delle interruzioni, il task resta **uno solo**.

**Non creare copie o task figli solo per spezzettare il lavoro.** Per distribuire il lavoro nel tempo si usano gli *slot di assegnazione* ([Pianificazione a slot](#slot-planning)); per gestire un'interruzione si accorciano o si spostano gli slot ([Interruzioni](#interruptions)).

Il pulsante «Copia task» **non duplica subito**: mette il task **in memoria**. Poi, nella panoramica di un progetto, «Incolla task» (accanto ai pulsanti di creazione dei task) crea la copia dove ti trovi, anche in un **altro progetto** ([Copiare e incollare un task](#tasks-hours-copy-paste)). La copia è un nuovo task **indipendente** con gli stessi dati di definizione (nome, descrizione, ore pianificate, date, luogo, eccezioni, note), aperto, con zero ore consuntivate e senza slot né commenti. Usalo per lavori simili, non per dividere un task.

<a id="tasks-hours-fields"></a>

### I campi del task

Il modulo del task («Nuovo task» o «Modifica task») raccoglie:

- **Nome** (obbligatorio), «Revisione», «Cartella» (compare se il progetto ha cartelle; elenca quelle della revisione scelta), «Stato» e «Responsabile task» (chi supervisiona avanzamento e modifiche; è destinatario di alcune notifiche).
- **«Ore pianificate»**: il monte ore (anche frazioni di ora, a passi di 0,25).
- **Date facoltative:** «Data inizio» e «Scadenza». Un task può non avere né l'una né l'altra, per una pianificazione flessibile.
- **«Fascia oraria»:** inizio e fine della fascia giornaliera prevista (informativa, per pianificazioni di dettaglio).
- **«Luogo di esecuzione»:** «In sede», «Presso il cliente» o «Remoto». Con «Presso il cliente» scegli l'«Indirizzo del cliente» tra quelli del cliente del progetto. Il modulo non chiede più la sede: un task che ne ha già una la conserva e la mappa lo mostra su quella sede.
- **«Eccezioni giorni lavorativi»:** «Sabato lavorativo», «Domenica lavorativa» e «Festivi lavorativi» sono i valori predefiniti con cui si propongono i **nuovi slot** del task: non cambiano i giorni lavorativi della risorsa. «Data flessibile» è un'indicazione informativa.
- **«Milestone collegata»:** collegamento registrato per riferimento, non influisce sulle date.
- **«Inizio collegato ai task»** e **«Fine collegata ai task»:** puoi scegliere **più di un task** in ciascun elenco (casella per ogni task, con ricerca per nome; i task scelti compaiono come etichette sopra l'elenco). Sono ammessi solo i task dello stesso progetto, diversi dal task stesso e senza cicli (A dopo B e B dopo A). Vedi [Collegamenti tra task e ricalcolo delle date](#tasks-hours-links).
- **«Annotazione»:** una nota breve in testo semplice, raccolta nella vista «Annotazioni» ([Annotazioni](#advanced-views-annotations)). Descrizione e note supportano il Markdown.

<a id="tasks-hours-folders"></a>

### Cartelle dei task

Per progetti con molti task puoi organizzarli in **cartelle gerarchiche** (cartelle padre e sottocartelle), ad esempio "Assemblaggio" › "Gruppo" › "Carpenteria" con i task di lavoro in fondo. Le cartelle sono **raggruppamenti organizzativi**, non task: non hanno ore proprie e non servono a spezzare il lavoro, quindi le formule del modello orario non cambiano.

- **Dove stanno.** Le cartelle appartengono a una revisione (o a «Senza revisione») e compaiono nell'elenco dei task della panoramica del progetto, prima dei task della radice. La freccia a sinistra del nome le comprime o le espande.
- **Creare.** «Nuova cartella» (in cima ai task, oppure accanto al titolo di una revisione) crea una cartella nella radice; «Sottocartella» sulla riga di una cartella ne crea una dentro di essa; il pulsante «Task» sulla riga della cartella crea un task già collocato lì. Nel modulo del task il campo «Cartella» permette di spostarlo (elenca le cartelle della revisione scelta; cambiando revisione il task torna nella radice della nuova revisione).
- **Modificare.** «Modifica cartella» cambia nome, «Revisione» e «Cartella padre» (la radice della revisione si chiama «— Radice della revisione —»); le frecce su/giù riordinano le cartelle sorelle. Una sottocartella segue sempre la revisione del padre; cambiando la revisione di una cartella si spostano anche sottocartelle e task contenuti. Una cartella non si può spostare dentro se stessa né dentro una sua sottocartella e i livelli sono al massimo 10.
- **Eliminare.** «Elimina cartella» **non elimina i task**: sottocartelle e task contenuti salgono al livello del padre.
- **Il monte ore della cartella.** La riga di una cartella mostra il numero di task e le tre barre con il **totale dei task contenuti, sottocartelle comprese**: ore pianificate, assegnate (somma degli slot) e consuntivate, con l'eventuale eccedenza evidenziata. È una somma calcolata: ogni task sta in una sola cartella, quindi le ore non sono mai contate due volte e le «Ore pianificate» del progetto restano la somma dei task.
- **Nel dettaglio del task** il percorso completo ("Assemblaggio / Gruppo / Carpenteria") compare alla voce «Cartella» e nel percorso in alto.
- **Permessi e progetto chiuso.** Le cartelle usano i permessi dei task (lettura, creazione, modifica, eliminazione) e, come i task, non si modificano nei progetti chiusi. Le cartelle sono incluse nella copia del progetto e nell'export/import JSON.

<a id="tasks-hours-reorder"></a>

### Ordinare e spostare task e cartelle

Nella panoramica del progetto puoi **riordinare i task e assegnarli a una revisione o a una cartella** direttamente dall'elenco, trascinandoli. Serve il permesso di modifica sui task e il progetto deve essere aperto; altrimenti l'elenco è in sola lettura e le maniglie non compaiono.

- **Trascinare un task.** Afferra la riga (la maniglia a sinistra del nome indica che è trascinabile) e rilasciala: su **un altro task**, per metterlo **prima** (metà superiore della riga) o **dopo** (metà inferiore) di quel task, anche in un'altra cartella o revisione; su **una cartella**, per metterlo in fondo alla cartella; sull'**intestazione di una revisione** (o di «Senza revisione»), per metterlo in fondo alla radice di quella revisione. Un riquadro tratteggiato o una linea colorata mostrano dove finirà.
- **Trascinare una cartella.** Rilasciala su un'altra cartella per renderla **sua sottocartella** (con tutto il contenuto) o sull'intestazione di una revisione per portarla nella radice di quella revisione, con sottocartelle e task. Non è possibile spostare una cartella dentro se stessa o in una sua sottocartella né oltre i 10 livelli: in quei casi il rilascio non è accettato. Per cambiare l'ordine di cartelle sorelle usa le frecce su/giù.
- **Regole di assegnazione.** Task, cartelle e sottocartelle appartengono sempre alla stessa revisione: portando un task in una cartella ne prende la revisione, portandolo in un'altra revisione esce dalla cartella e va nella radice della nuova revisione. Ore pianificate, slot e consuntivi non cambiano mai: si sposta solo la posizione.
- **Alternativa da tastiera (e da tocco).** Le frecce su/giù accanto al task cambiano l'ordine tra i task dello stesso livello; «Sposta in…» (sulla riga di un task o di una cartella) apre una finestra in cui scegli «Revisione» e «Cartella» (o «Cartella padre») di destinazione: l'elemento va in fondo alla destinazione scelta. Il trascinamento del browser non funziona sugli schermi tattili: lì usa questi pulsanti.
- **Ordine manuale.** L'ordine in cui i task compaiono (nell'elenco, nelle cartelle e nelle altre viste) è quello **impostato a mano** con frecce e trascinamento; l'applicazione non riordina i task da sola per scadenza.
- Dopo ogni spostamento i totali delle cartelle e le ore del progetto si aggiornano. Se il progetto nel frattempo si è chiuso compare «Il progetto è chiuso: riaprilo prima di apportare modifiche.» e l'elenco viene ricaricato.
<a id="tasks-hours-copy-paste"></a>

### Copiare e incollare un task

«Copia task» (nella riga del task e nel dettaglio del task) **mette il task in memoria** senza duplicarlo; il nome del task copiato compare accanto ai pulsanti di creazione del pannello dei task, con una X per svuotare la memoria. La memoria dura quanto la scheda del browser (resta dopo un ricaricamento e si svuota al cambio utente).

**«Incolla task»** compare, finché c'è un task in memoria, accanto a «Nuovo task», sulla riga di ogni revisione e su quella di ogni cartella: la copia viene creata **in quel punto** (revisione e cartella in cui ti trovi), anche in un **progetto diverso** da quello di origine. Nello stesso progetto il nome riceve il suffisso "(copia)"; in un altro progetto il nome resta invariato.

- La copia è un task nuovo e indipendente: stato «Aperto», **ore consuntivate a zero**, nessuno slot, commento o allegato; mantiene ore pianificate, date, fascia oraria, luogo, responsabile ed eccezioni.
- **Nello stesso progetto** restano anche la milestone, l'indirizzo e i collegamenti tra task (come prima). **In un altro progetto** milestone e collegamenti non si portano (appartengono al progetto di origine); indirizzo e sede del cliente restano solo se il cliente dei due progetti è lo stesso, mentre le sedi aziendali restano sempre.
- Il progetto di destinazione deve essere **aperto** (altrimenti: «Il progetto è chiuso: riaprilo prima di apportare modifiche.») e serve il permesso di creazione sui task; si può invece copiare **da** un progetto chiuso.
- Se il task copiato nel frattempo è stato eliminato compare «Il task copiato non esiste più: copia di nuovo il task.» e la memoria viene svuotata.

<a id="tasks-hours-links"></a>

### Collegamenti tra task e ricalcolo delle date

I collegamenti tengono allineate le date dei task dello stesso progetto. La specifica non ne definisce il significato esatto, quindi l'applicazione adotta questa interpretazione:

- **«Inizio collegato ai task» = predecessori.** Il task inizia il **primo giorno lavorativo dopo la scadenza più tarda** tra i task scelti. I task scelti senza alcuna data sono ignorati.
- **«Fine collegata ai task» = successori.** La scadenza del task è l'**ultimo giorno lavorativo prima dell'inizio più vicino** tra i task scelti. I task scelti senza alcuna data sono ignorati.
- **Task collegato con una sola data.** Se un task scelto ha solo la scadenza (o solo l'inizio) la data mancante viene **dedotta solo per il calcolo**, senza scriverla su quel task: a ritroso dalla scadenza (o in avanti dall'inizio) si consumano le **ore rimanenti** (pianificate − consuntivate) non ancora coperte dagli slot di assegnazione, sui giorni lavorativi della sede del task (sabato/domenica, festivi nazionali e della sede) e con la capacità giornaliera delle risorse assegnate (somma di ore giornaliere × carico; senza assegnazioni, le ore del luogo di esecuzione). La data dedotta non supera il primo (o l'ultimo) slot del task. Assenze e permessi delle risorse non sono considerati.
- **L'altra data si calcola dalle ore.** Se il task ha l'inizio collegato e la scadenza manca (o cade prima dell'inizio), la scadenza è calcolata dall'inizio; se ha la fine collegata e manca l'inizio (o cade dopo la scadenza), l'inizio è calcolato a ritroso dalla scadenza. La durata è **ore pianificate ÷ ore giornaliere** del luogo di esecuzione («In sede», «Remoto», «Presso il cliente»; di default 8, 8 e 10 ore, modificabili in «Impostazioni applicazione», vedi [Impostazioni applicazione](#admin-data-settings)), arrotondata per eccesso, con un minimo di 1 giorno. Così le date si propagano lungo tutta la catena di task collegati. Una data già inserita e coerente non viene toccata.
- **Giorni lavorativi.** Si contano da lunedì a venerdì; il sabato e la domenica solo se il task ha «Sabato lavorativo» / «Domenica lavorativa»; i festivi (nazionali e locali) sono esclusi salvo «Festivi lavorativi».
- Le **ore pianificate non cambiano mai**: si spostano solo le date. Se i vincoli sono incompatibili (l'inizio imposto dai predecessori cade dopo la fine imposta dai successori) il task resta invariato e il ricalcolo lo segnala.
- Un task che non ha predecessori (o successori) con la data necessaria mantiene le date inserite a mano.

**Quando si ricalcola.** Al salvataggio di un task con collegamenti, date o ore pianificate modificate, e a cascata sui task che ne dipendono (anche tramite catene di collegamenti), nella stessa operazione. I task «Completato» e «Annullato» non vengono mai spostati (restano comunque un riferimento per gli altri) e un progetto chiuso non viene toccato.

**Date calcolate e date inserite a mano.** Le date scritte dal calcolo (ad esempio la scadenza dedotta dalle ore) si ricalcolano a ogni modifica di ore, date o collegamenti: se riduci le ore pianificate, la scadenza calcolata si accorcia. Una data che modifichi tu nel task viene rispettata nel salvataggio, anche se i collegamenti ne suggerirebbero un'altra, e le date dei task che ne dipendono si aggiornano di conseguenza; una data che svuoti viene ricalcolata. Le date inserite a mano sono sovrascritte solo da una modifica successiva dei task collegati o da «Ricalcola date».

**«Ricalcola date».** Nel pannello dei task della panoramica del progetto il pulsante «Ricalcola date» (visibile se almeno un task ha collegamenti, con il permesso di modifica sui task e il progetto aperto), dopo una conferma, rifà le date di tutti i task con collegamenti dai collegamenti e dalle ore rimanenti, comprese quelle inserite a mano: serve per ripartire quando restano date vecchie. Mostra quanti task sono stati aggiornati; se due vincoli sono incompatibili elenca i task lasciati invariati.

**Dove si vedono.** Nella riga del task compaiono "Inizia dopo: …" e "Termina prima di: …"; nel dettaglio del task i collegamenti sono elencati sotto «Inizio collegato ai task» e «Fine collegata ai task».

**Esempio.** "Progettazione" scade giovedì 4 marzo e "Cablaggio" giovedì 11 marzo; "Collaudo" (16 ore pianificate, in sede a 8 ore al giorno) ha entrambi come «Inizio collegato ai task»: inizierà venerdì 12 marzo e scadrà lunedì 15 marzo. Se poi sposti la scadenza di "Cablaggio" a giovedì 18 marzo, "Collaudo" passa a venerdì 19 marzo (scadenza lunedì 22) e, se a sua volta è collegato a un altro task, lo sposta di conseguenza.

**Limiti.** Sono ammessi solo task dello stesso progetto, mai il task stesso, e i cicli (A dopo B e B dopo A) sono rifiutati. I collegamenti non cambiano slot né ore consuntivate; la data di inizio/scadenza di un task non sposta automaticamente i suoi slot.

<a id="tasks-hours-statuses"></a>

### Stati del task

Gli stati sono «Aperto», «In corso», «Completato», «In pausa» e «Annullato».

- **«Completato» e «Annullato» chiudono il task:** le ore residue diventano 0, non si possono più modificare ore e assegnazioni (compare il banner con il motivo), il task esce dai «Task da assegnare» e non viene valutato rispetto alla scadenza. Per modificarlo di nuovo cambia lo stato (ad esempio con la Bacheca Kanban o il modulo del task).
- **«In pausa» è solo uno stato:** non tocca slot né ore. Per liberare davvero i giorni di una risorsa devi accorciare o spostare gli slot ([Interruzioni](#interruptions)).
- Un task «Aperto» può continuare ad accumulare ore anche oltre il pianificato.

<a id="tasks-hours-hours"></a>

### Le ore: pianificate, assegnate, consuntivate, residue

| Grandezza | Significato | Come si calcola |
| --- | --- | --- |
| Ore pianificate (`planned_hours`) | Il monte ore del task | Lo inserisci tu |
| Ore assegnate (`allocated_hours`) | Ore coperte dagli slot | Somma delle ore di tutti gli slot del task, sempre aggiornata |
| Ore non assegnate | Ore ancora da collocare | `max(0, pianificate − assegnate)` |
| Ore consuntivate (`logged_hours`) | Ore realmente lavorate | Somma delle registrazioni del consuntivo |
| Ore residue (`remaining_hours`) | Lavoro ancora da fare | `max(0, pianificate − consuntivate)`; 0 se il task è completato o annullato |
| Completamento (`completion_pct`) | Avanzamento | `min(100, arrotondato(consuntivate ÷ pianificate × 100))`; 0 se le ore pianificate sono 0 |
| Eccedenza | Ore oltre il previsto | `max(0, consuntivate − pianificate)` |

Le ore **non assegnate** si calcolano sulle ore pianificate e non tengono conto di quelle già consuntivate.

**Esempio.** Un task da 40 h ha slot per 24 h e 10 h registrate: 16 h sono non assegnate, 30 h residue, completamento 25%. Se le ore registrate salgono a 46, le residue sono 0, il completamento resta 100% e l'eccedenza è di 6 h: il task, se non lo segni come completato, resta aperto e può continuare ad accumulare ore.

<a id="tasks-hours-bars"></a>

### Le tre barre visive

Ogni scheda o riga di task (panoramica del progetto, pannello «Task da assegnare», dettaglio del task, «Le mie assegnazioni») mostra tre barre sovrapposte a colpo d'occhio:

1. **Durata totale** (grigia): le ore pianificate, il riferimento del 100%.
2. **Durata assegnata** (blu): la quota già coperta dagli slot. Il tratto **ambra** è il residuo ancora **non assegnato**. Se gli slot superano il pianificato compare anche la quota "assegnate oltre il pianificato".
3. **Durata completata** (verde): le ore consuntivate. Se superano le pianificate, la parte in più è **rossa** e un'etichetta mostra l'eccedenza (ad esempio "eccedenza +6 h").

La lunghezza delle barre è scalata sul valore più alto tra pianificate, assegnate e consuntivate: quando una quota supera il pianificato, un piccolo marcatore indica dove finiscono le ore pianificate e l'eccedenza resta visibile oltre quel punto. Nelle schede estese i valori in ore e in percentuale sono scritti accanto a ogni barra; in quelle compatte c'è una riga di riepilogo e un lettore di schermo legge le etichette delle barre.

Come leggerle: se la barra blu è corta rispetto alla grigia, il task ha ore da assegnare; se la verde è corta rispetto alla blu, il lavoro assegnato non è ancora stato svolto o registrato.

<a id="tasks-hours-deadline"></a>

### Stato rispetto alla scadenza

Accanto al nome del task compare un'etichetta che dice se il task è in linea con la scadenza prevista. La regola è volutamente semplice e viene valutata in quest'ordine:

1. Task «Completato» o «Annullato»: «Chiuso» (nessuna valutazione).
2. Senza scadenza: «Senza scadenza».
3. Nessuna ora residua: «In linea».
4. Oggi è oltre la scadenza e restano ore: «In ritardo».
5. L'ultimo slot assegnato termina dopo la scadenza: «A rischio».
6. Ci sono ore non assegnate e mancano 14 giorni o meno alla scadenza: «A rischio».
7. In tutti gli altri casi: «In linea».

Nel dettaglio del task, sotto le barre, trovi anche la finestra temporale: data di inizio (o primo slot), scadenza e fine pianificata dagli slot.

<a id="tasks-hours-operations"></a>

### Operazioni sul task

- **Creare:** dalla panoramica del progetto, «Nuovo task» (o «Task» dentro una revisione). Serve il permesso di creazione sui task.
- **Modificare:** «Modifica» nella scheda del task. Cambiando ore pianificate o stato, residue e completamento si ricalcolano subito.
- **Ordinare:** le frecce su/giù nella panoramica del progetto.
- **Eliminare:** elimina anche slot e consuntivi del task (con conferma).
- Se il progetto è chiuso tutte le modifiche sono bloccate ([Chiudere e riaprire un progetto](#projects-closing)).

<a id="slot-planning"></a>

## Pianificazione a slot

<a id="slot-planning-concepts"></a>

### I concetti: slot, capacità, carico

Un **slot di assegnazione** impegna una risorsa su un task per un intervallo di date. Ha una risorsa, una data di inizio e di fine, le «Ore allocate», un «Carico %», le eccezioni per sabato/domenica/festivi e delle note. Un task può avere **più slot**, anche su risorse diverse e in periodi lontani.

- I **giorni utili** di uno slot sono i giorni lavorativi della risorsa nell'intervallo, esclusi festività (salvo eccezione) e assenze approvate.
- La **capacità** di un giorno è `(ore al giorno della risorsa − ore dei permessi approvati) × carico %`, più l'eventuale **straordinario** dichiarato sullo slot ([Straordinario](#slot-planning-overtime)). La capacità dello slot è la somma dei suoi giorni utili.
- Le ore dello slot si **distribuiscono sui giorni utili** in proporzione alla capacità di ciascun giorno. Se non indichi le ore, lo slot usa tutta la sua capacità.
- Il «Carico %» (da 1 a 100) dice quanta parte della giornata della risorsa dedichi al task: con 50% e 8 h al giorno ogni giorno utile vale 4 h.
- Le ore assegnate del task sono sempre la somma degli slot; creare, accorciare, spostare o eliminare uno slot aggiorna subito ore assegnate e non assegnate ([Task e modello orario](#tasks-hours-hours)).

<a id="slot-planning-overtime"></a>

### Straordinario

Se per rientrare nei tempi serve lavorare **oltre la capacità normale** della risorsa (di solito 8 ore al giorno), indica lo straordinario nello slot con il campo «Straordinario al giorno (h)» della finestra dello slot (da 0 a 24, a passi di 0,25; 0 = nessuno straordinario).

- Lo straordinario è **per ogni giorno utile** dello slot e si **somma alla capacità normale** del giorno: con 8 h al giorno e «Straordinario al giorno (h)» = 2 ogni giorno utile vale 10 h, quindi uno slot di 5 giorni accetta fino a 50 «Ore allocate» invece di 40.
- Vale solo nei giorni utili: non rende utilizzabile un'assenza, una festività o un giorno senza capacità normale. Non è scalato dal «Carico %».
- Capacità normale più straordinario non possono superare **24 ore al giorno** (altrimenti l'errore `INVALID_OVERTIME`).
- L'anteprima mostra "capacità normale … h + straordinario … h = … h". Nella pianificazione lo slot ha un'etichetta con le ore di straordinario al giorno (ad esempio "+2h") e il riepilogo della corsia indica le ore di straordinario dichiarate; il dettaglio del task e l'export degli slot (colonna `overtime_hours_per_day`) lo riportano.
- Se togli o riduci lo straordinario senza indicare le ore, le ore dello slot si riscalano alla nuova capacità e quelle non più coperte tornano non assegnate sul task.
- Nel calcolo dei sovraccarichi lo straordinario dichiarato dagli slot attivi in un giorno **si somma alla capacità della risorsa di quel giorno** ([Conflitti, avvisi ed errori bloccanti](#slot-planning-conflicts)): le 10 ore dell'esempio non sono un sovraccarico. Nella vista «Carico risorse» e nella dashboard le ore disponibili comprendono lo straordinario dichiarato.

<a id="slot-planning-planner-page"></a>

### La pagina Pianificazione

Apri «Lavoro» › «Pianificazione» (scorciatoia <kbd>g</kbd> <kbd>l</kbd>). La pagina ha:

- **Barra degli strumenti:** vista «Giorno» (14 giorni dalla settimana corrente), «Settimana» (12 settimane) o «Mese» (6 mesi); frecce per spostare la finestra (di 1 settimana, 4 settimane o 3 mesi), «Oggi», «Vai alla data»; filtro «Progetti» (vedi sotto); elenco «Risorse» per scegliere quali mostrare; «Solo conflitti»; «Risorse nascoste»; «Esporta slot» ([Export slot](#reports-exports-slots)).
- **Pannello «Task da assegnare»:** i task dei progetti aperti che hanno ancora ore non assegnate (esclusi completati e annullati), con campo di ricerca, barre e scadenza. Serve il permesso di creazione sugli slot per vederlo. La **ricerca** accetta **più parole chiave**: un task compare solo se le contiene tutte, in qualsiasi ordine e anche come parte di una parola, senza distinguere maiuscole/minuscole né accenti ("citta" trova "Città"). Si cerca nei dati del task (nome, descrizione, annotazione, note, stato, luogo di esecuzione e, se hai il permesso di leggere gli utenti, il responsabile), nel **nome**, nel **codice** e nel «Codice cliente» del progetto e nel **nome del cliente** (se puoi leggere i clienti). Passando il mouse sul campo compare un promemoria; ogni scheda mostra codice e nome del progetto e il cliente.
- **Corsie delle risorse:** una per risorsa, con una colonna per giorno. A sinistra il riepilogo "ore assegnate / ore disponibili" del periodo visibile. Sono colorati i giorni di «Festività», «Non lavorativo», «Assenza», permesso orario e «Blocco trasferte»; i giorni con carico oltre la disponibilità sono evidenziati come «Sovraccarico».
- **Legenda** dei colori sopra la griglia.

Gli slot sono barre colorate per progetto, con il nome del task e le ore. Filtri e finestra temporale sono memorizzati nell'indirizzo della pagina. Senza i permessi di modifica la pagina è in sola lettura.

**Il filtro «Progetti» aiuta a scegliere il progetto giusto.** Ogni voce mostra il **codice interno** e il nome del progetto, il **cliente** (se puoi leggere i clienti), il «Cod. cliente» (se presente) e il **numero di task non ancora assegnati**, ad esempio "P-2027-01 · Linea 3 — Rossi · Cod. cliente: CLI-9 · 3 da assegnare". Per "non assegnato" si intende la stessa regola del pannello «Task da assegnare»: task non completato né annullato, di un progetto aperto, con ore pianificate non ancora coperte da slot (anche se assegnato solo in parte); i progetti chiusi mostrano «Chiuso» al posto del conteggio. Il conteggio usa i dati già caricati dalla pagina e si aggiorna con gli slot creati o eliminati.

**Il filtro «Progetti» non nasconde gli altri progetti.** Scegliendo un progetto, le **assegnazioni delle stesse risorse su task di altri progetti restano visibili** con una colorazione **neutra** (grigio, bordo tratteggiato) e una voce dedicata nella legenda, così vedi dove le risorse sono già occupate e dove inserire i nuovi slot. Gli slot di altri progetti sono **solo di consultazione** da questo filtro: non si trascinano, non si ridimensionano, non si selezionano per l'eliminazione e un clic apre il task a cui appartengono. Il pannello dei task da assegnare e gli avvisi di sovraccarico continuano a considerare tutti gli slot della risorsa. Scegliendo «Tutti» tornano i colori normali.

<a id="slot-planning-drag-drop"></a>

### Assegnare con il drag-and-drop

1. Apri la Pianificazione e scegli la vista (per assegnare a giorni precisi usa «Giorno»; per periodi lunghi «Settimana» o «Mese»).
2. Nel pannello «Task da assegnare» trova il task (campo di ricerca o scorrimento).
3. **Trascina la scheda del task** sulla corsia della risorsa, nel giorno desiderato. L'inizio dello slot si aggancia al giorno rilasciato nella vista «Giorno», al lunedì della settimana nella vista «Settimana» e al primo del mese nella vista «Mese».
4. Si apre la finestra «Nuovo slot», già compilata: risorsa, «Data inizio», «Data fine» (calcolata per coprire le ore ancora da assegnare, con carico 100%) e ore suggerite. Modifica quello che serve.
5. Leggi l'**anteprima** in basso: giorni utili, capacità, ore e l'elenco di errori (rossi) e avvisi (arancio) ([Conflitti, avvisi ed errori](#slot-planning-conflicts)).
6. Premi «Assegna». Il task resta nel pannello finché ha ore non assegnate.

**Modificare uno slot esistente:**

- **Sposta:** trascinalo su un altro giorno o su un'altra corsia (altra risorsa). Viene salvato subito e mantiene la durata in giorni di calendario.
- **Ridimensiona:** trascina la maniglia sul bordo sinistro o destro. Il bordo opposto resta fermo.
- **Modifica in dettaglio:** clicca sullo slot per aprire «Modifica slot» (risorsa, date, ore, carico, straordinario, eccezioni, note); da lì puoi anche eliminarlo con «Elimina».
- Se la modifica è rifiutata (errore bloccante) compare un messaggio e lo slot resta com'era, evidenziato.
- Gli slot di task completati o annullati o di progetti chiusi non sono modificabili: il clic apre il task.

Se cambi le date senza indicare le ore, le ore dello slot vengono **riscalate** in proporzione alla nuova capacità: è il meccanismo che restituisce al task le ore non più coperte ([Interruzioni](#interruptions)).

<a id="slot-planning-non-contiguous"></a>

### Periodi non contigui e alternati

Uno slot copre sempre un intervallo continuo di date. Per lavorare a periodi discontinui o alternati (giorni singoli, settimane, mesi, finestre ripetute) crei **più slot dello stesso task**, anche sulla stessa risorsa.

**Esempio:** un task da 40 h si svolge lunedì–mercoledì delle settimane 1 e 3.

1. Trascina il task sulla corsia della risorsa, lunedì della settimana 1; imposta la fine al mercoledì e le «Ore allocate» a 20 → «Assegna».
2. Il task è ancora nel pannello (restano 20 h non assegnate): trascinalo di nuovo sul lunedì della settimana 3, fine mercoledì, «Ore allocate» 20 → «Assegna».
3. Le due barre sono separate e le tre barre del task mostrano 40 h assegnate.

Indica sempre le ore dei singoli slot quando ne crei più d'uno, altrimenti il primo slot userebbe tutta la sua capacità e potrebbe superare le ore pianificate (avviso `TASK_OVER_ALLOCATED`). Puoi anche ripartire lo stesso task tra risorse diverse creando uno slot per ciascuna.

<a id="slot-planning-exceptions"></a>

### Eccezioni: sabato, domenica, festivi

I giorni lavorativi della risorsa (di norma lunedì–venerdì) non vengono mai modificati per un singolo lavoro. Per lavorare in un giorno normalmente non lavorativo si usano le **eccezioni dello slot**:

- «Sabato», «Domenica»: rendono utilizzabili quei giorni per questo slot.
- «Festivi»: rende utilizzabili le festività che cadono in un giorno lavorativo.

Si attivano nella finestra dello slot, sezione «Eccezioni». Sul task («Eccezioni giorni lavorativi») puoi impostare i valori predefiniti con cui si propongono i nuovi slot.

Regole utili:

- Una festività che cade di sabato o domenica richiede **entrambe** le eccezioni (ad esempio «Domenica» e «Festivi» per la domenica di Pasqua).
- Un'assenza approvata esclude sempre il giorno, anche con le eccezioni.
- L'anteprima mostra subito quanti giorni utili e quante ore di capacità ottieni.

**Esempio:** per un intervento che include un sabato e una domenica con una risorsa che lavora da lunedì a venerdì, apri lo slot e spunta «Sabato» e «Domenica»: i due giorni entrano nel calcolo e la scheda della risorsa resta invariata.

<a id="slot-planning-conflicts"></a>

### Conflitti, avvisi ed errori bloccanti

Quando salvi uno slot l'applicazione lo valuta e distingue due casi:

- **Errori bloccanti:** lo slot non viene salvato; il messaggio dice cosa correggere.
- **Avvisi:** lo slot viene salvato ma i problemi sono evidenziati e segnalati.

**Errori bloccanti** (codice → significato in parole semplici):

| Codice | Cosa significa | Come risolvere |
| --- | --- | --- |
| `NO_USABLE_DAYS` | Nell'intervallo non c'è nessun giorno lavorativo per la risorsa («Nessun giorno lavorativo utile nell'intervallo per questa risorsa.») | Allarga le date o attiva le eccezioni sabato/domenica/festivi |
| `RESOURCE_UNAVAILABLE` | Tutti i giorni lavorativi dell'intervallo sono coperti da assenze o permessi approvati | Sposta lo slot o scegli un'altra risorsa |
| `TRAVEL_BLOCKED` | Il task è «Presso il cliente» e la risorsa ha blocchi trasferte in alcuni giorni utili | Escludi quei giorni, scegli un'altra risorsa o cambia il luogo del task |
| `CAPACITY_EXCEEDED` | Le ore indicate superano la capacità dello slot (straordinario incluso) | Riduci le ore, allunga lo slot, alza il carico % o dichiara uno straordinario |
| `INVALID_OVERTIME` | Capacità normale più straordinario superano 24 ore al giorno | Riduci lo straordinario |
| `SLOT_RANGE_TOO_LONG` | Lo slot dura più di 3 anni | Dividi in più slot |
| `INVALID_DATE_RANGE` | La data di inizio è dopo la data di fine | Correggi le date |

**Avvisi** (non bloccanti):

| Codice | Cosa significa |
| --- | --- |
| `ABSENCE_OVERLAP` | Alcuni giorni dello slot sono esclusi perché la risorsa ha assenze approvate |
| `RESOURCE_OVERLOAD` | In alcuni giorni la **somma delle ore** degli slot della risorsa supera la sua capacità (ore al giorno meno permessi, più lo straordinario dichiarato dagli slot di quel giorno) |
| `TASK_OVER_ALLOCATED` | Le ore assegnate superano le ore pianificate del task |

**Sovrapposizione non è conflitto.** Due o più slot della stessa risorsa possono coprire gli stessi giorni senza alcun avviso, finché la somma delle ore di ogni giorno resta entro la capacità (ad esempio 4 h + 4 h su una giornata da 8 h). Avvisi, notifiche, evidenziazioni nella corsia e filtro «Solo conflitti» compaiono **solo quando la somma delle ore supera la capacità**.

**Dove li vedi:**

- Nell'**anteprima** della finestra dello slot, aggiornata mentre cambi i campi.
- Dopo il salvataggio, un avviso «Slot salvato con avvisi» e gli slot coinvolti nel sovraccarico segnati con un punto esclamativo e un contorno tratteggiato nella corsia; il filtro «Solo conflitti» mostra solo quelli.
- Nella vista «Avvisi» ([Avvisi](#advanced-views-alerts)) e, per i sovraccarichi, in una **notifica** al responsabile del task, al project manager e agli utenti collegati alla risorsa.

**Come risolverli:** accorcia o sposta uno degli slot, riduci il «Carico %», dichiara lo straordinario necessario, assegna il lavoro a un'altra risorsa o ridistribuisci le ore.

<a id="slot-planning-multi-select"></a>

### Selezione multipla ed eliminazione

Con <kbd>Ctrl</kbd>, <kbd>Cmd</kbd> o <kbd>Maiusc</kbd> premuti, cliccando uno slot lo si aggiunge o toglie dalla selezione (da tastiera: <kbd>Spazio</kbd> sullo slot attivo). Una barra mostra il numero di slot selezionati con «Elimina selezionati» (dopo conferma) e «Annulla selezione». Le ore degli slot eliminati tornano non assegnate sui rispettivi task. L'eliminazione richiede il permesso di eliminazione sugli slot.

<a id="slot-planning-keyboard"></a>

### Da tastiera

La pianificazione si può usare senza il mouse:

- Sulla scheda di un task, il pulsante «Assegna…» apre la finestra «Nuovo slot» dove scegli risorsa e date con i campi del modulo, senza trascinare.
- Con il tasto <kbd>Tab</kbd> raggiungi ogni slot: <kbd>Invio</kbd> apre «Modifica slot», <kbd>Spazio</kbd> lo seleziona.
- Spostare o ridimensionare uno slot da tastiera equivale a cambiare le date nel modulo di modifica.
- <kbd>Esc</kbd> chiude la finestra. La Bacheca Kanban ha un selettore dello stato come alternativa al trascinamento.

<a id="slot-planning-from-task"></a>

### Dal dettaglio del task

Puoi creare e modificare gli slot anche dalla pagina del task: sezione «Slot di assegnazione», pulsante «Nuovo slot» (stessa finestra con anteprima) e, per ogni riga, modifica ed elimina. Una tabella elenca risorsa, periodo, ore, carico, straordinario ed eccezioni di ogni slot.

<a id="interruptions"></a>

## Interruzioni del lavoro

<a id="interruptions-principle"></a>

### Il principio

In Project Planner **non esiste una tabella di interruzioni o pause**, né un comando "interrompi task". Un'interruzione si gestisce nel modo più naturale: **riducendo, troncando o spostando le date degli slot** di assegnazione.

- Le ore che lo slot non copre più tornano **automaticamente** tra le «Ore non assegnate» del task, pronte per essere riassegnate più tardi, su altre date o ad altre risorse.
- Le **ore consuntivate non cambiano**: il lavoro già svolto resta registrato.
- Il task resta **uno solo**: non servono copie né task figli.

<a id="interruptions-recalculation"></a>

### Come funziona il ricalcolo

Quando cambi le date di uno slot (o la risorsa, il «Carico %» o le eccezioni) **senza digitare nuove ore**, l'applicazione mantiene costante il rapporto tra ore e capacità: in pratica, le ore per ogni giorno utile restano le stesse.

| Operazione sullo slot | Effetto sulle ore |
| --- | --- |
| Accorcio la data di fine (5 giorni, 40 h → 3 giorni) | Lo slot passa a 24 h: **16 h tornano non assegnate** |
| Allungo lo slot (3 → 5 giorni) | Le ore salgono in proporzione (può comparire l'avviso `TASK_OVER_ALLOCATED` se superano le pianificate) |
| Sposto lo slot su giorni con festività o assenze | Le ore calano in proporzione alla capacità persa |
| Elimino lo slot | **Tutte** le sue ore tornano non assegnate |
| Digito io le «Ore allocate» | Valgono le ore indicate (entro la capacità dello slot) |

Se la nuova posizione non ha giorni utili o supera i limiti, la modifica viene rifiutata con un errore e lo slot resta com'era ([Conflitti, avvisi ed errori](#slot-planning-conflicts)).

<a id="interruptions-flow"></a>

### Esempio: interrompere e riprendere un task

Anna lavora al task A (40 h) con uno slot dal lunedì al venerdì (5 giorni × 8 h). Mercoledì mattina arriva un lavoro urgente B che occupa Anna da mercoledì a venerdì.

1. Apri «Pianificazione» e trova lo slot del task A nella corsia di Anna.
2. **Tronca lo slot**: trascina la maniglia del bordo destro dal venerdì al martedì (oppure clicca lo slot, in «Modifica slot» porta la «Data fine» al martedì e lascia invariate le ore, poi «Salva»).
3. Lo slot ora copre lunedì–martedì con 16 h. Le 24 h restanti sono tornate **non assegnate**: nelle tre barre del task A la barra blu si accorcia e compare il tratto ambra, e il task riappare nel pannello «Task da assegnare» con "24 h da assegnare".
4. **Assegna il lavoro urgente**: trascina il task B sulla corsia di Anna dal mercoledì al venerdì e premi «Assegna».
5. **Riprendi A più tardi**: trascina il task A dal pannello sulla corsia di Anna nella settimana successiva. La finestra «Nuovo slot» propone le 24 h ancora da assegnare e una data di fine adeguata; premi «Assegna». Ora il task A ha due slot non contigui e tutte le sue ore sono di nuovo assegnate.
6. **Controlla:** le ore consuntivate di A sono rimaste quelle registrate, le ore residue e il completamento non sono cambiati.

<a id="interruptions-alternatives"></a>

### Altri modi di interrompere

- **Spostare lo slot intero:** trascinalo su altri giorni o su un'altra risorsa; la durata in giorni resta uguale.
- **Dividere in due periodi:** accorcia lo slot esistente e crea un secondo slot per il resto del lavoro, indicando le ore di ciascuno ([Periodi non contigui](#slot-planning-non-contiguous)).
- **Cedere il lavoro a un'altra risorsa:** accorcia lo slot della prima e crea un nuovo slot sulla seconda per le ore liberate.
- **Rimandare tutto:** elimina lo slot (con «Elimina»): tutte le ore tornano non assegnate.

<a id="interruptions-notes"></a>

### Cosa non cambia e cosa tenere presente

- Le **ore consuntivate, residue e il completamento** non cambiano mai modificando gli slot: dipendono solo dal consuntivo.
- Le ore non assegnate valgono `ore pianificate − ore assegnate` e **non sottraggono le ore già consuntivate**. Per questo, quando interrompi, **taglia dalla fine** dello slot: i giorni già lavorati restano coperti e non si ritrovano tra le ore da assegnare. Se tagli dall'inizio, le ore già svolte tornano comunque tra quelle non assegnate.
- Lo stato «In pausa» del task non è un'interruzione di pianificazione: non libera i giorni della risorsa ([Stati del task](#tasks-hours-statuses)).
- Un task con ore non assegnate vicino alla scadenza appare «A rischio» ([Stato rispetto alla scadenza](#tasks-hours-deadline)) e, se la scadenza è imminente e restano ore da lavorare, anche nella vista «Avvisi».

<a id="time-logging"></a>

## Consuntivo delle ore

<a id="time-logging-what"></a>

### Che cos'è

Il consuntivo registra le ore **realmente lavorate** su un task. Ogni registrazione ha una risorsa, una data, le ore, uno slot facoltativo e delle note. Le «Ore consuntivate» del task sono la somma delle sue registrazioni e da esse derivano le ore residue, il completamento e l'eventuale eccedenza ([Le ore](#tasks-hours-hours)).

<a id="time-logging-log"></a>

### Registrare le ore

**Dal task:**

1. Apri il task (da «Progetti», dalla Pianificazione o dalla Bacheca Kanban).
2. Nella sezione «Consuntivo ore» compila il modulo: «Risorsa» (di default la risorsa collegata al tuo utente), «Data» (di default oggi), «Ore» (da 0,25 a 24, a passi di 0,25), «Slot (facoltativo)» e «Note».
3. Premi «Registra ore». Le tre barre, le ore consuntivate, residue e il completamento si aggiornano subito.

**Da «Le mie assegnazioni»:** per ogni task assegnato premi «Registra ore» e compila lo stesso modulo.

Note:

- Lo «Slot (facoltativo)» collega la registrazione a uno slot della stessa risorsa e dello stesso task: serve solo come riferimento.
- Se il tuo utente non ha una risorsa collegata devi sceglierla nel modulo («Seleziona una risorsa…»); con l'ambito «Solo propri» puoi registrare solo per la tua risorsa.
- Il modulo non è disponibile se il progetto è chiuso o il task è «Completato» o «Annullato».

<a id="time-logging-over-planned"></a>

### Oltre le ore pianificate

Le ore **non sono mai bloccate** dal monte ore: un task che non hai segnato come completato resta aperto e può continuare ad accumulare ore anche dopo aver raggiunto o superato le pianificate.

- Quando una registrazione porta il consuntivo oltre il pianificato compare un avviso con l'eccedenza.
- Il task mostra l'eccedenza in rosso nella terza barra e nei dati («Eccedenza»).
- Il responsabile del task e il project manager ricevono una notifica "ore pianificate superate" (non chi ha registrato le ore).
- I task oltre il pianificato sono elencati nella Dashboard, in «Avvisi» e in «Revisione attività» ([Viste avanzate](#advanced-views)).
- Il completamento non supera mai il 100%; l'eccedenza si legge nelle ore.

<a id="time-logging-correct"></a>

### Correggere un errore

La tabella delle registrazioni del task mostra data, risorsa, ore, slot e note. Per correggere una registrazione sbagliata **eliminala** (icona cestino, con conferma) e inseriscila di nuovo: i totali si ricalcolano subito. L'eliminazione è consentita solo a chi ha il permesso di eliminazione sul consuntivo.

<a id="time-logging-early-close"></a>

### Chiusura anticipata

Se un task finisce prima di aver usato tutte le ore, impostalo su «Completato»: le ore residue diventano 0 anche se le consuntivate sono meno delle pianificate. Il completamento percentuale continua invece a riflettere le ore registrate sul monte ore. Impostandolo di nuovo su «Aperto» o «In corso» le ore residue tornano calcolate sul consuntivo.

<a id="time-logging-notes"></a>

### Cosa non fa il consuntivo

- Non modifica gli slot: ore lavorate e ore assegnate sono grandezze indipendenti ([Interruzioni](#interruptions)).
- Gli «Interventi» del progetto sono un archivio descrittivo separato: non alimentano il consuntivo dei task ([Archivi e sotto-moduli del progetto](#project-modules-interventions)).

<a id="project-modules"></a>

## Archivi e sotto-moduli del progetto

Nella scheda di ogni progetto le schede (tab) sotto il riepilogo danno accesso agli archivi del progetto. Ogni tab compare solo se il tuo ruolo ha il permesso di lettura sulla sezione corrispondente; i pulsanti di scrittura richiedono i permessi di creazione, modifica o eliminazione e spariscono se il progetto è chiuso ([Chiudere e riaprire un progetto](#projects-closing)).

<a id="project-modules-interventions"></a>

### Interventi eseguiti

Tab «Interventi»: l'archivio degli interventi effettuati sul progetto.

1. Premi «Nuovo intervento».
2. Indica data, descrizione, ore (facoltative), «Risorsa» coinvolta (facoltativa) e note.
3. Il totale in fondo somma le ore degli interventi ("Ore totali degli interventi").

Gli interventi sono un registro descrittivo: non modificano slot né consuntivo dei task.

<a id="project-modules-issues"></a>

### Segnalazioni del cliente

Tab «Segnalazioni cliente»: richieste, problemi o feedback, con stato di risoluzione e assegnazione interna.

1. «Nuova segnalazione»: titolo, «Origine» (Cliente o Interna), «Gravità» (Bassa, Media, Alta, Critica), «Stato» (Aperta, In corso, Chiusa), «Scadenza», «Assegnata a» e descrizione (Markdown).
2. L'utente a cui assegni la segnalazione riceve una notifica.
3. Il filtro «Stato» sopra l'elenco restringe le segnalazioni mostrate.

**Dalla segnalazione al task.** Per trasformare una segnalazione in lavoro pianificabile:

1. Apri la segnalazione e premi «Crea task dalla segnalazione».
2. Conferma nome e «Ore pianificate»: il task viene creato nel progetto con la descrizione e la scadenza della segnalazione e rimane **collegato** ad essa («Task collegato»).
3. Poi pianificalo come ogni altro task ([Pianificazione a slot](#slot-planning)).

Se il task esiste già usa «Collega task esistente» (si scelgono solo task dello stesso progetto); «Scollega task» rimuove il collegamento senza toccare il task.

<a id="project-modules-attachments"></a>

### Note e documenti allegati

Tab «Allegati» (e sezione «Note e documenti allegati» nella pagina del task per gli allegati del task).

Un allegato può essere di due tipi:

- **File conservato dal server.** Premi «Scegli file…» e seleziona un file dal tuo computer: viene **caricato** e conservato in una cartella dedicata del server (dimensione massima 25 MB per impostazione predefinita, modificabile da chi gestisce il server). Nell'elenco compare «File conservato sul server» con il pulsante «Scarica»: lo scarico richiede di essere autenticati e di avere il permesso di lettura sugli allegati.
- **Collegamento o percorso.** Scrivi a mano, nel campo «Collegamento o percorso», un URL http(s) oppure un percorso di rete o locale come `\\server\cartella\file.pdf`. I collegamenti http(s) sono cliccabili; i percorsi di rete o locali sono mostrati come testo, da copiare e aprire con il proprio sistema.

> **Perché «Scegli file…» carica il file.** Per sicurezza un browser non rivela mai il percorso reale di un file scelto dal computer: l'unico modo di usarlo è caricarlo sul server. Il file scelto con il selettore viene quindi **sempre** conservato nella cartella dedicata, qualunque sia l'impostazione degli allegati.

Cosa succede a un **percorso digitato a mano** dipende dall'impostazione scelta dall'amministratore in «Impostazioni applicazione» ([Impostazioni applicazione](#admin-data-settings)):

- «Mantieni il file nel percorso indicato (viene salvato solo il collegamento)» (predefinita): il percorso resta un semplice riferimento, il file non viene toccato.
- «Copia il file nella cartella dedicata e aggiorna il percorso»: se il percorso è locale e rientra in una delle cartelle consentite dall'amministratore, il server **copia il file** nella cartella dedicata e **aggiorna il percorso** con quello della copia. Gli URL http(s) non vengono mai copiati e un percorso fuori dalle cartelle consentite resta un semplice collegamento. Se il file indicato dentro una cartella consentita non esiste o supera il limite di dimensione, compare un errore e nulla viene salvato.

Il dialogo dell'allegato dice sempre cosa succederà, per esempio «Il file verrà caricato e conservato dal server nella cartella dedicata.» oppure «Verrà salvato solo il collegamento o il percorso: il file non viene copiato.».

1. «Nuovo allegato»: «Titolo», «Nome del file», «Collegamento o percorso» oppure «Scegli file…», e note. Scegliendo un file il percorso digitato non viene usato.
2. Con «Livello» scegli se l'allegato appartiene al progetto, a uno dei suoi task o a una delle sue offerte.
3. L'elenco mostra anche chi lo ha inserito.
4. In modifica, scegliendo un altro file o cambiando il percorso il file conservato precedente viene **sostituito** (o **eliminato**, se il nuovo valore è un semplice collegamento); se non tocchi il percorso il file resta. Eliminando l'allegato, il task o il progetto si elimina anche il file conservato.
5. I file conservati **non fanno parte** dell'Import/Export JSON ([Import/Export JSON](#admin-data)): un allegato importato mantiene titolo, nome del file e note, ma senza il file.

<a id="project-modules-meetings"></a>

### Minute delle riunioni

Tab «Minute riunioni».

1. «Nuova riunione»: titolo, data, orario di inizio e fine, «Partecipanti» (scelti tra le risorse), «Ordine del giorno», «Minute / decisioni» (Markdown) e note.
2. La spunta «Ricorrente» con il «Giorno della settimana» indica una riunione che si ripete ogni settimana: nel «Calendario controlli» compare ogni settimana a partire dalla data di inizio.
3. Con l'ambito «Solo propri» si vedono solo le riunioni a cui partecipa la propria risorsa.

<a id="project-modules-offers"></a>

### Offerte

Tab «Offerte»: preventivi del progetto, suddivisi in fasi.

1. «Nuova offerta»: titolo, «Codice offerta», «Stato» (In corso, Inviata, Accettata, Rifiutata), «Inizio esecuzione» e «Fine esecuzione» (il periodo di installazione e assistenza presso il cliente; la fine non può precedere l'inizio) e note. Le note supportano il Markdown (titoli, elenchi, tabelle, grassetto…) e, incollando da email, Excel o pagine web, il formato viene convertito ([Campi Markdown e incolla da altre applicazioni](#getting-started-markdown-paste)).
2. Nell'offerta aggiungi le righe con «Nuova riga»: «Fase», «Ore stimate», «Costo unitario» (costo per ora, senza valuta) e ordine. Il costo della riga è ore × costo unitario.
3. L'offerta mostra il totale delle ore e del costo, il codice, lo stato e il periodo di esecuzione.
4. «Copia offerta» duplica l'offerta con le sue righe e il periodo di esecuzione, utile per varianti: codice e allegati non vengono copiati e lo stato riparte da «In corso».
5. Ogni offerta ha la propria sezione «Note e documenti allegati», che funziona come quella del progetto ([Note e documenti allegati](#project-modules-attachments)): file caricati sul server oppure collegamenti/percorsi. Gli allegati di un'offerta compaiono anche nel tab «Allegati» del progetto, con il livello «Offerta» e il nome dell'offerta, e si eliminano insieme ad essa.

Le offerte non creano task né ore pianificate: sono un archivio di stima.

<a id="project-modules-updates"></a>

### Aggiornamenti di progetto

Tab «Aggiornamenti»: una bacheca cronologica delle novità del progetto. «Nuovo aggiornamento» richiede titolo e contenuto (Markdown); l'autore è l'utente che lo pubblica.

<a id="project-modules-comments"></a>

### Commenti del progetto

Tab «Commenti»: raccoglie in **sola lettura** i commenti di tutti i task del progetto. Per scrivere o modificare un commento apri il task ([Commenti e menzioni](#comments-notifications-comments)).

<a id="project-modules-report"></a>

### Report del progetto

Tab «Report»: PDF, email e Markdown del progetto, con selezione dei contenuti ([Report ed esportazioni](#reports-exports)).

<a id="comments-notifications"></a>

## Commenti, menzioni e notifiche

<a id="comments-notifications-comments"></a>

### Commenti sui task

Ogni task ha una discussione nella propria pagina, sezione «Commenti».

1. Scrivi nel campo «Nuovo commento» e premi «Pubblica commento».
2. L'autore (o chi ha il permesso di modifica/eliminazione sui commenti) può modificare un commento con «Modifica commento» (compare l'etichetta «modificato») o eliminarlo con «Elimina commento».
3. I commenti sono **testo semplice**, non Markdown; le @menzioni vengono evidenziate.
4. Se il progetto è chiuso i commenti si leggono ma non si possono scrivere.

La tab «Commenti» del progetto li raccoglie tutti in sola lettura ([Commenti del progetto](#project-modules-comments)).

<a id="comments-notifications-mentions"></a>

### Menzioni (@)

Per attirare l'attenzione di un collega scrivi `@` seguito dalla parte della sua email prima della chiocciola: per `mario.rossi@azienda.it` scrivi `@mario.rossi`; vale anche l'email completa.

- Durante la digitazione l'applicazione propone gli utenti attivi: l'autocompletamento richiede il permesso di lettura sugli utenti. Senza quel permesso la regola vale ugualmente, ma devi digitare il nome per intero.
- Se la parte locale è **ambigua** (due utenti la condividono) la menzione viene ignorata e nessuno riceve la notifica: usa l'email completa.
- Ogni utente menzionato, **escluso l'autore**, riceve una notifica.
- Le menzioni riconosciute dal sistema sono evidenziate in modo più marcato nel commento.

<a id="comments-notifications-bell"></a>

### La campanella delle notifiche

L'icona a campana nell'header mostra il numero delle notifiche non lette (dalle ultime 100 caricate; oltre 99 compare "99+").

1. Clicca la campanella per aprire il pannello con l'elenco, dalla più recente; le non lette sono evidenziate.
2. Clicca una notifica per aprire la pagina collegata: la notifica viene segnata come letta (serve il permesso di modifica sulle notifiche).
3. «Segna tutte come lette» azzera il contatore.
4. Il pannello si chiude con <kbd>Esc</kbd> o cliccando fuori.

**Tempo reale.** Le notifiche arrivano **senza ricaricare la pagina**, tramite una connessione WebSocket tenuta aperta mentre usi l'applicazione. Se la connessione cade viene ripristinata automaticamente con tentativi a distanza crescente e, dopo la riconnessione, l'elenco viene ricaricato. Se non vedi la campanella, il tuo ruolo non ha il permesso di lettura sulle notifiche.

**Lingua.** Il server genera i testi in inglese: l'interfaccia li mostra nella lingua che hai scelto (IT o EN). Per un tipo di notifica sconosciuto o dal formato inatteso viene mostrato il testo originale.

<a id="comments-notifications-types"></a>

### Quando arriva una notifica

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

<a id="comments-notifications-vs-alerts"></a>

### Notifiche e vista Avvisi

Le notifiche sono **eventi** che ti raggiungono nel momento in cui accadono. La vista «Avvisi» è invece una **fotografia sempre aggiornata** della situazione (scadenze imminenti, ore oltre il pianificato, conflitti di slot e trasferte): vedi [Avvisi](#advanced-views-alerts).

<a id="advanced-views"></a>

## Viste avanzate

Il gruppo «Viste» del menu raccoglie le schermate di sola analisi e controllo. Ognuna richiede la lettura delle sezioni di cui usa i dati ([Indice delle schermate](#screens-index)); le parti facoltative (slot, risorse, riunioni, milestone, sedi, assenze) compaiono solo se hai anche il relativo permesso. Dove la specifica elenca soltanto il nome di una vista, questa guida descrive l'**interpretazione adottata dall'applicazione**.

Le viste condividono gli stessi dati di progetti, task e slot e si **riallineano dopo ogni modifica**: se elimini un progetto o un task, questo sparisce subito da Gantt, Kanban, dashboard e dalle altre viste (senza ricaricare la pagina); creazione, copia e modifica di progetti, task, slot e consuntivi fanno ricaricare i dati alla visita successiva.

<a id="advanced-views-dashboard"></a>

### Dashboard

La Dashboard (scorciatoia <kbd>g</kbd> <kbd>d</kbd>) è la pagina iniziale per tutti i ruoli tranne «Risorsa». Mostra indicatori (KPI) con grafici a ciambella e a barre; ogni grafico ha legenda con i valori e un'alternativa testuale per i lettori di schermo.

I widget disponibili:

- «Progetti aperti e chiusi»;
- «Ore pianificate, consuntivate, residue» con la percentuale consuntivata;
- «Task per stato»;
- «Task oltre le ore pianificate»;
- «Carico delle risorse» (prossime 4 settimane, risorse più cariche; richiede la lettura di risorse e slot);
- «Scadenze imminenti» (task aperti con ore residue e scadenza entro 14 giorni, scaduti inclusi);
- «Avvisi» (finestra di 14 giorni; richiede la lettura di task e slot).

**Filtrare e ordinare.** Con i filtri della dashboard scegli un cliente e/o un progetto; «Ordina elenchi» ordina le liste per «Scadenza», «Nome», «Ore residue» o «Eccedenza».

**Personalizzare.** Premi «Personalizza»: puoi mostrare o nascondere ogni widget e cambiarne l'ordine con le frecce; «Ripristina predefinito» torna alla disposizione iniziale.

> **Dove sono salvate le scelte.** Widget visibili, ordine, filtri e ordinamento sono salvati **solo nel browser che stai usando**, per il tuo utente: non vengono memorizzati sul server e non si ritrovano su un altro computer o browser. Cancellando i dati del sito tornano i valori predefiniti.

<a id="advanced-views-gantt"></a>

### Gantt

La vista «Gantt» ha due modalità, scelte in «Tipo di Gantt», e uno zoom a giorno, settimana o mese.

- **«Per progetto»:** scegli il progetto; i task sono raggruppati per revisione («Senza revisione» per gli altri) e le milestone compaiono come marcatori. La barra di ogni task va dalla data di inizio alla scadenza; se il task non ha date la barra copre il periodo degli slot (segnalato in legenda come «Periodo ricavato dagli slot (task senza date)»); con una sola data compare un marcatore; senza date né slot il task resta in elenco con l'indicazione «Senza date» e nessuna barra. La barra mostra la quota assegnata e quella consuntivata (la stessa logica delle tre barre) e l'eccedenza oltre il pianificato; un indicatore segna oggi.
- **«Per risorsa»:** mostra la timeline delle risorse con i loro slot, festività, assenze, permessi e blocchi trasferte, **in sola lettura** («Sola lettura: per modificare gli slot usa la Pianificazione.»).

<a id="advanced-views-kanban"></a>

### Bacheca Kanban

La «Bacheca Kanban» (<kbd>g</kbd> <kbd>k</kbd>) mostra i task in colonne per stato: «Aperto», «In corso», «Completato», «In pausa», «Annullato».

1. Filtra per «Progetti», «Responsabile» o «Risorsa».
2. **Cambia lo stato** trascinando la scheda in un'altra colonna, oppure, da tastiera o da tocco, con il selettore dello stato presente sulla scheda.
3. La modifica è immediata; se il server la rifiuta (ad esempio perché il progetto è chiuso) la scheda torna dov'era e compare un messaggio.

La bacheca è in sola lettura per i progetti chiusi e per chi non ha il permesso di modifica sui task. Lo stato «Completato» o «Annullato» chiude il task ([Stati del task](#tasks-hours-statuses)).

<a id="advanced-views-resource-load"></a>

### Carico risorse

La vista «Carico risorse» è una mappa di calore delle ore assegnate rispetto alle ore disponibili di ogni risorsa, per giorno, settimana o mese. La disponibilità è la capacità del calendario della risorsa, già al netto di festività, assenze e permessi. Il colore indica il livello: «Libero», «Basso (< 50%)», «Medio (< 85%)», «Alto (fino al 100%)» e «Sovraccarico (> 100%)».

Puoi filtrare per «Tipo risorsa», «Reparto» e progetto, mostrare «Solo sovraccarichi» e includere le «Risorse nascoste». Cliccando una cella si apre la Pianificazione sullo stesso periodo, dove modificare gli slot.

<a id="advanced-views-alerts"></a>

### Avvisi

La vista «Avvisi» (<kbd>g</kbd> <kbd>a</kbd>) raggruppa per tipo ciò che richiede attenzione, nei prossimi giorni a scelta in «Giorni di anticipo» (7, 14, 30 o 60; predefinito 14):

- «Scadenze imminenti»: task aperti con ore residue e scadenza vicina o già superata;
- «Ore oltre il pianificato»: task con consuntivo superiore alle ore pianificate;
- «Conflitti e sovraccarichi di slot»: i giorni in cui la somma delle ore assegnate a una risorsa supera la sua capacità (straordinario dichiarato incluso); la semplice sovrapposizione di slot entro la capacità non compare;
- «Conflitti con blocchi trasferte»: slot di task presso il cliente in giorni di blocco trasferte.

Ogni avviso ha il testo in lingua e i collegamenti a task, progetto o risorsa. Il menu mostra, accanto ad «Avvisi», il numero degli avvisi attivi, aggiornato quando entri nell'applicazione, quando la finestra torna in primo piano e ogni 5 minuti. Con l'ambito «Solo propri» vedi solo gli avvisi dei tuoi task.

<a id="advanced-views-review"></a>

### Revisione attività

«Revisione attività» è una **tabella di controllo di tutti i task** (interpretazione adottata): per ciascuno mostra stato, responsabile, scadenza, ore pianificate, consuntivate e residue, completamento, eccedenza e lo stato rispetto alla scadenza ([Stato rispetto alla scadenza](#tasks-hours-deadline)).

1. Filtra con la ricerca, «Progetti», «Stato», il responsabile, «Rispetto alla scadenza» e «Solo oltre il pianificato».
2. Ordina cliccando l'intestazione di una colonna (di nuovo per invertire).
3. Cambia lo stato di un task direttamente dalla riga, se hai il permesso.

<a id="advanced-views-annotations"></a>

### Annotazioni

La vista «Annotazioni» raccoglie in un solo posto il campo «Annotazione» dei task di tutti i progetti (interpretazione adottata).

1. Con «Mostra» scegli «Con annotazione», «Da annotare» (task aperti senza annotazione) o «Tutti».
2. Filtra per progetto o cerca per testo.
3. Scrivi o correggi l'annotazione sul task («Aggiungi» per i task che ne sono privi); è un testo semplice, e lasciandolo vuoto l'annotazione viene rimossa. Serve il permesso di modifica sui task.

<a id="advanced-views-map"></a>

### Mappa attività

La «Mappa attività» mostra su una mappa (Leaflet con tessere OpenStreetMap) gli **indirizzi dei clienti e le sedi che hanno coordinate**, con i task che li usano: nel popup di ogni luogo trovi i task con il loro stato e il collegamento al progetto.

- Filtri: «Cliente», «Progetti», «Solo luoghi con task», «Solo task aperti».
- Il riepilogo indica quanti luoghi sono sulla mappa e quanti **senza coordinate**; questi ultimi sono elencati a parte, perché non possono essere posizionati. L'applicazione non fa geocodifica.
- Le tessere richiedono una connessione a Internet: se non si caricano la pagina lo segnala e restano utilizzabili marcatori ed elenco.
- Le coordinate degli indirizzi dei clienti si inseriscono nella scheda del cliente ([Indirizzi](#registries-addresses)); quelle delle sedi non si inseriscono dall'interfaccia ([Sedi e coordinate](#registries-plants)).

<a id="advanced-views-calendar"></a>

### Calendario controlli

Il «Calendario controlli» è un **calendario mensile** (interpretazione adottata) che riunisce le date già presenti nei dati: «Scadenza task», «Milestone», «Riunione» (anche le ricorrenti, ogni settimana dal giorno di inizio), «Assenza» (solo approvate), «Blocco trasferte» e «Festività».

1. Naviga con «Mese precedente» e «Mese successivo».
2. Filtra per progetto, risorsa e tipo di elemento con le spunte.
3. Clicca un giorno per leggerne i dettagli; le celle troppo piene mostrano "+N altri".

Non è un calendario in cui inserire eventi: le voci si creano nelle rispettive schermate (task, milestone, riunioni, assenze...).

<a id="reports-exports"></a>

## Report ed esportazioni

<a id="reports-exports-reports"></a>

### Il pannello Report

Progetti, task e risorse hanno un pannello **Report** per condividerne lo stato:

- **Progetto:** tab «Report» nella scheda del progetto.
- **Task:** sezione «Report» in fondo alla pagina del task.
- **Risorsa:** sezione «Report della pianificazione» in fondo alla scheda della risorsa.

Il pannello compare solo a chi ha il permesso di esportazione sulla sezione corrispondente (`projects`, `tasks` o `resources`). Per prima cosa scegli i **contenuti** con le spunte:

| Report | Contenuti selezionabili |
| --- | --- |
| Progetto | Ore (pianificate, consuntivate, rimanenti), Task, Assegnazioni, Commenti, Documenti allegati |
| Task | Ore (pianificate, consuntivate, rimanenti), Assegnazioni, Commenti, Documenti allegati |
| Risorsa | Ore (pianificate, consuntivate, rimanenti), Assegnazioni, Assenze, Blocchi trasferte |

Poi scegli la «Lingua del report» (Italiano o English: parte dalla lingua dell'interfaccia ma è indipendente). Per la risorsa puoi limitare il periodo con «Dal» e «Al»: se lasci vuoto il report copre 90 giorni a partire da oggi. Senza alcun contenuto selezionato compare «Seleziona almeno un contenuto.» e i pulsanti restano disattivati.

Le azioni disponibili sono tre: «Scarica PDF», «Prepara email» e, solo per i progetti, «Scarica Markdown».

<a id="reports-exports-pdf"></a>

### PDF

«Scarica PDF» genera sul server un documento A4 con i contenuti scelti e lo scarica. Le tabelle hanno colonne a larghezza fissa con il testo lungo che va a capo, l'intestazione si ripete a ogni pagina e il piè di pagina riporta il titolo e la numerazione delle pagine. Per condividerlo con la risorsa o con altri allegalo a mano a un messaggio.

<a id="reports-exports-email"></a>

### Email con l'HTML negli appunti

L'applicazione **non invia email** da sola: prepara tutto per il tuo programma di posta.

1. Scegli i contenuti e la lingua e premi «Prepara email».
2. Il report in formato **HTML viene copiato negli appunti** (come testo formattato, con una versione in testo semplice di riserva): compare «Report HTML copiato negli appunti».
3. Si apre la finestra di composizione del tuo programma di posta (tramite un collegamento `mailto:`) con **destinatari e oggetto già compilati**.
4. **Incolla** (<kbd>Ctrl</kbd>+<kbd>V</kbd>) il contenuto nel corpo del messaggio e invia.

Cose da sapere:

- Un collegamento `mailto:` può trasportare solo destinatari e oggetto, **non il corpo**: per questo il report va incollato dagli appunti. Un riquadro sotto i pulsanti lo ricorda.
- La copia negli appunti funziona solo su pagine sicure (HTTPS o localhost) e se il browser la consente. Se non riesce compare «Copia negli appunti non riuscita» e il riquadro avvisa di riprovare o di scaricare il PDF.
- Il PDF **non viene allegato in automatico**: scaricalo con «Scarica PDF» e allegalo tu.
- Destinatari precompilati: per il **progetto** i project manager, i responsabili dei task e gli utenti collegati a risorse con slot nel progetto; per il **task** il team del progetto più il responsabile e le risorse del task; per la **risorsa** gli utenti collegati a quella risorsa **più l'«Email» indicata nella scheda della risorsa** (senza doppioni). Alle email di progetto e di task si aggiunge anche l'«Email» delle risorse con slot. Contano solo gli utenti attivi con email. Se non ce ne sono compare «Nessun destinatario trovato: inseriscili a mano.»; per la risorsa il messaggio è «Nessun destinatario: imposta l'email nella scheda della risorsa o collega un utente.».
- Se il programma di posta non si apre, il report resta comunque negli appunti (se la copia è riuscita): aprine uno a mano e incolla.

<a id="reports-exports-markdown"></a>

### Markdown del progetto

«Scarica Markdown» (solo progetti) scarica un file `.md` con gli stessi contenuti selezionati, utile per documentazione o per strumenti di testo.

<a id="reports-exports-slots"></a>

### Export slot in CSV ed Excel

Nella Pianificazione, il menu «Esporta slot» scarica gli slot di assegnazione in **CSV** («Scarica CSV») o **Excel** («Scarica Excel (.xlsx)»). Serve il permesso di esportazione sugli slot (di norma project manager e responsabile di reparto).

- Il file rispetta i filtri correnti: il progetto scelto, la risorsa (solo se ne hai selezionata **una**: con più risorse selezionate l'export le include tutte) e il periodo visibile, se la spunta «Solo il periodo visualizzato» è attiva (lo è all'inizio).
- Le colonne sono: `slot_id`, `project_id`, `project`, `task_id`, `task`, `resource_id`, `resource`, `start_date`, `end_date`, `allocated_hours`, `load_pct`, `overtime_hours_per_day`, `allow_saturday`, `allow_sunday`, `allow_holidays`, `notes`.
- Il CSV è in UTF-8 con BOM, quindi si apre correttamente in Excel; le celle che inizierebbero come formule vengono neutralizzate.
- Dopo il download compare «Export degli slot scaricato».

<a id="reports-exports-json"></a>

### Import/Export JSON

La copia completa dei dati in formato JSON si gestisce dalla pagina «Import/Export» ([Import/Export JSON](#admin-data)).

<a id="admin-data"></a>

## Import/Export JSON

<a id="admin-data-page"></a>

### La pagina Import/Export

La pagina «Amministrazione» › «Import/Export» (percorso `/admin/data`) permette di esportare e importare una copia dei dati in formato JSON. È visibile a chi ha il permesso di esportazione o di creazione sulla sezione `import_export`: per impostazione predefinita solo all'amministratore.

<a id="admin-data-export"></a>

### Esportare

1. Premi «Esporta JSON».
2. Viene scaricato un file con progetti, revisioni (con il loro stato), cartelle dei task, milestone, task, slot, consuntivi, commenti, archivi di progetto (interventi, segnalazioni, allegati, offerte e righe, aggiornamenti, riunioni), risorse con assenze, permessi e blocchi trasferte, tipi risorsa, clienti con indirizzi, sedi, festività locali, template e impostazioni.
3. **Non sono inclusi** utenti, hash delle password, token né segreti. I riferimenti a utenti (project manager, responsabile del task, autori) viaggiano come indirizzi email.

Il file ha un formato versionato (`pjplan-export`, versione 1).

<a id="admin-data-import"></a>

### Importare

1. Premi «Scegli file JSON» e seleziona il file. L'applicazione lo controlla e mostra il contenuto («Contenuto del file:») con i conteggi per tipo; se il file non è valido compare il motivo (JSON non valido, formato non riconosciuto o versione non supportata).
2. Premi «Importa» e conferma la domanda «Confermi l'import?».
3. Al termine compare un riepilogo («Import completato») con quanti record sono stati creati per tipo.

> **Attenzione: l'import crea sempre nuovi record.** Importare due volte lo stesso file **duplica i dati** (tranne i progetti con codice: vedi sotto). L'operazione è **tutto-o-niente**: in caso di errore non viene importato nulla («Import non riuscito: nessun dato è stato importato.»).

> **Codici progetto.** Il «Codice» di un progetto è univoco. Se un progetto del file ha un codice già usato da un progetto esistente, o due progetti del file hanno lo stesso codice (senza distinguere maiuscole e spazi), l'import viene rifiutato per intero con un messaggio che elenca i codici in conflitto: modifica i codici nel file (o elimina i progetti già presenti) e riprova. Per questo reimportare lo stesso file fallisce finché esistono i progetti con codice. I progetti senza codice non hanno questo limite.

Dettagli utili:

- Gli identificativi vengono rimappati: i riferimenti tra i record importati restano coerenti.
- I tipi risorsa con lo stesso nome vengono riutilizzati; le impostazioni già presenti vengono ignorate («Impostazioni già presenti (ignorate)» nel riepilogo).
- I riferimenti agli utenti vengono risolti con gli utenti già presenti nella destinazione, tramite l'email.
- Le ore consuntivate dei task vengono **ricalcolate dalle registrazioni** importate.
- Il file può avere una dimensione massima, stabilita dalla configurazione del server (50 MB per impostazione predefinita).
- Le righe dei permessi dei ruoli e i nuovi utenti non sono parte dell'import: ricrea gli utenti dalla pagina «Utenti».
- **I file degli allegati non sono inclusi.** Il file conserva solo i metadati dell'allegato (titolo, nome del file, note): i file conservati dal server e il loro percorso sul server restano fuori dal JSON, quindi dopo l'import quell'allegato non ha più il file.

<a id="admin-data-usecases"></a>

### Quando usarlo

- **Copia di sicurezza** o archivio dei dati di lavoro.
- **Trasferimento** di una configurazione di partenza (risorse, clienti, template) in una nuova installazione.
- Caricamento iniziale delle **sedi** (e delle loro coordinate), non gestibili dall'interfaccia ([Sedi e coordinate](#registries-plants)).

Non è uno strumento di sincronizzazione continua: per lo stesso motivo (nuovi record a ogni import) non va usato per aggiornare dati già presenti.

<a id="admin-data-settings"></a>

### Impostazioni applicazione

La pagina «Amministrazione» › «Impostazioni applicazione» (percorso `/admin/settings`) è visibile a chi ha il permesso di lettura sulla sezione `settings`; per modificare serve anche il permesso di modifica (per impostazione predefinita solo l'amministratore). Contiene le **ore giornaliere dei task** e le impostazioni degli **allegati** ([Note e documenti allegati](#project-modules-attachments)); ogni gruppo si salva con «Salva». In fondo c'è la sezione «Aggiornamenti» ([Aggiornamenti](#admin-data-updates)).

| Impostazione | Significato |
| --- | --- |
| «In sede», «Remoto», «Presso il cliente» (gruppo «Ore giornaliere dei task») | Ore di lavoro al giorno per luogo di esecuzione, tra 0,5 e 24 (predefinite 8, 8 e 10). Servono a calcolare la durata in giorni di un task (ore pianificate ÷ ore al giorno) nel ricalcolo delle date dei task collegati ([Collegamenti tra task e ricalcolo delle date](#tasks-hours-links)). Valgono dai ricalcoli successivi: le date già salvate non cambiano da sole. |
| «Percorsi digitati a mano» | «Mantieni il file nel percorso indicato (viene salvato solo il collegamento)» (predefinita) oppure «Copia il file nella cartella dedicata e aggiorna il percorso». Riguarda solo i percorsi scritti a mano: un file scelto con «Scegli file…» è sempre caricato nella cartella dedicata. |
| «Cartella dedicata dei file» | Percorso assoluto sul server in cui sono conservati i file. Vuoto = cartella predefinita (`backend/storage/attachments`, oppure quella indicata dalla variabile `ATTACHMENTS_DIR` del server). Viene creata se manca e deve essere scrivibile. Cambiandola, i file già conservati **non vengono spostati**: restano scaricabili dalla posizione originale. |
| «Cartelle da cui è consentita la copia» | Una cartella assoluta per riga. In modalità copia un percorso digitato viene copiato **solo** se il file (dopo aver risolto eventuali collegamenti simbolici) sta dentro una di queste cartelle. |

Perché le cartelle consentite: copiare un percorso significa che è il **server** a leggere quel file; senza un elenco chiuso, un utente potrebbe farsi copiare e scaricare qualsiasi file del server. Con l'elenco vuoto non si copia nulla e la pagina avvisa con «La copia è attiva ma l'elenco è vuoto: nessun percorso digitato verrà copiato.». Valgono inoltre queste regole: si copiano solo file regolari entro il limite di dimensione (variabile `ATTACHMENTS_MAX_MB`, 25 MB per impostazione predefinita); non sono ammesse la radice del disco né cartelle che contengono la cartella dedicata o sono al suo interno.

Il paese predefinito delle festività resta nella pagina «Festività» ([Paese predefinito](#holidays-default-country)).

<a id="admin-data-updates"></a>

### Aggiornamenti

In fondo alla pagina «Impostazioni applicazione» c'è la sezione «Aggiornamenti», visibile a chi ha il permesso di lettura sulla sezione `settings`. **Avviare** un aggiornamento richiede anche il permesso di modifica (per impostazione predefinita solo l'amministratore); chi può solo leggere vede le informazioni ma non il pulsante «Aggiorna».

La sezione mostra:

- «Versione installata» (con l'identificativo del commit, se noto);
- «Modalità di aggiornamento»: **«Dall'applicazione: agente di aggiornamento attivo»**, **«Dall'applicazione: agente di aggiornamento non raggiungibile»** oppure **«Manuale: l'aggiornamento da questa pagina non è configurato»** (si sceglie in fase di installazione con la variabile `UPDATER_MODE`, `agent` oppure `none`, predefinita);
- «Ultima versione pubblicata» con la data, le «Note della versione» e il collegamento «Apri la release su GitHub».

**Controllo delle novità.** L'applicazione legge l'ultima release **stabile** (bozze e pre-release sono ignorate) dal repository GitHub configurato (`GITHUB_REPO`; se il repository è privato serve un token di sola lettura in `UPDATE_CHECK_TOKEN`). Il risultato resta in memoria per un'ora (cinque minuti se il controllo è fallito); «Controlla aggiornamenti» ripete subito il controllo, ma al massimo una volta al minuto. Se il server non ha accesso a Internet, o GitHub limita le richieste, compare il motivo e il resto della pagina continua a funzionare.

**Aggiornare dall'applicazione** (solo modalità con agente):

1. Premi «Aggiorna»: compare la finestra «Aggiornare l'applicazione?», che ricorda che l'applicazione sarà **indisponibile per qualche decina di secondi**, che prima viene fatto un **backup automatico** e che, **in caso di errore, si torna alla versione precedente**.
2. Confermando con «Aggiorna», l'applicazione non esegue nulla da sola: scrive una richiesta che viene presa in carico da un **agente di aggiornamento installato sul server**. È possibile aggiornare **solo all'ultima versione pubblicata e solo se più recente** di quella installata (niente ritorni a versioni precedenti né versioni arbitrarie) e **una richiesta alla volta**.
3. La pagina mostra l'avanzamento, aggiornato ogni pochi secondi, con la fase corrente («Backup», «Download», «Immagine», «Riavvio», «Verifica») e il messaggio dell'agente. Durante il riavvio la pagina può non ricevere risposta per qualche istante: è normale e viene segnalato.
4. A fine aggiornamento la pagina si **ricarica da sola** sulla nuova versione e tutti gli utenti ricevono la notifica di applicazione aggiornata ([Novità](#getting-started-whats-new)).
5. Se l'aggiornamento non riesce compare «Aggiornamento non riuscito.», con l'indicazione che è stata ripristinata la versione precedente (se il ripristino è avvenuto) e le «Ultime righe del log» dell'agente. Dopo un errore si può riprovare con «Aggiorna».

Se l'agente non è raggiungibile il pulsante «Aggiorna» è disattivato e la pagina spiega perché: verifica che il servizio di aggiornamento sia in esecuzione sul server. Se un aggiornamento è già in corso (anche avviato da un altro amministratore) non se ne può avviare un altro.

**Modalità manuale.** Senza agente (per esempio su TrueNAS) non c'è il pulsante: la pagina indica che l'aggiornamento è disponibile e invita ad aggiornare dall'interfaccia delle app di TrueNAS (o della tua piattaforma) cambiando il tag dell'immagine con la nuova versione.

**Avviso.** Chi ha il permesso di lettura su `settings` vede in alto, in ogni pagina, un avviso con il testo "Aggiornamento disponibile: vX.Y.Z" e il pulsante «Vai agli aggiornamenti». Il controllo avviene all'accesso e poi ogni 6 ore. «Chiudi avviso» lo nasconde **per quella versione** (la scelta è ricordata in questo browser): ricompare quando esce una versione ancora più recente.

Le impostazioni tecniche (`UPDATER_MODE`, `UPDATER_DIR`, `GITHUB_REPO`, `UPDATE_CHECK_TOKEN`) sono variabili d'ambiente del server, non campi di questa pagina.

<a id="admin-data-bug-reports"></a>

### Segnalazioni bug

La pagina «Segnalazioni bug» (`/admin/bug-reports`, nel gruppo «Amministrazione») raccoglie le segnalazioni inviate dagli utenti ([Segnalare un bug](#getting-started-report-bug)). Serve il permesso di lettura su `bug_reports` (di norma solo l'amministratore); inviare una segnalazione invece non richiede alcun permesso.

- L'**elenco** mostra data, titolo, autore, pagina e stato («Aperta» o «Chiusa») e si filtra per stato; «Apri» mostra il dettaglio con la descrizione, i «Dati tecnici inclusi» e l'eventuale screenshot, che si può salvare con «Scarica screenshot».
- «Chiudi segnalazione» e «Riapri segnalazione» richiedono il permesso di modifica su `bug_reports`; «Elimina segnalazione» quello di eliminazione ed elimina anche lo screenshot dal server.
- Ogni nuova segnalazione genera una notifica per **tutti gli amministratori attivi** (anche per l'autore, se è un amministratore), che rimanda a questa pagina.
- Gli screenshot sono conservati dal server nella sottocartella `bug-reports` della cartella dei file allegati ([Impostazioni applicazione](#admin-data-settings)). Le segnalazioni **non** fanno parte dell'export e dell'import JSON.

<a id="admin-data-other-admin"></a>

### Altre pagine amministrative

Il gruppo «Amministrazione» comprende anche «Utenti», «Permessi» e «Tipi risorsa» ([Ruoli e permessi](#roles-permissions)).

<a id="screens-index"></a>

## Indice delle schermate

Questa tabella elenca tutte le schermate dell'applicazione, il percorso (indirizzo) con cui si raggiungono e i permessi di **lettura** minimi richiesti (chiavi di sezione descritte in [Chiavi di sezione](#roles-permissions-keys)). Una voce di menu compare solo se tutti i permessi indicati sono presenti.

<a id="screens-index-menu"></a>

### Schermate del menu

| Gruppo | Schermata | Percorso | Richiede (lettura) | A cosa serve |
| --- | --- | --- | --- | --- |
| Lavoro | Dashboard | `/dashboard` | `projects`, `tasks` | Indicatori e grafici personalizzabili ([Dashboard](#advanced-views-dashboard)) |
| Lavoro | Le mie assegnazioni | `/my` | `tasks`, `allocation_slots` e una risorsa collegata | Slot personali e registrazione ore ([Le mie assegnazioni](#resources-my-assignments)) |
| Lavoro | Pianificazione | `/planning` | `allocation_slots`, `resources`, `projects`, `tasks` | Assegnazione a slot con drag-and-drop ([Pianificazione a slot](#slot-planning)) |
| Lavoro | Progetti | `/projects` | `projects` | Elenco progetti per cliente ([Progetti](#projects)) |
| Viste | Gantt | `/gantt` | `projects`, `tasks` | Gantt per progetto o per risorsa ([Gantt](#advanced-views-gantt)) |
| Viste | Bacheca Kanban | `/kanban` | `projects`, `tasks` | Stato dei task in colonne ([Bacheca Kanban](#advanced-views-kanban)) |
| Viste | Carico risorse | `/resource-load` | `resources`, `allocation_slots`, `projects`, `tasks` | Mappa di calore del carico ([Carico risorse](#advanced-views-resource-load)) |
| Viste | Calendario controlli | `/calendar` | `projects`, `tasks` | Calendario mensile di scadenze ed eventi ([Calendario controlli](#advanced-views-calendar)) |
| Viste | Avvisi | `/alerts` | `tasks`, `allocation_slots` | Scadenze, ore oltre il pianificato, conflitti ([Avvisi](#advanced-views-alerts)) |
| Viste | Revisione attività | `/review` | `projects`, `tasks` | Tabella di controllo dei task ([Revisione attività](#advanced-views-review)) |
| Viste | Annotazioni | `/annotations` | `projects`, `tasks` | Annotazioni dei task ([Annotazioni](#advanced-views-annotations)) |
| Viste | Mappa attività | `/map` | `clients`, `projects`, `tasks` | Luoghi di lavoro su mappa ([Mappa attività](#advanced-views-map)) |
| Anagrafiche | Clienti | `/clients` | `clients` | Clienti e indirizzi ([Clienti](#registries-clients)) |
| Anagrafiche | Risorse | `/resources` | `resources` | Risorse e disponibilità ([Risorse e disponibilità](#resources)) |
| Anagrafiche | Ferie e permessi | `/leave-requests` | `leave_requests` | Richieste e approvazioni ([Ferie e permessi](#resources-leave-requests)) |
| Anagrafiche | Festività | `/holidays` | `holidays` | Festività nazionali e locali, paese predefinito ([Festività](#holidays)) |
| Anagrafiche | Template | `/templates` | `templates` | Template di progetto ([Template](#projects-templates)) |
| Amministrazione | Utenti | `/admin/users` | `users` | Gestione utenti ([Gestione utenti](#roles-permissions-users)) |
| Amministrazione | Permessi | `/admin/permissions` | `permissions` | Matrice dei permessi ([La matrice dei permessi](#roles-permissions-matrix)) |
| Amministrazione | Tipi risorsa | `/admin/resource-types` | `resource_types` | Tipi di risorsa ([Tipi risorsa](#roles-permissions-resource-types)) |
| Amministrazione | Impostazioni applicazione | `/admin/settings` | `settings` | Ore giornaliere dei task, impostazioni degli allegati e aggiornamenti ([Impostazioni applicazione](#admin-data-settings), [Aggiornamenti](#admin-data-updates)) |
| Amministrazione | Import/Export | `/admin/data` | `import_export` (esportazione o creazione) | Copia dei dati in JSON ([Import/Export JSON](#admin-data)) |
| Amministrazione | Segnalazioni bug | `/admin/bug-reports` | `bug_reports` | Segnalazioni di bug inviate dagli utenti ([Segnalazioni bug](#admin-data-bug-reports)) |

<a id="screens-index-detail"></a>

### Schermate di dettaglio e di servizio

Non hanno una voce di menu: si raggiungono dagli elenchi, dalle notifiche o dal percorso (breadcrumb).

| Schermata | Percorso | Richiede (lettura) | Note |
| --- | --- | --- | --- |
| Accesso | `/login` | Nessuno | Pagina di accesso; con una sessione valida porta alla pagina iniziale |
| Guida | `/guide` | Solo l'accesso | Questa guida, disponibile a ogni utente autenticato nella lingua dell'interfaccia |
| Novità | `/whats-new` | Solo l'accesso | Versione installata e note delle ultime versioni ([Novità](#getting-started-whats-new)); vi rimanda la notifica di applicazione aggiornata |
| Scheda progetto | `/projects/:projectId` | `projects` | Con le schede (tab) di archivi e report, in base ai permessi |
| Scheda task | `/projects/:projectId/tasks/:taskId` | `projects`, `tasks` | Barre, slot, consuntivo, allegati, commenti, report |
| Collegamento a un task | `/tasks/:taskId` | `tasks` | Reindirizza alla scheda del task (usato dalle notifiche) |
| Scheda cliente | `/clients/:clientId` | `clients` | Informazioni, indirizzi e progetti del cliente |
| Scheda risorsa | `/resources/:resourceId` | `resources` | Assenze, permessi, blocchi trasferte, richieste, report |
| Nessun accesso | `/no-access` | Nessuno | Compare se il ruolo non ha accesso ad alcuna sezione |

Un indirizzo inesistente mostra «Pagina non trovata».

<a id="troubleshooting"></a>

## Domande frequenti e risoluzione dei problemi

<a id="troubleshooting-access"></a>

### Accesso e permessi

**Non vedo una voce di menu o ottengo «Accesso negato».** Il tuo ruolo non ha il permesso di lettura su una o più sezioni richieste dalla schermata ([Indice delle schermate](#screens-index)). Chiedi a un amministratore di abilitare la sezione nella matrice dei permessi. Se l'hai appena fatto abilitare, riporta in primo piano la finestra del browser o ricarica la pagina.

**L'account è bloccato.** Dopo 5 tentativi consecutivi falliti l'accesso è sospeso per un tempo limitato (15 minuti per impostazione predefinita), anche con la password giusta. Attendi i minuti indicati nel messaggio oppure chiedi a un amministratore di usare «Reimposta password» ([Accesso e sessione](#getting-started-login)).

**Ho ricevuto «La sessione è scaduta: accedi di nuovo.».** La sessione non è più valida (per esempio dopo un cambio password o un'inattività lunga): accedi di nuovo; i dati non salvati in una finestra aperta vanno reinseriti.

**«Le mie assegnazioni» mostra che l'utente non è collegato a una risorsa.** Un amministratore deve collegare una risorsa al tuo utente in «Utenti» («Risorsa collegata»).

**Ho creato un tipo risorsa ma non riesco a usarlo.** I nuovi tipi nascono con tutte le azioni disattivate, anche per l'amministratore: abilita la riga del tipo nella matrice dei permessi ([Tipi risorsa](#roles-permissions-resource-types)).

<a id="troubleshooting-planning"></a>

### Pianificazione

**Un task non compare tra i «Task da assegnare».** Il pannello mostra solo i task di progetti **aperti**, non completati né annullati e con ore ancora **non assegnate**. Controlla stato e progetto del task, il filtro «Progetti» e che le ore assegnate non coprano già tutte le pianificate. Senza il permesso di creazione sugli slot il pannello non compare.

**Non riesco a trascinare o modificare uno slot.** Servono i permessi sugli slot; inoltre lo slot non è modificabile se il progetto è chiuso o il task è «Completato» o «Annullato». In quel caso il clic apre il task.

**Lo slot viene rifiutato.** Leggi il messaggio: è uno dei codici bloccanti di [Conflitti, avvisi ed errori](#slot-planning-conflicts) (nessun giorno utile, risorsa assente, blocco trasferte, ore oltre la capacità).

**Lo slot è salvato ma segnato con un punto esclamativo.** È un avviso, non un errore: in alcuni giorni la somma delle ore della risorsa supera la sua capacità, oppure ci sono giorni esclusi per assenze o ore oltre il pianificato. Sposta o accorcia uno degli slot, riduci il «Carico %» o dichiara uno straordinario nello slot. Slot sovrapposti la cui somma resta entro la capacità non generano alcun avviso.

**Dopo aver accorciato uno slot le ore sono "sparite".** Sono tornate **non assegnate** sul task: le trovi nelle tre barre e nel pannello «Task da assegnare» ([Interruzioni](#interruptions)). Le ore consuntivate non cambiano.

**Voglio lavorare di sabato/domenica/festivi.** Attiva l'eccezione corrispondente sullo slot; non servono modifiche alla risorsa ([Eccezioni](#slot-planning-exceptions)).

<a id="troubleshooting-hours"></a>

### Ore e consuntivo

**Non riesco a registrare ore.** Verifica che il progetto sia aperto, che il task non sia «Completato» o «Annullato» e che tu abbia il permesso di creazione sul consuntivo. Se il tuo utente non ha una risorsa collegata devi scegliere la risorsa nel modulo («Seleziona una risorsa…»).

**Il consuntivo supera le ore pianificate.** Non è un errore: un task aperto può accumulare ore oltre il pianificato. L'eccedenza è evidenziata in rosso e il responsabile e il project manager ricevono una notifica ([Oltre le ore pianificate](#time-logging-over-planned)).

**Le ore residue sono 0 ma il completamento non è 100%.** Le ore residue valgono 0 per un task «Completato» o «Annullato», anche se è stato chiuso in anticipo; il completamento dipende solo da consuntivo e pianificato ([Le ore](#tasks-hours-hours)).

<a id="troubleshooting-projects"></a>

### Progetti e archivi

**Non posso modificare un progetto.** Se compare il banner «Progetto chiuso: i contenuti sono in sola lettura.» riaprilo con «Riapri progetto». Se il progetto ha revisioni, il pulsante non c'è: lo stato deriva dalle revisioni e basta riaprirne una con «Riapri revisione» ([Revisioni aperte e chiuse](#projects-revisions)).

**Un allegato non si apre.** Se è un «File conservato sul server» usa «Scarica»; se compare «Il file conservato non è più disponibile sul server.» il file è stato rimosso dal server (o l'allegato arriva da un import JSON, che non include i file): caricalo di nuovo con «Scegli file…». Se invece è un semplice collegamento e il valore non è un URL http(s), viene mostrato come testo (ad esempio un percorso di rete) e va aperto fuori dall'applicazione.

**Non riesco a caricare un file.** Se compare «Il file supera la dimensione massima consentita.» il file è oltre il limite del server (25 MB per impostazione predefinita, modificabile dall'amministratore). Se compare «La cartella dedicata non può essere creata o non è scrivibile.» chiedi all'amministratore di controllare la «Cartella dedicata dei file» in «Impostazioni applicazione».

**Il percorso che ho scritto non è stato copiato.** La copia avviene solo con «Copia il file nella cartella dedicata e aggiorna il percorso» attivo, per percorsi locali dentro le «Cartelle da cui è consentita la copia»; gli URL http(s) e i percorsi fuori da quelle cartelle restano collegamenti. Se il file dentro una cartella consentita non esiste compare «Il file indicato non esiste, non è un file regolare o non è raggiungibile dalle cartelle consentite.»

**Non trovo un tab del progetto.** Ogni tab compare solo con il permesso di lettura sulla sua sezione; «Report» richiede anche l'esportazione sui progetti.

<a id="troubleshooting-views"></a>

### Mappa, festività e viste

**La mappa non mostra le tessere o i marcatori.** Le tessere OpenStreetMap richiedono Internet. I marcatori compaiono solo per indirizzi e sedi con coordinate: quelle degli indirizzi dei clienti si inseriscono nella scheda del cliente ([Indirizzi](#registries-addresses)), quelle delle sedi non si inseriscono dall'interfaccia ([Sedi e coordinate](#registries-plants)); i luoghi senza coordinate sono elencati a parte.

**Le festività di un altro paese non vengono caricate.** Il calcolo automatico è disponibile solo per l'Italia (`IT`): inserisci le festività a mano come locali ([Festività](#holidays)).

**La dashboard è diversa su un altro computer.** La personalizzazione è salvata nel browser ([Dashboard](#advanced-views-dashboard)).

<a id="troubleshooting-reports"></a>

### Report, email ed esportazioni

**La finestra di posta si apre ma il corpo è vuoto.** È normale: un collegamento `mailto:` non può contenere il corpo. Incolla con <kbd>Ctrl</kbd>+<kbd>V</kbd> il report copiato negli appunti ([Email con l'HTML negli appunti](#reports-exports-email)).

**Compare «Copia negli appunti non riuscita».** Il browser ha negato l'accesso agli appunti o la pagina non è sicura (serve HTTPS o localhost). Riprova, consenti l'accesso agli appunti oppure scarica il PDF.

**Il report non ha destinatari.** Nessun utente attivo con email è collegato al progetto, al task o alla risorsa e le risorse coinvolte non hanno un'«Email»: inserisci i destinatari a mano oppure compila l'«Email» nella scheda della risorsa.

**Dopo un import ho dati doppi.** L'import crea sempre nuovi record: ripetere lo stesso file duplica i dati ([Importare](#admin-data-import)). Elimina i duplicati a mano. I progetti con un codice già usato non vengono invece importati: l'import fallisce per intero e indica i codici in conflitto.

<a id="troubleshooting-notifications"></a>

### Notifiche

**Non ricevo le notifiche in tempo reale.** Servono il permesso di lettura sulle notifiche e una connessione WebSocket attiva; se cade, l'applicazione riprova da sola e al ritorno ricarica l'elenco. Se un proxy o una rete aziendale blocca i WebSocket ricarica la pagina per aggiornare l'elenco ([La campanella delle notifiche](#comments-notifications-bell)).

**Una menzione non ha notificato nessuno.** Controlla che la parte prima della chiocciola identifichi un solo utente attivo: se è ambigua, usa l'email completa ([Menzioni](#comments-notifications-mentions)).

<a id="troubleshooting-language"></a>

### Lingua

**Il PDF è in una lingua diversa dall'interfaccia.** La lingua del report si sceglie nel pannello «Report», indipendentemente da quella dell'interfaccia.

<a id="glossary"></a>

## Glossario

<a id="glossary-terms"></a>

### Termini

- **Allocazione / slot di assegnazione**: l'impegno di una risorsa su un task per un intervallo di date, con ore, carico percentuale ed eccezioni. Un task può avere più slot.
- **Annotazione**: breve nota in testo semplice associata a un task, raccolta nella vista «Annotazioni».
- **Assenza**: periodo (ferie, malattia, permesso, altro) in cui la risorsa non lavora. Conta solo se approvata e vince sempre sulle eccezioni.
- **Blocco trasferte**: periodo in cui la risorsa non è disponibile a trasferte; impedisce gli slot sui task presso il cliente.
- **Capacità**: ore che una risorsa può dedicare a un task in un giorno o in uno slot: `(ore al giorno − permessi) × carico %`, più l'eventuale straordinario dichiarato.
- **Carico %**: quota della giornata della risorsa dedicata allo slot.
- **Completamento**: avanzamento in percentuale, `min(100, consuntivate ÷ pianificate × 100)`.
- **Consuntivo**: registrazione delle ore realmente lavorate su un task.
- **Contenitore del monte ore**: il principio per cui il task è l'unico contenitore delle ore del lavoro; non si creano copie o task figli per spezzettarlo.
- **Eccedenza**: ore consuntivate oltre quelle pianificate, evidenziate in rosso.
- **Eccezione (slot)**: sabato, domenica o festivi resi utilizzabili per un singolo slot, senza cambiare i giorni lavorativi della risorsa.
- **Festività**: giorno nazionale o locale che esclude il giorno dalla capacità, salvo eccezione.
- **Giorni lavorativi**: i giorni della settimana in cui la risorsa lavora normalmente (di default lunedì–venerdì).
- **Interruzione**: sospensione del lavoro su un task, gestita accorciando, troncando o spostando gli slot. Le ore non coperte tornano non assegnate.
- **Menzione (@)**: citazione di un utente in un commento con `@` e la parte locale della sua email.
- **Milestone**: data significativa del progetto, con stato «Completata».
- **Ore assegnate**: somma delle ore degli slot del task.
- **Ore consuntivate** (`logged_hours`): somma delle ore registrate nel consuntivo.
- **Ore non assegnate**: ore pianificate non ancora coperte da slot, `max(0, pianificate − assegnate)`.
- **Ore pianificate** (`planned_hours`): monte ore del task.
- **Ore residue** (`remaining_hours`): `max(0, pianificate − consuntivate)`; 0 per i task completati o annullati.
- **Permesso orario**: assenza di poche ore in un giorno; riduce la capacità di quel giorno.
- **Progetto chiuso**: progetto in sola lettura.
- **Project manager**: ruolo che gestisce progetti, task e slot; è anche il responsabile di un progetto.
- **Responsabile del task**: utente che supervisiona avanzamento e modifiche di un task e riceve alcune notifiche.
- **Revisione**: raggruppamento dei task di un progetto, aperto o chiuso; lo stato del progetto deriva dalle revisioni.
- **Cartella**: raggruppamento gerarchico dei task dentro una revisione; non ha ore proprie, mostra il totale dei task contenuti.
- **Risorsa**: persona (o mezzo) a cui si assegna il lavoro; diversa dall'utente, a cui può essere collegata.
- **Sede**: luogo di lavoro (aziendale o di un cliente), usato per le festività locali e nella mappa; non si sceglie nel modulo del task.
- **Sovraccarico**: giorno in cui la somma delle ore assegnate supera la capacità della risorsa (straordinario dichiarato incluso); la semplice sovrapposizione di slot non lo è.
- **Straordinario**: ore extra per giorno utile dichiarate su uno slot, oltre la capacità normale della risorsa.
- **Template**: struttura riutilizzabile di task e milestone per creare nuovi progetti.
- **Tipo risorsa**: categoria di una risorsa; ha una chiave di permesso dedicata `resource_type:<id>`.
- **Utente**: persona che accede all'applicazione, con un ruolo; può essere collegato a una risorsa.
