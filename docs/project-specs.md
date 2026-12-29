# Project Planner Multi-Utente – Specifica Applicativa

## 1. Obiettivo e Requisiti Generali
Applicazione web full-stack multi-utente accessibile da desktop, tablet e smartphone in rete locale o internet (ruoli base `admin`, `project_manager`, `department_manager`, `resource`), con supporto multi-lingua (**Italiano / Inglese**), tema **chiaro / scuro** e notifiche in tempo reale.

- **Dati condivisi:** tutti gli utenti autorizzati lavorano su un database centralizzato con aggiornamenti condivisi.
- **Autenticazione e sicurezza:** login con email e password, access token JWT + refresh token in cookie `httpOnly; Secure; SameSite=Strict`, endpoint di refresh, revoca del refresh token al logout, protezione da tentativi ripetuti (blocco temporaneo dopo 5 tentativi falliti).
- **Regola anti-invenzione:** implementare solo quanto specificato; non inventare funzionalità o campi non richiesti.

---

## 2. Stack Tecnologico e Architettura
- **Backend:** Node.js (LTS), Express.js, Prisma ORM, PostgreSQL (≥ 15), Zod per la validazione input, JWT + bcrypt (cost factor ≥ 12), WebSocket (`ws` o `socket.io`) per notifiche real-time, Morgan (HTTP) + Winston (app) per il logging.
- **Frontend:** Vue 3 (Composition API) o React 18 con Vite, Router, Pinia/Zustand, Axios, `marked.js` per Markdown, Leaflet 1.9.4 per mappe, CSS Grid per Gantt e Timeline risorse, Chart.js per grafici KPI.
- **API e configurazione:** prefisso `/api/v1/`, formato uniforme `{ data, error }`, SPA servita da Express o Nginx, configurazioni sensibili in variabili d'ambiente (`.env` non committato).

---

