# Installazione su Linux (VM Debian/Ubuntu)

È la strada consigliata: una piccola VM Linux dedicata a PjPlan. Questa guida porta da una VM vuota a PjPlan raggiungibile in HTTPS, con backup notturni e aggiornamenti dall'app. Per HTTPS, variabili, aggiornamenti e backup in generale vedi [deploy-overview.md](deploy-overview.md).

## 1. Requisiti

- **Sistema**: Debian 12 o Ubuntu Server 22.04/24.04 LTS, a 64 bit (amd64 o arm64), con accesso `sudo`/root. L'installatore installa Docker da solo **solo** su Debian/Ubuntu; su altre distribuzioni installa prima Docker Engine + plugin Compose ≥ 2.24 con la [guida ufficiale](https://docs.docker.com/engine/install/).
- **Risorse**: 2 vCPU, 2 GB di RAM, 20 GB di disco (più spazio per allegati e backup).
- **Rete**: un **IP fisso** (o un nome DNS) e le porte 80 e 443 libere (se sono occupate, scegli altre porte con `--http-port`/`--https-port`). Accesso a Internet per scaricare Docker e le immagini (`ghcr.io`, Docker Hub).
- **Docker deve venire dal repository ufficiale** (`docker-ce`). Se è installato il pacchetto `docker.io` della distribuzione, l'installatore si ferma e chiede di rimuoverlo (`sudo apt-get remove docker.io docker-compose`; i dati in `/var/lib/docker` restano).

## 2. Scarica ed esegui l'installatore

Sulla VM (come utente con `sudo`):

```bash
# 1) ultima versione pubblicata
V=$(curl -fsSL https://api.github.com/repos/tozzigraziano/PjPlan/releases/latest | grep -m1 '"tag_name"' | sed 's/.*"v\([^"]*\)".*/\1/')
echo "Versione: $V"

# 2) bundle di deploy (compose + script, senza codice)
curl -fsSLO "https://github.com/tozzigraziano/PjPlan/releases/download/v$V/pjplan-deploy-$V.tar.gz"
mkdir -p pjplan-deploy && tar -xzf "pjplan-deploy-$V.tar.gz" -C pjplan-deploy

# 3) installazione (fa domande: premi invio per i default)
sudo ./pjplan-deploy/deploy/install.sh
```

Se preferisci non rispondere alle domande, passa le opzioni (e `--yes`):

```bash
sudo ./pjplan-deploy/deploy/install.sh --yes \
  --host 192.168.1.50 --admin-email tu@azienda.it \
  --tls-mode internal --backup-dir /mnt/pjplan-backups
```

Se il repository è **privato** scarica il bundle da una macchina con `gh` (`gh release download vX.Y.Z -R tozzigraziano/PjPlan -p 'pjplan-deploy-*.tar.gz'`) oppure fai un `git clone` e lancia `sudo bash ./deploy/install.sh` dal checkout; per il pacchetto Docker privato aggiungi `--ghcr-user <utente> --ghcr-token <token read:packages>` e, per i controlli di aggiornamento, `--update-token <token>` (vedi [release-process.md](release-process.md)).

### Opzioni dell'installatore

Le variabili d'ambiente con lo stesso nome della chiave di `.env` (es. `ADMIN_EMAIL`, `PJPLAN_HOST`, `TLS_MODE`) valgono come default delle opzioni.

