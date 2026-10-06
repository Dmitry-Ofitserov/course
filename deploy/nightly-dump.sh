#!/bin/sh
# На сервере по cron (см. docs/deploy.md): дамп базы и копия файлов вне docker, 14 дней.
# Если задан RCLONE_REMOTE (например yadisk:course-backups), всё копируется и туда.
set -e
cd "$(dirname "$0")/.."
DEST=${BACKUP_DIR:-/var/backups/course}
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p "$DEST/db" "$DEST/uploads"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DEST/db/course-$STAMP.dump"
find "$DEST/db" -name 'course-*.dump' -mtime +14 -delete
rsync -a --delete backend/uploads/ "$DEST/uploads/"
rsync -a backend/backups/ "$DEST/app-backups/"
if [ -n "$RCLONE_REMOTE" ]; then
    rclone sync "$DEST" "$RCLONE_REMOTE" --quiet
fi
