#!/usr/bin/env bash
# Disinstalla PjPlan da questa macchina (Linux).
#
#   sudo ./deploy/uninstall.sh [--dir /opt/pjplan] [--yes] [--purge]
#
# Senza --purge ferma e rimuove i container e il servizio dell'agente, ma CONSERVA i dati: volumi Docker (database,
# allegati, certificati), .env e cartella dei backup. Con --purge elimina anche i volumi Docker (database e allegati:
# IRRECUPERABILI se non hai un backup altrove). Non rimuove mai la cartella di installazione, i backup, Docker né le
# regole del firewall: se vuoi cancellarli, il comando è stampato alla fine.
set -u -o pipefail

SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SELF_DIR="$(dirname "$SELF")"
# shellcheck source=deploy/updater/common.sh
. "$SELF_DIR/updater/common.sh"

DIR="${PJPLAN_INSTALL_DIR:-}"
YES=0
PURGE=0
while [ $# -gt 0 ]; do
    case "$1" in
        --dir)
            [ $# -ge 2 ] || {
                echo "--dir richiede un valore." >&2
                exit 2
            }
            DIR="$2"
            shift
            ;;
        --yes | -y) YES=1 ;;
        --purge) PURGE=1 ;;
        -h | --help)
            sed -n '2,/^set -u/p' "$SELF" | sed '$d'
            exit 0
            ;;
        *)
            echo "Opzione sconosciuta: $1" >&2
            exit 2
            ;;
    esac
    shift
done

[ "$(id -u)" -eq 0 ] || {
    echo "Serve root: rilancia con sudo." >&2
    exit 1
}
if [ -z "$DIR" ]; then DIR="$(cd "$SELF_DIR/.." && pwd)"; fi
PJPLAN_DIR="$DIR"
pj_init_paths "$DIR" || exit 1
command -v docker >/dev/null 2>&1 || {
    echo "docker non trovato." >&2
    exit 1
}
BACKUP_HOST_DIR="$(pj_dir_setting BACKUP_DIR ./backups)"

echo "Installazione: $PJPLAN_DIR"
if [ "$PURGE" -eq 1 ]; then
    echo "ATTENZIONE: --purge ELIMINA i volumi Docker (database, allegati, certificati). I backup in $BACKUP_HOST_DIR restano."
else
    echo "I dati (volumi Docker, .env, backup) vengono conservati."
fi
if [ "$YES" -ne 1 ]; then
    if [ "$PURGE" -eq 1 ]; then
        printf 'Scrivi ELIMINA TUTTO per continuare: '
        read -r answer
        [ "$answer" = "ELIMINA TUTTO" ] || {
            echo "Annullato."
            exit 1
        }
    else
        printf 'Procedere? [s/N] '
        read -r answer
        case "$answer" in s | S | si | SI | sì | y | Y | yes) ;; *)
            echo "Annullato."
            exit 1
            ;;
        esac
    fi
fi

if [ -d /run/systemd/system ] && [ -f /etc/systemd/system/pjplan-updater.service ]; then
    echo "Rimuovo il servizio pjplan-updater..."
    systemctl disable --now pjplan-updater.service >/dev/null 2>&1 || true
    rm -f /etc/systemd/system/pjplan-updater.service
    systemctl daemon-reload
fi

echo "Fermo e rimuovo i container..."
if [ "$PURGE" -eq 1 ]; then
    pj_compose --profile tools down --volumes --remove-orphans
else
    pj_compose --profile tools down --remove-orphans
fi

echo
echo "Fatto. Restano: $PJPLAN_DIR (file di deploy e .env), i backup in $BACKUP_HOST_DIR e Docker."
echo "Per cancellare anche questi: sudo rm -rf '$PJPLAN_DIR' '$BACKUP_HOST_DIR'"
if command -v ufw >/dev/null 2>&1; then
    echo "Regole ufw create dall'installatore: sudo ufw status numbered, poi sudo ufw delete <n> per le porte di PjPlan."
fi
