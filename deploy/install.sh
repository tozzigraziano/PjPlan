#!/usr/bin/env bash
# Installatore di PjPlan per Linux (Debian/Ubuntu LTS). Idempotente: si può rilanciare senza perdere dati né segreti.
#
#   sudo ./deploy/install.sh [opzioni]
#
# Va lanciato dalla cartella estratta del bundle di deploy (pjplan-deploy-X.Y.Z.tar.gz della GitHub Release) o da
# un checkout del repository: i file vengono copiati in /opt/pjplan. Con --version X.Y.Z scarica invece quel bundle.
#
# Opzioni (tra parentesi la variabile d'ambiente equivalente; senza valore l'installatore chiede, o usa il default
# con --yes):
#   --dir <cartella>           cartella di installazione, default /opt/pjplan (PJPLAN_INSTALL_DIR)
#   --version <X.Y.Z|latest>   versione da scaricare da GitHub (PJPLAN_VERSION); default: quella del bundle in uso
#   --source <cartella>        usa i file di una cartella locale (bundle estratto o checkout) (PJPLAN_SOURCE)
#   --yes                      non interattivo: nessuna domanda, valori di default per quanto non indicato
#   --admin-email <email>      amministratore iniziale (ADMIN_EMAIL)
#   --admin-password <pwd>     password iniziale, minimo 8 caratteri (ADMIN_PASSWORD); se manca ne genera una e la
#                              stampa UNA SOLA VOLTA al termine
#   --host <nome|IP>           nome host o IP con cui gli utenti aprono l'app (PJPLAN_HOST)
#   --tls-mode <modo>          internal (default) | acme | dns | custom (TLS_MODE)
#   --acme-dns <direttiva>     solo con dns: direttiva del provider, es. "cloudflare TOKEN" (ACME_DNS_DIRECTIVE)
#   --http-port <n>            porta HTTP pubblicata, default 80 (HTTP_PORT)
#   --https-port <n>           porta HTTPS pubblicata, default 443 (HTTPS_PORT)
#   --backup-dir <cartella>    cartella dei backup, default <dir>/backups (BACKUP_DIR)
#   --backup-time <HH:MM>      orario del backup notturno, default 03:00 (BACKUP_TIME)
#   --image <nome>             nome dell'immagine (PJPLAN_IMAGE), solo per immagini proprie o locali
#   --repo <owner/nome>        repository GitHub delle release (GITHUB_REPO)
#   --update-token <token>     token GitHub in sola lettura per repository privati (UPDATE_CHECK_TOKEN)
#   --ghcr-user <utente> --ghcr-token <token>   docker login ghcr.io per un pacchetto privato (token read:packages)
#   --no-firewall              non tocca ufw
#   --no-agent                 non installa l'agente di aggiornamento (UPDATER_MODE=none)
#   --no-docker-install        non installa Docker: se manca, si ferma
#   --skip-start               prepara tutto ma non avvia lo stack
set -u -o pipefail

SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SELF_DIR="$(dirname "$SELF")"
if [ ! -f "$SELF_DIR/updater/common.sh" ]; then
    echo "Non trovo updater/common.sh accanto a install.sh: lancia lo script dalla cartella deploy/ del bundle o del repository." >&2
    exit 1
fi
# shellcheck source=deploy/updater/common.sh
. "$SELF_DIR/updater/common.sh"

say() { printf '%s\n' "$*"; }
step() { printf '\n==> %s\n' "$*"; }
warn() { printf 'ATTENZIONE: %s\n' "$*" >&2; }
die() {
    printf 'ERRORE: %s\n' "$*" >&2
    exit 1
}

# --k=valore -> --k valore
ARGS=()
for a in "$@"; do
    case "$a" in
        --*=*) ARGS+=("${a%%=*}" "${a#*=}") ;;
        *) ARGS+=("$a") ;;
    esac
