# PjPlan: installazione e gestione (panoramica)

Questa pagina è l'indice delle guide di installazione e raccoglie ciò che vale per **tutte** le piattaforme: architettura, HTTPS, variabili di configurazione, aggiornamenti, rollback e backup. Le guide passo-passo sono:

| Guida | Quando usarla |
| --- | --- |
| [install-linux.md](install-linux.md) | **Scelta consigliata**: una piccola VM Linux (Debian/Ubuntu) dedicata. Più semplice, leggera e affidabile. |
| [install-windows.md](install-windows.md) | Hai solo macchine Windows (PC o server) e usi Docker Desktop. Supportata, ma più delicata (sessione utente, riavvii). |
| [install-truenas.md](install-truenas.md) | L'app gira come app personalizzata su TrueNAS SCALE (24.10 o successivo). |
| [release-process.md](release-process.md) | Per chi sviluppa: come si pubblica una versione e cosa fa la CI. |

> Le guide sono state scritte sugli script e sui file compose reali del repository (`deploy/`, `docker-compose.yml`). Quando le istruzioni e gli script divergono, fanno fede gli script.

## 1. Come è fatto

```
 PC degli utenti ──HTTPS (443)──► Caddy ──► app (Node.js: API + WebSocket + frontend) ──► PostgreSQL 16
                                    │              │                                          │
                          CA interna o Let's       └── allegati (volume)                      └── dati (volume)
                          Encrypt (volume)
 servizio "backup" ── pg_dump + allegati ogni notte ──► cartella dei backup dell'host (BACKUP_DIR)
 agente di aggiornamento (sull'host, fuori da Docker) ◄──► cartella condivisa ./updater ◄──► app
```

- **Un'unica immagine** `ghcr.io/tozzigraziano/pjplan` contiene backend e frontend. Lo stesso `docker-compose.yml` gira su Linux, Windows e (in variante) TrueNAS.
- **Servizi del compose**: `db` (PostgreSQL 16), `app`, `caddy` (reverse proxy HTTPS), `backup` (backup notturno), `init-perms` (una tantum: assegna all'utente dell'app le cartelle condivise) e `restore` (solo su richiesta, profilo `tools`).
- **L'app non monta mai `docker.sock`.** Per aggiornarsi scrive una richiesta in `./updater/request.json`; un **agente** installato sull'host (servizio systemd su Linux, Attività pianificata su Windows) la esegue: backup → scarico del bundle → cambio versione → pull → riavvio → controllo di salute → rollback se fallisce.
- **Solo rete interna.** PjPlan non va esposto direttamente su Internet: usalo in LAN o dietro una VPN (Tailscale, WireGuard…).
- Dati persistenti: volumi Docker `db_data` (database), `attachments` (file allegati), `caddy_data` (certificati e CA interna), `caddy_config`, `certs`; cartelle dell'host `./backups` e `./updater`.

### Cartella di installazione

| Percorso | Contenuto |
| --- | --- |
| `.env` | Configurazione e **segreti** (permessi 600). Non si sovrascrive mai. Non condividerla e non committarla. |
| `docker-compose.yml`, `docker-compose.build.yml` | Stack. Arrivano con ogni release (bundle di deploy). |
| `deploy/` | Script di installazione, aggiornamento, backup, ripristino e agente. |
| `.env.example`, `CHANGELOG.md`, `VERSION` | Riferimento delle variabili, note di versione, versione dei file di deploy. |
| `updater/` | Cartella condivisa con l'app: `request.json`, `status.json`, `agent.json`, `update.log`, `history.jsonl`. |
| `backups/` | Archivi di backup (`pjplan-backup-<data>[-<etichetta>].tar` + `.sha256`). |
| `.update-state/` | Stato interno dell'agente (copia dei file prima dell'ultimo aggiornamento, per il rollback). |

## 2. Quale installazione scegliere

