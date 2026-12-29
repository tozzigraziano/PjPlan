# Changelog

Tutte le modifiche rilevanti di PjPlan sono annotate in questo file.
Il formato segue [Keep a Changelog](https://keepachangelog.com/it/1.1.0/) e il progetto usa il [versionamento semantico](https://semver.org/lang/it/).

## [Unreleased]

### Aggiunto

### Modificato

### Corretto

### Rimosso

## [0.3.0] - 2026-12-29

### Aggiunto
- Segnalazione bug: da qualsiasi pagina il pulsante con l'icona a insetto permette a ogni utente di inviare agli amministratori una segnalazione con i dati tecnici della pagina (senza dati sensibili) e uno screenshot facoltativo; gli amministratori ricevono una notifica e le gestiscono nella nuova pagina «Segnalazioni bug».

## [0.2.0] - 2026-12-28

### Aggiunto
- Installazione con Docker: un'unica immagine con HTTPS automatico, database PostgreSQL, backup giornalieri degli archivi e ripristino guidato.
- Novità: la versione installata compare nell'intestazione e la nuova pagina «Novità» mostra le note delle ultime versioni, disponibile a tutti gli utenti.
- Aggiornamento dall'app: gli amministratori vedono quando esce una nuova versione (con un avviso chiudibile), possono controllare gli aggiornamenti dalle impostazioni e, se è attivo l'agente di aggiornamento sul server, avviarli con un clic seguendone l'avanzamento, con backup automatico e ritorno alla versione precedente in caso di errore.
- Notifica di versione aggiornata: dopo un aggiornamento tutti gli utenti attivi ricevono una notifica che rimanda alle novità.
- Installatori guidati per Linux (Debian/Ubuntu) e Windows (Docker Desktop), con configurazione sicura generata automaticamente, avvio al boot, regole del firewall e agente di aggiornamento.
- Versione per TrueNAS SCALE come app personalizzata in un solo file, con dati su dataset e porte alternative.
- Aggiornamento, backup e ripristino da riga di comando (`update`, `backup`, `restore`) su Linux e Windows, con controllo di salute e ritorno automatico alla versione precedente se l'aggiornamento non riesce.
- Ogni release include il pacchetto di installazione (compose e script) e le guide passo-passo per installazione, HTTPS, backup e aggiornamenti.

## [0.1.0] - 2026-12-28

### Aggiunto
- Accesso multi-utente con ruoli (amministratore, project manager, responsabile di reparto, risorsa), permessi per sezione, tema chiaro/scuro e lingua italiano/inglese.
- Anagrafiche di clienti, indirizzi, sedi, tipi di risorsa, risorse con disponibilità, assenze, permessi, blocchi trasferte e festività.
- Progetti con revisioni, milestone, cartelle e task con monte ore pianificato e consuntivato, collegamenti tra task e copia di task e progetti.
- Pianificazione per slot di assegnazione con trascinamento su risorse e periodi, straordinari, avvisi di sovraccarico e assenze, ricerca e filtri.
- Consuntivi ore, commenti con menzioni, notifiche in tempo reale, richieste di ferie e permessi.
- Interventi, segnalazioni cliente, allegati (collegamenti o file caricati), minute di riunione, offerte e aggiornamenti di progetto.
- Dashboard con indicatori, Gantt, Kanban, carico risorse, calendario controlli, avvisi, revisione attività, annotazioni e mappa delle attività.
- Esportazione PDF, preparazione email, esportazione CSV/Excel degli slot, import/export JSON dei dati e guida utente in italiano e inglese.

[Unreleased]: https://github.com/tozzigraziano/PjPlan/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/tozzigraziano/PjPlan/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/tozzigraziano/PjPlan/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/tozzigraziano/PjPlan/releases/tag/v0.1.0
