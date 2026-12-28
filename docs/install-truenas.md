# Installazione su TrueNAS SCALE

PjPlan gira su TrueNAS SCALE come **app personalizzata**: un solo file YAML (`deploy/truenas/docker-compose.yml`) con database, app, proxy HTTPS e backup. I dati stanno su **dataset ZFS** del tuo pool. Per HTTPS, variabili e backup in generale vedi [deploy-overview.md](deploy-overview.md).

> **Stato della verifica.** Il file YAML è identico nella sostanza al compose principale (lo controlla `scripts/check-compose-sync.mjs` in CI) e il compose principale è stato provato con Docker. **Non è stato provato su un TrueNAS reale**: i passaggi dell'interfaccia di TrueNAS, i nomi dei contenitori e dei network sono descritti sulla base della documentazione e possono differire leggermente nella tua versione.

## 1. Versioni di TrueNAS

| Versione | Note |
| --- | --- |
| **24.10 «Electric Eel»** | Ha introdotto le app basate su **Docker** (Docker Compose) al posto di Kubernetes/k3s. Le app personalizzate si creano da **Apps → Discover Apps → Custom App**: il modulo guidato oppure l'editor YAML («Install via YAML», file in formato compose). Questa guida è pensata per 24.10 o successiva. |
| **25.04 «Fangtooth» e successive** | Le app personalizzate YAML restano in formato Docker Compose, ma l'editor, la gestione di variabili/porte e il formato interno dell'app (`ix-apps`) cambiano rispetto alla 24.10: controlla le note di rilascio della tua versione. Se l'editor segnala una chiave non accettata, prova a togliere la riga indicata (es. la chiave `x-pjplan-image`, sostituendo `*pjplan-image` con il testo dell'immagine). |
| **Prima della 24.10** (Dragonfish e precedenti) | App su Kubernetes: **non supportata**; aggiorna TrueNAS o usa una VM Linux ([install-linux.md](install-linux.md)). |

In tutte le versioni: **le porte 80 e 443 sono dell'interfaccia di TrueNAS**, per questo il file usa **8080** (HTTP) e **8443** (HTTPS). Alternativa: assegnare un IP dedicato all'app (non trattata qui).

## 2. Crea i dataset

Scegli un pool (qui `tank`) e crea questi dataset (Storage → Datasets → Add Dataset):

```
tank/pjplan            (contenitore)
tank/pjplan/db         PostgreSQL
tank/pjplan/attachments  file allegati
tank/pjplan/backups    archivi di backup
tank/pjplan/caddy      CA interna e certificati del proxy
```

**Impostazioni consigliate**
- Preset/ACL type: **Generic (POSIX)**, non SMB/NFSv4: i contenitori usano uid numerici e servono `chown` semplici.
- `tank/pjplan/db`: **Record Size 16K** (PostgreSQL scrive pagine da 8K: 16K è un buon compromesso; va impostato **prima** di scrivere dati; `zfs set recordsize=16K tank/pjplan/db`), `atime=off`, compressione `LZ4` (default).
- Gli altri dataset: default.

**Permessi** (Shell di TrueNAS, come root)

```bash
chown -R 999:999     /mnt/tank/pjplan/db            # PostgreSQL (uid 999)
chown -R 10001:10001 /mnt/tank/pjplan/attachments /mnt/tank/pjplan/backups   # app e backup (uid 10001)
mkdir -p /mnt/tank/pjplan/caddy/data /mnt/tank/pjplan/caddy/config           # Caddy gira come root
```

Il file YAML contiene anche un contenitore una tantum `init-perms` che riassegna `attachments` e `backups` all'uid 10001 a ogni avvio (utile se i permessi si rovinano); il dataset `db` lo prepara PostgreSQL stesso (parte come root e assegna la cartella all'utente `postgres`).

## 3. Prepara il file YAML

1. Apri `deploy/truenas/docker-compose.yml` (dal repository o dal bundle `pjplan-deploy-X.Y.Z`) in un editor di testo **sul tuo PC**.
2. In testa al file c'è un blocco «DA MODIFICARE PRIMA DI INSTALLARE». Con «Trova e sostituisci»:
   - `/mnt/tank/pjplan` → il percorso dei tuoi dataset (compare in più punti);
   - `CAMBIA_PASSWORD_DB` → password casuale **solo lettere e numeri** (compare in 4 punti: `db`, `app`, `backup`, `restore`);
   - `CAMBIA_JWT_ACCESS` e `CAMBIA_JWT_REFRESH` → due stringhe casuali lunghe e **diverse** (`openssl rand -hex 48` o un generatore di password);
   - `CAMBIA_PASSWORD_ADMIN` → password iniziale dell'amministratore (≥ 8 caratteri) e `ADMIN_EMAIL` → la tua email;
   - `CAMBIA_HOST` → nome DNS o IP di TrueNAS con cui gli utenti apriranno l'app (compare in `PJPLAN_HOST` e in `CORS_ORIGIN`: quest'ultimo deve essere **esattamente** `https://<host>:8443`).