| Opzione | Significato |
| --- | --- |
| `--dir <cartella>` | Cartella di installazione (default `/opt/pjplan`). |
| `--version <X.Y.Z\|latest>` | Scarica quel bundle da GitHub invece di usare i file accanto allo script. |
| `--source <cartella>` | Usa i file di una cartella locale (bundle estratto o checkout). |
| `--yes` | Non interattivo: nessuna domanda, valori di default. |
| `--host <nome\|IP>` | Nome o IP con cui gli utenti aprono l'app (`PJPLAN_HOST`). Default: primo IP della macchina. |
| `--tls-mode <modo>` | `internal` (default), `acme`, `dns` o `custom`. Con `dns` aggiungi `--acme-dns "<direttiva>"`. |
| `--http-port`, `--https-port` | Porte pubblicate (default 80 e 443). |
| `--admin-email`, `--admin-password` | Amministratore iniziale. Senza password ne viene generata una e **stampata una sola volta**. |
| `--backup-dir <cartella>` | Dove salvare i backup (default `<dir>/backups`). Meglio un altro disco o una condivisione di rete. |
| `--backup-time <HH:MM>` | Orario del backup notturno (default 03:00). |
| `--image`, `--repo`, `--update-token` | Immagine, repository GitHub delle release, token di sola lettura. |
| `--ghcr-user`, `--ghcr-token` | `docker login ghcr.io` per un pacchetto privato. |
| `--no-firewall` | Non tocca `ufw`. |
| `--no-agent` | Non installa l'agente di aggiornamento (`UPDATER_MODE=none`). |
| `--no-docker-install` | Non installa Docker: se manca, si ferma. |
| `--skip-start` | Prepara tutto ma non avvia lo stack. |

### Cosa fa l'installatore (è idempotente: puoi rilanciarlo)