done
set -- "${ARGS[@]+"${ARGS[@]}"}"

DIR="${PJPLAN_INSTALL_DIR:-/opt/pjplan}"
VERSION="${PJPLAN_VERSION:-}"
SOURCE="${PJPLAN_SOURCE:-}"
YES=0
O_ADMIN_EMAIL="${ADMIN_EMAIL:-}"
O_ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
O_HOST="${PJPLAN_HOST:-}"
O_TLS_MODE="${TLS_MODE:-}"
O_ACME_DNS="${ACME_DNS_DIRECTIVE:-}"
O_HTTP_PORT="${HTTP_PORT:-}"
O_HTTPS_PORT="${HTTPS_PORT:-}"
O_BACKUP_DIR="${BACKUP_DIR:-}"
O_BACKUP_TIME="${BACKUP_TIME:-}"
O_IMAGE="${PJPLAN_IMAGE:-}"
O_TAG="${PJPLAN_TAG:-}"
O_REPO="${GITHUB_REPO:-}"
O_UPDATE_TOKEN="${UPDATE_CHECK_TOKEN:-}"
GHCR_USER="${GHCR_USER:-}"
GHCR_TOKEN="${GHCR_TOKEN:-}"
NO_FIREWALL=0
NO_AGENT=0
NO_DOCKER_INSTALL=0
SKIP_START=0

while [ $# -gt 0 ]; do
    case "$1" in
        --dir | --version | --source | --admin-email | --admin-password | --host | --tls-mode | --acme-dns | --http-port | --https-port | --backup-dir | --backup-time | --image | --repo | --update-token | --ghcr-user | --ghcr-token)
            [ $# -ge 2 ] || die "l'opzione $1 richiede un valore."
            case "$1" in
                --dir) DIR="$2" ;;
                --version) VERSION="${2#v}" ;;
                --source) SOURCE="$2" ;;
                --admin-email) O_ADMIN_EMAIL="$2" ;;
                --admin-password) O_ADMIN_PASSWORD="$2" ;;
                --host) O_HOST="$2" ;;
                --tls-mode) O_TLS_MODE="$2" ;;
                --acme-dns) O_ACME_DNS="$2" ;;
                --http-port) O_HTTP_PORT="$2" ;;
                --https-port) O_HTTPS_PORT="$2" ;;
                --backup-dir) O_BACKUP_DIR="$2" ;;
                --backup-time) O_BACKUP_TIME="$2" ;;
                --image) O_IMAGE="$2" ;;
                --repo) O_REPO="$2" ;;
                --update-token) O_UPDATE_TOKEN="$2" ;;
                --ghcr-user) GHCR_USER="$2" ;;
                --ghcr-token) GHCR_TOKEN="$2" ;;
            esac
            shift 2
            ;;
        --yes | -y | --non-interactive)
            YES=1
            shift
            ;;
        --no-firewall)
            NO_FIREWALL=1
            shift
            ;;
        --no-agent)
            NO_AGENT=1
            shift
            ;;
        --no-docker-install)
            NO_DOCKER_INSTALL=1
            shift
            ;;
        --skip-start)
            SKIP_START=1
            shift
            ;;
        -h | --help)
            sed -n '2,/^set -u/p' "$SELF" | sed '$d'
            exit 0
            ;;
        *) die "opzione sconosciuta: $1 (vedi --help)" ;;
    esac
done

[ "$(id -u)" -eq 0 ] || die "serve root: rilancia con sudo."
INTERACTIVE=0
if [ -t 0 ] && [ "$YES" -ne 1 ]; then INTERACTIVE=1; fi

# ask VARIABILE "Domanda" "default": se la variabile è vuota chiede (o usa il default)
ask() {
    local var="$1" prompt="$2" default="$3" answer=""
    if [ -n "${!var}" ]; then return 0; fi
    if [ "$INTERACTIVE" -eq 1 ]; then
        read -r -p "$prompt [$default]: " answer
    fi
    printf -v "$var" '%s' "${answer:-$default}"
}

