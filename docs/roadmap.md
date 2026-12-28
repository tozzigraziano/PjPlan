# Project Planner – Roadmap di Sviluppo

## Stato Avanzamento
- [x] **Fase 1:** Setup progetto, struttura repository e Schema Database
- [x] **Fase 2:** Autenticazione, Gestione Utenti e Permessi Dinamici
- [x] **Fase 3:** Core Backend – Anagrafiche, Progetti, Task, Slot e Consuntivo
- [x] **Fase 4:** Core Frontend – Navigazione, Permessi UI, Gerarchia Progetti e Slot Drag-and-Drop
- [x] **Fase 5:** Sotto-moduli Progetto, Viste Avanzate, Reportistica, Notifiche e Guida Utente
- [x] **Fase 6a:** Distribuzione: immagine Docker, compose, HTTPS, backup, release e CI
- [x] **Fase 6b:** Versione, note di release e aggiornamento dall'app (notifica a tutti, pulsante solo admin)
- [x] **Fase 6c:** Installatori (Windows, Linux, TrueNAS), agente di aggiornamento e guide di installazione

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

---

## Fase 6 – Distribuzione e aggiornamenti (fuori specifica funzionale)

Decisioni concordate con l'utente (le sezioni 1-3 di `docs/deploy-ai-brief.md` restano valide dove non in conflitto):

- **Un'unica immagine Docker** `ghcr.io/tozzigraziano/pjplan` (struttura A: il backend serve anche `frontend/dist` con `SERVE_FRONTEND=true`), PostgreSQL 16 ufficiale, **Caddy** come proxy HTTPS. Stesso `docker-compose.yml` su **VM Linux**, **VM Windows** (Docker Desktop/WSL2) e **TrueNAS SCALE** (Custom App, variante con percorsi dei dataset e porte alternative; predisposto anche per una possibile futura pubblicazione: immagine versionata, nessun segreto nell'immagine, tutto configurabile da variabili).
- L'app gira **solo su rete interna** (o Tailscale/VPN): HTTPS con CA interna di Caddy (`tls internal`) di default, dominio + Let's Encrypt (DNS-01) come opzione. Mai esposta direttamente su Internet.
- **Release = tag `vX.Y.Z`**: GitHub Actions esegue lint + test, pubblica l'immagine (tag `X.Y.Z`, `X.Y`, `latest`) e crea la GitHub Release con le note prese da `CHANGELOG.md`. Le note vengono compilate man mano da chi modifica il codice (sezione `[Unreleased]`, regola in `.github/copilot-instructions.md`).
- **Aggiornamento**: tutti gli utenti ricevono una notifica «Applicazione aggiornata alla versione X» con le novità; solo l'admin (`settings`/update) vede «Aggiornamento disponibile» e il pulsante «Aggiorna». Il container dell'app **non monta mai** `docker.sock`: scrive una richiesta in una cartella condivisa (`./updater`) e un **agente sull'host** (systemd su Linux, Attività pianificata su Windows) esegue backup → pull → `up -d` → health check → rollback del tag se fallisce. Su TrueNAS (`UPDATER_MODE=none`) l'app mostra solo versione e avviso con le istruzioni.
- **Backup**: servizio `backup` nel compose (stessa immagine) con `pg_dump` + archivio allegati ogni notte, retention a scalare (7 giornalieri, 4 settimanali, 6 mensili), backup automatico prima di ogni aggiornamento, `restore` guidato; cartella di destinazione configurabile (anche condivisione di rete/dataset TrueNAS) e consiglio di una seconda copia fuori dalla macchina.
- Nessuna modifica allo schema Prisma (aggiornamenti e storico su file/settings esistenti).

### Fase 6a – Distribuzione: immagine, compose, HTTPS, backup, release e CI
- **Obiettivi:** `SERVE_FRONTEND` nel backend (opt-in, fallback SPA, nessun impatto su dev/test); `GET /api/v1/health` con versione/commit; `Dockerfile` multi-stage non-root (client `pg_dump` ≥ 16, `prisma`/`tsx` disponibili per `db push` e seed), entrypoint (attesa db, `prisma db push` senza `--accept-data-loss`, seed idempotente, server); `docker-compose.yml` (`db`, `app`, `caddy`, `backup`), `.env.example` di deploy, `.dockerignore`; script di backup/restore; `CHANGELOG.md` + `scripts/release.mjs`; workflow `.github/workflows/ci.yml` e `release.yml`.
- **Verifica:** lint/test/build backend e frontend verdi, `docker compose config` valido, se possibile `docker build` e avvio dello stack con `curl` su `/api/v1/health` e sul frontend.

### Fase 6b – Versione, note di release e aggiornamento dall'app
- **Obiettivi:** `GET /api/v1/system/version` e note di release (da `CHANGELOG.md` incluso nell'immagine + controllo GitHub Releases con timeout/cache/offline), protocollo di richiesta/stato dell'aggiornamento con l'agente host (cartella `/updater`), notifica `app_updated` a tutti gli utenti al cambio di versione, pagina/sezione admin con «Controlla aggiornamenti» e «Aggiorna», UI IT/EN, guida utente IT/EN, test.

### Fase 6c – Installatori, agente di aggiornamento e guide
- **Obiettivi:** `deploy/install.sh` (Linux), `deploy/install.ps1` (Windows), agente di aggiornamento (`deploy/updater/…`), `update`/`backup`/`restore` per le due piattaforme, variante TrueNAS del compose; documentazione in `docs/` (panoramica, installazione Windows, Linux, TrueNAS, HTTPS, backup/ripristino, aggiornamenti, problemi comuni) e aggiornamento di `.github/copilot-instructions.md`.
- **Stato:** implementata e provata con Docker (script PowerShell su Docker Desktop; script shell in un container Ubuntu, senza systemd): installazione, aggiornamento riuscito, rollback (pull, salute, errore imprevisto, aggiornamento interrotto), backup, ripristino, disinstallazione. **Da provare su un sistema reale prima di spuntare la fase:** servizio systemd, Attività pianificata e firewall di Windows (richiedono amministratore), `winget`, TrueNAS SCALE, download del bundle da una GitHub Release vera (workflow `release.yml`).
