#!/usr/bin/env bash
# Funzioni condivise dagli script dell'host (installatore, agente di aggiornamento, update/backup/restore).
# Da includere con ". common.sh": non esegue nulla da sola.

# Esadecimale casuale di $1 byte (openssl se c'è, altrimenti /dev/urandom)
random_hex() {
    if command -v openssl >/dev/null 2>&1; then
        openssl rand -hex "$1"
    else
        head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'
        echo
    fi
}

# Password alfanumerica casuale di $1 caratteri (senza simboli: entra senza problemi in .env e nella shell)
random_password() {
    local out=""
    while [ "${#out}" -lt "$1" ]; do
        out="$out$(head -c 256 /dev/urandom | LC_ALL=C tr -dc 'A-Za-z0-9')"
    done
    printf '%s' "${out:0:$1}"
}

# --- File .env (KEY=valore, una chiave per riga; le righe con # sono commenti) ---

# Valore dell'ultima riga attiva KEY=... (senza virgolette esterne né CR finale)
env_get() {
    local file="$1" key="$2"
    [ -f "$file" ] || return 0
    ENV_KEY="$key" awk '
        BEGIN { k = ENVIRON["ENV_KEY"] "=" }
        index($0, k) == 1 { v = substr($0, length(k) + 1); found = 1 }
        END { if (found) { sub(/\r$/, "", v); if (v ~ /^".*"$/ || v ~ /^\047.*\047$/) v = substr(v, 2, length(v) - 2); print v } }
    ' "$file"
}

env_has() {
    local file="$1" key="$2"
    [ -f "$file" ] && grep -q "^${key}=" "$file"
}

# Imposta KEY=valore (sostituisce le righe attive esistenti, altrimenti aggiunge in fondo)
env_set() {
    local file="$1" key="$2" value="$3" tmp
    tmp="$file.tmp.$$"
    [ -f "$file" ] || : >"$file"
    ENV_KEY="$key" ENV_VALUE="$value" awk '
        BEGIN { k = ENVIRON["ENV_KEY"]; v = ENVIRON["ENV_VALUE"]; done = 0 }
        index($0, k "=") == 1 { print k "=" v; done = 1; next }
        { print }
        END { if (!done) print k "=" v }
    ' "$file" >"$tmp" && cat "$tmp" >"$file" && rm -f "$tmp"
}

# Aggiunge a $2 (.env) le chiavi attive di $1 (.env.example) che mancano, con i valori di default non segreti;
# per le chiavi *_SECRET e *_PASSWORD vuote genera un valore casuale. Non modifica mai le chiavi esistenti.
# Stampa i nomi delle chiavi aggiunte, uno per riga.
env_merge() {
    local example="$1" file="$2" line key value added=0
    [ -f "$example" ] || return 0
    [ -f "$file" ] || : >"$file"
    # Il file deve finire con un a capo prima di aggiungere
    if [ -s "$file" ] && [ -n "$(tail -c 1 "$file")" ]; then printf '\n' >>"$file"; fi
    while IFS= read -r line || [ -n "$line" ]; do
        line="${line%$'\r'}"
        case "$line" in
            [A-Z]*=*) ;;
            *) continue ;;
        esac
        key="${line%%=*}"
        value="${line#*=}"
        case "$key" in *[!A-Z0-9_]*) continue ;; esac
        if env_has "$file" "$key"; then continue; fi
        if [ -z "$value" ]; then
            case "$key" in
                *_SECRET) value="$(random_hex 48)" ;;
                *_PASSWORD) value="$(random_hex 24)" ;;
            esac
        fi
        if [ "$added" -eq 0 ]; then
            printf '\n# --- Chiavi aggiunte automaticamente (valori di default da .env.example) ---\n' >>"$file"
            added=1
        fi
        printf '%s=%s\n' "$key" "$value" >>"$file"
        printf '%s\n' "$key"
    done <"$example"
}

# --- Versioni ---

