#!/usr/bin/env bash
# Aggiornamento manuale di PjPlan (stessa procedura dell'agente, senza passare dall'app).
#
#   sudo ./deploy/update.sh              aggiorna all'ultima release pubblicata
#   sudo ./deploy/update.sh 1.2.3        aggiorna a una versione precisa
#   Opzioni: --yes (nessuna conferma), --force (consente anche versioni uguali o precedenti, solo a mano),
#            --no-backup (SCONSIGLIATO: salta il backup di sicurezza)
#
# Esegue: backup -> download del bundle di deploy -> cambio di PJPLAN_TAG -> pull -> up -d -> health check, con
# rollback automatico (tag e file di deploy precedenti) se qualcosa fallisce. Richiede i permessi per usare docker.
# Variabili: PJPLAN_DIR (cartella di installazione, default: quella che contiene deploy/), PJPLAN_PROJECT.
set -u

SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SELF_DIR="$(dirname "$SELF")"
# shellcheck source=deploy/updater/common.sh
. "$SELF_DIR/updater/common.sh"
pj_init_paths "$SELF_DIR/.." || exit 1

TARGET="latest"
YES=0
FORCE=0
NO_BACKUP=0
while [ $# -gt 0 ]; do
    case "$1" in
        --yes | -y) YES=1 ;;
        --force) FORCE=1 ;;
        --no-backup) NO_BACKUP=1 ;;
        -h | --help)
            sed -n '2,/^set -u/p' "$SELF" | sed '$d'
            exit 0
            ;;
        -*)
            echo "Opzione sconosciuta: $1" >&2
            exit 2
            ;;
        *) TARGET="${1#v}" ;;
    esac
    shift
done

command -v docker >/dev/null 2>&1 || {
    echo "docker non trovato." >&2
    exit 1
}
export PJPLAN_DIR

CURRENT="$(pj_app_version 2>/dev/null || true)"
if [ "$TARGET" = "latest" ]; then
    REPO="$(pj_cfg GITHUB_REPO tozzigraziano/PjPlan)"
    echo "Cerco l'ultima release di $REPO..."
    TARGET="$(pj_latest_release "$REPO" "$(pj_cfg UPDATE_CHECK_TOKEN "")")" || {
        echo "Impossibile leggere l'ultima release da GitHub (rete, repository privato senza UPDATE_CHECK_TOKEN?)." >&2
        echo "Indica la versione a mano: ./deploy/update.sh X.Y.Z" >&2
        exit 1
    }
fi
is_semver "$TARGET" || {
    echo "Versione non valida: '$TARGET' (usa X.Y.Z oppure latest)." >&2
    exit 2
}

SHOWN_CURRENT="$CURRENT"
if [ -z "$SHOWN_CURRENT" ]; then SHOWN_CURRENT="sconosciuta (l'app non risponde)"; fi
echo "Versione in uso: $SHOWN_CURRENT"
echo "Versione di destinazione: $TARGET"
if [ -n "$CURRENT" ] && [ "$FORCE" -ne 1 ]; then
    CORE="$(semver_core "$CURRENT")"
    if [ -n "$CORE" ] && ! semver_gt "$TARGET" "$CORE"; then
        echo "La versione $TARGET non è più recente di $CURRENT: niente da fare (usa --force per forzare)."
        exit 0
    fi
fi

if [ "$YES" -ne 1 ]; then
    echo "L'app resterà indisponibile per qualche decina di secondi. Prima dell'aggiornamento viene creato un backup."
    printf 'Procedere? [s/N] '
    read -r answer
    case "$answer" in
        s | S | si | SI | sì | y | Y | yes) ;;
        *)
            echo "Annullato."
            exit 1
            ;;
    esac
fi

ARGS=(--apply "$TARGET")
[ "$FORCE" -ne 1 ] || ARGS+=(--force)
[ "$NO_BACKUP" -ne 1 ] || ARGS+=(--no-backup)
exec "$SELF_DIR/updater/updater.sh" "${ARGS[@]}"
