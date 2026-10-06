#!/bin/sh
set -e

cd "$(dirname "$0")"

if [ "$1" = "--skip-tests" ]; then
    echo "Тесты пропущены (--skip-tests)"
else
    ./test.sh || { echo ""; echo "Тесты не прошли — ничего не развёрнуто, работают прежние контейнеры."; exit 1; }
fi

docker compose build

if [ -n "$(docker compose ps -q db 2>/dev/null)" ]; then
    docker compose run --rm --no-deps -T --entrypoint python backend scripts/bootstrap_auth.py --dry-run \
        || { echo ""; echo "Обновление базы не проходит — ничего не развёрнуто, работают прежние контейнеры."; exit 1; }
    mkdir -p pre-deploy
    dump="pre-deploy/$(date +%Y%m%d-%H%M%S).dump"
    docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$dump" \
        || { rm -f "$dump"; echo "Не удалось сохранить копию базы — ничего не развёрнуто."; exit 1; }
    echo "Копия базы перед обновлением: $dump"
    ls -1t pre-deploy/*.dump | tail -n +11 | xargs -r rm --
fi

docker compose up -d

PUBLIC_URL=$(grep -E '^PUBLIC_URL=' .env 2>/dev/null | cut -d= -f2-)
echo ""
echo "Сайт: ${PUBLIC_URL:-http://localhost}"
