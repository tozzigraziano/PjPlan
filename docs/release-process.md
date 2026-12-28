# Come si pubblica una release

Una release di PjPlan è un **tag `vX.Y.Z`**. La CI verifica il codice, pubblica l'immagine Docker e crea la GitHub Release con le note e il bundle di deploy. Questa pagina è per chi sviluppa; gli utenti trovano le istruzioni di installazione in [deploy-overview.md](deploy-overview.md).

## 1. Durante lo sviluppo: le note di versione

Ogni modifica visibile a utenti, amministratori o installazione (nuova funzione, cambio di comportamento o di etichette, correzione di un errore, nuova variabile/volume/comando di installazione) aggiunge **una riga** in `CHANGELOG.md`, sezione `## [Unreleased]`, sotto `### Aggiunto`, `### Modificato`, `### Corretto` o `### Rimosso`. Stile: una frase in italiano, orientata all'utente, senza nomi di file, funzioni o tabelle. Le modifiche puramente interne (refactoring, test, CI) non vanno nel changelog.

Le note arrivano agli utenti: sono mostrate nella pagina Novità dell'app e nella notifica «L'applicazione è stata aggiornata alla versione X».

## 2. Preparare la release

Dal ramo `main`, con l'albero **pulito** e i test verdi:

```bash
npm run lint && npm test              # backend e frontend
npm run test:scripts                  # script di rilascio, bundle di deploy, allineamento dei compose
node scripts/release.mjs 1.2.0 --dry-run   # prova: mostra cosa cambierebbe
node scripts/release.mjs 1.2.0             # sposta [Unreleased] in [1.2.0], aggiorna i package.json, commit e tag
git push --follow-tags
```

