#!/usr/bin/env bash
# Ручной откат к версии, которая работала до последнего обновления (deploy/update.sh).
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO"
take_lock

YES=0
[ "${1:-}" = "--yes" ] && YES=1

die() { echo "$*"; exit 1; }

[ -f "$STATE/last-deploy" ] || die "Нет сведений о последнем обновлении — откатывать нечего."
source "$STATE/last-deploy"
[ "$(git rev-parse HEAD)" = "$INSTALLED" ] \
    || die "Сейчас работает не та версия, что поставило последнее обновление — откат не выполнен."
[ -s "$STATE/images" ] || die "Нет сохранённых образов прежней версии."

UPGRADES_NOW=$(db_sql "SELECT count(*) FROM schema_upgrades") || die "База не отвечает."
RESTORE_DB=0
[ "$UPGRADES_NOW" != "$UPGRADES_BEFORE" ] && RESTORE_DB=1

echo "Сейчас: $(git log -1 --format='%h %s' "$INSTALLED")"
echo "Вернётся: $(git log -1 --format='%h %s' "$PREVIOUS")"
if [ "$RESTORE_DB" -eq 1 ]; then
    echo ""
    echo "Новая версия изменила структуру базы, прежняя с такой базой не запустится."
    echo "База будет возвращена к копии $DUMP — всё, что сделано на сайте после обновления, пропадёт."
else
    echo "База не менялась — все данные останутся."
fi
if [ "$YES" -eq 0 ]; then
    printf "Откатить? [y/N] "
    read -r answer
    case "$answer" in y | Y | д | Д) ;; *) die "Отменено." ;; esac
fi

if [ "$RESTORE_DB" -eq 1 ]; then
    restore_dump "$DUMP" || die "Не удалось вернуть базу — сайт остановлен, нужна ручная проверка."
fi
git checkout --quiet -B release "$PREVIOUS" || die "Не удалось переключить код."
echo "$INSTALLED" >"$STATE/skip-release"
mv "$STATE/last-deploy" "$STATE/last-deploy.undone"
RELEASE_SHORT=$(git rev-parse --short "$PREVIOUS")
RELEASE_SUBJECT=$(git log -1 --format=%s "$PREVIOUS")
restore_images
if ! start_version "$INSTALLED" "$PREVIOUS" || ! site_healthy; then
    write_status failed "Ручной откат" "Прежняя версия возвращена вручную, но сайт не отвечает — нужна ручная проверка."
    die "Прежняя версия возвращена, но сайт не отвечает — нужна ручная проверка (docker compose logs backend)."
fi
write_status ok "" "Вручную возвращена версия $RELEASE_SHORT."
echo "Готово: работает $RELEASE_SHORT. Ночное обновление не будет ставить $(git rev-parse --short "$INSTALLED") снова — исправьте и отправьте новую версию в release."