valid_port() { [[ "$1" =~ ^[0-9]+$ ]] && [ "$1" -ge 1 ] && [ "$1" -le 65535 ]; }

# --- 1. Sistema operativo e Docker ---------------------------------------------------------------------------
step "Verifica del sistema"
OS_ID=""
OS_CODENAME=""
OS_NAME=""
if [ -f /etc/os-release ]; then
    # In una subshell: /etc/os-release definisce VERSION, che non deve sovrascrivere le variabili dello script
    OS_ID="$(. /etc/os-release && printf '%s' "${ID:-}")"
    OS_CODENAME="$(. /etc/os-release && printf '%s' "${UBUNTU_CODENAME:-${VERSION_CODENAME:-}}")"
    OS_NAME="$(. /etc/os-release && printf '%s' "${PRETTY_NAME:-}")"
fi
say "Sistema: ${OS_NAME:-sconosciuto}"

compose_ok() {
    local v
    v="$(docker compose version --short 2>/dev/null | sed 's/^v//')" || return 1
    v="$(semver_core "$v")"
    [ -n "$v" ] || return 1
    [ "$v" = "2.24.0" ] || semver_gt "$v" "2.24.0"
}

install_docker() {
    case "$OS_ID" in
        debian | ubuntu) ;;
        *) die "installazione automatica di Docker supportata solo su Debian/Ubuntu (rilevato: ${OS_ID:-?}). Installa Docker Engine + plugin Compose (>= 2.24) con la guida ufficiale https://docs.docker.com/engine/install/ e rilancia." ;;
    esac
    if dpkg -s docker.io >/dev/null 2>&1; then
        die "è installato il pacchetto docker.io della distribuzione: rimuovilo (apt-get remove docker.io docker-compose; i dati in /var/lib/docker restano) o aggiorna Docker a mano, poi rilancia."
    fi
    step "Installazione di Docker Engine dal repository ufficiale"
    export DEBIAN_FRONTEND=noninteractive
    apt-get update || die "apt-get update non riuscito."
    apt-get install -y ca-certificates curl gnupg || die "installazione dei prerequisiti non riuscita."
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL "https://download.docker.com/linux/$OS_ID/gpg" -o /etc/apt/keyrings/docker.asc || die "download della chiave del repository Docker non riuscito."
    chmod a+r /etc/apt/keyrings/docker.asc
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$OS_ID $OS_CODENAME stable" \
        >/etc/apt/sources.list.d/docker.list
    apt-get update || die "apt-get update non riuscito."
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin \
        || die "installazione di Docker non riuscita."
}

if ! command -v docker >/dev/null 2>&1 || ! compose_ok; then
    if [ "$NO_DOCKER_INSTALL" -eq 1 ]; then
        die "Docker Engine con il plugin Compose >= 2.24 non è disponibile e --no-docker-install è attivo."
    fi
    install_docker
fi
compose_ok || die "il plugin Docker Compose è mancante o più vecchio della 2.24 (versione: $(docker compose version --short 2>/dev/null || echo assente))."
if [ -d /run/systemd/system ]; then
    systemctl enable --now docker >/dev/null 2>&1 || warn "impossibile abilitare docker all'avvio (systemctl enable docker)."
fi
docker info >/dev/null 2>&1 || die "il demone Docker non risponde (systemctl status docker)."
say "Docker $(docker version --format '{{.Server.Version}}' 2>/dev/null), Compose $(docker compose version --short 2>/dev/null)"

# --- 2. File di deploy ----------------------------------------------------------------------------------------
step "File di deploy in $DIR"
mkdir -p "$DIR" || die "impossibile creare $DIR."
DIR="$(cd "$DIR" && pwd)"
PJPLAN_DIR="$DIR"
ENV_FILE="$DIR/.env"
COMPOSE_FILE="$DIR/docker-compose.yml"
export PJPLAN_DIR ENV_FILE COMPOSE_FILE

