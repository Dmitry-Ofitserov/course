#!/bin/sh
set -e

cd "$(dirname "$0")"

export E2E_UID="$(id -u)" E2E_GID="$(id -g)"
cleanup() {
    docker compose -f docker-compose.e2e.yml down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

mkdir -p e2e/results
echo "==> Браузерные тесты (песочница docker-compose.e2e.yml)"
docker compose -f docker-compose.e2e.yml build
docker compose -f docker-compose.e2e.yml run --rm e2e "$@"
echo "==> Браузерные тесты пройдены"