3. Il tag dell'immagine è `${PJPLAN_TAG:-X.Y.Z}`: nel bundle di una release è già la versione del bundle. Se usi il file del repository sostituisci `latest` con una versione precisa (consigliato: permette di tornare indietro).
4. Altre scelte (opzionali): `TZ`, `BACKUP_TIME` (default `03:00`), retention, `TLS_MODE` (`internal` di default: vedi la panoramica per `dns`/`custom`).

> I **segreti restano nel tuo file**: non committarlo né condividerlo. Annota le password in un posto sicuro.

## 4. Installa

1. **Apps → Discover Apps → Custom App** (pulsante in alto a destra) e scegli **Install via YAML**.
2. Nome applicazione: `pjplan`. Incolla il contenuto modificato del file e salva.
3. Attendi che l'app passi a *Running* (la prima volta scarica le immagini; `ghcr.io/tozzigraziano/pjplan` deve essere raggiungibile: se il pacchetto è privato vedi §8).
4. Apri `https://<host>:8443` (es. `https://truenas.lan:8443`).
5. Con `TLS_MODE=internal` installa il certificato radice sui PC: lo scarichi da `http://<host>:8080/pjplan-root-ca.crt` (istruzioni per Windows/macOS/Linux/Android/iOS/Firefox in [deploy-overview.md § 3.1](deploy-overview.md)).
6. Accedi con `ADMIN_EMAIL` e la password scelta e **cambiala** dall'app.

Verifica da Shell: `docker ps --format '{{.Names}}\t{{.Status}}' | grep pjplan` (db, app, caddy, backup *healthy/up*) e `curl -k https://localhost:8443/api/v1/health`.

## 5. Aggiornare

Su TrueNAS l'app non si aggiorna dal pulsante (`UPDATER_MODE=none`): nella pagina **Aggiornamenti** dell'app compare «Aggiornamento disponibile» con le istruzioni, e tutti gli utenti vedono le novità a ogni nuova versione.

