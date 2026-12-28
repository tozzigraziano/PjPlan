#!/bin/sh
# Esegue un backup: database (pg_dump -Fc) + allegati (tar.gz) in un unico archivio
#   $BACKUP_DIR/pjplan-backup-<AAAAMMGGTHHMMSSZ>[-<tag>].tar   (+ .sha256 dell'archivio)
# contenente manifest.json, database.dump e attachments.tar.gz. Scrittura atomica (tmp -> rename) e verifica.
#
# Uso: backup.sh [--tag NOME]
set -eu

export SCRIPT_NAME=backup
. "$(dirname "$0")/common.sh"

TAG=""
while [ $# -gt 0 ]; do
    case "$1" in
        --tag)
            [ $# -ge 2 ] || die "--tag richiede un valore."
            TAG="$(printf '%s' "$2" | tr -cd 'A-Za-z0-9._-')"
            shift 2
            ;;
        -h | --help)
            sed -n '2,7p' "$0"
            exit 0
            ;;
        *) die "argomento sconosciuto: $1" ;;
    esac
done

PG_URL="$(pg_url)"
use_pg_client
require_backup_dir

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="${BACKUP_PREFIX}${STAMP}${TAG:+-$TAG}"
FINAL="$BACKUP_DIR/$NAME.tar"
PARTIAL="$BACKUP_DIR/.$NAME.tar.partial"
WORK="$BACKUP_DIR/.work-$NAME"

cleanup() {
    rm -rf "$WORK" "$PARTIAL" "$BACKUP_DIR/.$NAME.sha256.tmp"
}
on_failure() {
    _code=$?
    if [ "$_code" -ne 0 ]; then
        write_status failed "backup $NAME non riuscito (codice $_code)"
    fi
    cleanup
}
trap on_failure EXIT
trap 'exit 130' INT TERM

mkdir -p "$WORK"
log "Avvio backup $NAME"

log "Dump del database..."
pg_dump --format=custom --no-owner --no-privileges --file="$WORK/database.dump" "$PG_URL" \
    || die "pg_dump non riuscito."

log "Archivio degli allegati ($ATTACHMENTS_DIR)..."
if [ -d "$ATTACHMENTS_DIR" ]; then
    rc=0
    # codice 1 = file modificati durante la lettura: l'archivio è comunque utilizzabile
    tar -C "$ATTACHMENTS_DIR" -czf "$WORK/attachments.tar.gz" . || rc=$?
    [ "$rc" -le 1 ] || die "archiviazione degli allegati non riuscita (tar codice $rc)."
    [ "$rc" -eq 0 ] || warn "alcuni allegati sono cambiati durante il backup."
else
    warn "cartella allegati $ATTACHMENTS_DIR inesistente: archivio vuoto."
    tar -czf "$WORK/attachments.tar.gz" --files-from /dev/null || die "creazione dell'archivio vuoto non riuscita."
fi

log "Verifica dei contenuti..."
pg_restore --list "$WORK/database.dump" >/dev/null || die "verifica del dump fallita (pg_restore --list)."
tar -tzf "$WORK/attachments.tar.gz" >/dev/null || die "verifica dell'archivio allegati fallita (tar -t)."
ATT_FILES="$(tar -tzf "$WORK/attachments.tar.gz" | grep -vc '/$' || true)"

DB_SIZE="$(file_size "$WORK/database.dump")"
ATT_SIZE="$(file_size "$WORK/attachments.tar.gz")"
PG_DUMP_VERSION="$(pg_dump --version | sed 's/^pg_dump (PostgreSQL) //')"

cat >"$WORK/manifest.json" <<EOF
{
  "format": "pjplan-backup",
  "version": 1,
  "created_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "tag": "$TAG",
  "app_version": "$(json_safe "${APP_VERSION:-unknown}")",
  "app_commit": "$(json_safe "${APP_COMMIT:-}")",
  "pg_dump_version": "$(json_safe "$PG_DUMP_VERSION")",
  "database": {
    "file": "database.dump",
    "size_bytes": $DB_SIZE,
    "sha256": "$(file_sha256 "$WORK/database.dump")"
  },
  "attachments": {
    "file": "attachments.tar.gz",
    "size_bytes": $ATT_SIZE,
    "files": $ATT_FILES,
    "sha256": "$(file_sha256 "$WORK/attachments.tar.gz")"
  }
}
EOF

tar -C "$WORK" -cf "$PARTIAL" manifest.json database.dump attachments.tar.gz || die "creazione dell'archivio non riuscita."
MEMBERS="$(tar -tf "$PARTIAL" | tr '\n' ' ')"
[ "$MEMBERS" = "manifest.json database.dump attachments.tar.gz " ] || die "archivio finale incompleto: $MEMBERS"

# Rinomina atomica, poi il checksum (il suo arrivo segna il backup come completo e valido)
mv "$PARTIAL" "$FINAL"
ARCHIVE_SHA="$(file_sha256 "$FINAL")"
printf '%s  %s\n' "$ARCHIVE_SHA" "$NAME.tar" >"$BACKUP_DIR/.$NAME.sha256.tmp"
mv "$BACKUP_DIR/.$NAME.sha256.tmp" "$FINAL.sha256"

TOTAL="$(file_size "$FINAL")"
write_status ok "$FINAL ($TOTAL byte)"
log "Backup completato: $FINAL ($TOTAL byte; database $DB_SIZE, allegati $ATT_SIZE in $ATT_FILES file)"