## 3. Gestione Utenti e Permessi Dinamici
- **Configurazione interna:** le abilitazioni per livello di utente avvengono da impostazioni definite dall'`admin` all'interno dell'applicazione.
- **Permessi granulari e dinamici:** per ogni sezione dell'applicazione è possibile controllare quali azioni ogni ruolo può eseguire (`read`, `create`, `update`, `delete`, `approve`, `export`) e quali dati può visualizzare o modificare. I permessi sono granulari e aggiornabili dinamicamente senza richiedere modifiche al codice.
- **Gestione risorse e nuovi tipi risorsa:** la gestione delle risorse è consentita solo agli utenti con permessi adeguati (come l'`admin` o i `department_manager` designati). Quando viene aggiunto un nuovo tipo di risorsa, questo compare automaticamente nella pagina di gestione delle autorizzazioni utenti per abilitarne o disabilitarne la gestione in modo dinamico.

---

## 4. Gestione Risorse, Clienti, Festività e Template

### Gestione delle risorse
- Le risorse rappresentano gli utenti che possono essere assegnati ai task. L'`admin` o gli utenti con permessi adeguati possono aggiungere, modificare o rimuovere risorse, definendo disponibilità, giorni lavorativi ed eventuali eccezioni (ferie, permessi, festività lavorative, ecc.).
- Deve essere possibile impostare anche date in cui la risorsa non dà disponibilità a trasferte o spostamenti.
- Per ogni risorsa viene impostato il tipo di ruolo o competenza, che determina le attività a cui può essere assegnata e le autorizzazioni disponibili all'interno dell'applicazione.
- **Export pianificazione risorsa:** per ogni risorsa è possibile esportare la pianificazione delle assegnazioni per condividerla con la risorsa stessa o con altri utenti autorizzati, in formato **PDF** o tramite **email** (con generazione automatica del contenuto del messaggio e del PDF da allegare).

### Gestione dei clienti
- I clienti rappresentano le entità per cui vengono pianificati e gestiti i progetti. L'`admin` o gli utenti con permessi adeguati possono aggiungere, modificare o rimuovere clienti, definendo nome, contatti, indirizzi e note aggiuntive.
- Per ogni cliente devono essere registrati gli indirizzi disponibili, selezionabili durante la pianificazione dei task presso il cliente stesso.

### Gestione delle festività
- Le festività di default per il paese selezionato vengono caricate automaticamente.
- L'`admin` può aggiungere, modificare o rimuovere festività specifiche per il proprio contesto aziendale.

### Template
- Per la creazione di un nuovo progetto si può partire da un progetto vuoto o da un template; deve essere possibile creare nuovi template riutilizzabili.

---

## 5. Gestione dei Progetti
I progetti vengono creati dall'`admin` o dagli utenti con permessi adeguati, definendo informazioni come nome, descrizione ed elenco dei task con dettagli. Possono essere aggiornati o chiusi in base all'avanzamento dei lavori e alle necessità organizzative.

- **Struttura gerarchica:** la vista progetti segue lo schema **Cliente → Progetto → Revisione → Task**, consentendo di navigare tra i livelli di dettaglio e monitorare l'avanzamento a ogni livello.
- **Elementi chiave dei progetti:**
  - Ogni progetto ha attributi fondamentali come `name`, `description`, `tasks` e `planned_hours` (calcolato come somma delle ore pianificate dei task associati).
  - Ogni progetto può avere uno stato (`open`, `closed`) che determina la possibilità di modifica e aggiornamento dei task associati. Con almeno una revisione lo stato **deriva dalle revisioni** (aperto se almeno una revisione è aperta, chiuso se tutte sono chiuse): si apre/chiude impostando lo stato delle revisioni; senza revisioni resta impostabile a mano.
  - Dentro una revisione (o senza revisione) i task si possono organizzare in **cartelle gerarchiche** (cartelle padre e sotto-cartelle): sono raggruppamenti organizzativi senza ore proprie, la cui riga mostra il monte ore totale (pianificate, assegnate, consuntivate) dei task discendenti. Le ore del progetto restano la somma dei task (nessun doppio conteggio). Task e cartelle si riordinano e si assegnano a una revisione o a una cartella **trascinandoli** nell'elenco (con alternativa da tastiera: frecce e «Sposta in…»); l'ordine è manuale (sort_order), nessun riordino automatico.
  - La scheda del progetto mostra sulla barra delle tab dei **contatori** (attività aperte, interventi, segnalazioni attive, allegati, riunioni, offerte, aggiornamenti, commenti), limitati alle sezioni leggibili dall'utente.
  - Ogni progetto può avere un responsabile assegnato (`project_manager`) che ne supervisiona avanzamento e modifiche, visibile nella vista del progetto e nelle notifiche o alert relativi ai task del progetto.
- **Archivi / tabelle dedicate per ogni progetto:**
  1. **Elenco degli interventi eseguiti:** archiviazione degli interventi effettuati sul progetto con relativi dettagli (data, descrizione, ore/risorsa coinvolta, note).
  2. **Segnalazioni del cliente:** archiviazione di richieste, problemi o feedback provenienti dal cliente, con eventuale stato di risoluzione e assegnazione interna.
  3. **Note o documenti allegati:** archiviazione di note strutturate e documenti/file allegati relativi al progetto.
  4. **Minute dei meeting o riunioni:** archiviazione delle minute/verbali delle riunioni relative al progetto (data, partecipanti, contenuti/decisioni).
- **Creazione di un nuovo progetto:**
  - Effettuabile dall'`admin` o da utenti con permessi adeguati, compilando i campi previsti (`name`, `description`, `planned_hours` o monte ore iniziale/atteso, responsabili ed eventuali assegnazioni iniziali).
  - Una volta creato, il progetto è visibile nella vista progetti e può essere aggiornato o chiuso in base all'avanzamento dei lavori.
  - Creazione da progetto vuoto o da template, con possibilità di creare nuovi template.
- **Reportistica e invio email di progetto:**
  - Per ogni progetto è possibile generare un report contenente tutte le informazioni principali (ore pianificate, ore consuntivate, ore rimanenti, task associati, assegnazioni, commenti e documenti allegati), con possibilità di selezionare i contenuti da includere.
  - Esportazione in **PDF** oppure preparazione **email**: viene generato il messaggio in formato HTML da incollare nel corpo dell'email, copiato automaticamente negli appunti e viene aperta la finestra di composizione dell'email con destinatari (i membri del team assegnati al progetto) e oggetto già compilati.

---

## 6. Task, Modello Orario, Slot, Interruzioni e Barre Visive

### Principi chiave dei task e del modello orario
- **Attributi fondamentali:** ogni task ha `planned_hours`, `logged_hours`, `remaining_hours` e `completion_pct`.
- **Date e finestra temporale:** data di inizio e data di scadenza prevista; sulla base dello stato di avanzamento e delle assegnazioni viene indicata la finestra temporale entro cui il task dovrebbe essere completato con visibilità chiara se in linea con la scadenza prevista. È supportata la creazione di task senza data di inizio o scadenza per una pianificazione flessibile.
- **Luogo di esecuzione (`location`):** in sede, presso il cliente (con selezione dell'indirizzo tra quelli registrati per il cliente selezionato), remoto, ecc.
- **Stati del task:** `open`, `in_progress`, `completed`, `paused`, `cancelled`, che determinano la possibilità di modifica e aggiornamento di ore e assegnazioni.
- **Responsabile del task (`task_owner`):** supervisiona avanzamento e modifiche, visibile nella vista del task e nelle notifiche/alert del task.
- **Contenuti collegati al task:** note, documenti allegati e commenti/discussioni legate al task.
- **Fascia oraria prevista (`time_slot`):** indicazione di inizio e fine fascia oraria per pianificazioni dettagliate e gestione risorse.
- **Task come contenitore del monte ore:** ogni attività nasce con un monte ore pianificato (`planned_hours`) e accumula ore effettive lavorate (`logged_hours`). **Non si creano copie o task figli solo per spezzettare il lavoro.**
- **Assegnazione tramite drag-and-drop in slot (`allocation_slots`):** l'utente abilitato trascina un'attività su una o più risorse creando slot di assegnazione con intervallo date (anche non contiguo o alternato: es. giorni singoli, settimane, mesi o finestre ripetute). L'assegnazione tiene conto dei giorni lavorativi della risorsa e consente di gestire in modo semplice eccezioni (sabato lavorativo, domenica lavorativa, festività lavorativa, ecc.) senza modificare manualmente i giorni lavorativi della risorsa.
- **Gestione naturale delle interruzioni:** non esiste una tabella di interruzione o pausa separata. Se un'attività deve essere interrotta per inserirne un'altra, si riducono, troncano o spostano le date degli slot di assegnazione: le ore non più coperte dagli slot tornano automaticamente disponibili come **ore non assegnate** sul task, pronte per essere riassegnate in un secondo momento o su altre date.
- **Avanzamento e tempo residuo da consuntivo:**
  - `remaining_hours` = `max(0, planned_hours - logged_hours)` (salvo chiusura anticipata esplicita).
  - `completion_pct` = `min(100, round((logged_hours / planned_hours) * 100))` se `planned_hours > 0`.
- **Reportistica e invio email di task:**
  - Per ogni task è possibile generare un report con le informazioni principali (ore pianificate, ore consuntivate, ore rimanenti, assegnazioni, commenti e documenti allegati), scegliendo quali contenuti includere.
  - Esportazione in **PDF** oppure preparazione **email**: messaggio in formato HTML copiato automaticamente negli appunti e apertura della composizione email con oggetto e destinatari (membri del team assegnati al progetto ed al task) già compilati.

### Barre visive sul Task (effetto visivo obbligatorio)
Ogni card o riga di riepilogo del task deve mostrare tre barre/segmenti leggibili a colpo d'occhio per confrontare:
1. **Durata totale (`planned_hours`):** barra di riferimento / contenitore del 100% del monte ore pianificato.
2. **Durata assegnata (`allocated_hours`):** quota già allocata negli slot delle risorse rispetto al monte ore totale (evidenziando l'eventuale residuo ancora da assegnare).
3. **Durata completata (`logged_hours`):** quota effettivamente lavorata/consuntivata rispetto al monte ore totale. Un task non segnato come completato rimane aperto e può continuare ad accumulare ore lavorate anche se il monte ore pianificato è già stato raggiunto o superato; in questo caso viene evidenziato come eccedente rispetto al previsto.

### Gestione delle assegnazioni (`allocation_slots`)
- Le assegnazioni sono gestite tramite slot che definiscono l'intervallo temporale in cui una risorsa è impegnata sul task, includendo risorsa assegnata, intervallo di date, ore allocate e note specifiche.
- Creazione, modifica ed eliminazione sono riservate all'`admin` o agli utenti con permessi adeguati, aggiornando automaticamente le ore assegnate e disponibili sul task.
- Rispetta i giorni lavorativi della risorsa e permette eccezioni puntuali (sabato, domenica, festività lavorativa) senza modificare i giorni lavorativi della risorsa.
- Permette di dichiarare uno **straordinario per giorno** (`overtime_hours_per_day`) su ogni slot: la capacità giornaliera dello slot diventa capacità normale + straordinario (massimo 24 ore al giorno) e consente di allocare ore oltre la capacità normale della risorsa.
- Un avviso/notifica di sovraccarico compare **solo** quando la somma delle ore allocate in un giorno supera la capacità della risorsa (capacità normale + straordinario dichiarato dagli slot di quel giorno); la semplice sovrapposizione di slot entro la capacità non genera alcun avviso.
- Gli slot sono visibili nella UI per identificare rapidamente risorse, date e ore allocate e intervenire con drag-and-drop, selezione multipla e filtri (risorsa, data, stato assegnazione, conflitti). Il filtro progetti elenca per ogni progetto codice interno, nome, cliente, codice cliente e numero di task non ancora assegnati (task non completato/annullato di un progetto aperto con ore pianificate non ancora coperte da slot); la ricerca dei task da assegnare accetta più parole chiave (tutte presenti, senza distinzione di maiuscole/accenti) su dati del task, nome/codici del progetto e nome del cliente. Il filtro per progetto non nasconde gli slot di altri progetti delle stesse risorse: restano visibili con colorazione neutra e in sola consultazione, per capire dove inserire nuovi slot.
- Supporta viste giornaliera, settimanale e mensile, evidenzia conflitti o sovrapposizioni tra slot per risolverli rapidamente, mostra un riepilogo delle ore assegnate e disponibili per risorsa, consente ordinamento/filtro e permette l'export in **CSV** ed **Excel**.
- Integrazione con il calcolo di avanzamento e tempo residuo (`remaining_hours` e `completion_pct`).

---

## 7. Schema Database (PostgreSQL / Prisma)
Tutte le tabelle includono `created_at` e `updated_at`.

- **`users`**: `id`, `email` (unique), `password_hash`, `role` (`admin` | `project_manager` | `department_manager` | `resource`), `resource_id` (FK nullable → `resources`), `is_active`, `failed_attempts`, `locked_until`, `last_login`.
- **`role_permissions`**: `id`, `role`, `resource_key`, `can_read`, `can_create`, `can_update`, `can_delete`, `can_approve`, `can_export`, `data_scope`.
- **`resource_types`**: `id`, `name` (unique), `color`, `description`.
- **`resources`**: `id`, `first_name`, `last_name`, `resource_type_id` (FK → `resource_types`), `role_label`, `email` (nullable, destinatario delle email della risorsa), `department`, `color`, `icon`, `hidden`, `sort_order`, `hours_per_day` (default 8), `working_days` (JSON, default `[1,2,3,4,5]`).
- **`resource_travel_blocks`**: `id`, `resource_id` (FK → `resources`), `start_date`, `end_date`, `notes`.
- **`absences`**: `id`, `resource_id` (FK → `resources`), `start_date`, `end_date`, `type` (`ferie` | `malattia` | `permesso` | `altro`), `approved`, `requested_by` (FK nullable → `users`), `approved_by` (FK nullable → `users`), `notes`.
- **`permits`**: `id`, `resource_id` (FK → `resources`), `date`, `start_time`, `end_time`, `approved`, `requested_by` (FK nullable → `users`), `approved_by` (FK nullable → `users`), `notes`.
- **`leave_requests`**: `id`, `resource_id` (FK → `resources`), `requested_by` (FK → `users`), `type` (`ferie` | `permesso` | `malattia` | `altro`), `start_date`, `end_date` (nullable), `start_time` (nullable), `end_time` (nullable), `status` (`pending` | `approved` | `rejected`), `notes`, `admin_notes`.
- **`clients`**: `id`, `name`, `contacts` (JSON/Text), `notes`.
- **`client_addresses`**: `id`, `client_id` (FK → `clients`), `label`, `address`, `city`, `postal_code`, `province` (nullable), `country`, `lat` (nullable), `lng` (nullable), `notes`.
- **`plants`**: `id`, `type` (`sede_aziendale` | `cliente`), `client_id` (FK nullable → `clients`), `name`, `address`, `lat` (nullable), `lng` (nullable), `notes`.
- **`local_holidays`**: `id`, `country_code` (nullable), `plant_id` (FK nullable → `plants`), `date`, `name`.
- **`projects`**: `id`, `client_id` (FK nullable → `clients`), `project_manager_id` (FK nullable → `users`), `name`, `description`, `code` (codice interno, univoco ignorando maiuscole/spazi: controllo applicativo, `NULL`/vuoto ammessi più volte), `client_code` (nullable, codice identificativo assegnato dal cliente), `start_date` / `end_date` (colonne legacy non più scritte: l'API espone date calcolate = minima `start_date` e massima `due_date` dei task e date delle milestone), `status` (`open` | `closed`), `notes`, `general_info` (Markdown), `sort_order`.
- **`project_revisions`**: `id`, `project_id` (FK → `projects`), `code`, `title`, `notes`, `status` (`open` | `closed`, default `open`: da esso deriva lo stato del progetto).
- **`task_folders`**: `id`, `project_id` (FK → `projects`), `revision_id` (FK nullable → `project_revisions`), `parent_id` (FK nullable → `task_folders`, albero fino a 10 livelli), `name`, `sort_order`. Cartelle organizzative senza ore: i totali sono calcolati sui task discendenti; una sotto-cartella e i task contenuti hanno la stessa revisione della cartella.
- **`milestones`**: `id`, `project_id` (FK → `projects`), `name`, `date`, `notes`, `completed`.
- **`tasks`**: `id`, `project_id` (FK → `projects`), `revision_id` (FK nullable → `project_revisions`), `folder_id` (FK nullable → `task_folders`), `task_owner_id` (FK nullable → `users`), `name`, `description` (Markdown), `start_date` (nullable), `due_date` (nullable), `time_slot_start` (nullable), `time_slot_end` (nullable), `planned_hours` (float), `logged_hours` (float, default 0), `remaining_hours` (float), `completion_pct` (int, default 0), `status` (`open` | `in_progress` | `completed` | `paused` | `cancelled`), `location_type` (`sede` | `cliente` | `remoto`), `address_id` (FK nullable → `client_addresses`), `plant_id` (FK nullable → `plants`), `flexible_date`, `saturday_work`, `sunday_work`, `holiday_work`, `annotation`, `notes` (Markdown), `linked_milestone_id` (FK nullable → `milestones`), `start_linked_to` / `end_linked_to` (deprecati: sostituiti da `task_links`, non più scritti), `sort_order`.
- **`task_links`**: `id`, `task_id` (FK → `tasks`), `linked_task_id` (FK → `tasks`, stesso progetto, mai il task stesso), `kind` (`start` | `end`); unico per (`task_id`, `linked_task_id`, `kind`). `kind = start`: i task collegati sono predecessori, `start_date` = giorno dopo la `due_date` più tarda tra i predecessori; `kind = end`: sono successori, `due_date` = giorno prima della `start_date` più vicina tra i successori (i collegati senza la data necessaria sono ignorati; le ore pianificate non cambiano; nessun ciclo). Un task può avere più collegamenti per tipo (API: `start_linked_to_ids`, `end_linked_to_ids`).
- **`allocation_slots`**: `id`, `task_id` (FK → `tasks`), `resource_id` (FK → `resources`), `start_date`, `end_date`, `allocated_hours` (float), `load_pct` (int, default 100), `overtime_hours_per_day` (float, default 0: straordinario dichiarato per ogni giorno utile dello slot, si somma alla capacità normale), `allow_saturday`, `allow_sunday`, `allow_holidays`, `notes`.
- **`time_logs`**: `id`, `task_id` (FK → `tasks`), `resource_id` (FK → `resources`), `slot_id` (FK nullable → `allocation_slots`), `date`, `hours` (float), `notes`, `created_by` (FK → `users`).
- **`project_interventions`**: `id`, `project_id` (FK → `projects`), `resource_id` (FK nullable → `resources`), `date`, `description`, `hours` (float nullable), `notes`.
- **`client_issues`**: `id`, `project_id` (FK → `projects`), `title`, `description`, `source` (`client` | `internal`), `severity` (`bassa` | `media` | `alta` | `critica`), `status` (`aperta` | `in-corso` | `chiusa`), `assigned_to_user_id` (FK nullable → `users`), `linked_task_id` (FK nullable → `tasks`), `due_date` (nullable).
- **`attachments`**: `id`, `project_id` (FK nullable → `projects`), `task_id` (FK nullable → `tasks`), `offer_id` (FK nullable → `offers`, alternativo a `task_id`), `title`, `file_name`, `file_url`, `notes`, `uploaded_by` (FK → `users`), `stored_path` (nullable: file conservato dal server nella cartella dedicata, impostato solo dal backend), `size_bytes` (nullable). Un allegato è un collegamento/percorso (`file_url`) oppure un file conservato (`stored_path`, `file_url` punta alla copia).
- **`meetings`**: `id`, `project_id` (FK nullable → `projects`), `title`, `date`, `start_time`, `end_time`, `recurrent`, `day_of_week` (nullable), `agenda`, `minutes` (Markdown), `notes`.
- **`meeting_resources`**: `meeting_id` (FK → `meetings`), `resource_id` (FK → `resources`).
- **`offers`** & **`offer_lines`**: offerte per progetto (`title`, `code`, `status` = `in-corso|inviata|accettata|rifiutata`, periodo di esecuzione presso il cliente `execution_start`/`execution_end`, `notes` in Markdown) e righe di fase (`phase`, `estimated_hours`, `unit_cost`, `sort_order`, `notes`). Gli allegati dell'offerta sono righe di `attachments` con `offer_id` (stessa logica degli allegati di progetto/task, file caricati o collegamenti).
- **`project_updates`**: `id`, `project_id` (FK → `projects`), `author_id` (FK → `users`), `title`, `content` (Markdown).
- **`task_comments`**, **`comment_mentions`**, **`notifications`**: commenti con `@menzioni` e notifiche push real-time.
- **`bug_reports`**: segnalazioni di bug inviate dagli utenti (feedback 52): `id`, `reporter_user_id` (FK nullable → `users`, `onDelete SetNull`), `title`, `description`, `page_url` (percorso + query, senza token), `page_title`, `context` (JSON: stato dell'interfaccia raccolto dal client, ad es. lingua, tema, finestra, user agent, versione, filtri del planner), `status` (`open` | `closed`, default `open`), `screenshot_path` / `screenshot_mime` / `screenshot_size` (screenshot facoltativo png/jpeg/webp conservato dal server; mai impostabili dal client né esposti), `created_at`, `updated_at`, `closed_at`. Tabella additiva, senza vincoli UNIQUE; non fa parte dell'export/import JSON.
- **`templates`**: `id`, `name`, `description`, `tasks` (JSON), `milestones` (JSON).
- **`settings`**: `key` (PK), `value`. Chiavi gestite: `default_country`, `attachments_mode` (`link` | `copy`), `attachments_storage_dir`, `attachments_source_roots` (elenco di cartelle assolute), `task_daily_hours` (oggetto `{ sede, remoto, cliente }` con le ore al giorno, 0,5–24, default 8/8/10: servono a calcolare in giorni la durata di un task nel ricalcolo delle date dei task collegati).

---

## 8. Backend – API REST (`/api/v1/`)
Formato risposta uniforme: `{ data: ..., error: null }` oppure `{ data: null, error: { message, code } }`. Autenticazione JWT su tutti gli endpoint protetti e verifica permessi granulari per ruolo e risorsa.

- **Auth & Users:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PUT /auth/change-password`, `GET/POST/PUT/DELETE /users`, `POST /users/:id/reset-password`, `GET/PUT /permissions`, `GET/POST/PUT/DELETE /resource-types`.
- **Clients, Addresses & Plants:** `GET/POST/PUT/DELETE /clients`, `GET/POST/PUT/DELETE /clients/:id/addresses`, `GET/POST/PUT/DELETE /plants`.
- **Resources, Availability & Leaves:** `GET/POST/PUT/DELETE /resources`, `PUT /resources/:id/order`, `GET/POST/DELETE /resources/:id/absences`, `GET/POST/DELETE /resources/:id/permits`, `GET/POST/DELETE /resources/:id/travel-blocks`, `GET /resources/:id/export/pdf`, `GET/POST/PUT/DELETE /leave-requests`, `PUT /leave-requests/:id/approve`, `PUT /leave-requests/:id/reject`.
- **Holidays:** `GET /holidays/national/:year` (con paese), `GET/POST/PUT/DELETE /holidays/local`.
- **Projects, Revisions & Sub-modules:** `GET/POST/PUT/DELETE /projects`, `PUT /projects/:id/order`, `POST /projects/:id/copy`, `GET /projects/:id/resources`, `GET /projects/:id/counts` (contatori per i badge delle tab), `GET/POST/PUT/DELETE /projects/:id/revisions`, `GET/POST /projects/:id/folders`, `GET/PUT/DELETE /folders/:id` (cartelle dei task con totali; `PUT` anche con `before_folder_id` per la posizione), `GET/POST/PUT/DELETE /projects/:id/milestones`, `GET/POST/PUT/DELETE /projects/:id/interventions`, `GET/POST/PUT/DELETE /projects/:id/issues`, `POST /issues/:id/create-task`, `PUT /issues/:id/link-task`, `GET/POST/PUT/DELETE /projects/:id/attachments` (POST/PUT anche multipart con `file`), `GET /projects/:id/attachments/:attachmentId/content` (download autenticato del file conservato), `GET /attachments/config`, `GET/POST/PUT/DELETE /projects/:id/updates`, `GET/POST/PUT/DELETE /projects/:id/offers`, `GET/POST/PUT/DELETE /offers/:id/lines`, `POST /offers/:id/copy`, `GET/POST/PUT/DELETE /meetings`, `GET /projects/:id/export/pdf`, `GET /projects/:id/export/markdown`.
- **Tasks, Slots, Time Logs & Comments:** `GET/POST /projects/:projectId/tasks`, `GET/PUT/DELETE /tasks/:id`, `POST /tasks/:id/copy` (anche verso un altro progetto/revisione/cartella: «Incolla task»), `PUT /tasks/:id/order`, `PUT /tasks/:id/move` (riordino/spostamento: revisione, cartella e posizione `before_task_id`), `GET /tasks/:id/export/pdf`, `GET/POST/PUT/DELETE /tasks/:taskId/slots`, `GET/POST/PUT/DELETE /tasks/:taskId/time-logs`, `GET/POST/PUT/DELETE /tasks/:taskId/comments`, `PUT/DELETE /comments/:id`.
- **Templates, Notifications, Settings, Import/Export & Utils:** `GET/POST/PUT/DELETE /templates`, `POST /templates/:id/apply`, `GET /notifications`, `PUT /notifications/:id/read`, `PUT /notifications/read-all`, `GET/PUT /settings/:key`, `GET /export`, `POST /import`, `POST /utils/calculate-dates` (`{ project_id }` o `{ task_id }`: ricalcola le date dai collegamenti dei task (e, per la data mancante, dalle ore pianificate / ore giornaliere del luogo di esecuzione) e le propaga ai task dipendenti; restituisce i task variati), `POST /utils/check-conflicts`, `GET /utils/warnings`.
- **Bug reports:** `POST /bug-reports` (consentito a ogni utente autenticato, nessuna chiave di permesso; JSON oppure multipart con campo `file` per lo screenshot facoltativo png/jpeg/webp, verificato sui magic bytes, limite `BUG_REPORT_SCREENSHOT_MAX_MB` default 5; notifica `bug_report` a tutti gli admin attivi con link `/admin/bug-reports`), `GET /bug-reports?status=`, `GET /bug-reports/:id`, `GET /bug-reports/:id/screenshot` (download autenticato), `PUT /bug-reports/:id` (solo `status`), `DELETE /bug-reports/:id` (lettura, download, modifica ed eliminazione richiedono la chiave di sezione `bug_reports`, di default solo `admin`).

---

## 9. UI / UX e Navigazione
- **Layout generale:** header fisso (logo/nome app, utente loggato, toggle tema chiaro/scuro, toggle lingua IT/EN, pulsante «Segnala un bug» con icona a insetto, campanella notifiche, logout), menu adattato ai permessi del ruolo, responsive su desktop, tablet e smartphone.
- **Aspetto e tema:** supporto per tema chiaro/scuro, coerenza visiva, utilizzo di colori e icone per distinguere stati e priorità, attenzione all'accessibilità e alla leggibilità.
- **Navigazione:** menu chiaro e intuitivo, breadcrumb per il contesto corrente, scorciatoie da tastiera per azioni frequenti, supporto per ricerca globale e filtri contestuali.
- **Dashboard:** panoramica chiara e immediata dello stato dei progetti, dei task e delle assegnazioni, personalizzabile, filtrabile e ordinabile in base a criteri rilevanti per l'utente.
- **Viste di dettaglio e pianificazione:** viste dedicate per Cliente, Progetto (con Revisioni, Task, Interventi, Segnalazioni cliente, Allegati, Minute riunioni, Offerte, Milestone, Aggiornamenti, Commenti e Report), Task (con le tre barre visive, slot, consuntivo, allegati, commenti e Report) e Risorsa (con assenze, permessi, blocchi trasferte ed export PDF/email), affiancate da calendari interattivi, Gantt chart, timeline risorse, bacheca Kanban, vista avvisi, revisione attività, annotazioni e mappa.
- **Notifiche e alert:** evidenziano scadenze imminenti, conflitti di assegnazione, indisponibilità trasferte, superamento delle ore pianificate, `@menzioni`, esito richieste ferie/permessi e nuove segnalazioni di bug (agli admin).
- **Segnalazione bug:** da qualsiasi pagina, con dati tecnici precompilati e in sola lettura (percorso, titolo pagina, lingua, tema, finestra, browser, versione, filtri del planner; mai token, cookie, password o contenuto dei campi) e screenshot facoltativo scelto o incollato dall'utente (nessuna cattura automatica); le segnalazioni si gestiscono in `/admin/bug-reports` (chiave `bug_reports`).

## 10. Guida Utente e Manualistica Applicativa
- **Contenuti della guida:** deve descrivere flussi operativi reali, ruoli e permessi, pianificazione a slot (drag-and-drop, periodi discontinui/alternati, eccezioni giorni lavorativi), gestione interruzioni tramite modifica delle date degli slot con restituzione automatica delle ore al task, consuntivo (`logged_hours`, `remaining_hours`, `completion_pct`), barre visive di avanzamento e report/export (PDF, email con HTML negli appunti, CSV/Excel).
- **Allineamento al codice:** generare/aggiornare guida e manuale solo a partire da funzionalità effettivamente presenti in `docs/project-specs.md` e implementate nell'app, mantenendo versione IT/EN allineata all'interfaccia.