# Installazione su Windows (Docker Desktop)

Questa guida installa PjPlan su un PC o server **Windows 10/11 o Windows Server** con Docker Desktop. Per HTTPS, variabili, aggiornamenti e backup in generale vedi [deploy-overview.md](deploy-overview.md).

> **Quale strada scegliere.** Per un uso continuo (un server che resta acceso e che gli utenti usano ogni giorno) una **piccola VM Linux dedicata** è più semplice e leggera: parte al boot senza che nessuno acceda, non dipende da Docker Desktop né da una sessione utente (vedi [install-linux.md](install-linux.md)). La strada Windows è però **supportata** e va benissimo se hai già una macchina Windows sempre accesa o per un uso più saltuario.

## 1. Requisiti

- Windows 10/11 a 64 bit (o Windows Server 2019/2022 se usi l'alternativa del §6), **virtualizzazione attiva** (VT-x/AMD-V nel BIOS) e **WSL2**.
- 4 GB di RAM liberi (consigliati 8 GB), 20 GB di disco.
- Accesso come **amministratore**.
- **Docker Desktop** (backend WSL2). Nota: Docker Desktop richiede un abbonamento a pagamento per uso aziendale oltre certe dimensioni dell'organizzazione: verifica la licenza.
- Un IP fisso (o un nome DNS) per il PC e le porte 80/443 libere (IIS, altri server web e alcune VPN le occupano: in tal caso usa `-HttpPort`/`-HttpsPort` diverse, es. 8080/8443).
- Se Windows è una **macchina virtuale**: serve la **virtualizzazione annidata** (§5).

## 2. Prepara Docker Desktop

1. Installa Docker Desktop: `winget install -e --id Docker.DockerDesktop` (oppure dal sito) e **riavvia** se richiesto (WSL2 può richiederlo). L'installatore può farlo per te con `-InstallDocker`.
2. Avvia Docker Desktop, accetta la licenza e attendi «Engine running».
3. In **Settings → General** abilita **«Start Docker Desktop when you sign in»**.
4. Verifica da PowerShell: `docker version` (deve mostrare *Client* e *Server*) e `docker compose version` (**≥ 2.24**: Docker Desktop recente va bene).
5. Disattiva la sospensione del PC (Impostazioni → Sistema → Alimentazione): se il PC va in stop, PjPlan non risponde.

## 3. Installa PjPlan

1. Scarica il bundle di deploy `pjplan-deploy-X.Y.Z.zip` dalla [pagina delle release](https://github.com/tozzigraziano/PjPlan/releases/latest) (se il repository è privato: accedi a GitHub o usa `gh release download`).
2. Estrai lo zip in una cartella (es. `C:\Temp\pjplan-deploy`).
3. Apri **PowerShell come amministratore** (clic destro → «Esegui come amministratore»; **non** PowerShell ISE) e lancia:

```powershell
cd C:\Temp\pjplan-deploy
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\install.ps1
```

L'installatore fa qualche domanda (premi invio per i default). Per evitarle:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\install.ps1 -Unattended `
  -HostName 192.168.1.50 -AdminEmail tu@azienda.it -BackupDir D:\PjPlanBackups
```

### Parametri

| Parametro | Significato |
| --- | --- |
| `-InstallDir` | Cartella di installazione (default `C:\PjPlan`; meglio senza spazi nel percorso). |
| `-Version X.Y.Z\|latest` | Scarica quel bundle da GitHub invece di usare i file accanto allo script. |
| `-Source <cartella>` | Usa i file di una cartella locale (bundle estratto o checkout). |
| `-Unattended` | Nessuna domanda: valori di default per quanto non indicato. |
| `-HostName` | Nome o IP con cui gli utenti aprono l'app (default: IP della macchina). |
| `-TlsMode` | `internal` (default), `acme`, `dns`, `custom` (con `dns`: `-AcmeDnsDirective`). |
| `-HttpPort`, `-HttpsPort` | Porte pubblicate (default 80 e 443). |
| `-AdminEmail`, `-AdminPassword` | Amministratore iniziale. Senza password ne viene generata una e **stampata una sola volta**. |
| `-BackupDir`, `-BackupTime` | Cartella (anche `\\nas\condivisione` o un altro disco) e orario (`HH:MM`, default 03:00) dei backup. |
| `-Image`, `-Tag`, `-Repo`, `-UpdateToken` | Immagine/tag (immagini proprie o locali), repository delle release, token di sola lettura. |
| `-GhcrUser`, `-GhcrToken` | `docker login ghcr.io` per un pacchetto privato (token `read:packages`). |
| `-InstallDocker` | Se Docker manca lo installa con `winget` (poi serve riavvio e prima esecuzione di Docker Desktop). |
| `-NoFirewall` | Non crea le regole di Windows Firewall. |
| `-NoAgent` | Non installa l'agente di aggiornamento (`UPDATER_MODE=none`). |
| `-NoTask` | Non crea l'Attività pianificata dell'agente. |
| `-TaskUser DOMINIO\utente` | Utente con cui parte l'agente al logon (default: l'utente corrente). |
| `-SkipStart` | Prepara tutto ma non avvia lo stack. |

### Cosa fa l'installatore (è idempotente: puoi rilanciarlo)

1. Verifica `docker version` e Compose ≥ 2.24; se il motore non risponde prova ad avviare Docker Desktop (attesa fino a 3 minuti); se Docker manca spiega come installarlo.
2. Copia i file in `C:\PjPlan` (script `.sh` in LF, per i bind mount).
3. Crea `.env` con segreti casuali (generatore crittografico di .NET) **solo se non esiste**. Se esiste non viene riscritto: si aggiungono solo le chiavi nuove. Il file è salvato in UTF-8 **senza BOM** e con fine riga LF.
4. Crea le cartelle `updater` e `backups`.
5. Crea le regole di **Windows Firewall** «PjPlan HTTP» e «PjPlan HTTPS» (solo profili *Dominio* e *Privato*: se la rete è classificata *Pubblica* gli utenti non si collegheranno; cambiala in *Privata*). Salta con `-NoFirewall`.
6. Crea l'**Attività pianificata «PjPlan Updater»** che avvia l'agente di aggiornamento **all'accesso dell'utente** (con privilegi elevati, finestra nascosta, riavvio automatico se si ferma) e la avvia subito.
7. Avvia lo stack (`docker compose up -d`), attende lo stato *healthy*, verifica HTTPS e stampa riepilogo, password iniziale (se generata) e come installare il certificato radice (`certutil -addstore -f Root pjplan-root-ca.crt`).

## 4. Dopo il riavvio: sessione utente e avvio automatico

**Docker Desktop gira in una sessione utente**, quindi dopo un riavvio dell'host PjPlan riparte solo quando un utente accede a Windows. Per una macchina che deve ripartire da sola:

1. **Accesso automatico** a Windows (con un utente dedicato, non amministratore di dominio): `netplwiz` (deseleziona «Gli utenti devono immettere nome utente e password») oppure lo strumento Sysinternals *Autologon*. È un compromesso di sicurezza: la password è memorizzata sul PC, quindi usa una macchina in un luogo protetto e un account con pochi privilegi (deve comunque poter usare Docker: gruppo `docker-users`).
2. **Docker Desktop** parte all'accesso («Start Docker Desktop when you sign in»). I contenitori hanno `restart: unless-stopped` e ripartono con Docker.
3. L'**Attività pianificata «PjPlan Updater»** parte all'accesso dell'utente indicato (`-TaskUser`).
4. Dopo gli aggiornamenti automatici di Windows che riavviano il PC, il punto 1 evita che PjPlan resti fermo fino al prossimo accesso.

L'alternativa che evita tutto questo è una **VM Linux** (guida Linux).

## 5. Windows dentro una macchina virtuale: virtualizzazione annidata

Docker Desktop (WSL2) ha bisogno della virtualizzazione hardware: se il Windows su cui lo installi è una VM, l'hypervisor deve esporgliela.

- **Hyper-V** (VM spenta, PowerShell come amministratore sull'host): `Set-VMProcessor -VMName "NomeVM" -ExposeVirtualizationExtensions $true`; usa RAM statica (disattiva la memoria dinamica) e, se la VM usa una rete con NAT/switch, abilita lo spoofing MAC: `Set-VMNetworkAdapter -VMName "NomeVM" -MacAddressSpoofing On`.
- **VMware** (Workstation/ESXi): nelle impostazioni del processore della VM abilita **«Expose hardware assisted virtualization to the guest OS»**.
- **Proxmox/KVM**: tipo di CPU `host` e `kvm nested=1` sul modulo del kernel dell'host.
- **VirtualBox**: la virtualizzazione annidata è limitata e poco affidabile con Docker Desktop: meglio una VM Linux.

Verifica in Windows: Task Manager → Prestazioni → CPU → «Virtualizzazione: abilitata».

## 6. Alternativa per Windows Server senza Docker Desktop

Docker Desktop non è supportato su Windows Server. In alternativa usa **WSL2 + Docker Engine** e segui la [guida Linux](install-linux.md) **dentro una distribuzione Ubuntu di WSL**:

1. Abilita WSL2 (`wsl --install -d Ubuntu-24.04`, riavvia) e attiva systemd: in Ubuntu crea `/etc/wsl.conf` con
   ```ini
   [boot]
   systemd=true
   ```
   e riavvia la distribuzione (`wsl --shutdown`).
2. Dentro Ubuntu esegui l'installatore Linux (`sudo ./deploy/install.sh`): installa Docker Engine e l'agente systemd.
3. Fai in modo che la distribuzione parta con Windows (Attività pianificata «all'avvio del sistema» con `wsl -d Ubuntu-24.04 -u root -e sleep infinity`) e rendi le porte raggiungibili dalla rete: modalità di rete *mirrored* di WSL (`.wslconfig`: `networkingMode=mirrored`, Windows 11 22H2+) oppure `netsh interface portproxy` verso l'IP di WSL, più le regole di Windows Firewall.

È la configurazione **più fragile** (rete, avvio, aggiornamenti di WSL): se puoi, scegli una VM Linux vera.

## 7. Verifiche

```powershell
cd C:\PjPlan
docker compose ps                                  # servizi running/healthy
curl.exe -k https://localhost/api/v1/health        # {"data":{"status":"ok","version":"X.Y.Z",...}}
Get-ScheduledTask -TaskName "PjPlan Updater"       # State: Running (dopo l'accesso)
Get-Content updater\agent.json                     # last_seen si aggiorna ogni 10 secondi
Get-ChildItem backups                              # archivi di backup
docker compose logs -f app                         # log dell'app
```

## 8. Gestione quotidiana

| Cosa | Comando (PowerShell, `C:\PjPlan`) |
| --- | --- |
| Aggiornare (da amministratore) | Pagina **Aggiornamenti** dell'app → «Controlla aggiornamenti» → «Aggiorna». |
| Aggiornare da terminale | `.\deploy\update.ps1` (ultima release) o `.\deploy\update.ps1 1.2.3` |
| Backup extra | `.\deploy\backup.ps1 -Tag prima-di-xxx` |
| Elenco e ripristino backup | `.\deploy\restore.ps1` / `.\deploy\restore.ps1 -Latest` |
| Fermare / avviare lo stack | `docker compose stop` / `docker compose start` |
| Modificare la configurazione | edita `C:\PjPlan\.env` (Blocco note; salva in UTF-8 senza BOM), poi `docker compose up -d` |
| Disinstallare | `.\deploy\uninstall.ps1` (conserva i dati; `-Purge` elimina i volumi; rimuove attività e regole firewall) |

I comandi `.ps1` si lanciano anche con `powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\update.ps1` se i criteri di esecuzione lo richiedono.

**Backup e seconda copia**: leggi [deploy-overview.md § 6](deploy-overview.md): oltre a `C:\PjPlan\backups` serve **una copia fuori dalla macchina** (`BACKUP_DIR` su un altro disco o su `\\nas\...`, oppure l'attività `robocopy` dell'esempio) e una **prova di ripristino**; se Windows è una VM, uno snapshot della VM prima degli aggiornamenti importanti è una rete di sicurezza in più.

## 9. Risoluzione problemi

| Sintomo | Soluzione |
| --- | --- |
| «L'esecuzione di script è disabilitata» | Lancia con `powershell -NoProfile -ExecutionPolicy Bypass -File ...` come negli esempi. |
| Gli script non funzionano in PowerShell ISE | Usa una console PowerShell normale (anche Windows Terminal): l'ISE gestisce male i programmi nativi e le domande. |
| «servono i privilegi di amministratore» | Riapri PowerShell con «Esegui come amministratore» (oppure `-NoFirewall -NoTask` se non servono firewall e attività). |
| «il motore Docker non risponde» | Avvia Docker Desktop e attendi «Engine running»; se resta fermo: WSL2 non installato/virtualizzazione disattivata (§1, §5), poi `wsl --update` e riavvia. |
| `docker compose` non trovato o troppo vecchio | Aggiorna Docker Desktop (serve Compose ≥ 2.24). |
| «invalid project name» o errori sul nome | Il nome del progetto compose è fisso (`pjplan`); se usi `PJPLAN_PROJECT` deve essere minuscolo (lettere, numeri, `-`, `_`). |
| Errori sui bind mount / «path not shared» | Tieni `C:\PjPlan` su un disco locale; sono sconsigliate cartelle in OneDrive o su condivisioni di rete per `updater`. Percorsi con spazi funzionano ma evitali. |
| Gli utenti non raggiungono il server | Profilo di rete *Pubblico* (cambialo in *Privato*), regole firewall mancanti (`Get-NetFirewallRule -DisplayName "PjPlan*"`), antivirus/firewall di terze parti, IP cambiato (usa un IP fisso). |
| Il pulsante «Aggiorna» è disattivato / agente non raggiungibile | L'Attività «PjPlan Updater» parte solo all'accesso dell'utente e richiede Docker Desktop attivo. Controlla `Get-ScheduledTask`, `Get-Content C:\PjPlan\updater\update.log -Tail 30` e che `agent.json` si aggiorni. Per avviarla subito: `Start-ScheduledTask -TaskName "PjPlan Updater"`. |
| L'agente non trova `docker` | L'attività usa il PATH dell'utente: Docker Desktop aggiunge `C:\Program Files\Docker\Docker\resources\bin`. Con un utente diverso da quello di installazione ripeti l'installazione con `-TaskUser`. |
| Il backup non parte con `BACKUP_DIR` su rete | Usa un percorso locale per `BACKUP_DIR` e copia poi con `robocopy` (§6.2 della panoramica): i bind mount di Docker Desktop verso condivisioni SMB sono lenti e fragili. |
| `.env` con caratteri strani / prima chiave ignorata | Salvato con BOM da un editor: riapri e salva come «UTF-8» **senza BOM**. |
