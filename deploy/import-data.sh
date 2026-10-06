#!/bin/sh
# На сервере, один раз, до первого ./start.sh: загружает перенесённую базу и файлы.
#   ./deploy/import-data.sh            (ждёт deploy/out/course.dump и deploy/out/uploads.tar.gz)
set -e
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Сначала создайте .env (см. .env.example)"; exit 1; }
[ -f deploy/out/course.dump ] && [ -f deploy/out/uploads.tar.gz ] || { echo "Нет deploy/out/course.dump или uploads.tar.gz"; exit 1; }
PUBLIC_URL=$(grep -E '^PUBLIC_URL=' .env | cut -d= -f2-)
case "$PUBLIC_URL" in https://*) ;; *) echo "PUBLIC_URL в .env должен начинаться с https://"; exit 1 ;; esac

docker compose up -d db
until docker compose exec -T db sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null 2>&1; do sleep 1; done
if [ "$(docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT to_regclass('"'"'public.users'"'"') IS NOT NULL"')" = "t" ]; then
    echo "В базе уже есть данные — импорт остановлен, чтобы ничего не затереть."
    exit 1
fi
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error' < deploy/out/course.dump
mkdir -p backend
tar -xzf deploy/out/uploads.tar.gz -C backend
docker compose build backend
docker compose run --rm --no-deps backend python scripts/rewrite_urls.py http://localhost/backend "$PUBLIC_URL/backend"
docker compose run --rm --no-deps backend python scripts/rewrite_urls.py http://localhost:8000 "$PUBLIC_URL/backend"
echo "Готово. Теперь ./start.sh"