1. Verifica Docker Engine e Compose ≥ 2.24 (li installa dal repository ufficiale Docker se mancano) e abilita Docker all'avvio.
2. Copia i file di deploy in `/opt/pjplan`.
3. Crea `.env` con segreti casuali (`openssl rand`) **solo se non esiste**: se esiste non viene riscritto né i segreti rigenerati; si aggiungono solo le chiavi nuove.
4. Crea `updater/` e `backups/` (assegnate all'uid 10001, l'utente dell'app).
5. Se `ufw` è **attivo**, apre le porte HTTP/HTTPS configurate.
6. Installa e avvia il servizio **`pjplan-updater`** (systemd, `Restart=always`, dopo Docker), che esegue gli aggiornamenti richiesti dall'app.
7. Avvia lo stack (`docker compose up -d`), attende lo stato *healthy*, verifica HTTPS e stampa riepilogo, password iniziale (se generata) e come installare il certificato radice.

I backup notturni non richiedono timer o cron: li fa il servizio `backup` dello stack.

## 3. Primo accesso

1. Dai PC della rete apri `https://<PJPLAN_HOST>` (es. `https://192.168.1.50`).
2. Con `TLS_MODE=internal` installa prima il certificato radice (vedi [deploy-overview.md § 3.1](deploy-overview.md)); lo scarichi da `http://<PJPLAN_HOST>/pjplan-root-ca.crt`.
3. Accedi con `ADMIN_EMAIL` e la password stampata dall'installatore e **cambiala subito** dall'app.

## 4. Verifiche utili

```bash
cd /opt/pjplan
docker compose ps                                  # i servizi devono essere "running"/"healthy"
curl -k https://localhost/api/v1/health            # {"data":{"status":"ok","version":"X.Y.Z",...}}
systemctl status pjplan-updater                    # agente di aggiornamento: active (running)
cat updater/agent.json                             # last_seen si aggiorna ogni 10 secondi
ls -l backups                                      # dopo la prima notte (o all'avvio) compaiono gli archivi
docker compose logs -f app                         # log dell'app
```

Dopo un riavvio della VM tutto riparte da solo (Docker è abilitato al boot e i servizi hanno `restart: unless-stopped`).

## 5. Gestione quotidiana

| Cosa | Comando |
| --- | --- |
| Aggiornare (da amministratore) | Pagina **Aggiornamenti** dell'app → «Controlla aggiornamenti» → «Aggiorna». |
| Aggiornare da terminale | `sudo /opt/pjplan/deploy/update.sh` (ultima release) o `... update.sh 1.2.3` |
| Backup extra | `sudo /opt/pjplan/deploy/backup.sh --tag prima-di-xxx` |
| Elenco e ripristino backup | `sudo /opt/pjplan/deploy/restore.sh` / `... restore.sh --latest` |
| Fermare / avviare lo stack | `cd /opt/pjplan && docker compose stop` / `docker compose start` |
| Modificare la configurazione | edita `/opt/pjplan/.env`, poi `docker compose up -d` |
| Disinstallare | `sudo /opt/pjplan/deploy/uninstall.sh` (conserva i dati; `--purge` elimina i volumi) |

**Backup e seconda copia**: leggi [deploy-overview.md § 6](deploy-overview.md): oltre alla cartella `backups/` serve **una copia fuori dalla macchina** (condivisione SMB/NFS come `BACKUP_DIR`, `rsync` periodico, snapshot della VM come rete di sicurezza) e una **prova di ripristino**.

### Installazione manuale (senza lo script)

Se non vuoi usare l'installatore: copia il contenuto del bundle in una cartella, `cp .env.example .env`, compila i valori (segreti con `openssl rand -hex 48`, password del database senza caratteri speciali, `CORS_ORIGIN`), `mkdir updater backups && sudo chown 10001:10001 updater backups` e `docker compose up -d`. Per l'agente crea tu l'unità systemd:

```ini
# /etc/systemd/system/pjplan-updater.service
[Unit]
Description=PjPlan update agent
After=docker.service network-online.target
Requires=docker.service
Wants=network-online.target

[Service]
Type=simple
Environment=PJPLAN_DIR=/opt/pjplan
ExecStart=/opt/pjplan/deploy/updater/updater.sh
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

poi `sudo systemctl daemon-reload && sudo systemctl enable --now pjplan-updater` e `UPDATER_MODE=agent` in `.env`.

## 6. Risoluzione problemi

| Sintomo | Soluzione |
| --- | --- |
| «serve root: rilancia con sudo» | Lancia lo script con `sudo`. |
| «È installato il pacchetto docker.io» | `sudo apt-get remove docker.io docker-compose`, poi rilancia (i dati Docker restano). |
| «il plugin Docker Compose è mancante o più vecchio della 2.24» | Installa `docker-compose-plugin` dal repository ufficiale Docker (l'installatore lo fa da solo su Debian/Ubuntu). |
| `docker compose up non riuscito` con «pull access denied» / `unauthorized` | Il pacchetto `ghcr.io/tozzigraziano/pjplan` è privato: `--ghcr-user`/`--ghcr-token` (token con `read:packages`) oppure rendi pubblico il pacchetto. Se hai indicato una versione che non esiste, controlla `PJPLAN_TAG`. |
| Porta già in uso (`address already in use`) | Un altro servizio usa 80/443: `sudo ss -ltnp 'sport = :80'`; scegli `--http-port`/`--https-port` diverse. |
| L'app non diventa *healthy* | `docker compose logs --tail 100 app`. Password del database errata se hai cambiato `POSTGRES_PASSWORD` dopo la prima partenza (il database ricorda quella iniziale). |
| `pjplan-updater` non parte | `journalctl -u pjplan-updater -n 50`; deve esistere `docker` nel PATH di systemd (`/usr/bin/docker`) e `PJPLAN_DIR` deve puntare alla cartella giusta. |
| «systemd non è attivo» (container, WSL senza systemd) | L'agente non viene installato: avvialo a mano `PJPLAN_DIR=/opt/pjplan /opt/pjplan/deploy/updater/updater.sh` o usa l'aggiornamento manuale. |
| Gli script `.sh` danno errori strani (`\r`, «command not found») | File con fine riga Windows (CRLF): `sed -i 's/\r$//' deploy/*.sh deploy/*/*.sh`. Il bundle di release è già in LF. |
| Dopo un riavvio i backup non partono | Se `BACKUP_DIR` è una condivisione di rete, deve essere montata **prima** di Docker (`_netdev`, `x-systemd.requires`) e scrivibile dall'uid 10001. |
