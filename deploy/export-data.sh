#!/bin/sh
# Локально: выгружает базу и загруженные файлы для переноса на сервер.
#   ./deploy/export-data.sh            → deploy/out/course.dump и deploy/out/uploads.tar.gz
set -e
cd "$(dirname "$0")/.."
mkdir -p deploy/out
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > deploy/out/course.dump
tar -czf deploy/out/uploads.tar.gz -C backend uploads
ls -lh deploy/out
echo "Скопируйте на сервер: scp deploy/out/* <user>@<server>:~/course/deploy/out/"
