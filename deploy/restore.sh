#!/usr/bin/env bash
# Ripristino guidato di PjPlan da un backup (database + allegati). SOSTITUISCE i dati correnti.
#
#   ./deploy/restore.sh                         elenca i backup disponibili
#   ./deploy/restore.sh --latest                ripristina il più recente
#   ./deploy/restore.sh pjplan-backup-XXXX.tar  ripristina un archivio della cartella dei backup
#   Opzioni: --yes (nessuna conferma), --no-safety-backup (non crea il backup "pre-restore" dei dati attuali)
#
# Procedura: backup di sicurezza dei dati attuali (se l'app è attiva) -> stop dell'app -> restore -> avvio dell'app.
# Su una macchina nuova: installa PjPlan (install.sh), copia gli archivi (.tar e .sha256) nella cartella dei backup
# e lancia questo script.
# Variabili: PJPLAN_DIR (cartella di installazione, default: quella che contiene deploy/), PJPLAN_PROJECT.
set -u

SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SELF_DIR="$(dirname "$SELF")"
# shellcheck source=deploy/updater/common.sh
. "$SELF_DIR/updater/common.sh"
pj_init_paths "$SELF_DIR/.." || exit 1

TARGET=""
YES=0
SAFETY=1
while [ $# -gt 0 ]; do
    case "$1" in
        --yes | -y) YES=1 ;;
        --no-safety-backup) SAFETY=0 ;;
        --latest) TARGET="--latest" ;;
        -h | --help)
            sed -n '2,/^set -u/p' "$SELF" | sed '$d'
            exit 0
            ;;
        -*)
            echo "Opzione sconosciuta: $1" >&2
            exit 2
            ;;
        *) TARGET="$1" ;;
    esac
    shift
done

command -v docker >/dev/null 2>&1 || {
    echo "docker non trovato." >&2
    exit 1
}

BACKUP_DIR_HOST="$(pj_dir_setting BACKUP_DIR ./backups)"
[ -d "$BACKUP_DIR_HOST" ] || {
    echo "Cartella dei backup non trovata: $BACKUP_DIR_HOST" >&2
    exit 1
}

mapfile -t ARCHIVES < <(find "$BACKUP_DIR_HOST" -maxdepth 1 -type f -name 'pjplan-backup-*.tar' -printf '%f\n' | LC_ALL=C sort)
echo "Backup disponibili in $BACKUP_DIR_HOST (dal più vecchio al più recente):"
if [ "${#ARCHIVES[@]}" -eq 0 ]; then
    echo "  (nessuno)"
else
    for name in "${ARCHIVES[@]}"; do
        printf '  %s  %s byte\n' "$name" "$(wc -c <"$BACKUP_DIR_HOST/$name" | tr -d ' ')"
    done
fi
[ -n "$TARGET" ] || {
    echo
    echo "Indica l'archivio da ripristinare oppure --latest."
    exit 0
}
[ "${#ARCHIVES[@]}" -gt 0 ] || exit 1

if [ "$TARGET" = "--latest" ]; then
    NAME="${ARCHIVES[${#ARCHIVES[@]} - 1]}"
else
    NAME="$(basename "$TARGET")"
    [ -f "$BACKUP_DIR_HOST/$NAME" ] || {
        echo "Archivio non trovato nella cartella dei backup: $NAME" >&2
        exit 1
    }
fi
echo
echo "Archivio da ripristinare: $NAME"

if [ "$YES" -ne 1 ]; then
    echo "ATTENZIONE: database e allegati attuali verranno SOSTITUITI con il contenuto dell'archivio."
    printf 'Scrivi RIPRISTINA per continuare: '
    read -r answer
    [ "$answer" = "RIPRISTINA" ] || {
        echo "Annullato."
        exit 1
    }
fi

APP_RUNNING="$(pj_compose ps -q --status running app 2>/dev/null | head -n 1)"
if [ "$SAFETY" -eq 1 ] && [ -n "$APP_RUNNING" ]; then
    echo "Backup di sicurezza dei dati attuali (pre-restore)..."
    pj_compose run --rm -T backup /app/deploy/backup/backup.sh --tag pre-restore \
        || echo "ATTENZIONE: backup di sicurezza non riuscito: si procede comunque."
fi

echo "Fermo l'app..."
pj_compose stop app || exit 1
echo "Ripristino..."
if ! pj_compose run --rm -T restore --yes "$NAME"; then
    echo "Ripristino NON riuscito: l'app resta ferma. Controlla il messaggio sopra (il database è ripristinato in una transazione sola, quindi in caso di errore è rimasto invariato)." >&2
    exit 1
fi
echo "Avvio l'app..."
pj_compose up -d || exit 1
if pj_wait_healthy 180 ""; then
    echo "Ripristino completato: l'app è di nuovo attiva (versione $(pj_app_version))."
else
    echo "L'app non è diventata 'healthy' entro 180 secondi: controlla i log (docker compose logs app)." >&2
    exit 1
fi