`scripts/release.mjs` valida il semver, **si rifiuta di procedere se `[Unreleased]` è vuoto**, imposta la versione nei tre `package.json` e nei lockfile, crea il commit `Release v1.2.0` e il tag annotato `v1.2.0`. Non fa push: lo fai tu con `git push --follow-tags`. Le versioni di prova usano un suffisso (`1.2.0-rc.1`): sono pre-release (niente tag `latest`, ignorate dal controllo aggiornamenti dell'app).

Prova facoltativa del bundle di deploy in locale: `node scripts/build-deploy-bundle.mjs --version 1.2.0 --out dist-deploy` (la cartella `dist-deploy/` è ignorata da git).

## 3. Cosa fa la CI

Il workflow `.github/workflows/release.yml` parte sul tag `v*.*.*`:

1. **Verifica**: il tag coincide con la versione dei tre `package.json`, esiste la sezione `[X.Y.Z]` non vuota in `CHANGELOG.md`; test degli script, lint e test di backend e frontend.
2. **Immagine**: build multi-architettura (amd64 + arm64) e push su `ghcr.io/tozzigraziano/pjplan` con i tag `X.Y.Z`, `X.Y` e (solo per versioni non pre-release) `latest`. L'immagine contiene versione e commit (`GET /api/v1/health`).
3. **Bundle di deploy**: `scripts/build-deploy-bundle.mjs` costruisce `pjplan-deploy-X.Y.Z.tar.gz` (Linux), `pjplan-deploy-X.Y.Z.zip` (Windows) e `SHA256SUMS`: `docker-compose.yml`, `docker-compose.build.yml`, `.env.example`, `deploy/` (script, Caddy, TrueNAS), `CHANGELOG.md` e `VERSION`. **Non** contiene codice sorgente né `.env`; il compose TrueNAS ha come tag di default la versione del bundle.
4. **GitHub Release** con le note estratte dal changelog (`node scripts/changelog-section.mjs X.Y.Z`) e i tre file allegati.

Il workflow `ci.yml` (push su `main` e pull request) esegue lint, test, build, shellcheck e `bash -n` degli script, controllo di sintassi dei `.ps1`, `actionlint`, validazione dei compose e `scripts/check-compose-sync.mjs` (compose TrueNAS allineato al principale).

Se aggiungi o cambi servizi/variabili in `docker-compose.yml`, aggiorna **anche** `deploy/truenas/docker-compose.yml` e `.env.example`: la CI lo verifica.

## 4. Pacchetto Docker e repository: pubblici o privati

**Pacchetto `ghcr.io/tozzigraziano/pjplan` pubblico** (consigliato se il codice è pubblico): GitHub → profilo/organizzazione → *Packages* → `pjplan` → *Package settings* → *Change visibility* → Public. Nessun login necessario sui server.

**Pacchetto privato**: ogni server deve fare login una volta (le credenziali restano nella configurazione di Docker dell'host):

1. Crea un **token** (classic) con solo `read:packages` da un account con accesso al pacchetto.
2. `echo <token> | docker login ghcr.io -u <utente> --password-stdin` (gli installatori lo fanno con `--ghcr-user`/`--ghcr-token` e `-GhcrUser`/`-GhcrToken`).

**Repository privato e controllo degli aggiornamenti**: l'app e gli script leggono le GitHub Releases. Con un repository privato serve un token **di sola lettura** in `UPDATE_CHECK_TOKEN` (in `.env`): fine-grained personal access token limitato a quel repository con il solo permesso *Contents: Read* (metadati delle release e download del bundle). Il token resta sul server e non finisce mai nell'immagine. Con un repository pubblico non serve nulla; `GITHUB_REPO` (default `tozzigraziano/PjPlan`) indica da dove leggere se pubblichi altrove.

## 5. Come lo vede l'amministratore

- Tutti gli utenti, al primo avvio dopo un aggiornamento, ricevono la notifica «L'applicazione è stata aggiornata alla versione X» con le novità.
- Chi ha il permesso di modifica sulle impostazioni vede, in cima a ogni pagina, «Aggiornamento disponibile: vX.Y.Z» e nella pagina **Aggiornamenti** le note e i pulsanti «Controlla aggiornamenti» e «Aggiorna» (con conferma e avanzamento: backup → download → immagine → riavvio → verifica).
- L'app controlla le nuove release all'accesso e poi periodicamente; la richiesta di aggiornamento passa dalla cartella condivisa `updater/` all'agente dell'host (vedi [deploy-overview.md § 5](deploy-overview.md)). Su TrueNAS (`UPDATER_MODE=none`) compaiono solo versione e istruzioni manuali.
- Il bundle di deploy della versione di destinazione viene scaricato dall'agente: **una release senza bundle** (workflow fallito a metà) è aggiornabile comunque, con un avviso nel log, ma con il compose precedente.

## 6. Risoluzione problemi

| Sintomo | Soluzione |
| --- | --- |
| `release.mjs`: «l'albero git non è pulito» / «il tag esiste già» | Fai commit o stash; cambia versione o elimina il tag locale non pubblicato (`git tag -d vX.Y.Z`). |
| `release.mjs`: «[Unreleased] è vuoto» | Aggiungi le voci del changelog prima della release. |
| CI: «Manca la sezione [X.Y.Z] in CHANGELOG.md» o versione dei `package.json` diversa dal tag | Il tag è stato creato a mano: elimina il tag (`git push --delete origin vX.Y.Z`, `git tag -d vX.Y.Z`) e usa `release.mjs`. |
| CI: il push dell'immagine fallisce (`denied`) | Il workflow ha il permesso `packages: write`; controlla che il pacchetto esistente non sia collegato a un altro repository (Package settings → Manage Actions access). |
| La release esiste ma manca il bundle | Rilancia il job `publish` dalla pagina Actions oppure allega a mano `dist-deploy/*` generato con `build-deploy-bundle.mjs` (`gh release upload vX.Y.Z dist-deploy/*`). |
| Gli installatori non trovano «l'ultima release» | Con repository privato serve `--update-token`/`-UpdateToken`; le pre-release non contano come «ultima». |
| I server non scaricano l'immagine (`unauthorized`) | Pacchetto privato senza login: vedi §4. |
