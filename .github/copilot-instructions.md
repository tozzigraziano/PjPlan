# Project Instructions

## 1. Contesto e Riferimenti
- **Progetto:** Project Planner multi-utente web full-stack (desktop, tablet, mobile), tema chiaro/scuro, lingua IT/EN, notifiche real-time.
- **Specifica completa:** fai riferimento a `docs/project-specs.md` (allegala con `#spec.md` quando lavori su schema, API, permessi, report/export o viste).

## 2. Stack e API
- **Backend:** Node.js (LTS), Express.js, Prisma ORM, PostgreSQL (>= 15), Zod, JWT + refresh token in cookie `httpOnly; Secure; SameSite=Strict`, bcrypt (>= 12), WebSocket (`ws` o `socket.io`), Morgan + Winston.
- **Frontend:** Vue 3 (Composition API) o React 18 con Vite, Router, Pinia/Zustand, Axios, `marked.js`, Leaflet 1.9.4, CSS Grid per Gantt/Timeline, Chart.js.
- **API REST:** prefisso `/api/v1/`, risposta uniforme `{ data, error }`, segreti in `.env`.

## 3. Regole del Modello Orario (Critiche)
- **Task contenitore del monte ore:** ogni task ha `planned_hours` e `logged_hours`. Non creare copie o task figli solo per spezzettare il lavoro.
- **Slot di assegnazione (`allocation_slots`):** creati/modificati tramite drag-and-drop su risorse e periodi (anche non contigui o alternati); gestiscono eccezioni (`saturday_work`, `sunday_work`, `holiday_work`) senza alterare i giorni lavorativi della risorsa.
- **Interruzioni senza tabelle dedicate:** non creare tabelle di interruzione/pausa. Riducendo, troncando o spostando le date degli slot, le ore non coperte tornano automaticamente disponibili sul task senza modificare `logged_hours`.
- **Avanzamento e barre visive:** `remaining_hours = max(0, planned_hours - logged_hours)` e `completion_pct` calcolato da `logged_hours / planned_hours` (evidenziando l'eccedenza se il task aperto supera `planned_hours`). Mostra sempre le tre barre: durata totale, durata assegnata, durata completata.

## 4. Comandi e Convenzioni
- **Comandi:**
  - Setup: `npm run install:all` (oppure `npm install` in `backend/` e in `frontend/`); copia `backend/.env.example` in `backend/.env` e imposta i valori.
  - Backend (`cd backend`): `npm run build` (tsc), `npm run lint` (tsc su `src`, `tests` e `prisma/seed.ts`, senza emit), `npm test` (vitest: test unitari + integrazione), `npm run dev` (tsx watch), `npm start` (node dist/server.js).
  - Test di integrazione: `npm test` avvia da solo un PostgreSQL reale (pacchetto `embedded-postgres`, senza Docker né DB installato) in `tests/global-setup.ts` su una porta libera, applica lo schema con `prisma db push` e lo elimina a fine run (dati temporanei in `backend/.test-db/`, ignorata da git). Non serve configurare `DATABASE_URL`; i file di test girano in sequenza perché condividono il DB. Dopo ogni modifica a `schema.prisma` esegui `npm run prisma:generate`.
  - Prisma (`cd backend`): `npm run prisma:validate` (`npx prisma validate`), `npm run prisma:generate` (`npx prisma generate`), `npm run prisma:migrate` (`npx prisma migrate dev`, richiede PostgreSQL raggiungibile via `DATABASE_URL`; la Fase 2 ha aggiunto la tabella `refresh_tokens`, quindi serve una nuova migrazione), `npm run prisma:seed` (`prisma db seed`: idempotente, crea l'admin `ADMIN_EMAIL`/`ADMIN_PASSWORD` — default di sviluppo `admin@example.com` / `ChangeMe!2026`, da cambiare subito — e i permessi di default dei 4 ruoli).
  - Frontend (`cd frontend`): `npm run build` (tsc -b && vite build), `npm run lint` (oxlint), `npm run dev` (Vite, proxy `/api` → `http://localhost:3000`), `npm run preview`.
  - Root: `npm run build`, `npm run lint`, `npm test` eseguono i rispettivi script su backend e frontend.
  - Assicurati di seguire le istruzioni presenti in `docs/project-specs.md` per eventuali comandi specifici del progetto.
- **Note backend (Fase 3):**
  - Struttura: `src/routes/` sottili; logica pura in `src/lib/` (`capacity.ts` giorni utili/capacità/conflitti slot, `progress.ts` formule ore task, `holidays.ts` festività nazionali con provider per paese, `dates.ts`), accesso DB condiviso in `src/services/`. JSON snake_case, date `YYYY-MM-DD`, orari `HH:MM`; errori di validazione Zod = 400, regole di dominio = 422, stato incompatibile = 409 (es. `PROJECT_CLOSED`, `TASK_NOT_EDITABLE`).
  - Giorni lavorativi: `working_days` usa 0 = domenica … 6 = sabato. Gli slot rendono utilizzabili sabato/domenica/festivi con `allow_saturday`/`allow_sunday`/`allow_holidays` (se omessi ereditano `saturday_work`/`sunday_work`/`holiday_work` del task) senza toccare la risorsa. Festività = nazionali del paese di default (setting `default_country`, altrimenti env `DEFAULT_COUNTRY`, default `IT`) + `local_holidays` (quelle con `plant_id` valgono solo per i task di quella sede). Assenze approvate escludono il giorno, permessi approvati ne riducono la capacità; capacità giorno = `(hours_per_day − permessi) × load_pct/100`.
  - Slot: errori bloccanti 422 `NO_USABLE_DAYS`, `RESOURCE_UNAVAILABLE`, `TRAVEL_BLOCKED` (solo task `cliente`), `CAPACITY_EXCEEDED`; avvisi in `data.warnings` (`ABSENCE_OVERLAP`, `SLOT_OVERLAP`, `RESOURCE_OVERLOAD`, `TASK_OVER_ALLOCATED`). `allocated_hours` del task = somma live degli slot; se date/override/carico/risorsa di uno slot cambiano senza `allocated_hours`, le ore si riscalano mantenendo costante il rapporto ore/capacità. `planned_hours` del progetto è calcolato (somma dei task), non salvato.
  - Permessi: ogni sezione usa una chiave di `role_permissions` (vedi `SECTION` in `src/lib/permissions.ts`); le scritture sulle risorse richiedono anche la chiave `resource_type:<id>`. `data_scope = 'own'` limita risorse, disponibilità, richieste ferie, slot (lettura) e time log alla risorsa collegata all'utente; gli altri valori non filtrano.
- **Convenzioni:** non inventare funzionalità o campi non previsti in `docs/project-specs.md`; mantieni modifiche mirate e verifica compilazione/test dopo ogni intervento.