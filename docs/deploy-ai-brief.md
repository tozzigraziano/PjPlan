# Brief per l'IA: installazione e aggiornamento di PjPlan (VM e TrueNAS)

> **Documento superato.** Questo brief ha guidato la Fase 6 ed è stato **realizzato**: le decisioni vigenti sono nella sezione «Fase 6 – Distribuzione e aggiornamenti» di `docs/roadmap.md` e la documentazione operativa è nelle guide `docs/deploy-overview.md`, `docs/install-linux.md`, `docs/install-windows.md`, `docs/install-truenas.md` e `docs/release-process.md`. Dove il brief differisce (ad esempio `UPDATER_MODE=none|agent` invece di `sidecar`, agente sull'host al posto del contenitore «updater», `deploy/backup.sh` e `restore.sh` come wrapper dei servizi del compose) fanno fede le guide e gli script. Il testo che segue è conservato solo come storico.

Documento da dare in input a un assistente IA per generare tutto ciò che serve a installare PjPlan in produzione e a gestirne gli aggiornamenti. Non contiene codice di deploy: descrive requisiti, vincoli e consegne attese. Prima di scrivere codice leggere `docs/project-specs.md`, `.github/copilot-instructions.md` e `backend/.env.example`.

## 1. Obiettivo

Un unico modo di distribuire l'app, valido sia per:

- **VM Linux** leggera (Debian o Ubuntu Server LTS, 2 vCPU, 2 GB RAM, 20 GB disco), con avvio automatico al boot;
- **App di TrueNAS SCALE** (24.10 o successivo, dove le app sono basate su Docker/Compose; verificare sulla versione effettivamente in uso se è disponibile «Install via YAML» / Custom App).

Scelta di fondo: **immagine Docker + `docker-compose.yml`**. La stessa immagine gira sulla VM (Docker Engine + Compose) e su TrueNAS (Custom App con lo stesso YAML adattato). Il sistema operativo della VM diventa quasi irrilevante: preferire Debian stabile minimale, o Ubuntu Server LTS se si ha più familiarità.

Requisiti comuni:

- accesso da tutti i PC della rete tramite una porta pubblica, **in HTTPS**;
- avvio automatico e riavvio in caso di errore (`restart: unless-stopped`);
- dati persistenti fuori dai container (database PostgreSQL e file degli allegati);
- aggiornamenti ripetibili, con backup automatico prima di ogni aggiornamento.

## 2. Fatti sul progetto da rispettare

- Il backend (`backend/`, Express) **non serve il frontend**. Il frontend (`frontend/`, Vite) usa percorsi relativi `/api/v1` e WebSocket su `/api/v1/ws`. Serve un reverse proxy che pubblichi `frontend/dist` e giri `/api/` al backend con gli header `Upgrade`/`Connection` per il WebSocket.
- Il cookie di refresh è `httpOnly; SameSite=Strict` e `Secure` quando `NODE_ENV=production` (override con `COOKIE_SECURE`). Con HTTPS va lasciato `Secure`; `CORS_ORIGIN` deve essere esattamente l'URL https con cui gli utenti aprono l'app.
- **Non esiste la cartella `prisma/migrations`**: lo schema si applica con `npx prisma db push` (senza `--accept-data-loss`: se un cambio di schema fa perdere dati deve fermarsi con errore, mai forzare). Le modifiche allo schema sono solo additive, senza vincoli UNIQUE nuovi.
- `prisma` e `tsx` sono devDependencies, ma servono al `db push` e al seed (`npm run prisma:seed`, idempotente, richiede `ADMIN_PASSWORD` con `NODE_ENV=production`). Nell'immagine finale devono essere disponibili (o eseguire lo schema/seed in uno stage dedicato).
- Variabili d'ambiente (vedi `backend/.env.example`): `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (casuali, lunghi, diversi), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGIN`, `COOKIE_SECURE`, `ATTACHMENTS_DIR`, `ATTACHMENTS_MAX_MB`, `IMPORT_MAX_BODY_MB`, `LOG_LEVEL`, `DEFAULT_COUNTRY`.
- Upload: allegati fino a 25 MB (`ATTACHMENTS_MAX_MB`) e import JSON fino a 50 MB (`IMPORT_MAX_BODY_MB`): il proxy deve avere `client_max_body_size` (o equivalente) ≥ 60 MB.
- I file degli allegati stanno in `ATTACHMENTS_DIR` (default `backend/storage/attachments`): in container va montato un volume persistente e incluso nei backup insieme al database.
- `embedded-postgres` è solo per sviluppo e test: **non usarlo in produzione**; usare PostgreSQL ≥ 15 (immagine ufficiale `postgres:16`, o superiore) con volume persistente.
- Il container non deve girare come root, deve scrivere solo nei volumi montati.
- Non committare segreti: `.env` e i segreti vengono generati al primo avvio/installazione e non vanno mai rigenerati se esistono già (altrimenti le sessioni attive decadono).

## 3. Consegne attese

1. **Dockerfile multi-stage** (backend + frontend). Decidere e motivare una di queste due strutture:
   - A) un'immagine `app` in cui il backend serve anche `frontend/dist` (richiede una piccola modifica al backend, opt-in con una variabile come `SERVE_FRONTEND=true`, fallback SPA su `index.html` per le rotte non `/api`, nessun impatto su sviluppo e test);
   - B) due immagini: `api` e `web` (nginx/Caddy con il frontend e il proxy `/api`).

   Per TrueNAS è preferibile la struttura con meno container. Il frontend non deve richiedere variabili di build per l'URL dell'API (resta `/api/v1`).
