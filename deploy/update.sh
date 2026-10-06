#!/usr/bin/env bash
# Ночное обновление по cron (см. docs/deploy.md): если ветка release сдвинулась, проверяет её всеми тестами
# в отдельной копии и только потом ставит; если новая версия не запустилась, возвращает прежнюю.
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO"
take_lock

RETRY=0
[ "${1:-}" = "--retry" ] && RETRY=1
STAMP=$(date +%Y%m%d-%H%M%S)
LOG="$STATE/logs/$STAMP.log"
LOG_REL="deploy/state/logs/$STAMP.log"
STEP_OUT="$STATE/step.out"
CURRENT_STEP=""

log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG"; }

step() {
    CURRENT_STEP=$1
    shift
    log "==> $CURRENT_STEP"
    "$@" >"$STEP_OUT" 2>&1
    local code=$?
    cat "$STEP_OUT" >>"$LOG"
    [ "$code" -eq 0 ] || log "Шаг «$CURRENT_STEP» не прошёл (код $code)"
    return "$code"
}

finish() {
    ls -1t "$STATE"/logs/*.log 2>/dev/null | tail -n +31 | xargs -r rm --
    exit "$1"
}

fail_untouched() {
    write_status failed "$CURRENT_STEP" "$1 Сайт не тронут, работает прежняя версия. Эту версию ночная проверка больше не повторит — исправьте и отправьте новую в release." "$STEP_OUT"
    echo "$TARGET" >"$STATE/skip-release"
    finish 1
}

command -v python3 >/dev/null && command -v flock >/dev/null && command -v curl >/dev/null \
    || { log "Нужны python3, flock и curl"; exit 1; }

if ! step "Загрузка с GitHub" git fetch --quiet origin release; then
    write_status failed "$CURRENT_STEP" "Не удалось получить ветку release с GitHub. Сайт не тронут." "$STEP_OUT" status
    finish 1
fi
TARGET=$(git rev-parse FETCH_HEAD)
CURRENT=$(git rev-parse HEAD)
RELEASE_SHORT=$(git rev-parse --short "$TARGET")
RELEASE_SUBJECT=$(git log -1 --format=%s "$TARGET")

if [ "$TARGET" = "$CURRENT" ]; then
    log "Новой версии нет ($RELEASE_SHORT уже установлена)"
    [ -f "$STATE/result.json" ] && cp "$STATE/result.json" "$STATUS_DIR/status.json"
    rm -f "$LOG"
    finish 0
fi
if [ "$RETRY" -eq 0 ] && [ "$(cat "$STATE/skip-release" 2>/dev/null)" = "$TARGET" ]; then
    log "Версия $RELEASE_SHORT уже не прошла — пропускаю (deploy/update.sh --retry, чтобы попробовать снова)"
    [ -f "$STATE/result.json" ] && cp "$STATE/result.json" "$STATUS_DIR/status.json"
    rm -f "$LOG"
    finish 0
fi
log "Новая версия $RELEASE_SHORT: $RELEASE_SUBJECT (сейчас $(git rev-parse --short "$CURRENT"))"

check_server() {
    local free_kb
    free_kb=$(df -Pk "$REPO" | awk 'NR == 2 {print $4}')
    [ "$free_kb" -ge $((MIN_FREE_GB * 1024 * 1024)) ] \
        || { echo "На диске свободно $((free_kb / 1024 / 1024)) ГБ, нужно хотя бы $MIN_FREE_GB: docker system df покажет, что занимает место"; return 1; }
    [ -z "$(git status --porcelain --untracked-files=no)" ] \
        || { echo "На сервере изменены файлы проекта:"; git status --short --untracked-files=no; return 1; }
    [ -n "$(service_container db)" ] && [ -n "$(service_container backend)" ] && [ -n "$(service_container frontend)" ] \
        || { echo "Сайт сейчас не запущен — первый запуск делается вручную через ./start.sh"; return 1; }
}
step "Проверка сервера" check_server || fail_untouched "Сервер не готов к обновлению."

prepare_candidate() {
    git worktree remove --force "$CANDIDATE" 2>/dev/null
    rm -rf "$CANDIDATE"
    git worktree prune
    git worktree add --detach "$CANDIDATE" "$TARGET" || return 1
    grep -v '^COMPOSE_PROJECT_NAME=' .env >"$CANDIDATE/.env" && chmod 600 "$CANDIDATE/.env"
}
step "Подготовка отдельной копии" prepare_candidate || fail_untouched "Не удалось подготовить копию для проверки."
step "Модульные и интеграционные тесты" bash -c "cd '$CANDIDATE' && ./test.sh" || fail_untouched "Тесты не прошли."
if [ "$(env_value UPDATE_BROWSER_TESTS)" = "1" ]; then
    step "Браузерные тесты" bash -c "cd '$CANDIDATE' && ./e2e.sh" \
        || fail_untouched "Браузерные тесты не прошли. Снимки и отчёт: deploy/state/course-candidate/e2e/results."
else
    log "Браузерные тесты на сервере выключены (UPDATE_BROWSER_TESTS в .env) — их запускают перед выпуском: ./e2e.sh"
fi

undo_live() {
    git checkout --quiet -B release "$CURRENT"
    restore_images
}

fail_live() {
    local message=$1
    cp "$STEP_OUT" "$STATE/failed-step.out"
    undo_live >>"$LOG" 2>&1
    write_status failed "$CURRENT_STEP" "$message Сайт не тронут, работает прежняя версия. Эту версию ночная проверка больше не повторит." "$STATE/failed-step.out"
    echo "$TARGET" >"$STATE/skip-release"
    finish 1
}

step "Сохранение текущих образов" save_images || fail_untouched "Не удалось сохранить текущую версию для отката."
step "Переключение кода" git checkout --quiet -B release "$TARGET" || fail_live "Не удалось переключить код."
step "Сборка" docker compose build || fail_live "Сборка не удалась."
step "Проверка обновления базы" docker compose run --rm --no-deps -T --entrypoint python backend scripts/bootstrap_auth.py --dry-run \
    || fail_live "Обновление базы не проходит."

DUMP="pre-deploy/$STAMP.dump"
make_dump() {
    mkdir -p pre-deploy
    docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >"$DUMP" || { rm -f "$DUMP"; return 1; }
    docker compose exec -T db pg_restore --list <"$DUMP" >/dev/null || { rm -f "$DUMP"; return 1; }
    ls -1t pre-deploy/*.dump | tail -n +11 | xargs -r rm --
    echo "Копия базы: $DUMP"
}
step "Копия базы" make_dump || fail_live "Не удалось сохранить копию базы."

UPGRADES_BEFORE=$(db_sql "SELECT count(*) FROM schema_upgrades")
printf 'PREVIOUS=%s\nINSTALLED=%s\nDUMP=%s\nUPGRADES_BEFORE=%s\n' "$CURRENT" "$TARGET" "$DUMP" "$UPGRADES_BEFORE" >"$STATE/last-deploy"

if step "Запуск новой версии" start_version "$CURRENT" "$TARGET" && step "Проверка сайта" site_healthy; then
    rm -f "$STATE/skip-release"
    write_status ok "" "Установлена версия $RELEASE_SHORT."
    git worktree remove --force "$CANDIDATE" >>"$LOG" 2>&1
    docker image prune -f >>"$LOG" 2>&1
    docker builder prune -f --filter until=336h >>"$LOG" 2>&1
    log "Готово: работает $RELEASE_SHORT"
    finish 0
fi

FAILED_STEP=$CURRENT_STEP
{ cat "$STEP_OUT"; echo "--- журнал backend ---"; docker compose logs backend --tail 25 --no-color 2>&1; } >"$STATE/failed-step.out"
log "Новая версия не запустилась — возвращаю прежнюю"

UPGRADES_AFTER=$(db_sql "SELECT count(*) FROM schema_upgrades" 2>/dev/null || echo "?")
DB_NOTE=""
if [ "$UPGRADES_AFTER" != "$UPGRADES_BEFORE" ]; then
    if step "Возврат базы к копии" restore_dump "$DUMP"; then
        DB_NOTE=" База возвращена к копии перед обновлением."
    else
        DB_NOTE=" Базу вернуть не удалось."
    fi
fi

roll_back_code() { undo_live && start_version "$TARGET" "$CURRENT"; }
if step "Возврат прежней версии" roll_back_code \
    && step "Проверка сайта после отката" site_healthy; then
    write_status rolled_back "$FAILED_STEP" "Новая версия не запустилась, поэтому вернули прежнюю, и сайт работает.$DB_NOTE Эту версию ночная проверка больше не повторит." "$STATE/failed-step.out"
else
    write_status failed "$FAILED_STEP" "Новая версия не запустилась, и откат тоже не помог — сайт может не работать, нужна ручная проверка.$DB_NOTE" "$STATE/failed-step.out"
fi
echo "$TARGET" >"$STATE/skip-release"
mv "$STATE/last-deploy" "$STATE/last-deploy.undone"
finish 1
