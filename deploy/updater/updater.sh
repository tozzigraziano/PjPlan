#!/usr/bin/env bash
# Agente di aggiornamento di PjPlan per Linux (systemd: pjplan-updater.service).
#
# Modalità:
#   updater.sh                       demone: heartbeat ogni 10 s in <updater>/agent.json e, ogni 5 s, controlla
#                                    <updater>/request.json (scritta dall'app) ed esegue l'aggiornamento richiesto
#   updater.sh --once                un solo ciclo: scrive l'heartbeat ed elabora l'eventuale richiesta, poi esce
#   updater.sh --apply X.Y.Z [--force] [--no-backup]
#                                    esegue l'aggiornamento senza passare dal file di richiesta (usato da update.sh)
#
# Procedura: validazione -> backup -> download del bundle di deploy -> cambio di PJPLAN_TAG -> pull -> up -d ->
# health check -> ok. Se un passo dopo il backup fallisce: rollback del tag e dei file di deploy precedenti
# (il ripristino del backup NON è automatico: lo schema cambia solo in modo additivo).
#
# Sicurezza: il contenuto di request.json non è mai eseguito né usato per comporre comandi: si accetta solo un id
# uuid e una target_version X.Y.Z (maggiore della versione in uso); l'unica chiave di .env modificata è PJPLAN_TAG.
#
# Variabili (d'ambiente o in .env): PJPLAN_DIR (cartella di installazione, default: due livelli sopra questo
# script), PJPLAN_PROJECT (nome del progetto compose), PJPLAN_UPDATER_DIR, GITHUB_REPO, UPDATE_CHECK_TOKEN,
# PJPLAN_BUNDLE_DIR (cartella locale con pjplan-deploy-X.Y.Z.tar.gz: usata al posto del download),
# PJPLAN_HEALTH_TIMEOUT (secondi, default 180).
set -u

AGENT_VERSION=1
SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SELF_DIR="$(dirname "$SELF")"
# shellcheck source=deploy/updater/common.sh
. "$SELF_DIR/common.sh"

UUID_RE='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
LOG_FILE=""
REQ_ID=""
FROM_VERSION=""
TO_VERSION=""
STARTED_AT=""
FINISHED_AT=""
ROLLED_BACK=false

now_iso() { date -u +%Y-%m-%dT%H:%M:%SZ; }

log() {
    local line
    line="$(now_iso) [updater] $*"
    printf '%s\n' "$line"
    if [ -n "$LOG_FILE" ]; then printf '%s\n' "$line" >>"$LOG_FILE" 2>/dev/null || true; fi
}

# Inoltra al log (con prefisso) l'output di un comando; restituisce il codice di uscita del comando
run_logged() {
    local rc
    "$@" 2>&1 | while IFS= read -r l; do log "  $l"; done
    rc=${PIPESTATUS[0]}
    return "$rc"
}

json_str() {
    local s="$1"
    s="${s//\\/\\\\}"
    s="${s//\"/\\\"}"
    s="$(printf '%s' "$s" | tr '\n\r\t' '   ' | tr -d '\000-\037')"
    printf '"%s"' "$s"
}

# Scrive $2 in $1 in modo atomico (file temporaneo nella stessa cartella + rename), leggibile da tutti
write_atomic() {
    local dest="$1" tmp
    tmp="$dest.tmp.$$"
    cat >"$tmp" && chmod 644 "$tmp" && mv -f "$tmp" "$dest"
}

write_heartbeat() {
    printf '{"last_seen":"%s","agent_version":"%s","platform":"linux"}\n' "$(now_iso)" "$AGENT_VERSION" \
        | write_atomic "$UPDATER_DIR/agent.json" 2>/dev/null || true
}

