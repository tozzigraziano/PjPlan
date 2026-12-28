#!/usr/bin/env bash
# Backup immediato di PjPlan (database + allegati) nella cartella dei backup (BACKUP_DIR, default ./backups).
#
#   ./deploy/backup.sh                  crea pjplan-backup-<data>.tar
#   ./deploy/backup.sh --tag nome       aggiunge un'etichetta al nome (es. prima-di-una-modifica)
#
# Il backup notturno automatico lo fa già il servizio "backup" dello stack: questo script serve per copie extra.
# Variabili: PJPLAN_DIR (cartella di installazione, default: quella che contiene deploy/), PJPLAN_PROJECT.
set -u

SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SELF_DIR="$(dirname "$SELF")"
# shellcheck source=deploy/updater/common.sh
. "$SELF_DIR/updater/common.sh"
pj_init_paths "$SELF_DIR/.." || exit 1

case "${1:-}" in
    -h | --help)
        sed -n '2,/^set -u/p' "$SELF" | sed '$d'
        exit 0
        ;;
esac
command -v docker >/dev/null 2>&1 || {
    echo "docker non trovato." >&2
    exit 1
}

pj_compose run --rm -T backup /app/deploy/backup/backup.sh "$@" || exit 1

BACKUP_DIR_HOST="$(pj_dir_setting BACKUP_DIR ./backups)"
echo
echo "Backup disponibili in $BACKUP_DIR_HOST:"
find "$BACKUP_DIR_HOST" -maxdepth 1 -name 'pjplan-backup-*.tar' -printf '  %f  (%s byte)\n' 2>/dev/null | LC_ALL=C sort
echo
echo "Ricorda: una copia sulla stessa macchina non basta. Copia la cartella dei backup anche altrove (vedi docs/deploy-overview.md)."
