REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
STATE="$REPO/deploy/state"
STATUS_DIR="$REPO/deploy/status"
CANDIDATE="$STATE/course-candidate"
HEALTH_TIMEOUT=${HEALTH_TIMEOUT:-180}
MIN_FREE_GB=${MIN_FREE_GB:-4}
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"

mkdir -p "$STATE/logs" "$STATUS_DIR"

take_lock() {
    exec 9>"$STATE/update.lock"
    flock -n 9 || { echo "Обновление или откат уже выполняется"; exit 0; }
}

env_value() {
    grep -E "^$1=" "$REPO/.env" 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d "\"'"
}

public_url() {
    local url
    url=$(env_value PUBLIC_URL)
    echo "${url:-http://localhost}"
}

site_healthy() {
    local url scheme rest hostport host port deadline backend
    backend="http://127.0.0.1:$(env_value BACKEND_PORT | grep . || echo 8000)/"
    url=$(public_url)
    url=${url%/}
    scheme=${url%%://*}
    rest=${url#*://}
    hostport=${rest%%/*}
    host=${hostport%%:*}
    if [ "$hostport" != "$host" ]; then
        port=${hostport##*:}
    elif [ "$scheme" = "https" ]; then
        port=443
    else
        port=80
    fi
    deadline=$((SECONDS + HEALTH_TIMEOUT))
    while [ "$SECONDS" -lt "$deadline" ]; do
        if curl -fs -o /dev/null --max-time 10 "$backend" \
            && curl -fs -o /dev/null --max-time 30 --resolve "$host:$port:127.0.0.1" "$url/login" \
            && curl -fs -o /dev/null --max-time 10 --resolve "$host:$port:127.0.0.1" "$url/backend/"; then
            echo "Сайт отвечает: $url"
            return 0
        fi
        sleep 3
    done
    echo "Сайт не ответил за $HEALTH_TIMEOUT с: $url"
    return 1
}

service_container() {
    docker compose ps -q "$1" 2>/dev/null
}

save_images() {
    local service container name
    : >"$STATE/images"
    for service in backend frontend; do
        container=$(service_container "$service")
        [ -n "$container" ] || { echo "Контейнер $service не запущен"; return 1; }
        name=$(docker inspect -f '{{.Config.Image}}' "$container")
        name=${name%%:*}
        docker tag "$(docker inspect -f '{{.Image}}' "$container")" "$name:previous" || return 1
        echo "$name" >>"$STATE/images"
        echo "Образ $name сохранён как $name:previous"
    done
}

restore_images() {
    local name
    while read -r name; do
        [ -n "$name" ] && docker tag "$name:previous" "$name:latest" && echo "Образ $name возвращён"
    done <"$STATE/images"
}

db_sql() {
    docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$1"' sh "$1"
}

restore_dump() {
    local dump=$1
    [ -s "$dump" ] || { echo "Копия базы $dump не найдена"; return 1; }
    docker compose exec -T db pg_restore --list <"$dump" >/dev/null || { echo "Копия базы $dump повреждена"; return 1; }
    docker compose stop backend frontend || return 1
    docker compose exec -T db sh -c 'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" -T template0 "$POSTGRES_DB"' || return 1
    docker compose exec -T db sh -c 'pg_restore --no-owner --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <"$dump" || return 1
    echo "База возвращена к копии $dump"
}

start_version() {
    local from=$1 to=$2
    docker compose up -d || return 1
    if [ -n "$from" ] && ! git diff --quiet "$from" "$to" -- Caddyfile; then
        docker compose up -d --force-recreate caddy || return 1
    fi
}

write_status() {
    local state=$1 step=$2 message=$3 tail_file=${4:-} targets=${5:-both}
    STATE_V=$state STEP_V=$step MESSAGE_V=$message TAIL_FILE=$tail_file \
    RELEASE_V=${RELEASE_SHORT:-} SUBJECT_V=${RELEASE_SUBJECT:-} LOG_V=${LOG_REL:-} \
    python3 - "$STATUS_DIR/status.json" "$([ "$targets" = both ] && echo "$STATE/result.json")" <<'EOF'
import datetime, json, os, re, sys
tail = ""
path = os.environ.get("TAIL_FILE")
if path and os.path.exists(path):
    with open(path, encoding="utf-8", errors="replace") as handle:
        lines = handle.read().splitlines()
    tail = "\n".join(re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", line) for line in lines[-40:]).strip()
data = {
    "state": os.environ["STATE_V"],
    "at": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
    "release": os.environ.get("RELEASE_V") or None,
    "subject": os.environ.get("SUBJECT_V") or None,
    "step": os.environ.get("STEP_V") or None,
    "message": os.environ.get("MESSAGE_V") or None,
    "tail": tail or None,
    "log": os.environ.get("LOG_V") or None,
}
for target in filter(None, sys.argv[1:]):
    temporary = target + ".tmp"
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=1)
    os.chmod(temporary, 0o644)
    os.replace(temporary, target)
EOF
}
