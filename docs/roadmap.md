# Project Planner – Roadmap di Sviluppo

## Stato Avanzamento
- [x] **Fase 1:** Setup progetto, struttura repository e Schema Database
- [x] **Fase 2:** Autenticazione, Gestione Utenti e Permessi Dinamici
- [x] **Fase 3:** Core Backend – Anagrafiche, Progetti, Task, Slot e Consuntivo
- [x] **Fase 4:** Core Frontend – Navigazione, Permessi UI, Gerarchia Progetti e Slot Drag-and-Drop
- [x] **Fase 5:** Sotto-moduli Progetto, Viste Avanzate, Reportistica, Notifiche e Guida Utente

---

## Dettaglio delle Fasi e Criteri di Accettazione

### Fase 1 – Setup progetto, struttura repository e Schema Database
- **Riferimenti specifica:** `docs/project-specs.md` (Sezioni 1, 2, 3, 4, 7).
- **Obiettivi:**
  - Inizializzare il monorepo/workspace con `backend/` (Node.js LTS, Express, TypeScript, Prisma, Zod, Winston/Morgan) e `frontend/` (Vue 3 o React 18 + Vite + TypeScript).
  - Configurare `.env.example` e `.gitignore` (assicurandosi che `.env` sia escluso).
  - Scrivere lo `schema.prisma` completo con tutte le tabelle, relazioni, vincoli e indici previsti nella Sezione 7 (inclusi `allocation_slots`, `time_logs`, `role_permissions`, `resource_types`, `resource_travel_blocks`, `project_revisions`, `project_interventions`, `client_issues`, `attachments`, `meetings`).
  - Aggiornare la sezione 4 di `.github/copilot-instructions.md` con i comandi reali di build, test, lint e migrazione.
- **Criteri di verifica:**
  - `npx prisma validate` e `npx prisma generate` completati senza errori.
  - Compilazione TypeScript (`npm run build`) positiva sia per `backend/` che per `frontend/`.

---

### Fase 2 – Autenticazione, Gestione Utenti e Permessi Dinamici
- **Riferimenti specifica:** `docs/project-specs.md` (Sezioni 1, 3, 7, 8).
- **Obiettivi:**
  - Implementare login JWT (access token + refresh token in cookie `httpOnly; Secure; SameSite=Strict`), `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/change-password` e blocco temporaneo dopo 5 tentativi falliti.
  - Implementare CRUD utenti (`/users` + reset password admin).
  - Implementare gestione dinamica dei tipi di risorsa (`/resource-types`) e della matrice `role_permissions`, garantendo che la creazione di un nuovo tipo risorsa renda subito configurabile la relativa autorizzazione.
  - Creare script di seed con utente `admin` iniziale e permessi di default per `admin`, `project_manager`, `department_manager` e `resource`.
- **Criteri di verifica:**
  - Middleware di autenticazione e controllo permessi granulari attivo sugli endpoint.
  - Test automatici di integrazione verdi su login, lock dopo 5 tentativi, refresh token e blocco accessi non autorizzati.

---

### Fase 3 – Core Backend: Anagrafiche, Progetti, Task, Slot e Consuntivo
- **Riferimenti specifica:** `docs/project-specs.md` (Sezioni 4, 5, 6, 7, 8).
- **Obiettivi:**
  - Implementare API REST per Clienti e Indirizzi (`/clients`, `/clients/:id/addresses`), Risorse, Assenze, Permessi orari e Blocchi trasferte (`/resources`, `/leave-requests` con workflow approvazione), Festività nazionali e locali (`/holidays`) e Template (`/templates`).
  - Implementare la gerarchia `Cliente → Progetto → Revisione → Task` con calcolo automatico di `planned_hours` sul progetto e blocco modifiche quando il progetto è `closed`.
  - Implementare la logica degli `allocation_slots`: calcolo ore utili rispettando i giorni lavorativi della risorsa + override puntuali (`allow_saturday`, `allow_sunday`, `allow_holidays`), rilevamento conflitti/sovraccarichi/indisponibilità trasferte, e **restituzione automatica delle ore al task** quando uno slot viene accorciato, spostato o eliminato (senza tabelle di interruzione o copie task).
  - Implementare `time_logs` con ricalcolo automatico di `logged_hours`, `remaining_hours = max(0, planned_hours - logged_hours)` e `completion_pct` (senza bloccare l'accumulo ore se un task aperto supera `planned_hours`).
- **Criteri di verifica:**
  - Test unitari e di integrazione verdi sul ricalcolo slot/restituzione ore, consuntivo, eccezioni giorni lavorativi e blocco trasferte.

---

### Fase 4 – Core Frontend: Navigazione, Permessi UI, Gerarchia Progetti e Slot Drag-and-Drop
- **Riferimenti specifica:** `docs/project-specs.md` (Sezioni 5, 6, 9).
- **Obiettivi:**
  - Implementare layout responsive (desktop, tablet, mobile) con header fisso, tema chiaro/scuro, switch lingua **IT / EN** e menu dinamico filtrato dai permessi utente (inclusa vista dedicata per ruolo `resource`).
  - Implementare le schermate di gestione Utenti & Matrice Permessi dinamica, Clienti/Indirizzi, Risorse (assenze, permessi, blocchi trasferte) e Festività.
  - Implementare la navigazione `Cliente → Progetto → Revisione → Task` e la card/riga Task con **le tre barre visive obbligatorie** (durata totale `planned_hours`, durata assegnata `allocated_hours`, durata completata `logged_hours` con evidenza eccedenza).
  - Implementare la pianificazione tramite **drag-and-drop** dei task sulle risorse per creare/modificare/spostare `allocation_slots` (viste giornaliera, settimanale, mensile, slot non contigui/alternati, eccezioni weekend/festivi ed evidenza conflitti).
- **Criteri di verifica:**
  - Build frontend (`npm run build`) senza errori TypeScript o di bundling.
  - Verifica end-to-end dei flussi principali: creazione progetto/task, drag-and-drop slot, riduzione date con restituzione ore al task e aggiornamento delle tre barre visive.

---

### Fase 5 – Sotto-moduli Progetto, Viste Avanzate, Reportistica, Notifiche e Guida Utente
- **Riferimenti specifica:** `docs/project-specs.md` (Sezioni 4, 5, 6, 8, 9, 10).
- **Obiettivi:**
  - Completare gli archivi del progetto: **Interventi eseguiti**, **Segnalazioni cliente** (con assegnazione interna e creazione/collegamento task), **Note/Documenti allegati**, **Minute riunioni**, **Offerte/righe offerta** e **Aggiornamenti progetto**.
  - Implementare commenti con `@menzioni` e server WebSocket per notifiche real-time.
  - Implementare Dashboard personalizzabile con KPI (Chart.js), Gantt (per progetto e per risorsa), Bacheca Kanban, Vista Risorse, Avvisi, Revisione Attività, Annotazioni, Mappa Attività (Leaflet) e Calendario Controlli.
  - Implementare export **PDF** e preparazione **email** (HTML copiato negli appunti + apertura `mailto:` con destinatari e oggetto precompilati) per Risorsa, Progetto e Task con selezione contenuti, più export CSV/Excel degli slot e Import/Export JSON.
  - Generare la **Guida Utente / Manuale Applicativo** in italiano e inglese allineata esclusivamente alle funzionalità implementate.
- **Criteri di verifica:**
  - Build completa (`backend` + `frontend`) e suite di test verdi.
  - Verifica export PDF/CSV/Excel/JSON e consultazione della guida in-app in IT e EN.