#!/bin/sh
# Avvio del container dell'app: attende il database, applica lo schema (senza mai forzare perdite di dati),
# esegue il seed idempotente e avvia il comando (di default il server).
set -eu

log() { printf '[pjplan] %s\n' "$*"; }
die() { printf '[pjplan] ERRORE: %s\n' "$*" >&2; exit 1; }

cd /app/backend

[ -n "${DATABASE_URL:-}" ] || die "DATABASE_URL non impostata."

if [ "${NODE_ENV:-}" = "production" ]; then
    [ -n "${JWT_ACCESS_SECRET:-}" ] && [ -n "${JWT_REFRESH_SECRET:-}" ] \
        || die "JWT_ACCESS_SECRET e JWT_REFRESH_SECRET sono obbligatorie."
    [ -n "${ADMIN_EMAIL:-}" ] || die "ADMIN_EMAIL è obbligatoria con NODE_ENV=production."
    [ -n "${ADMIN_PASSWORD:-}" ] || die "ADMIN_PASSWORD è obbligatoria con NODE_ENV=production."
fi

# libpq non accetta il parametro ?schema=... della URL di Prisma
PG_URL="${DATABASE_URL%%\?*}"
WAIT_SECONDS="${DB_WAIT_TIMEOUT:-60}"

log "Attendo il database (massimo ${WAIT_SECONDS}s)..."
waited=0
until psql "$PG_URL" -tAqc 'SELECT 1' >/dev/null 2>&1; do
    if [ "$waited" -ge "$WAIT_SECONDS" ]; then
        psql "$PG_URL" -tAqc 'SELECT 1' >&2 || true
        die "database non raggiungibile entro ${WAIT_SECONDS}s: controlla DATABASE_URL e la password."
    fi
    sleep 2
    waited=$((waited + 2))
done
log "Database raggiungibile."

# Senza --accept-data-loss: se lo schema richiede una modifica distruttiva Prisma si ferma con errore
log "Applico lo schema (prisma db push)..."
if ! ./node_modules/.bin/prisma db push --skip-generate; then
    die "prisma db push non è riuscito: l'app NON parte e lo schema non è stato forzato (nessun dato eliminato). Torna alla versione precedente (PJPLAN_TAG) o ripristina un backup; non usare --accept-data-loss senza un backup verificato."
fi

log "Eseguo il seed (idempotente)..."
./node_modules/.bin/tsx prisma/seed.ts || die "seed non riuscito."

log "Avvio: $*"
exec "$@"