1. Leggi le note della versione (pagina Novità dell'app o `CHANGELOG.md`).
2. **Backup prima di aggiornare**, da Shell di TrueNAS:
   ```bash
   docker exec $(docker ps --format '{{.Names}}' | grep -m1 'pjplan.*backup') /app/deploy/backup/backup.sh --tag pre-update-X.Y.Z
   ```
   (e, se vuoi, uno snapshot ZFS del dataset `tank/pjplan`).
3. **Apps → pjplan → Edit** (modifica YAML): cambia il tag (`${PJPLAN_TAG:-X.Y.Z}` → nuova versione). Se la release ha cambiato anche il file compose (lo dice il changelog), usa il `docker-compose.yml` TrueNAS del nuovo bundle **ripetendo le sostituzioni** del §3.
4. Salva e attendi il **Redeploy**. Controlla che l'app mostri la nuova versione.
5. Se qualcosa non va: rimetti il tag precedente (Edit → Redeploy). Lo schema del database cambia solo in modo additivo, quindi la versione precedente continua a funzionare; per tornare anche ai dati di prima ripristina il backup `pre-update-X.Y.Z` (§6).

## 6. Backup, snapshot e ripristino

- **Backup notturni dell'app**: il contenitore `backup` salva database e allegati ogni notte alle `BACKUP_TIME` in `tank/pjplan/backups` (retention 7/4/6).
- **Snapshot periodici dei dataset**: Data Protection → **Periodic Snapshot Tasks** su `tank/pjplan` (ricorsivo), ad esempio ogni ora con conservazione di 2 giorni e ogni giorno con conservazione di 4 settimane. Gli snapshot proteggono da errori e cancellazioni, ma uno snapshot del database mentre PostgreSQL scrive è *crash-consistent* (recuperabile, ma non è un dump): i **backup dell'app restano il riferimento**.
- **Seconda copia fuori dal NAS** (regola 3-2-1): **Replication Tasks** del dataset `tank/pjplan/backups` (o dell'intero `tank/pjplan`) verso un altro TrueNAS/ZFS, oppure **Cloud Sync Tasks** di `tank/pjplan/backups` verso un cloud (S3, Backblaze B2, Google Drive…). Pianifica la copia dopo il backup delle 03:00.
- **Ripristino** (app ferma). Dalla Shell di TrueNAS, con i nomi reali di rete e immagine (`docker network ls | grep pjplan`, `docker ps | grep pjplan`):
  ```bash
  # 1. ferma il solo contenitore dell'app (il database deve restare in funzione)
  docker stop $(docker ps --format '{{.Names}}' | grep -m1 'pjplan.*app')
  # 2. ripristina l'archivio scelto (qui il più recente)
  docker run --rm --network <nome-rete-dell-app, es. ix-pjplan_default> \
    -e DATABASE_URL='postgresql://pjplan:LA_TUA_PASSWORD_DB@db:5432/pjplan?schema=public' \
    -v /mnt/tank/pjplan/attachments:/data/attachments -v /mnt/tank/pjplan/backups:/backups:ro \
    --entrypoint /usr/bin/tini ghcr.io/tozzigraziano/pjplan:X.Y.Z \
    -- /app/deploy/backup/restore.sh --yes --latest
  # 3. riavvia l'app
  docker start $(docker ps -a --format '{{.Names}}' | grep -m1 'pjplan.*app')
  ```
  (L'host `db` si risolve nella rete dell'app. Per un archivio preciso sostituisci `--latest` con il nome del file. Poi verifica che tutto funzioni.)
- **Prova di ripristino**: fanne una almeno una volta (anche su un altro TrueNAS/VM con la stessa procedura, [deploy-overview.md § 6.4](deploy-overview.md)).

## 7. Differenze rispetto al compose principale

| Aspetto | Compose principale | TrueNAS |
| --- | --- | --- |
| Configurazione | `.env` | valori scritti nel file YAML (nessun `.env`) |
| Dati | volumi Docker nominati | bind mount su dataset (`db`, `attachments`, `backups`, `caddy`) |
| Porte | 80 / 443 | **8080 / 8443** |
| Agente di aggiornamento / `./updater` | sì (`UPDATER_MODE=agent`) | no (`UPDATER_MODE=none`) |
| Installazione e aggiornamento | `install.sh` / `install.ps1`, pulsante «Aggiorna» | YAML + cambio tag + Redeploy |
| `restore` | `docker compose run restore` | `docker run` (sopra) |

## 8. Pacchetto privato e predisposizione alla pubblicazione

- **Pacchetto privato** (`ghcr.io/tozzigraziano/pjplan` non pubblico): su TrueNAS fai `docker login ghcr.io -u <utente github>` dalla Shell con un token `read:packages` prima del primo avvio (le credenziali restano nella configurazione di Docker dell'host), oppure rendi pubblico il pacchetto.
- **Se un giorno l'app verrà pubblicata** (ad esempio in un catalogo di app) servono, in sintesi: pacchetto `ghcr.io` **pubblico** con tag **semver** immutabili (`X.Y.Z`); **bundle di deploy versionato** nelle release (c'è già); **nessun segreto nell'immagine** (tutto da variabili: già così); **valori di default non sicuri da cambiare** (qui sono segnaposto `CAMBIA_...` e l'amministratore iniziale `admin@example.com`, mai password predefinite funzionanti); documentazione dei permessi (uid 999 e 10001) e delle porte. Non è stato implementato alcun catalogo.

## 9. Risoluzione problemi

| Sintomo | Soluzione |
| --- | --- |
| L'editor YAML rifiuta il file | Controlla l'indentazione (solo spazi) e di aver sostituito **tutti** i `CAMBIA_...`; su versioni diverse dalla 24.10 vedi la tabella del §1. |
| L'app non parte, «password authentication failed» | `CAMBIA_PASSWORD_DB` diversa tra i servizi, o password cambiata dopo la prima partenza: il database ricorda quella iniziale (cambiala anche nel database o ripristina da zero i dati se è un'installazione nuova). |
| PostgreSQL: «permission denied» / «could not change permissions of directory» | Il dataset `db` non è POSIX/Generic o non è scrivibile: ricrealo con preset Generic e `chown -R 999:999`. |
| `init-perms` o `backup` non riescono a scrivere | `chown -R 10001:10001 /mnt/tank/pjplan/attachments /mnt/tank/pjplan/backups` e verifica l'ACL type POSIX. |
| `https://<host>:8443` non si apre | Controlla che l'app sia *Running* e che le porte 8080/8443 non siano già usate (Apps → altre app); `CORS_ORIGIN` deve usare la porta 8443. |
| Avviso di certificato | Installa il certificato radice (§4.5). Se hai cancellato `tank/pjplan/caddy` la CA è cambiata: reinstallala. |
| Pull dell'immagine fallisce (`unauthorized`) | Pacchetto privato: `docker login ghcr.io` (§8) oppure pacchetto pubblico. |
| Non trovo il nome del contenitore/della rete | `docker ps --format '{{.Names}}' | grep pjplan` e `docker network ls | grep pjplan`: su TrueNAS i nomi hanno il prefisso `ix-pjplan`. |
