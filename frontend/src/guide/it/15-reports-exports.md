# Report ed esportazioni

## Il pannello Report {#reports}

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

## PDF {#pdf}

«Scarica PDF» genera sul server un documento A4 con i contenuti scelti e lo scarica. Le tabelle hanno colonne a larghezza fissa con il testo lungo che va a capo, l'intestazione si ripete a ogni pagina e il piè di pagina riporta il titolo e la numerazione delle pagine. Per condividerlo con la risorsa o con altri allegalo a mano a un messaggio.

## Email con l'HTML negli appunti {#email}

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

## Markdown del progetto {#markdown}

«Scarica Markdown» (solo progetti) scarica un file `.md` con gli stessi contenuti selezionati, utile per documentazione o per strumenti di testo.

## Export slot in CSV ed Excel {#slots}

Nella Pianificazione, il menu «Esporta slot» scarica gli slot di assegnazione in **CSV** («Scarica CSV») o **Excel** («Scarica Excel (.xlsx)»). Serve il permesso di esportazione sugli slot (di norma project manager e responsabile di reparto).

- Il file rispetta i filtri correnti: il progetto scelto, la risorsa (solo se ne hai selezionata **una**: con più risorse selezionate l'export le include tutte) e il periodo visibile, se la spunta «Solo il periodo visualizzato» è attiva (lo è all'inizio).
- Le colonne sono: `slot_id`, `project_id`, `project`, `task_id`, `task`, `resource_id`, `resource`, `start_date`, `end_date`, `allocated_hours`, `load_pct`, `overtime_hours_per_day`, `allow_saturday`, `allow_sunday`, `allow_holidays`, `notes`.
- Il CSV è in UTF-8 con BOM, quindi si apre correttamente in Excel; le celle che inizierebbero come formule vengono neutralizzate.
- Dopo il download compare «Export degli slot scaricato».

## Import/Export JSON {#json}

La copia completa dei dati in formato JSON si gestisce dalla pagina «Import/Export» ([Import/Export JSON](#admin-data)).
