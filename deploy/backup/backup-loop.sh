#!/bin/sh
# Entrypoint del servizio "backup": un backup al giorno all'orario BACKUP_TIME (HH:MM) nel fuso TZ,
# più uno all'avvio se non ne esiste uno recente. Dopo ogni backup applica la retention. Non esce mai per un errore.
#
# Variabili: BACKUP_TIME (03:00), TZ, BACKUP_STARTUP_MAX_AGE_HOURS (24), BACKUP_RETRIES (3),
#            BACKUP_RETRY_MINUTES (15), BACKUP_KEEP_DAILY/WEEKLY/MONTHLY (vedi prune.sh)
set -u

export SCRIPT_NAME=backup-loop
DIR="$(dirname "$0")"
. "$DIR/common.sh"

# Con argomenti esegue quel comando (es. "docker compose run --rm backup /app/deploy/backup/backup.sh")
if [ $# -gt 0 ]; then
    exec "$@"
fi

BACKUP_TIME="${BACKUP_TIME:-03:00}"
MAX_AGE_HOURS="${BACKUP_STARTUP_MAX_AGE_HOURS:-24}"
RETRIES="${BACKUP_RETRIES:-3}"
RETRY_MINUTES="${BACKUP_RETRY_MINUTES:-15}"

case "$BACKUP_TIME" in
    [01][0-9]:[0-5][0-9] | 2[0-3]:[0-5][0-9]) ;;
    *)
        warn "BACKUP_TIME '$BACKUP_TIME' non valido (formato HH:MM): uso 03:00."
        BACKUP_TIME="03:00"
        ;;
esac
for value in "$MAX_AGE_HOURS" "$RETRIES" "$RETRY_MINUTES"; do
    case "$value" in
        '' | *[!0-9]*)
            warn "valore numerico non valido '$value' tra i parametri di backup: uso i default."
            MAX_AGE_HOURS=24
            RETRIES=3
            RETRY_MINUTES=15
            ;;
    esac
done

run_backup() {
    _attempt=1
    while :; do
        if "$DIR/backup.sh"; then
            "$DIR/prune.sh" || warn "retention non riuscita."
            return 0
        fi
        if [ "$_attempt" -ge "$RETRIES" ]; then
            warn "backup non riuscito dopo $_attempt tentativi: riprovo al prossimo orario previsto."
            return 1
        fi
        warn "tentativo $_attempt non riuscito: riprovo tra $RETRY_MINUTES minuti."
        sleep $((RETRY_MINUTES * 60))
        _attempt=$((_attempt + 1))
    done
}

seconds_until_next_run() {
    _now="$(date +%s)"
    _target="$(date -d "$(date +%F) $BACKUP_TIME" +%s)"
    if [ "$_target" -le "$_now" ]; then
        _target="$(date -d "$(date -d 'tomorrow' +%F) $BACKUP_TIME" +%s)"
    fi
    printf '%s' "$((_target - _now))"
}

log "Servizio di backup avviato: ogni giorno alle $BACKUP_TIME (fuso ${TZ:-UTC}), cartella $BACKUP_DIR."
if [ ! -d "$BACKUP_DIR" ] || [ ! -w "$BACKUP_DIR" ]; then
    warn "la cartella $BACKUP_DIR non è scrivibile dall'utente $(id -u): i backup falliranno finché non è assegnata all'uid 10001."
fi

RECENT="$(find "$BACKUP_DIR" -maxdepth 1 -name "${BACKUP_PREFIX}*.tar.sha256" -mmin "-$((MAX_AGE_HOURS * 60))" 2>/dev/null | head -n 1)"
if [ -z "$RECENT" ]; then
    log "Nessun backup negli ultimi $MAX_AGE_HOURS ore: eseguo un backup all'avvio."
    run_backup || true
else
    log "Backup recente presente ($RECENT): nessun backup all'avvio."
fi

while :; do
    WAIT="$(seconds_until_next_run)"
    log "Prossimo backup tra $WAIT secondi (alle $BACKUP_TIME)."
    TARGET_AT=$(($(date +%s) + WAIT))
    # Attesa a piccoli passi: robusta a sospensioni della VM e cambi d'ora
    while [ "$(date +%s)" -lt "$TARGET_AT" ]; do
        sleep 20
    done
    run_backup || true
    # Evita un secondo giro nello stesso minuto
    sleep 61
done