set_status() {
    local state="$1" step="$2" message="$3" finished="null"
    if [ "$state" != "running" ]; then finished="\"${FINISHED_AT}\""; fi
    printf '{"id":%s,"state":"%s","step":"%s","message":%s,"from_version":%s,"to_version":%s,"started_at":"%s","finished_at":%s,"rolled_back":%s}\n' \
        "$(json_str "$REQ_ID")" "$state" "$step" "$(json_str "$message")" "$(json_str "$FROM_VERSION")" \
        "$(json_str "$TO_VERSION")" "${STARTED_AT:-$(now_iso)}" "$finished" "$ROLLED_BACK" \
        | write_atomic "$UPDATER_DIR/status.json" || log "WARNING: cannot write status.json"
    log "status: $state/$step - $message"
}

# history.jsonl è scritto anche dall'app (utente 10001): appartiene al proprietario della cartella condivisa
ensure_history_file() {
    local f="$UPDATER_DIR/history.jsonl" owner
    [ -e "$f" ] || : >"$f"
    if owner="$(stat -c '%u:%g' "$UPDATER_DIR" 2>/dev/null)"; then chown "$owner" "$f" 2>/dev/null; fi
    chmod 664 "$f" 2>/dev/null
    return 0
}

# Stato finale (ok|failed) + riga in history.jsonl
finish() {
    local state="$1" step="$2" message="$3"
    FINISHED_AT="$(now_iso)"
    set_status "$state" "$step" "$message"
    ensure_history_file
    printf '{"event":"finished","id":%s,"state":"%s","rolled_back":%s,"at":"%s","message":%s}\n' \
        "$(json_str "$REQ_ID")" "$state" "$ROLLED_BACK" "$FINISHED_AT" "$(json_str "$message")" \
        >>"$UPDATER_DIR/history.jsonl" 2>/dev/null || log "WARNING: cannot write history.jsonl"
}

rotate_log() {
    local size
    size="$(wc -c <"$LOG_FILE" 2>/dev/null || echo 0)"
    if [ "${size:-0}" -gt 2097152 ]; then
        mv -f "$LOG_FILE" "$LOG_FILE.1" 2>/dev/null || true
    fi
}

load_config() {
    pj_init_paths "$SELF_DIR/../.." || exit 1
    UPDATER_DIR="$(pj_dir_setting PJPLAN_UPDATER_DIR ./updater)"
    STATE_DIR="$PJPLAN_DIR/.update-state"
    LOG_FILE="$UPDATER_DIR/update.log"
    HEALTH_TIMEOUT="$(pj_cfg PJPLAN_HEALTH_TIMEOUT 180)"
    case "$HEALTH_TIMEOUT" in '' | *[!0-9]*) HEALTH_TIMEOUT=180 ;; esac
    command -v docker >/dev/null 2>&1 || {
        echo "docker not found in PATH" >&2
        exit 1
    }
    mkdir -p "$UPDATER_DIR" 2>/dev/null
    mkdir -p "$STATE_DIR" && chmod 700 "$STATE_DIR"
    [ -w "$UPDATER_DIR" ] || {
        echo "cannot write to $UPDATER_DIR" >&2
        exit 1
    }
}

acquire_lock() {
    exec 9>"$STATE_DIR/update.lock" || return 1
    flock -n 9
}

release_lock() { exec 9>&-; }

# Hash della sezione "configs:" del compose (le modifiche richiedono di ricreare caddy)
configs_hash() { sed -n '/^configs:/,$p' "$1" 2>/dev/null | sha256sum | cut -d ' ' -f 1; }

current_version() {
    local v
    v="$(pj_app_version 2>/dev/null || true)"
    if [ -z "$v" ] && [ -f "$PJPLAN_DIR/VERSION" ]; then v="$(tr -d ' \r\n' <"$PJPLAN_DIR/VERSION")"; fi
    if [ -z "$v" ]; then
        v="$(env_get "$ENV_FILE" PJPLAN_TAG)"
        is_semver "$v" || v=""
    fi
    printf '%s' "$v"
}

