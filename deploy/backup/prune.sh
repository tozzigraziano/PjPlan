#!/bin/sh
# Retention a scalare dei backup in $BACKUP_DIR (stile "keep-daily/weekly/monthly"):
# per ciascun periodo si conserva il backup più recente di ognuno degli ultimi N giorni / settimane ISO / mesi
# (con backup disponibili), in unione tra loro. Il backup valido più recente non viene mai eliminato.
# Sono "validi" solo gli archivi con il file .sha256 (scritto a fine backup); gli altri non si toccano.
#
# Variabili: BACKUP_KEEP_DAILY (7), BACKUP_KEEP_WEEKLY (4), BACKUP_KEEP_MONTHLY (6)
# Uso: prune.sh [--dry-run]
set -eu

export SCRIPT_NAME=prune
. "$(dirname "$0")/common.sh"

DRY_RUN=0
for arg in "$@"; do
    case "$arg" in
        --dry-run) DRY_RUN=1 ;;
        -h | --help)
            sed -n '2,10p' "$0"
            exit 0
            ;;
        *) die "argomento sconosciuto: $arg" ;;
    esac
done

KEEP_DAILY="${BACKUP_KEEP_DAILY:-7}"
KEEP_WEEKLY="${BACKUP_KEEP_WEEKLY:-4}"
KEEP_MONTHLY="${BACKUP_KEEP_MONTHLY:-6}"
for value in "$KEEP_DAILY" "$KEEP_WEEKLY" "$KEEP_MONTHLY"; do
    case "$value" in
        '' | *[!0-9]*) die "i valori di retention devono essere interi >= 0 (trovato '$value')." ;;
    esac
done
[ -d "$BACKUP_DIR" ] || die "cartella dei backup $BACKUP_DIR inesistente."

# I nomi contengono il timestamp UTC a larghezza fissa: l'ordine alfabetico è quello cronologico
FILES="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${BACKUP_PREFIX}*.tar" -printf '%f\n' 2>/dev/null | grep -E "^${BACKUP_PREFIX}[0-9]{8}T[0-9]{6}Z.*\.tar$" | LC_ALL=C sort -r || true)"

seen_days=""
seen_weeks=""
seen_months=""
n_days=0
n_weeks=0
n_months=0
kept=0
removed=0
first=1

while IFS= read -r name; do
    [ -n "$name" ] || continue
    file="$BACKUP_DIR/$name"
    if [ ! -f "$file.sha256" ]; then
        warn "$name ignorato: manca il checksum (backup incompleto o non verificato)."
        continue
    fi

    stamp="${name#"$BACKUP_PREFIX"}"
    day="$(printf '%s' "$stamp" | cut -c1-8)"
    month="$(printf '%s' "$stamp" | cut -c1-6)"
    week="$(date -u -d "$day" +%G-%V)"

    # Dal più recente al più vecchio: il primo di ogni periodo è il più recente di quel periodo
    keep=0
    if [ "$first" -eq 1 ]; then
        keep=1
        first=0
    fi
    case " $seen_days " in
        *" $day "*) ;;
        *)
            if [ "$n_days" -lt "$KEEP_DAILY" ]; then
                keep=1
                seen_days="$seen_days $day"
                n_days=$((n_days + 1))
            fi
            ;;
    esac
    case " $seen_weeks " in
        *" $week "*) ;;
        *)
            if [ "$n_weeks" -lt "$KEEP_WEEKLY" ]; then
                keep=1
                seen_weeks="$seen_weeks $week"
                n_weeks=$((n_weeks + 1))
            fi
            ;;
    esac
    case " $seen_months " in
        *" $month "*) ;;
        *)
            if [ "$n_months" -lt "$KEEP_MONTHLY" ]; then
                keep=1
                seen_months="$seen_months $month"
                n_months=$((n_months + 1))
            fi
            ;;
    esac

    if [ "$keep" -eq 1 ]; then
        kept=$((kept + 1))
        [ "$DRY_RUN" -eq 0 ] || log "KEEP   $name"
    else
        removed=$((removed + 1))
        if [ "$DRY_RUN" -eq 1 ]; then
            log "DELETE $name (simulazione)"
        else
            rm -f "$file" "$file.sha256"
            log "Eliminato $name"
        fi
    fi
done <<EOF
$FILES
EOF

# Resti di backup interrotti (più vecchi di un giorno)
if [ "$DRY_RUN" -eq 0 ]; then
    find "$BACKUP_DIR" -maxdepth 1 \( -name '.work-*' -o -name '.*.partial' -o -name '.*.tmp' \) -mmin +1440 -exec rm -rf {} + 2>/dev/null || true
fi

if [ "$DRY_RUN" -eq 1 ]; then
    log "Retention (simulazione): ${kept} da conservare, ${removed} da eliminare (giornalieri $KEEP_DAILY, settimanali $KEEP_WEEKLY, mensili $KEEP_MONTHLY)."
else
    log "Retention: ${kept} conservati, ${removed} eliminati (giornalieri $KEEP_DAILY, settimanali $KEEP_WEEKLY, mensili $KEEP_MONTHLY)."
fi
