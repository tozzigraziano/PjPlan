#!/bin/sh
# Test della retention (prune.sh) con archivi finti: sh deploy/backup/test-prune.sh
# Richiede GNU date (Linux, container dell'app, runner GitHub).
set -eu

DIR="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
FAILURES=0

make_archive() { # <AAAAMMGG> [suffisso] [senza-checksum]
    _name="pjplan-backup-$1T030000Z${2:-}.tar"
    : >"$WORK/$_name"
    [ -n "${3:-}" ] || : >"$WORK/$_name.sha256"
}

reset_dir() {
    rm -rf "$WORK"
    mkdir -p "$WORK"
    d="2026-06-01"
    while [ "$d" != "2026-12-29" ]; do
        make_archive "$(printf '%s' "$d" | tr -d -)"
        d="$(date -u -d "$d + 1 day" +%F)"
    done
}

list_kept() { find "$WORK" -maxdepth 1 -name '*.tar' -printf '%f\n' | LC_ALL=C sort | sed -e 's/^pjplan-backup-//' -e 's/T030000Z.*\.tar$//' | tr '\n' ' '; }

check() { # <descrizione> <atteso> <ottenuto>
    if [ "$2" = "$3" ]; then
        echo "OK    $1"
    else
        echo "FAIL  $1"
        echo "  atteso:   $2"
        echo "  ottenuto: $3"
        FAILURES=$((FAILURES + 1))
    fi
}

export BACKUP_DIR="$WORK"

# 1) Retention di default 7/4/6: ultimi 7 giorni + ultimo di ognuna delle ultime 4 settimane ISO + ultimo di ognuno degli ultimi 6 mesi
reset_dir
make_archive 20261228 -pre-update            # secondo backup dello stesso giorno: non è il più recente del giorno
make_archive 20260301 "" nosum               # senza checksum: ignorato, mai toccato
sh "$DIR/prune.sh" >/dev/null
EXPECTED="20260301 20260731 20260831 20260930 20261031 20261130 20261213 20261220 20261222 20261223 20261224 20261225 20261226 20261227 20261228 "
check "retention 7/4/6" "$EXPECTED" "$(list_kept)"
check "i checksum seguono gli archivi" "$(ls "$WORK"/*.tar | wc -l | tr -d ' ')" "$(($(ls "$WORK"/*.sha256 | wc -l) + 1))"

# 2) Il backup più recente non viene mai eliminato, neppure con retention a zero
reset_dir
BACKUP_KEEP_DAILY=0 BACKUP_KEEP_WEEKLY=0 BACKUP_KEEP_MONTHLY=0 sh "$DIR/prune.sh" >/dev/null
check "mai eliminare l'ultimo valido" "20261228 " "$(list_kept)"

# 3) --dry-run non cancella nulla
reset_dir
BEFORE="$(list_kept)"
sh "$DIR/prune.sh" --dry-run >/dev/null
check "dry-run" "$BEFORE" "$(list_kept)"

# 4) Valori non validi
if BACKUP_KEEP_DAILY=abc sh "$DIR/prune.sh" >/dev/null 2>&1; then
    echo "FAIL  valore non numerico accettato"
    FAILURES=$((FAILURES + 1))
else
    echo "OK    valore non numerico rifiutato"
fi

# 5) Cartella vuota
rm -rf "$WORK"
mkdir -p "$WORK"
sh "$DIR/prune.sh" >/dev/null && echo "OK    cartella vuota"

[ "$FAILURES" -eq 0 ] || exit 1
echo "Tutti i test di retention sono passati."