ITEMS=(docker-compose.yml docker-compose.build.yml .env.example CHANGELOG.md VERSION deploy)
copy_from() {
    local src="$1" item
    [ -f "$src/docker-compose.yml" ] && [ -d "$src/deploy" ] || die "$src non contiene docker-compose.yml e deploy/."
    if [ "$(cd "$src" && pwd)" = "$DIR" ]; then
        say "I file sono già nella cartella di installazione."
        return 0
    fi
    for item in "${ITEMS[@]}"; do
        [ -e "$src/$item" ] || continue
        if [ -d "$src/$item" ]; then
            mkdir -p "$DIR/$item"
            cp -a --remove-destination "$src/$item/." "$DIR/$item/" || die "copia di $item non riuscita."
        else
            cp -a --remove-destination "$src/$item" "$DIR/$item" || die "copia di $item non riuscita."
        fi
    done
    if [ ! -f "$src/VERSION" ] && [ -f "$src/package.json" ]; then
        grep -m1 '"version"' "$src/package.json" | sed 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/' >"$DIR/VERSION"
    fi
}

NEED_FILES=1
if [ -z "$SOURCE" ] && [ -z "$VERSION" ]; then
    if [ -f "$DIR/docker-compose.yml" ] && [ -f "$DIR/.env" ]; then
        say "Installazione esistente: i file di deploy restano quelli attuali (usa --version o --source per aggiornarli)."
        NEED_FILES=0
    elif [ -f "$SELF_DIR/../docker-compose.yml" ]; then
        SOURCE="$(cd "$SELF_DIR/.." && pwd)"
    else
        VERSION="latest"
    fi
fi
if [ "$NEED_FILES" -eq 1 ]; then
    if [ -n "$SOURCE" ]; then
        say "Sorgente locale: $SOURCE"
        copy_from "$SOURCE"
    else
        command -v curl >/dev/null 2>&1 || {
            apt-get update >/dev/null 2>&1
            apt-get install -y curl >/dev/null 2>&1 || die "curl non disponibile."
        }
        REPO="${O_REPO:-$(env_get "$ENV_FILE" GITHUB_REPO)}"
        REPO="${REPO:-tozzigraziano/PjPlan}"
        if [ "$VERSION" = "latest" ]; then
            say "Cerco l'ultima release di $REPO..."
            VERSION="$(pj_latest_release "$REPO" "$O_UPDATE_TOKEN")" || die "impossibile leggere l'ultima release di $REPO (nessuna release pubblicata, rete o repository privato senza --update-token)."
        fi
        is_semver "$VERSION" || die "versione non valida: $VERSION (usa X.Y.Z)."
        WORK="$(mktemp -d)"
        trap 'rm -rf "$WORK"' EXIT
        say "Scarico il bundle di deploy $VERSION da $REPO..."
        pj_download_bundle "$REPO" "$VERSION" "$WORK/bundle.tar.gz" "$O_UPDATE_TOKEN" || die "download del bundle pjplan-deploy-$VERSION.tar.gz non riuscito."
        mkdir -p "$WORK/x"
        pj_extract_bundle "$WORK/bundle.tar.gz" "$WORK/x" || die "bundle non valido."
        copy_from "$WORK/x"
    fi
    find "$DIR/deploy" -name '*.sh' -exec sed -i 's/\r$//' {} + -exec chmod 755 {} +
fi
[ -f "$DIR/.env.example" ] || die ".env.example mancante in $DIR."