- **VM Linux dedicata (consigliata).** 2 vCPU, 2 GB di RAM, 20 GB di disco, Debian 12 o Ubuntu Server 22.04/24.04 LTS. Un solo comando installa tutto; l'agente è un normale servizio systemd che parte al boot, indipendente da sessioni utente.
- **Windows con Docker Desktop.** Funziona, ma Docker Desktop vive in una **sessione utente**: dopo un riavvio serve un accesso (o l'accesso automatico) perché lo stack e l'agente ripartano. Adatto a un PC/server sempre acceso con accesso automatico. Se Windows è una VM, serve la **virtualizzazione annidata** (vedi la guida). Per un uso continuo una piccola VM Linux è più semplice e leggera, ma entrambe le strade sono supportate.
- **TrueNAS SCALE.** Un solo file YAML da incollare in «Install via YAML»; i dati stanno su dataset ZFS (snapshot e replica inclusi). L'aggiornamento dall'app non c'è: si cambia il tag dell'immagine.

## 3. HTTPS

Il proxy Caddy espone sempre HTTPS. La modalità si sceglie con `TLS_MODE` in `.env` (e `PJPLAN_HOST`, `HTTP_PORT`, `HTTPS_PORT`).

> **`CORS_ORIGIN` deve essere ESATTAMENTE l'URL con cui gli utenti aprono l'app**, porta compresa se diversa da 443 (es. `https://pjplan.lan` oppure `https://192.168.1.50:8443`). Gli installatori lo calcolano da `PJPLAN_HOST` e `HTTPS_PORT`; se cambi uno dei due a mano, aggiorna anche `CORS_ORIGIN` e rilancia `docker compose up -d`.

### 3.1 CA interna (`TLS_MODE=internal`, default)

Adatta a una rete interna senza dominio pubblico. Caddy crea una propria Autorità di Certificazione (CA) alla prima partenza e firma il certificato del sito. I browser non conoscono questa CA e mostrano un avviso finché non **installi il certificato radice** su ogni dispositivo (una volta sola).

1. Scarica il certificato radice, da un PC della rete: `http://<PJPLAN_HOST>:<HTTP_PORT>/pjplan-root-ca.crt` (es. `http://192.168.1.50/pjplan-root-ca.crt`). In alternativa, dal server: `docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./pjplan-root-ca.crt`.
2. Installalo come **autorità attendibile** (root) sul dispositivo:

| Sistema | Procedura |
| --- | --- |
| **Windows** | PowerShell come amministratore: `certutil -addstore -f Root pjplan-root-ca.crt`. Oppure doppio clic sul file → «Installa certificato» → «Computer locale» → «Metti tutti i certificati nel seguente archivio» → **Autorità di certificazione radice attendibili**. Chiudi e riapri il browser. |
| **macOS** | `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain pjplan-root-ca.crt`. Oppure apri il file con «Accesso Portachiavi», trascinalo in «Sistema», doppio clic → «Quando si usa questo certificato: **Considera sempre attendibile**». |
| **Linux (Debian/Ubuntu)** | `sudo cp pjplan-root-ca.crt /usr/local/share/ca-certificates/pjplan-root-ca.crt && sudo update-ca-certificates` (il nome deve finire in `.crt`). Fedora/RHEL: copia in `/etc/pki/ca-trust/source/anchors/` e `sudo update-ca-trust`. Chrome/Chromium su Linux usa l'archivio NSS: Impostazioni → Privacy e sicurezza → Sicurezza → Gestisci certificati → Autorità → Importa. |
| **Android** | Scarica il file, poi Impostazioni → Sicurezza (o «Sicurezza e privacy») → Crittografia e credenziali → Installa un certificato → **Certificato CA** → conferma l'avviso e scegli il file. Chrome lo accetta; alcune app non usano i certificati utente. |
| **iOS / iPadOS** | Apri l'indirizzo del certificato con **Safari** → «Consenti» il download del profilo → Impostazioni → «Profilo scaricato» → Installa. Poi Impostazioni → Generali → Info → **Impostazioni certificato attendibile** → abilita la fiducia piena per «Caddy Local Authority». |
| **Firefox** (tutti i sistemi) | Firefox ha un proprio archivio: Impostazioni → Privacy e sicurezza → Certificati → «Mostra certificati» → **Autorità** → Importa → spunta «Affidabile per identificare siti web». In alternativa, su Windows/macOS, `about:config` → `security.enterprise_roots.enabled` = `true` per usare l'archivio di sistema. |

Note importanti:
- La CA e la sua chiave stanno nel volume `caddy_data`. Se lo elimini (`docker compose down -v`, disinstallazione con eliminazione dei dati), alla prossima partenza nasce **una nuova CA** e il certificato va reinstallato sui client. Il volume `caddy_data` va quindi tenuto nei backup della VM/dataset (non è incluso nel backup applicativo).
- Il certificato del sito vale per il nome o l'IP in `PJPLAN_HOST`. Se cambi `PJPLAN_HOST`, Caddy ne emette uno nuovo con la stessa CA: i client non devono reinstallare nulla.
- Con un IP che cambia (DHCP) i certificati e `CORS_ORIGIN` si rompono: assegna un IP fisso o usa un nome DNS.

### 3.2 Dominio proprio e Let's Encrypt (`TLS_MODE=acme` o `dns`)

Hai un dominio (es. `pjplan.example.com`) e vuoi un certificato pubblico, senza installare nulla sui client.

- **`acme` (HTTP-01)**: Let's Encrypt contatta il server sulla porta 80 da Internet. Richiede `HTTP_PORT=80` e la porta raggiungibile da Internet: in contrasto con «mai esposto su Internet», quindi sconsigliato.
- **`dns` (DNS-01, consigliato)**: Let's Encrypt verifica il dominio tramite un record DNS, senza aprire porte. Serve un'immagine di Caddy con il plugin del tuo provider DNS:
  ```bash
  docker build -f deploy/caddy/Dockerfile.dns --build-arg DNS_PLUGIN=github.com/caddy-dns/cloudflare -t pjplan-caddy-dns deploy/caddy
  ```
  Poi in `.env`:
  ```
  PJPLAN_HOST=pjplan.example.com
  TLS_MODE=dns
  CADDY_IMAGE=pjplan-caddy-dns
  ACME_DNS_DIRECTIVE=cloudflare IL_TUO_TOKEN
  CORS_ORIGIN=https://pjplan.example.com
  ```
  Il nome deve poter essere risolto **dentro la tua rete** (DNS interno, o `hosts`) verso l'IP del server: in pubblico basta il record usato per la verifica. Poi `docker compose up -d`.
- **`custom`**: hai già un certificato (CA aziendale). Copia `cert.pem` e `key.pem` nel volume `certs` (`docker compose cp cert.pem caddy:/certs/cert.pem`, idem `key.pem`), `TLS_MODE=custom`, `docker compose restart caddy`.

### 3.3 Tailscale / VPN

- **Tailscale con nome MagicDNS** (es. `pjplan-vm.tailnet-name.ts.net`): `PJPLAN_HOST=pjplan-vm.tailnet-name.ts.net`, `CORS_ORIGIN=https://pjplan-vm.tailnet-name.ts.net` e `TLS_MODE=internal` (installa la CA sui dispositivi della tailnet come sopra) oppure, per evitare l'installazione della CA, un certificato vero: `sudo tailscale cert pjplan-vm.tailnet-name.ts.net` produce `.crt` e `.key` da copiare come `cert.pem`/`key.pem` nel volume `certs` con `TLS_MODE=custom` (scadono dopo ~90 giorni: da rinnovare).
- **Tailscale con l'IP `100.x.y.z`**: funziona con `TLS_MODE=internal`; `PJPLAN_HOST` e `CORS_ORIGIN` usano l'IP (l'IP della tailnet è stabile).
- **Altre VPN (WireGuard, OpenVPN…)**: usa il nome o l'IP interno del server raggiungibile dalla VPN, con le stesse regole.
- Le porte 80/443 devono arrivare al server **dall'interno della VPN**; il firewall dell'host le apre già a tutti, restringile alla sola subnet della VPN se vuoi.

## 4. Variabili di `.env`

Il file di riferimento, con i commenti, è `.env.example`. Gli installatori generano `.env` da questo file con segreti casuali **solo se non esiste**.

| Variabile | Default | Significato |
| --- | --- | --- |
| `PJPLAN_TAG` | versione installata | Versione dell'immagine (`1.2.3`, meglio di `latest`: permette di tornare indietro). L'agente cambia solo questa chiave. |
| `PJPLAN_IMAGE`, `POSTGRES_IMAGE`, `CADDY_IMAGE` | `ghcr.io/tozzigraziano/pjplan`, `postgres:16`, `caddy:2` | Immagini. Non passare PostgreSQL a un'altra versione principale senza una migrazione dei dati. |
| `PJPLAN_HOST` | `localhost` | Nome o IP con cui gli utenti aprono l'app. |
| `TLS_MODE` | `internal` | `internal`, `acme`, `dns`, `custom`. |
| `ACME_DNS_DIRECTIVE` | vuoto | Solo `dns`: direttiva del plugin (es. `cloudflare TOKEN`). |
| `HTTP_PORT`, `HTTPS_PORT` | `80`, `443` | Porte pubblicate dall'host. |
| `TZ` | `Europe/Rome` | Fuso orario (app, database, orario dei backup). |
| `POSTGRES_PASSWORD` | generata | Password del database (esadecimale: entra nella `DATABASE_URL`). |
| `DATABASE_URL` | composta | `postgresql://pjplan:${POSTGRES_PASSWORD}@db:5432/pjplan?schema=public`. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | generati | Segreti delle sessioni. Se li cambi, le sessioni attive decadono. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | `admin@example.com`, generata | Amministratore iniziale (creato solo se non esiste: la password non viene più riletta). |
| `CORS_ORIGIN` | calcolato | URL https esatto dell'app (vedi sopra). |
| `ATTACHMENTS_MAX_MB`, `IMPORT_MAX_BODY_MB` | `25`, `50` | Limiti di upload (Caddy accetta fino a 64 MB). |
| `LOG_LEVEL`, `DEFAULT_COUNTRY` | `info`, `IT` | Log e paese delle festività. |
| `UPDATER_MODE` | `agent` (installatori) / `none` | `agent` = aggiornamento dall'app tramite l'agente; `none` = solo avviso di nuova versione. |
| `GITHUB_REPO`, `UPDATE_CHECK_TOKEN` | `tozzigraziano/PjPlan`, vuoto | Repository delle release; token di sola lettura se è privato (vedi [release-process.md](release-process.md)). |
| `PJPLAN_UPDATER_DIR` | `./updater` | Cartella condivisa con l'agente. |
| `BACKUP_DIR` | `./backups` | Cartella dei backup sull'host (anche condivisione di rete). |
| `BACKUP_TIME` | `03:00` | Orario del backup notturno. |
| `BACKUP_KEEP_DAILY`, `BACKUP_KEEP_WEEKLY`, `BACKUP_KEEP_MONTHLY` | `7`, `4`, `6` | Retention a scalare. |

Dopo ogni modifica a `.env`: `docker compose up -d` (ricrea i servizi cambiati).

## 5. Release e aggiornamenti

**Come nasce una versione.** Chi sviluppa annota le novità in `CHANGELOG.md` e pubblica un tag `vX.Y.Z`: la CI esegue lint e test, pubblica l'immagine `ghcr.io/tozzigraziano/pjplan:X.Y.Z` e crea la GitHub Release con le note e il **bundle di deploy** `pjplan-deploy-X.Y.Z.tar.gz` / `.zip` (compose, script, `.env.example`: niente codice). Dettagli in [release-process.md](release-process.md).

**Come lo vede l'amministratore.** Tutti gli utenti ricevono la notifica «L'applicazione è stata aggiornata alla versione X» con le novità. Solo chi può modificare le impostazioni vede «Aggiornamento disponibile» e, nella pagina **Aggiornamenti**, i pulsanti «Controlla aggiornamenti» e «Aggiorna» (con conferma). Con `UPDATER_MODE=none` la pagina mostra solo l'avviso e le istruzioni manuali.

**Cosa fa l'agente quando premi «Aggiorna»** (anche `deploy/update.sh` e `deploy/update.ps1` seguono gli stessi passi):

1. **Validazione**: la richiesta deve avere un id uuid e una versione `X.Y.Z` **maggiore** di quella in uso. Nient'altro della richiesta viene eseguito.
2. **Backup** (`pre-update-X.Y.Z`): se fallisce, l'aggiornamento si ferma e non è stato toccato nulla.
3. **Download del bundle** di deploy della nuova versione (compose e script possono cambiare tra una versione e l'altra). Se non è disponibile si prosegue con il compose esistente, con un avviso nel log.
4. **Applicazione**: i file del bundle sostituiscono quelli esistenti; **`.env` non viene mai sovrascritto**: si aggiungono solo le chiavi nuove di `.env.example` che mancano (con i default non segreti; i segreti nuovi obbligatori sono generati casuali). Si imposta `PJPLAN_TAG`.
5. **Pull** delle immagini mancanti, `docker compose up -d` (e ricreazione di Caddy se la sua configurazione è cambiata).
6. **Controllo di salute**: attende che `app` sia *healthy* (fino a 180 s) e che `/api/v1/health` riporti la versione attesa.
7. **Rollback** se un passo dopo il backup fallisce: ripristina i file di deploy, `.env` e il tag precedenti, riavvia e verifica. Lo stato finale è `failed` con `rolled_back: true`.

Lo stato è in `updater/status.json`, il log in `updater/update.log`, lo storico in `updater/history.jsonl`.

**Il rollback NON ripristina il backup**: lo schema del database cambia solo in modo additivo (colonne/tabelle nuove), quindi la versione precedente continua a funzionare sul database già aggiornato. Il ripristino dei dati è un passo manuale e consapevole (sotto).

**Aggiornamento manuale** (senza app): `sudo /opt/pjplan/deploy/update.sh [X.Y.Z|latest]` (Linux) oppure `C:\PjPlan\deploy\update.ps1 [X.Y.Z|latest]` (Windows). Opzioni `--yes`/`-Yes` e, solo a mano, `--force`/`-Force`.

**Tornare indietro a mano** (versione precedente, dati invariati): in `.env` imposta `PJPLAN_TAG=<versione precedente>` e `docker compose up -d`. Se vuoi anche i dati di prima dell'aggiornamento, ripristina il backup `pre-update-X.Y.Z` (sezione 6.4) dopo aver rimesso il tag.

## 6. Backup e ripristino

### 6.1 Strategia consigliata (per chi parte da zero)

1. **Backup automatico notturno** (già incluso): ogni notte alle `BACKUP_TIME` (default 03:00) il servizio `backup` salva database e allegati in `BACKUP_DIR`, con retention 7 giornalieri / 4 settimanali / 6 mensili. Verifica che i file compaiano: `ls -l /opt/pjplan/backups`.
2. **Backup prima di ogni aggiornamento** (automatico, etichetta `pre-update-X.Y.Z`). Backup extra a mano prima di operazioni rischiose: `sudo /opt/pjplan/deploy/backup.sh --tag prima-di-xxx` (Windows: `C:\PjPlan\deploy\backup.ps1 -Tag prima-di-xxx`).
3. **Regola 3-2-1 semplificata**: tieni i dati in **almeno 2 copie su supporti diversi, di cui 1 fuori dalla macchina** (e preferibilmente fuori dalla stanza). In pratica: oltre alla cartella `backups/` della VM, **una seconda copia su un altro dispositivo**:
   - `BACKUP_DIR` su una **condivisione di rete** (SMB/NFS) montata sul server, oppure
   - un **dataset TrueNAS** replicato/sincronizzato altrove, oppure
   - una **copia periodica** della cartella dei backup (esempi sotto).
4. Se la macchina è una VM, fai anche **uno snapshot dell'intera VM** dall'hypervisor prima di aggiornamenti importanti: è una rete di sicurezza in più, **non** sostituisce i backup (uno snapshot sullo stesso storage condivide il destino della VM).
5. **Prova il ripristino** almeno una volta, su una macchina diversa (6.4). Un backup mai provato è solo una speranza.

**Cosa NON fare**
- Tenere i backup **solo sullo stesso disco** della VM: se il disco muore, perdi dati e backup.
- Copiare il volume del database **a caldo** (`/var/lib/docker/volumes/...`) o fare uno snapshot del solo disco mentre PostgreSQL scrive: la copia può essere incoerente. Usa i backup dell'app (`pg_dump`).
- Cancellare `caddy_data` senza sapere che cambia la CA interna.
- Ripristinare un backup senza aver fermato l'app (gli script lo impediscono, ma non aggirarli con `--force`).

### 6.2 Seconda copia: esempi minimi (da copiare, non automatizzati di default)

**Linux, con `rsync` verso un altro server o NAS** (cron ogni notte alle 04:30, dopo il backup delle 03:00; `/etc/cron.d/pjplan-offsite`):

```
30 4 * * * root rsync -a /opt/pjplan/backups/ backup@nas.lan:/volume1/pjplan-backups/
```

(`rsync -a` non cancella dalla destinazione: la retention della copia esterna va ripulita a parte; usa SSH con chiave senza password per l'utente `root`. Con `rclone` puoi copiare su cloud: `rclone copy /opt/pjplan/backups remote:pjplan-backups`.)

**Linux, `BACKUP_DIR` su condivisione SMB** (in `/etc/fstab`; l'app scrive come uid 10001):

```
//nas.lan/pjplan-backups  /mnt/pjplan-backups  cifs  credentials=/root/.smbcred,uid=10001,gid=10001,file_mode=0664,dir_mode=0775,_netdev  0  0
```

poi `BACKUP_DIR=/mnt/pjplan-backups` in `.env` e `docker compose up -d`. Con NFS: l'export deve permettere la scrittura all'uid 10001 (es. `all_squash,anonuid=10001,anongid=10001`).

**Windows, con `robocopy`** (Attività pianificata ogni notte alle 04:30, PowerShell come amministratore):

```powershell
schtasks /Create /TN "PjPlan copia backup" /SC DAILY /ST 04:30 /RU SYSTEM /RL HIGHEST /F `
  /TR "robocopy C:\PjPlan\backups \\nas\pjplan-backups /E /XO /R:2 /W:5 /NFL /NDL"
```

(`/E /XO` copia i file nuovi e non cancella nulla dalla destinazione. L'account `SYSTEM` deve poter scrivere sulla condivisione: per una condivisione con credenziali usa `/RU` con un utente adatto.)

### 6.3 Backup a mano

```bash
sudo /opt/pjplan/deploy/backup.sh --tag prova      # Linux
```
```powershell
C:\PjPlan\deploy\backup.ps1 -Tag prova              # Windows
```

Ogni archivio `pjplan-backup-<data>[-etichetta].tar` contiene `manifest.json`, `database.dump` (pg_dump) e `attachments.tar.gz`; il file `.sha256` accanto ne attesta l'integrità.

### 6.4 Ripristino (e prova su una macchina nuova)

Procedura per ripristinare, o per provare il backup su una macchina diversa:

1. **Installa PjPlan** sulla macchina nuova con la guida della piattaforma (stessa versione o più recente di quella del backup; stesso `POSTGRES_PASSWORD` non è necessario).
2. **Copia gli archivi** (`.tar` **e** `.sha256`) nella cartella dei backup della nuova installazione (`/opt/pjplan/backups` o `C:\PjPlan\backups`).
3. **Ripristina**:
   ```bash
   sudo /opt/pjplan/deploy/restore.sh                 # elenca i backup disponibili
   sudo /opt/pjplan/deploy/restore.sh --latest        # chiede conferma: scrivi RIPRISTINA
   ```
   ```powershell
   C:\PjPlan\deploy\restore.ps1 -Latest
   ```
   Lo script crea prima un backup di sicurezza (`pre-restore`) dei dati attuali, ferma l'app, ripristina database (in una sola transazione: in caso di errore resta invariato) e allegati, riavvia e attende lo stato *healthy*. Per un archivio preciso: `restore.sh pjplan-backup-XXXX.tar`.
4. **Verifica**: accedi con un utente **del backup** (le credenziali sono quelle dei dati ripristinati, non quelle di `.env`), controlla progetti, task e un allegato.
5. Se la macchina nuova ha un nome host/IP diverso, controlla `PJPLAN_HOST` e `CORS_ORIGIN` (e reinstalla la CA se hai ricreato `caddy_data`).

Manualmente, senza gli script: `docker compose stop app && docker compose run --rm restore --yes --latest && docker compose start app`.

## 7. Risoluzione problemi

| Sintomo | Cosa controllare |
| --- | --- |
| Il browser mostra un avviso di certificato | Con `TLS_MODE=internal` serve installare il certificato radice sul dispositivo (sezione 3.1); controlla di aprire esattamente l'indirizzo di `PJPLAN_HOST`. |
| Il login funziona ma la sessione cade subito o le richieste falliscono con errori CORS | `CORS_ORIGIN` non coincide con l'URL aperto (schema, nome/IP, porta). Correggi `.env` e `docker compose up -d`. |
| `docker compose up` dice che manca una variabile (`Imposta ... in .env`) | `.env` incompleto: confrontalo con `.env.example`. Gli installatori lo creano completo. |
| L'app non parte, log con «prisma db push non è riuscito» | Una modifica allo schema richiederebbe di eliminare dati: l'app si ferma di proposito. Torna alla versione precedente (`PJPLAN_TAG`) e ripristina un backup prima di riprovare. |
| `app` resta *unhealthy* | `docker compose logs --tail 100 app`: password del database errata (cambiare `POSTGRES_PASSWORD` dopo la creazione del volume **non** cambia la password già salvata nel database), porta occupata, memoria insufficiente. |
| Porta 80/443 già in uso | Cambia `HTTP_PORT`/`HTTPS_PORT` (es. 8080/8443), aggiorna `CORS_ORIGIN` e rilancia. |
| Il pulsante «Aggiorna» è disattivato o l'agente risulta non raggiungibile | Linux: `systemctl status pjplan-updater` e `journalctl -u pjplan-updater -n 50`. Windows: l'Attività pianificata «PjPlan Updater» parte all'accesso dell'utente e Docker Desktop deve essere attivo. Controlla che `updater/agent.json` si aggiorni ogni 10 secondi e che `UPDATER_MODE=agent`. |
| L'aggiornamento è fallito | `updater/update.log` (e `status.json`): di solito backup non riuscito (cartella `backups` non scrivibile), immagine non trovata (pacchetto privato: `docker login ghcr.io` con un token `read:packages`), o salute non raggiunta (rollback automatico). |
| I backup non compaiono | `docker compose logs backup`; la cartella `BACKUP_DIR` deve essere scrivibile dall'uid 10001. Il file `backups/.last-backup.json` riporta l'ultimo esito. |
| Dopo il ripristino mancano gli allegati | Il backup contiene gli allegati caricati sul server; i file **collegati** per percorso non sono inclusi. |
| Ho perso la password dell'amministratore | Da un altro amministratore: «Reimposta password». Se non ce n'è: `docker compose exec db psql -U pjplan -d pjplan` è l'ultima risorsa; meglio ripristinare un backup. |
