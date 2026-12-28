#!/bin/sh
# Ripristina un backup: ricrea il contenuto del database (pg_restore --clean --if-exists, in un'unica
# transazione) e sostituisce gli allegati. L'app deve essere FERMA (compito del chiamante):
#
#   docker compose stop app
#   docker compose run --rm restore --yes <archivio.tar | --latest>
#   docker compose start app
#
# Uso: restore.sh --yes [--force] (--latest | <archivio>)
#   <archivio>  percorso completo o nome di un file in $BACKUP_DIR (es. pjplan-backup-20261228T030000Z.tar)
#   --yes       conferma esplicita (senza, lo script si limita a descrivere cosa farebbe)
#   --force     prosegue anche con connessioni attive al database (sconsigliato)
set -eu

export SCRIPT_NAME=restore
. "$(dirname "$0")/common.sh"

YES=0
FORCE=0
TARGET=""
while [ $# -gt 0 ]; do
    case "$1" in
        --yes) YES=1 ;;
        --force) FORCE=1 ;;
        --latest) TARGET="--latest" ;;
        -h | --help)
            sed -n '2,13p' "$0"
            exit 0
            ;;
        -*) die "opzione sconosciuta: $1" ;;
        *)
            [ -z "$TARGET" ] || die "specifica un solo archivio."
            TARGET="$1"
            ;;
    esac
    shift
done
[ -n "$TARGET" ] || die "indica l'archivio da ripristinare (o --latest). Vedi --help."

PG_URL="$(pg_url)"
use_pg_client

if [ "$TARGET" = "--latest" ]; then
    LATEST="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${BACKUP_PREFIX}*.tar" -printf '%f\n' 2>/dev/null | grep -E "^${BACKUP_PREFIX}[0-9]{8}T[0-9]{6}Z.*\.tar$" | LC_ALL=C sort | tail -n 1 || true)"
    [ -n "$LATEST" ] || die "nessun backup trovato in $BACKUP_DIR."
    ARCHIVE="$BACKUP_DIR/$LATEST"
elif [ -f "$TARGET" ]; then
    ARCHIVE="$TARGET"
elif [ -f "$BACKUP_DIR/$TARGET" ]; then
    ARCHIVE="$BACKUP_DIR/$TARGET"
else
    die "archivio non trovato: $TARGET"
fi

log "Archivio: $ARCHIVE"
if [ "$YES" -ne 1 ]; then
    warn "Il ripristino SOSTITUISCE database e allegati correnti con il contenuto dell'archivio."
    warn "Per procedere ripeti il comando con --yes (l'app deve essere ferma)."
    exit 2
fi

if [ -f "$ARCHIVE.sha256" ]; then
    EXPECTED="$(cut -d ' ' -f 1 "$ARCHIVE.sha256")"
    [ "$(file_sha256 "$ARCHIVE")" = "$EXPECTED" ] || die "checksum dell'archivio non valido: file danneggiato."
    log "Checksum dell'archivio verificato."
else
    warn "manca $ARCHIVE.sha256: l'integrità dell'archivio non è verificabile."
fi

[ -d "$ATTACHMENTS_DIR" ] || die "cartella allegati $ATTACHMENTS_DIR inesistente (volume non montato?)."
[ -w "$ATTACHMENTS_DIR" ] || die "cartella allegati $ATTACHMENTS_DIR non scrivibile."

psql "$PG_URL" -tAqc 'SELECT 1' >/dev/null || die "database non raggiungibile."
CONNECTIONS="$(psql "$PG_URL" -tAqc 'SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()')"
if [ "$CONNECTIONS" -gt 0 ] && [ "$FORCE" -ne 1 ]; then
    die "ci sono $CONNECTIONS connessioni attive al database: ferma prima l'app (docker compose stop app) o usa --force."
fi

STAGING="$ATTACHMENTS_DIR/.restore-staging"
cleanup() { rm -rf "$STAGING"; }
trap cleanup EXIT
trap 'exit 130' INT TERM
rm -rf "$STAGING"
mkdir -p "$STAGING/files"

log "Estrazione e verifica dell'archivio..."
tar -xf "$ARCHIVE" -C "$STAGING" manifest.json database.dump attachments.tar.gz \
    || die "archivio non valido o incompleto."
log "Manifest: $(tr -d '\n' <"$STAGING/manifest.json" | tr -s ' ' | cut -c1-300)"
case "$(grep -o '"version": *[0-9]*' "$STAGING/manifest.json" | head -n 1)" in
    *1) ;;
    *) die "formato del manifest non supportato." ;;
esac
pg_restore --list "$STAGING/database.dump" >/dev/null || die "dump del database non valido."
tar -tzf "$STAGING/attachments.tar.gz" >/dev/null || die "archivio allegati non valido."
tar -xzf "$STAGING/attachments.tar.gz" -C "$STAGING/files" || die "estrazione degli allegati non riuscita."

BACKUP_VERSION="$(grep -o '"app_version": *"[^"]*"' "$STAGING/manifest.json" | head -n 1 | sed 's/.*: *"\(.*\)"/\1/')"
if [ -n "$BACKUP_VERSION" ] && [ "$BACKUP_VERSION" != "${APP_VERSION:-}" ]; then
    warn "il backup è stato creato dalla versione $BACKUP_VERSION, questa immagine è la ${APP_VERSION:-sconosciuta}: all'avvio l'app applicherà lo schema (db push)."
fi

log "Ripristino del database (transazione unica)..."
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --exit-on-error \
    --dbname="$PG_URL" "$STAGING/database.dump" \
    || die "ripristino del database non riuscito: il database è rimasto invariato (transazione annullata)."

log "Ripristino degli allegati..."
find "$ATTACHMENTS_DIR" -mindepth 1 -maxdepth 1 ! -name '.restore-staging' -exec rm -rf {} +
find "$STAGING/files" -mindepth 1 -maxdepth 1 -exec mv {} "$ATTACHMENTS_DIR"/ \;

log "Ripristino completato. Riavvia l'app: docker compose start app"
