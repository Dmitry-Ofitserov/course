#!/bin/sh
set -e

if [ "$(id -u)" = "0" ]; then
    mkdir -p /app/uploads /app/backups
    chown -R app:app /app/uploads /app/backups
    export HOME=/home/app
    exec setpriv --reuid=app --regid=app --init-groups "$0" "$@"
fi

python scripts/bootstrap_auth.py

exec "$@"