# Scarica (o copia dalla cartella locale PJPLAN_BUNDLE_DIR) il bundle della versione di destinazione in
# $STATE_DIR/download. Codice 0 = disponibile, 1 = non disponibile.
fetch_bundle() {
    local dir="$STATE_DIR/download" file repo token
    rm -rf "$dir" && mkdir -p "$dir"
    file="$dir/pjplan-deploy-$TO_VERSION.tar.gz"
    if [ -n "${PJPLAN_BUNDLE_DIR:-}" ]; then
        [ -f "$PJPLAN_BUNDLE_DIR/pjplan-deploy-$TO_VERSION.tar.gz" ] || return 1
        cp "$PJPLAN_BUNDLE_DIR/pjplan-deploy-$TO_VERSION.tar.gz" "$file"
        return 0
    fi
    repo="$(pj_cfg GITHUB_REPO tozzigraziano/PjPlan)"
    [[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || {
        log "WARNING: invalid GITHUB_REPO, skipping the bundle download"
        return 1
    }
    command -v curl >/dev/null 2>&1 || {
        log "WARNING: curl not found, skipping the bundle download"
        return 1
    }
    token="$(pj_cfg UPDATE_CHECK_TOKEN "")"
    pj_download_bundle "$repo" "$TO_VERSION" "$file" "$token" 2>/dev/null
}

snapshot_state() {
    local prev="$STATE_DIR/prev" f
    rm -rf "$prev" && mkdir -p "$prev" && chmod 700 "$prev"
    for f in docker-compose.yml docker-compose.build.yml .env .env.example CHANGELOG.md VERSION; do
        if [ -f "$PJPLAN_DIR/$f" ]; then cp -p "$PJPLAN_DIR/$f" "$prev/$f"; fi
    done
    cp -a "$PJPLAN_DIR/deploy" "$prev/deploy"
    printf 'id=%s\nfrom=%s\nto=%s\nstarted=%s\n' "$REQ_ID" "$FROM_VERSION" "$TO_VERSION" "$STARTED_AT" >"$STATE_DIR/state"
}

# Applica il bundle già estratto in $STATE_DIR/download/x sopra la cartella di installazione.
# --remove-destination: ogni file è sostituito da un nuovo inode (lo script in esecuzione non viene corrotto).
apply_bundle() {
    cp -a --remove-destination "$STATE_DIR/download/x/." "$PJPLAN_DIR/"
    find "$PJPLAN_DIR/deploy" -name '*.sh' -exec sed -i 's/\r$//' {} + -exec chmod 755 {} +
}

# Ripristina file di deploy, .env e tag precedenti e riavvia lo stack; codice 0 = stack ripristinato e sano
restore_previous() {
    local prev="$STATE_DIR/prev" f cfg_failed cfg_prev expected
    [ -d "$prev" ] || {
        log "ERROR: no snapshot of the previous state"
        return 1
    }
    cfg_failed="$(configs_hash "$COMPOSE_FILE")"
    for f in docker-compose.yml docker-compose.build.yml .env.example CHANGELOG.md VERSION; do
        if [ -f "$prev/$f" ]; then cp -p --remove-destination "$prev/$f" "$PJPLAN_DIR/$f"; else rm -f "$PJPLAN_DIR/$f"; fi
    done
    if [ -f "$prev/.env" ]; then
        cp -p --remove-destination "$prev/.env" "$PJPLAN_DIR/.env"
        chmod 600 "$PJPLAN_DIR/.env"
    fi
    if [ -d "$prev/deploy" ]; then
        rm -rf "$PJPLAN_DIR/deploy.rollback"
        mv "$PJPLAN_DIR/deploy" "$PJPLAN_DIR/deploy.rollback" && cp -a "$prev/deploy" "$PJPLAN_DIR/deploy" \
            && rm -rf "$PJPLAN_DIR/deploy.rollback"
    fi
    log "Restored previous files and PJPLAN_TAG=$(env_get "$ENV_FILE" PJPLAN_TAG)"
    run_logged pj_compose up -d --remove-orphans || {
        log "ERROR: docker compose up failed during the rollback"
        return 1
    }
    cfg_prev="$(configs_hash "$COMPOSE_FILE")"
    if [ "$cfg_failed" != "$cfg_prev" ]; then
        run_logged pj_compose up -d --force-recreate --no-deps caddy || log "WARNING: caddy could not be recreated"
    fi
    expected=""
    if is_semver "$FROM_VERSION"; then expected="$FROM_VERSION"; fi
    pj_wait_healthy "$HEALTH_TIMEOUT" "$expected" 2>&1 | while IFS= read -r l; do log "  $l"; done
    [ "${PIPESTATUS[0]}" -eq 0 ]
}

rollback_update() {
    local step="$1" reason="$2"
    set_status running rollback "Update failed at step $step ($reason): restoring the previous version"
    if restore_previous; then
        ROLLED_BACK=true
        rm -f "$STATE_DIR/state"
        finish failed rollback "Update failed at step $step ($reason). Rolled back to ${FROM_VERSION:-the previous version}."
    else
        ROLLED_BACK=false
        rm -f "$STATE_DIR/state"
        finish failed rollback "Update failed at step $step ($reason) and the automatic rollback failed: manual intervention needed, see update.log."
    fi
}

# $1 = versione di destinazione, $2 = 1 per ignorare il controllo "più recente", $3 = 1 per saltare il backup
run_update() {
    local target="$1" force="${2:-0}" skip_backup="${3:-0}" core err cfg_old cfg_new added merged
    TO_VERSION="$target"
    STARTED_AT="$(now_iso)"
    FINISHED_AT=""
    ROLLED_BACK=false
    rotate_log
    FROM_VERSION="$(current_version)"
    log "Update $REQ_ID: ${FROM_VERSION:-unknown} -> $TO_VERSION"

    if ! is_semver "$TO_VERSION"; then
        finish failed backup "Rejected: target version must be X.Y.Z."
        return 1
    fi
    core="$(semver_core "$FROM_VERSION")"
    if [ "$force" != 1 ] && [ -n "$core" ] && ! semver_gt "$TO_VERSION" "$core"; then
        finish failed backup "Rejected: version $TO_VERSION is not newer than the running version $FROM_VERSION."
        return 1
    fi

    # 1. Backup: se fallisce non si tocca nulla
    if [ "$skip_backup" = 1 ]; then
        log "WARNING: backup skipped on request"
    else
        set_status running backup "Creating the pre-update backup"
        if ! run_logged pj_compose run --rm -T backup /app/deploy/backup/backup.sh --tag "pre-update-$TO_VERSION"; then
            finish failed backup "Backup failed: nothing was changed."
            return 1
        fi
    fi

    # 2. Bundle di deploy (compose, script, .env.example) della versione di destinazione
    set_status running download "Downloading the deploy bundle for $TO_VERSION"
    local bundle=0
    if fetch_bundle; then
        rm -rf "$STATE_DIR/download/x" && mkdir -p "$STATE_DIR/download/x"
        if ! err="$(pj_extract_bundle "$STATE_DIR/download/pjplan-deploy-$TO_VERSION.tar.gz" "$STATE_DIR/download/x" 2>&1)"; then
            finish failed download "Invalid deploy bundle: $err. Nothing was changed."
            return 1
        fi
        if [ "$(tr -d ' \r\n' <"$STATE_DIR/download/x/VERSION" 2>/dev/null)" != "$TO_VERSION" ] \
            || [ ! -f "$STATE_DIR/download/x/docker-compose.yml" ] || [ ! -f "$STATE_DIR/download/x/deploy/updater/updater.sh" ]; then
            finish failed download "The deploy bundle does not match version $TO_VERSION. Nothing was changed."
            return 1
        fi
        bundle=1
    else
        log "WARNING: deploy bundle for $TO_VERSION not available: continuing with the existing docker-compose.yml"
    fi

    # 3. Da qui in poi un errore provoca il rollback
    cfg_old="$(configs_hash "$COMPOSE_FILE")"
    snapshot_state
    log "Previous state saved (PJPLAN_TAG=$(env_get "$ENV_FILE" PJPLAN_TAG))"
    if [ "$bundle" = 1 ]; then
        if ! apply_bundle; then
            rollback_update download "cannot apply the bundle"
            return 1
        fi
        merged="$(env_merge "$PJPLAN_DIR/.env.example" "$ENV_FILE")"
        added="$(printf '%s' "$merged" | tr '\n' ' ')"
        if [ -n "$added" ]; then log "Added new keys to .env: $added"; fi
    fi
    cfg_new="$(configs_hash "$COMPOSE_FILE")"
    env_set "$ENV_FILE" PJPLAN_TAG "$TO_VERSION"
    chmod 600 "$ENV_FILE"

    set_status running pull "Fetching the images"
    local images image missing=0
    if ! images="$(pj_compose config --images 2>&1)"; then
        rollback_update pull "invalid compose configuration: ${images##*$'\n'}"
        return 1
    fi
    while IFS= read -r image; do
        [ -n "$image" ] || continue
        if docker image inspect "$image" >/dev/null 2>&1; then
            log "Image already present: $image"
        elif ! run_logged docker pull "$image"; then
            missing=1
            log "ERROR: cannot pull $image"
        fi
    done < <(printf '%s\n' "$images" | sort -u)
    if [ "$missing" -ne 0 ]; then
        rollback_update pull "an image could not be pulled"
        return 1
    fi

    set_status running restart "Restarting the stack"
    if ! run_logged pj_compose up -d --remove-orphans; then
        rollback_update restart "docker compose up failed"
        return 1
    fi
    if [ "$cfg_old" != "$cfg_new" ]; then
        log "Proxy configuration changed: recreating caddy"
        run_logged pj_compose up -d --force-recreate --no-deps caddy || log "WARNING: caddy could not be recreated"
    fi

    set_status running health "Waiting for the app to become healthy"
    if ! err="$(pj_wait_healthy "$HEALTH_TIMEOUT" "$TO_VERSION" 2>&1)"; then
        rollback_update health "${err:-the health check failed}"
        return 1
    fi

    rm -f "$STATE_DIR/state"
    rm -rf "$STATE_DIR/download"
    finish ok "done" "Updated from ${FROM_VERSION:-the previous version} to $TO_VERSION."
    return 0
}

json_field() {
    # $1 = nome del campo di primo livello con valore stringa; $2 = file
    grep -o "\"$1\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" "$2" | head -n 1 | sed 's/^[^:]*:[[:space:]]*"\(.*\)"$/\1/'
}

reject_request() {
    local reason="$1"
    log "Request rejected: $reason"
    ROLLED_BACK=false
    STARTED_AT="$(now_iso)"
    FROM_VERSION=""
    TO_VERSION=""
    finish failed backup "Request rejected: $reason"
    mv -f "$UPDATER_DIR/request.processing.json" "$UPDATER_DIR/request.rejected.json" 2>/dev/null || rm -f "$UPDATER_DIR/request.processing.json"
}

handle_request() {
    local req="$UPDATER_DIR/request.json" proc="$UPDATER_DIR/request.processing.json" version by
    if [ ! -e "$req" ] && [ ! -L "$req" ]; then return 0; fi
    acquire_lock || {
        log "Another update is running: the request stays pending"
        return 0
    }
    REQ_ID="invalid"
    if [ -L "$req" ] || [ ! -f "$req" ]; then
        rm -f "$req"
        log "Request rejected: not a regular file"
        return 0
    fi
    mv -f "$req" "$proc" || return 0
    if [ "$(wc -c <"$proc")" -gt 8192 ]; then
        reject_request "file too large"
        return 1
    fi
    REQ_ID="$(json_field id "$proc")"
    version="$(json_field target_version "$proc")"
    by="$(json_field requested_by "$proc" | tr -cd 'A-Za-z0-9._+@-')"
    if ! [[ "$REQ_ID" =~ $UUID_RE ]]; then
        REQ_ID="invalid"
        reject_request "id is not a uuid"
        return 1
    fi
    if ! is_semver "$version"; then
        reject_request "target_version must match X.Y.Z"
        return 1
    fi
    log "Request $REQ_ID accepted (requested by ${by:-unknown})"
    run_update "$version" 0 0
    local rc=$?
    rm -f "$proc"
    return "$rc"
}

# Se l'agente è stato interrotto durante un aggiornamento (riavvio, crash): ripristina lo stato precedente
recover_interrupted() {
    [ -f "$STATE_DIR/state" ] || return 0
    acquire_lock || return 0
    REQ_ID="$(sed -n 's/^id=//p' "$STATE_DIR/state" | head -n 1)"
    FROM_VERSION="$(sed -n 's/^from=//p' "$STATE_DIR/state" | head -n 1)"
    TO_VERSION="$(sed -n 's/^to=//p' "$STATE_DIR/state" | head -n 1)"
    STARTED_AT="$(sed -n 's/^started=//p' "$STATE_DIR/state" | head -n 1)"
    log "Found an interrupted update ($REQ_ID): rolling back"
    rollback_update agent "the agent was interrupted during the update"
    rm -f "$UPDATER_DIR/request.processing.json"
    release_lock
}

daemon() {
    local last_hb=0 now child self_hash
    self_hash="$(sha256sum "$SELF" | cut -d ' ' -f 1)"
    trap 'log "Agent stopping"; [ -n "${child:-}" ] && kill "$child" 2>/dev/null; exit 0' TERM INT
    log "PjPlan update agent $AGENT_VERSION started (install dir: $PJPLAN_DIR, updater dir: $UPDATER_DIR)"
    recover_interrupted
    while :; do
        now="$(date +%s)"
        if [ $((now - last_hb)) -ge 10 ]; then
            write_heartbeat
            last_hb="$now"
        fi
        if [ -f "$UPDATER_DIR/request.json" ] || [ -L "$UPDATER_DIR/request.json" ]; then
            "$SELF" --handle-request &
            child=$!
            while kill -0 "$child" 2>/dev/null; do
                now="$(date +%s)"
                if [ $((now - last_hb)) -ge 10 ]; then
                    write_heartbeat
                    last_hb="$now"
                fi
                sleep 5 &
                wait $! 2>/dev/null
            done
            wait "$child" 2>/dev/null
            child=""
            # Il bundle può aver sostituito questo script: esce e systemd (Restart=always) lo riavvia aggiornato
            if [ "$(sha256sum "$SELF" 2>/dev/null | cut -d ' ' -f 1)" != "$self_hash" ]; then
                log "Agent script changed: restarting"
                exit 0
            fi
        fi
        sleep 5 &
        wait $! 2>/dev/null
    done
}

usage() { sed -n '2,/^set -u/p' "$SELF" | sed '$d'; }

main() {
    local mode="${1:-daemon}"
    case "$mode" in
        -h | --help)
            usage
            return 0
            ;;
        --once | --handle-request | daemon | --daemon | --apply) ;;
        *)
            echo "Unknown option: $mode (see --help)" >&2
            return 2
            ;;
    esac
    load_config
    case "$mode" in
        daemon | --daemon) daemon ;;
        --once)
            write_heartbeat
            recover_interrupted
            handle_request
            ;;
        --handle-request) handle_request ;;
        --apply)
            shift
            local version="${1:-}" force=0 skip=0
            shift || true
            while [ $# -gt 0 ]; do
                case "$1" in
                    --force) force=1 ;;
                    --no-backup) skip=1 ;;
                    *)
                        echo "Unknown option: $1" >&2
                        return 2
                        ;;
                esac
                shift
            done
            is_semver "$version" || {
                echo "Usage: updater.sh --apply X.Y.Z [--force] [--no-backup]" >&2
                return 2
            }
            acquire_lock || {
                echo "Another update is already running." >&2
                return 1
            }
            REQ_ID="$(cat /proc/sys/kernel/random/uuid 2>/dev/null || uuidgen)"
            run_update "$version" "$force" "$skip"
            ;;
    esac
}

# Una sola riga: bash legge e analizza main() prima di eseguirla, così un aggiornamento dello script non lo corrompe
main "$@"; exit $?
