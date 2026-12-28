#!/bin/sh
# Funzioni e variabili condivise dagli script di backup/restore (da includere con ". common.sh").

export BACKUP_DIR="${BACKUP_DIR:-/backups}"
export ATTACHMENTS_DIR="${ATTACHMENTS_DIR:-/data/attachments}"
export BACKUP_PREFIX="pjplan-backup-"

log() { printf '%s [%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${SCRIPT_NAME:-backup}" "$*"; }
warn() { printf '%s [%s] ATTENZIONE: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${SCRIPT_NAME:-backup}" "$*" >&2; }
die() {
    printf '%s [%s] ERRORE: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${SCRIPT_NAME:-backup}" "$*" >&2
    exit 1
}

# libpq non accetta il parametro ?schema=... della URL di Prisma
pg_url() {
    [ -n "${DATABASE_URL:-}" ] || die "DATABASE_URL non impostata."
    printf '%s' "${DATABASE_URL%%\?*}"
}

file_size() { wc -c <"$1" | tr -d ' '; }
file_sha256() { sha256sum "$1" | cut -d ' ' -f 1; }

# Usa i binari client (pg_dump, pg_restore) della stessa versione principale del server,
# o della più alta installata non superiore ad essa
use_pg_client() {
    _num="$(psql "$(pg_url)" -tAqc 'SHOW server_version_num' 2>/dev/null || true)"
    case "$_num" in '' | *[!0-9]*) return 0 ;; esac
    _major=$((_num / 10000))
    _best=""
    for _dir in /usr/lib/postgresql/*/bin; do
        [ -d "$_dir" ] || continue
        _v="${_dir#/usr/lib/postgresql/}"
        _v="${_v%/bin}"
        if [ "$_v" -le "$_major" ]; then _best="$_dir"; fi
    done
    if [ -n "$_best" ]; then
        PATH="$_best:$PATH"
        export PATH
    fi
}

# Solo caratteri sicuri per i valori scritti a mano nei file JSON
json_safe() { printf '%s' "$1" | tr -cd 'A-Za-z0-9._+:@/ -'; }

require_backup_dir() {
    [ -d "$BACKUP_DIR" ] || die "cartella dei backup $BACKUP_DIR inesistente."
    [ -w "$BACKUP_DIR" ] || die "cartella dei backup $BACKUP_DIR non scrivibile dall'utente $(id -u): assegnala all'uid 10001 (chown 10001:10001)."
}

# Stato dell'ultimo backup leggibile da altri strumenti: $BACKUP_DIR/.last-backup.json
write_status() {
    _status="$1"
    _detail="$2"
    _tmp="$BACKUP_DIR/.last-backup.json.tmp"
    {
        printf '{"status":"%s","at":"%s","detail":"%s"}\n' \
            "$_status" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(json_safe "$_detail")"
    } >"$_tmp" 2>/dev/null && mv -f "$_tmp" "$BACKUP_DIR/.last-backup.json" 2>/dev/null || true
}
