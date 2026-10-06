#!/bin/sh
set -e

cd "$(dirname "$0")"

cleanup() {
    docker compose -f docker-compose.test.yml down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "==> Модульные тесты (внутри сборки образов)"
docker compose build backend frontend

echo "==> Интеграционные тесты (песочница docker-compose.test.yml)"
mkdir -p backend/uploads backend/backups
docker compose -f docker-compose.test.yml run --rm --build tests \
    python -m pytest tests/integration -p no:cacheprovider -W ignore::DeprecationWarning "$@"

echo "==> Все тесты пройдены"