is_semver() { [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; }

# Vero se $1 > $2 (entrambe X.Y.Z)
semver_gt() {
    local -a a b
    local i
    IFS=. read -r -a a <<<"$1"
    IFS=. read -r -a b <<<"$2"
    for i in 0 1 2; do
        if ((10#${a[i]} > 10#${b[i]})); then return 0; fi
        if ((10#${a[i]} < 10#${b[i]})); then return 1; fi
    done
    return 1
}

# Primo X.Y.Z all'inizio di $1 (es. "0.2.0-rc.1" -> 0.2.0)
semver_core() { printf '%s' "$1" | grep -oE '^[0-9]+\.[0-9]+\.[0-9]+' | head -n 1; }

# --- Percorsi e docker compose dell'installazione ---

# Imposta PJPLAN_DIR (cartella dell'installazione), ENV_FILE e COMPOSE_FILE. $1 = cartella di default.
pj_init_paths() {
    PJPLAN_DIR="${PJPLAN_DIR:-$1}"
    PJPLAN_DIR="$(cd "$PJPLAN_DIR" 2>/dev/null && pwd)" || {
        echo "Cartella di installazione non trovata: ${PJPLAN_DIR:-$1}" >&2
        return 1
    }
    ENV_FILE="$PJPLAN_DIR/.env"
    COMPOSE_FILE="$PJPLAN_DIR/docker-compose.yml"
    export PJPLAN_DIR ENV_FILE COMPOSE_FILE
}

# Valore di configurazione: variabile d'ambiente, poi .env, poi default ($2)
pj_cfg() {
    local key="$1" default="${2:-}" value
    value="${!key:-}"
    if [ -z "$value" ]; then value="$(env_get "$ENV_FILE" "$key")"; fi
    printf '%s' "${value:-$default}"
}

# Cartella (assoluta) indicata da una chiave di .env: i percorsi relativi partono dalla cartella dell'installazione
pj_dir_setting() {
    local value
    value="$(pj_cfg "$1" "$2")"
    case "$value" in
        /*) printf '%s' "$value" ;;
        ./*) printf '%s/%s' "$PJPLAN_DIR" "${value#./}" ;;
        *) printf '%s/%s' "$PJPLAN_DIR" "$value" ;;
    esac
}

# docker compose sull'installazione (nome del progetto con PJPLAN_PROJECT)
pj_compose() {
    docker compose --project-directory "$PJPLAN_DIR" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" \
        ${PJPLAN_PROJECT:+-p "$PJPLAN_PROJECT"} "$@"
}

# JSON di GET /api/v1/health dall'interno del container dell'app (non passa dal proxy né dai certificati)
pj_app_health() {
    pj_compose exec -T app node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>r.text()).then(t=>{console.log(t)}).catch(()=>process.exit(1))" 2>/dev/null
}

# Versione riportata dall'app in esecuzione (vuota se non raggiungibile)
pj_app_version() {
    pj_app_health | grep -o '"version"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 | sed 's/.*:[[:space:]]*"\(.*\)"/\1/'
}

# Stato del container dell'app: "<stato>|<salute>|<riavvii>" (es. running|healthy|0) oppure "missing"
pj_app_state() {
    local cid
    cid="$(pj_compose ps -q app 2>/dev/null | head -n 1)"
    if [ -z "$cid" ]; then
        echo missing
        return 0
    fi
    docker inspect -f '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}|{{.RestartCount}}' "$cid" 2>/dev/null || echo missing
}

# Attende che l'app sia healthy (e, con $2, che riporti quella versione) entro $1 secondi.
# Stampa il motivo dell'errore su stderr; codice 0 = ok.
pj_wait_healthy() {
    local timeout="$1" expected="${2:-}" waited=0 state="" run health restarts version=""
    while [ "$waited" -le "$timeout" ]; do
        state="$(pj_app_state)"
        run="${state%%|*}"
        health="${state#*|}"
        health="${health%%|*}"
        restarts="${state##*|}"
        case "$run" in
            exited | dead)
                echo "the app container stopped (state: $run)" >&2
                return 1
                ;;
        esac
        if [ "$run" = "restarting" ] || { [[ "$restarts" =~ ^[0-9]+$ ]] && [ "$restarts" -ge 3 ]; }; then
            echo "the app container keeps restarting (restarts: $restarts)" >&2
            return 1
        fi
        if [ "$health" = "healthy" ]; then
            version="$(pj_app_version)"
            if [ -n "$version" ]; then
                if [ -z "$expected" ] || [ "$version" = "$expected" ]; then return 0; fi
                echo "the app reports version '$version' instead of '$expected'" >&2
                return 1
            fi
        fi
        sleep 3
        waited=$((waited + 3))
    done
    echo "the app did not become healthy within ${timeout}s (state: ${state:-unknown})" >&2
    return 1
}

# Ultima release pubblicata (senza prerelease): stampa X.Y.Z. $1 = repository owner/nome, $2 = token facoltativo
pj_latest_release() {
    local repo="$1" token="${2:-}" body tag
    body="$(
        {
            [ -z "$token" ] || printf 'header = "Authorization: Bearer %s"\n' "$token"
            printf 'header = "Accept: application/vnd.github+json"\n'
            printf 'header = "User-Agent: pjplan-installer"\n'
            printf 'url = "https://api.github.com/repos/%s/releases/latest"\n' "$repo"
        } | curl -fsSL --connect-timeout 15 --max-time 60 -K - 2>/dev/null
    )" || return 1
    tag="$(printf '%s' "$body" | grep -o '"tag_name"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 | sed 's/.*:[[:space:]]*"v\{0,1\}\(.*\)"/\1/')"
    is_semver "$tag" || return 1
    printf '%s' "$tag"
}

# Scarica il bundle di deploy (tar.gz) della versione $2 del repository $1 in $3. $4 = token facoltativo.
# Con il token (repository privato) passa dall'API delle release; senza, dall'URL pubblico.
pj_download_bundle() {
    local repo="$1" version="$2" out="$3" token="${4:-}" name asset_url meta
    name="pjplan-deploy-$version.tar.gz"
    if [ -z "$token" ]; then
        curl -fsSL --retry 2 --connect-timeout 15 --max-time 600 -o "$out" \
            "https://github.com/$repo/releases/download/v$version/$name"
        return $?
    fi
    meta="$(
        {
            printf 'header = "Authorization: Bearer %s"\n' "$token"
            printf 'header = "Accept: application/vnd.github+json"\n'
            printf 'header = "User-Agent: pjplan-installer"\n'
            printf 'url = "https://api.github.com/repos/%s/releases/tags/v%s"\n' "$repo" "$version"
        } | curl -fsSL --connect-timeout 15 --max-time 60 -K -
    )" || return 1
    # Nell'oggetto di ogni asset "url" precede "name" (JSON formattato dell'API di GitHub)
    asset_url="$(printf '%s\n' "$meta" | awk -v n="$name" '
        /"url": *"https:\/\/api.github.com\/repos\/[^"]*\/releases\/assets\/[0-9]+"/ { match($0, /"https:[^"]*"/); u = substr($0, RSTART + 1, RLENGTH - 2) }
        $0 ~ "\"name\": *\"" n "\"" { print u; exit }
    ')"
    [ -n "$asset_url" ] || return 1
    {
        printf 'header = "Authorization: Bearer %s"\n' "$token"
        printf 'header = "Accept: application/octet-stream"\n'
        printf 'header = "User-Agent: pjplan-installer"\n'
        printf 'url = "%s"\n' "$asset_url"
    } | curl -fsSL --retry 2 --connect-timeout 15 --max-time 600 -o "$out" -K -
}

# Estrae un bundle (tar.gz) in $2 solo se contiene esclusivamente le voci ammesse (niente percorsi assoluti o "..",
# mai .env, updater/ o backups/). Stampa il motivo su stderr in caso di rifiuto.
pj_extract_bundle() {
    local archive="$1" dest="$2" entry top
    while IFS= read -r entry; do
        case "$entry" in
            /* | ../* | */../* | *..)
                echo "bundle rejected: unsafe path '$entry'" >&2
                return 1
                ;;
        esac
        top="${entry#./}"
        top="${top%%/*}"
        case "$top" in
            docker-compose.yml | docker-compose.build.yml | .env.example | CHANGELOG.md | VERSION | deploy) ;;
            *)
                echo "bundle rejected: unexpected entry '$entry'" >&2
                return 1
                ;;
        esac
    done < <(tar -tzf "$archive")
    tar -xzf "$archive" -C "$dest" --no-same-owner
}
