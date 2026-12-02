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
- **Comandi:** `[inserisci comandi build, migrate, test e avvio del progetto]`. Assicurati di seguire le istruzioni presenti in `docs/project-specs.md` per eventuali comandi specifici del progetto.
- **Convenzioni:** non inventare funzionalità o campi non previsti in `docs/project-specs.md`; mantieni modifiche mirate e verifica compilazione/test dopo ogni intervento.