# --- 3. Configurazione (.env) ---------------------------------------------------------------------------------
step "Configurazione (.env)"
NEW_ENV=0
GENERATED_PASSWORD=""
FINAL_ENV="$ENV_FILE"
if [ ! -f "$FINAL_ENV" ]; then
    NEW_ENV=1
    # Il nuovo .env si prepara in .env.new e si rinomina solo a configurazione completa: un errore a metà non lascia un .env incompleto
    ENV_FILE="$FINAL_ENV.new"
    rm -f "$ENV_FILE"
    say "Creo .env con segreti casuali."
    DEFAULT_HOST="$(hostname -I 2>/dev/null | awk '{print $1}')"
    DEFAULT_HOST="${DEFAULT_HOST:-$(hostname)}"
    ask O_HOST "Nome host o IP con cui gli utenti apriranno PjPlan" "$DEFAULT_HOST"
    ask O_TLS_MODE "Modalità HTTPS (internal = CA interna, acme, dns, custom)" "internal"
    ask O_HTTP_PORT "Porta HTTP" "80"
    ask O_HTTPS_PORT "Porta HTTPS" "443"
    ask O_ADMIN_EMAIL "Email dell'amministratore" "admin@example.com"
    if [ -z "$O_ADMIN_PASSWORD" ] && [ "$INTERACTIVE" -eq 1 ]; then
        read -r -s -p "Password dell'amministratore (invio = generata automaticamente): " O_ADMIN_PASSWORD
        echo
    fi
    ask O_BACKUP_TIME "Orario del backup notturno (HH:MM)" "03:00"
    ask O_BACKUP_DIR "Cartella dei backup (meglio se su un altro disco o una condivisione di rete)" "$DIR/backups"
    if [ -z "$O_ADMIN_PASSWORD" ]; then
        O_ADMIN_PASSWORD="$(random_password 20)"
        GENERATED_PASSWORD="$O_ADMIN_PASSWORD"
    fi
    cp "$DIR/.env.example" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    # Segreti: solo ora, perché il file è nuovo (mai rigenerati se .env esiste)
    for key in POSTGRES_PASSWORD JWT_ACCESS_SECRET JWT_REFRESH_SECRET; do
        if [ -z "$(env_get "$ENV_FILE" "$key")" ]; then
            if [ "$key" = POSTGRES_PASSWORD ]; then env_set "$ENV_FILE" "$key" "$(random_hex 24)"; else env_set "$ENV_FILE" "$key" "$(random_hex 48)"; fi
        fi
    done
    TAG_DEFAULT="latest"
    if [ -f "$DIR/VERSION" ]; then
        v="$(tr -d ' \r\n' <"$DIR/VERSION")"
        is_semver "$v" && TAG_DEFAULT="$v"
    fi
    O_TAG="${O_TAG:-$TAG_DEFAULT}"
else
    say "Esiste già: non viene riscritto né i segreti rigenerati. Aggiungo solo le chiavi nuove."
    chmod 600 "$ENV_FILE"
    ADDED="$(env_merge "$DIR/.env.example" "$ENV_FILE" | tr '\n' ' ')"
    if [ -n "$ADDED" ]; then say "Chiavi aggiunte: $ADDED"; fi
fi

# Imposta una chiave solo se è stato indicato un valore (sul file esistente non tocca ciò che non è richiesto)
set_if() { [ -z "$2" ] || env_set "$ENV_FILE" "$1" "$2"; }
if [ -n "$O_TLS_MODE" ]; then
    case "$O_TLS_MODE" in internal | acme | dns | custom) ;; *) die "--tls-mode deve essere internal, acme, dns o custom." ;; esac
fi
for p in "$O_HTTP_PORT" "$O_HTTPS_PORT"; do
    [ -z "$p" ] || valid_port "$p" || die "porta non valida: $p"
done
if [ -n "$O_BACKUP_TIME" ]; then
    [[ "$O_BACKUP_TIME" =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]] || die "orario di backup non valido (HH:MM): $O_BACKUP_TIME"
fi
if [ -n "$O_ADMIN_PASSWORD" ] && [ "$NEW_ENV" -eq 1 ] && [ "${#O_ADMIN_PASSWORD}" -lt 8 ]; then
    die "la password dell'amministratore deve avere almeno 8 caratteri."