2. **`docker-compose.yml`** di riferimento con: `db` (PostgreSQL con volume e healthcheck), `app` (si avvia dopo che `db` è healthy; all'avvio esegue `prisma db push` e il seed idempotente, poi il server), un proxy HTTPS (Caddy consigliato) con pubblicazione delle porte 80/443 (o porte alternative configurabili). Volumi: dati del database, allegati, dati/certificati del proxy.
3. **HTTPS**: documentare entrambe le opzioni.
   - Rete interna senza dominio: Caddy con `tls internal` (CA locale; esportare il certificato radice e installarlo sui PC/browser dei client).
   - Con un dominio proprio: certificato Let's Encrypt (challenge DNS-01 se la porta 80 non è raggiungibile da Internet).

   Sia il nome host sia la modalità sono configurabili da `.env`/variabili del compose.
4. **Pipeline CI** (GitHub Actions, repository `tozzigraziano/PjPlan`): su tag di versione (`vX.Y.Z`) costruisce l'immagine, esegue lint e test (`npm run lint`, `npm test`) e pubblica su `ghcr.io/tozzigraziano/pjplan` con tag versione e `latest`. VM e TrueNAS scaricano da lì; i tag di versione permettono il rollback.
5. **Script di installazione per la VM** (`deploy/install.sh`, idempotente): installa Docker Engine + plugin Compose, crea la cartella di installazione, genera `.env` con segreti casuali (`openssl rand`) solo se non esiste, chiede/legge dalle variabili d'ambiente email e password admin, nome host e modalità HTTPS, avvia lo stack con `docker compose up -d`, abilita l'avvio al boot e apre le porte sul firewall (`ufw`).
6. **Guida TrueNAS** (`docs/deploy-truenas.md`): creazione dei dataset (database, allegati, config proxy) con i permessi giusti per gli utenti dei container (PostgreSQL usa tipicamente uid 999, l'app un uid non root dedicato), come incollare/adattare il YAML nella Custom App, mappatura porte (evitare 80/443 dell'interfaccia di TrueNAS: usare ad es. 8080/8443, oppure un IP dedicato) e gestione del certificato HTTPS. Segnalare le differenze tra versioni di TrueNAS.
7. **Backup e ripristino**: `deploy/backup.sh` (`pg_dump` compresso + archivio degli allegati, rotazione dei più vecchi, cartella configurabile, eseguibile da cron/systemd timer sulla VM e da Cron Job di TrueNAS) e `deploy/restore.sh` con procedura di ripristino documentata e provata.
8. **Aggiornamenti** (vedi sezione 4).
9. **Documentazione** in `docs/` (installazione, HTTPS, backup/ripristino, aggiornamenti, risoluzione problemi) e aggiornamento delle sezioni dei comandi in `.github/copilot-instructions.md`. Se cambia qualcosa di visibile in UI (pagina o voce di menu per gli aggiornamenti), aggiornare anche la guida utente IT **e** EN e lanciare `npm run guide:build` (regola del progetto).

## 4. Aggiornamenti

### 4.1 Procedura base (sempre disponibile)

`deploy/update.sh` (VM) e, su TrueNAS, la procedura equivalente dall'interfaccia delle app:

1. backup automatico (database + allegati);
2. `docker compose pull` della nuova versione (o cambio del tag immagine);
3. `docker compose up -d`: all'avvio l'app applica lo schema con `db push` non distruttivo; se fallisce, l'app non parte e si fa rollback al tag precedente più ripristino del backup;
4. controllo di salute (`GET /api/v1/health`) e log dell'esito.

### 4.2 Aggiornamento richiamabile dall'amministratore dall'app

Fattibile, ma da progettare con queste regole di sicurezza:

- **Il container dell'app non deve mai montare `/var/run/docker.sock`** (equivale a dare root sull'host a chi compromette l'app).
- Architettura consigliata: un servizio separato **«updater»** (container sidecar con accesso limitato, oppure systemd path/timer sulla VM) che esegue la procedura 4.1. L'app non esegue comandi: scrive una richiesta (file in un volume condiviso oppure chiamata HTTP autenticata con token segreto su una rete interna non pubblicata) e legge lo stato (`idle | running | ok | failed`, log recente).
- Lato backend: endpoint riservati agli admin (permesso dedicato, per esempio una nuova chiave in `settings`/`role_permissions`, da seedare in modo additivo) per: versione corrente (`GET /api/v1/health` o `/api/v1/system/version` con versione/commit), verifica di nuove release (GitHub Releases API del repository, con timeout e gestione offline), richiesta di aggiornamento, stato/log. Un solo aggiornamento alla volta, richiesta con conferma esplicita e audit log (chi, quando, versione di partenza e di arrivo).
- Lato frontend: pagina o sezione in `/admin/settings` con versione corrente, «Controlla aggiornamenti», pulsante «Aggiorna» con conferma, avanzamento e messaggio finale; tutti i testi in IT/EN tramite `t()`; mostrare che l'app sarà indisponibile per qualche decina di secondi; dopo il riavvio la pagina si riconnette da sola.
- **Su TrueNAS** il pulsante dell'app può non essere realizzabile in modo sicuro (nessun accesso all'orchestratore dall'interno del container): in quel caso l'app mostra solo versione e «Aggiornamento disponibile» con le istruzioni, e l'aggiornamento si fa dall'interfaccia delle app di TrueNAS (nuovo tag immagine). Le due modalità si attivano con una variabile (`UPDATER_MODE=none|sidecar`).
- In alternativa minimale, senza pulsante: aggiornamenti automatici con un tool come Watchtower (solo tag fissi/minori, mai major senza conferma) più notifica all'admin.

## 5. Criteri di accettazione

- Su una VM pulita, `install.sh` porta l'app raggiungibile in HTTPS da un altro PC della rete, con login dell'admin funzionante e **sessione che resta valida oltre i 15 minuti** (prova del refresh cookie `Secure`).
- Il WebSocket delle notifiche funziona attraverso il proxy (campanella aggiornata in tempo reale).
- Dopo il riavvio della VM (o dell'app TrueNAS) tutto riparte da solo, con dati e allegati intatti.
- Caricare un allegato da 20 MB e importare un JSON da ~40 MB funziona.
- L'aggiornamento da una versione alla successiva conserva i dati; un aggiornamento finto che fallisce lascia o riporta l'app alla versione precedente funzionante.
- Il ripristino da backup su una macchina nuova è documentato e provato.
- Lo stesso `docker-compose.yml` (adattato solo per percorsi e porte) funziona su VM e su TrueNAS.
- `npm run lint` e `npm test` (backend e frontend) restano verdi; nessun segreto nel repository.

## 6. Domande da porre all'utente prima di cominciare

1. Debian o Ubuntu per la VM (se si usa Docker la differenza è minima)?
2. HTTPS con CA locale (`tls internal`) o con un dominio proprio e Let's Encrypt?
3. Nome host/IP e porte da usare (su TrueNAS 80/443 sono occupate dall'interfaccia)?
4. Struttura A (backend che serve anche il frontend) o B (due immagini)?
5. Serve davvero il pulsante di aggiornamento nell'app o bastano versione e avviso di aggiornamento disponibile?
6. Dove salvare i backup (disco locale, dataset TrueNAS, condivisione di rete) e con quale frequenza/retention?