fi
if [ -n "$O_HOST" ] && ! [[ "$O_HOST" =~ ^[A-Za-z0-9._:-]+$ ]]; then die "nome host non valido: $O_HOST"; fi
if [ -n "$O_ADMIN_EMAIL" ] && ! [[ "$O_ADMIN_EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+$ ]]; then die "email non valida: $O_ADMIN_EMAIL"; fi

set_if PJPLAN_TAG "$O_TAG"
set_if PJPLAN_IMAGE "$O_IMAGE"
set_if PJPLAN_HOST "$O_HOST"
set_if TLS_MODE "$O_TLS_MODE"
set_if ACME_DNS_DIRECTIVE "$O_ACME_DNS"
set_if HTTP_PORT "$O_HTTP_PORT"
set_if HTTPS_PORT "$O_HTTPS_PORT"
set_if ADMIN_EMAIL "$O_ADMIN_EMAIL"
if [ "$NEW_ENV" -eq 1 ]; then set_if ADMIN_PASSWORD "$O_ADMIN_PASSWORD"; fi
set_if BACKUP_TIME "$O_BACKUP_TIME"
set_if BACKUP_DIR "$O_BACKUP_DIR"
set_if GITHUB_REPO "$O_REPO"
set_if UPDATE_CHECK_TOKEN "$O_UPDATE_TOKEN"
if [ "$NEW_ENV" -eq 1 ] && command -v timedatectl >/dev/null 2>&1; then
    tz="$(timedatectl show -p Timezone --value 2>/dev/null || true)"
    [[ "$tz" =~ ^[A-Za-z0-9_+/-]+$ ]] && env_set "$ENV_FILE" TZ "$tz"
fi
if [ "$NO_AGENT" -eq 1 ]; then
    env_set "$ENV_FILE" UPDATER_MODE none
elif [ "$NEW_ENV" -eq 1 ]; then
    env_set "$ENV_FILE" UPDATER_MODE agent
fi

# CORS_ORIGIN deve coincidere con l'URL che gli utenti digitano: lo ricalcola solo se host/porta sono stati indicati
# ora o il file è nuovo
if [ "$NEW_ENV" -eq 1 ] || [ -n "$O_HOST" ] || [ -n "$O_HTTPS_PORT" ]; then
    H="$(env_get "$ENV_FILE" PJPLAN_HOST)"
    P="$(env_get "$ENV_FILE" HTTPS_PORT)"
    P="${P:-443}"
    if [ "$P" = "443" ]; then env_set "$ENV_FILE" CORS_ORIGIN "https://$H"; else env_set "$ENV_FILE" CORS_ORIGIN "https://$H:$P"; fi
fi
chmod 600 "$ENV_FILE"
if [ "$NEW_ENV" -eq 1 ]; then
    mv -f "$ENV_FILE" "$FINAL_ENV"
    ENV_FILE="$FINAL_ENV"
    export ENV_FILE
fi

HOST="$(env_get "$ENV_FILE" PJPLAN_HOST)"
HTTP_PORT_V="$(env_get "$ENV_FILE" HTTP_PORT)"
HTTP_PORT_V="${HTTP_PORT_V:-80}"
HTTPS_PORT_V="$(env_get "$ENV_FILE" HTTPS_PORT)"
HTTPS_PORT_V="${HTTPS_PORT_V:-443}"
TLS_V="$(env_get "$ENV_FILE" TLS_MODE)"
TLS_V="${TLS_V:-internal}"
if [ "$TLS_V" = "acme" ] && [ "$HTTP_PORT_V" != "80" ]; then
    warn "TLS_MODE=acme (HTTP-01) richiede HTTP_PORT=80 raggiungibile da Internet: con altre porte il certificato non verrà emesso."
fi
if [ "$TLS_V" = "dns" ] && [ -z "$(env_get "$ENV_FILE" ACME_DNS_DIRECTIVE)" ]; then
    warn "TLS_MODE=dns richiede ACME_DNS_DIRECTIVE e un'immagine di Caddy con il plugin DNS (CADDY_IMAGE): vedi docs/deploy-overview.md."
fi
say "Host: $HOST, HTTPS: $TLS_V, porte: $HTTP_PORT_V/$HTTPS_PORT_V, CORS_ORIGIN: $(env_get "$ENV_FILE" CORS_ORIGIN)"

# --- 4. Cartelle condivise ------------------------------------------------------------------------------------
step "Cartelle di lavoro"
UPDATER_HOST_DIR="$(pj_dir_setting PJPLAN_UPDATER_DIR ./updater)"
BACKUP_HOST_DIR="$(pj_dir_setting BACKUP_DIR ./backups)"
for d in "$UPDATER_HOST_DIR" "$BACKUP_HOST_DIR"; do
    mkdir -p "$d" || die "impossibile creare $d."
    chown 10001:10001 "$d" 2>/dev/null || warn "impossibile assegnare $d all'uid 10001 (condivisione di rete?): lo farà il servizio init-perms se possibile."
done
say "Aggiornamenti: $UPDATER_HOST_DIR"
say "Backup:        $BACKUP_HOST_DIR"

# --- 5. Registry privato, firewall ----------------------------------------------------------------------------
if [ -n "$GHCR_USER" ] && [ -n "$GHCR_TOKEN" ]; then
    step "Accesso a ghcr.io"
    printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin || die "docker login ghcr.io non riuscito."
fi

UFW_STATUS=""
if [ "$NO_FIREWALL" -eq 0 ] && command -v ufw >/dev/null 2>&1; then UFW_STATUS="$(ufw status 2>/dev/null)"; fi
if [[ "$UFW_STATUS" == "Status: active"* ]]; then
    step "Firewall (ufw)"
    if ufw allow "$HTTP_PORT_V/tcp" comment 'PjPlan HTTP' >/dev/null && ufw allow "$HTTPS_PORT_V/tcp" comment 'PjPlan HTTPS' >/dev/null; then
        say "Aperte le porte $HTTP_PORT_V/tcp e $HTTPS_PORT_V/tcp."
    else
        warn "regole ufw non applicate."
    fi
else
    say "Firewall: nessuna modifica (ufw non attivo o --no-firewall)."
fi

# --- 6. Agente di aggiornamento (systemd) -----------------------------------------------------------------------
UPDATER_MODE_V="$(env_get "$ENV_FILE" UPDATER_MODE)"
if [ "$NO_AGENT" -eq 0 ] && [ "$UPDATER_MODE_V" = "agent" ]; then
    step "Agente di aggiornamento"
    if [ -d /run/systemd/system ]; then
        {
            echo '[Unit]'
            echo 'Description=PjPlan update agent'
            echo 'After=docker.service network-online.target'
            echo 'Requires=docker.service'
            echo 'Wants=network-online.target'
            echo
            echo '[Service]'
            echo 'Type=simple'
            echo "Environment=PJPLAN_DIR=$DIR"
            [ -z "${PJPLAN_PROJECT:-}" ] || echo "Environment=PJPLAN_PROJECT=$PJPLAN_PROJECT"
            echo "ExecStart=$DIR/deploy/updater/updater.sh"
            echo 'Restart=always'
            echo 'RestartSec=5'
            echo
            echo '[Install]'
            echo 'WantedBy=multi-user.target'
        } >/etc/systemd/system/pjplan-updater.service
        systemctl daemon-reload
        systemctl enable pjplan-updater.service >/dev/null 2>&1 || warn "impossibile abilitare pjplan-updater all'avvio."
        systemctl restart pjplan-updater.service || warn "impossibile avviare pjplan-updater (journalctl -u pjplan-updater)."
        say "Servizio pjplan-updater installato e avviato."
    else
        warn "systemd non è attivo su questo sistema: l'agente non è installato. Avvialo a mano: PJPLAN_DIR=$DIR $DIR/deploy/updater/updater.sh"
    fi
fi

# --- 7. Avvio e verifica ---------------------------------------------------------------------------------------
if [ "$SKIP_START" -eq 1 ]; then
    say "Avvio saltato (--skip-start). Quando vuoi: cd $DIR && docker compose up -d"
    exit 0
fi
step "Avvio dello stack (la prima volta scarica le immagini)"
pj_compose up -d || die "docker compose up non riuscito: controlla il messaggio sopra (immagine non trovata? per un pacchetto privato usa --ghcr-user/--ghcr-token)."
step "Attendo che l'app sia pronta (fino a 5 minuti)"
if ! pj_wait_healthy 300 ""; then
    warn "l'app non è diventata healthy. Log: cd $DIR && docker compose logs --tail 100 app"
    exit 1
fi
say "App pronta: versione $(pj_app_version)."

URL="https://$HOST"
[ "$HTTPS_PORT_V" = "443" ] || URL="$URL:$HTTPS_PORT_V"
if command -v curl >/dev/null 2>&1; then
    if [[ "$HOST" =~ ^[0-9.]+$ ]] || [[ "$HOST" == *:* ]]; then
        CHECK=(curl -ksS --max-time 15 "https://$HOST:$HTTPS_PORT_V/api/v1/health")
    else
        CHECK=(curl -ksS --max-time 15 --resolve "$HOST:$HTTPS_PORT_V:127.0.0.1" "https://$HOST:$HTTPS_PORT_V/api/v1/health")
    fi
    HEALTH_BODY="$("${CHECK[@]}" 2>/dev/null || true)"
    if [[ "$HEALTH_BODY" == *'"status"'* ]]; then
        say "Verifica HTTPS riuscita: $URL/api/v1/health"
    else
        warn "il proxy HTTPS non risponde ancora su $URL (con TLS_MODE=internal il primo certificato richiede qualche secondo): controlla docker compose logs caddy."
    fi
fi

echo
echo "=============================================================="
echo " PjPlan è installato"
echo "=============================================================="
echo " Indirizzo:        $URL"
echo " Amministratore:   $(env_get "$ENV_FILE" ADMIN_EMAIL)"
if [ -n "$GENERATED_PASSWORD" ]; then
    echo " Password:         $GENERATED_PASSWORD"
    echo "   (generata ora e mostrata UNA SOLA VOLTA: annotala e cambiala dall'app dopo il primo accesso)"
elif [ "$NEW_ENV" -eq 1 ]; then
    echo " Password:         quella indicata (cambiala dall'app dopo il primo accesso)"
else
    echo " Password:         invariata (installazione esistente)"
fi
if [ "$TLS_V" = "internal" ]; then
    echo
    echo " HTTPS con CA interna: per evitare gli avvisi del browser installa il certificato radice su ogni PC."
    echo "   Scaricalo da http://$HOST:$HTTP_PORT_V/pjplan-root-ca.crt  (istruzioni: docs/deploy-overview.md)"
fi
echo
echo " Cartella di installazione: $DIR"
echo " Configurazione:            $ENV_FILE (segreti: non condividerla né committarla)"
echo " Backup (notturni):         $BACKUP_HOST_DIR"
echo " Richieste di aggiornamento: $UPDATER_HOST_DIR (log: update.log)"
echo " Log dell'app:              cd $DIR && docker compose logs -f app"
echo " Aggiornare:                dall'app (amministratore) oppure sudo $DIR/deploy/update.sh"
echo " Ricorda: copia i backup anche fuori da questa macchina (regola 3-2-1, docs/deploy-overview.md)."
echo "=============================================================="
