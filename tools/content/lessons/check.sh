#!/bin/sh
# Проверка партии уроков одной командой: собирает предпросмотр, проигрывает каждый шаг с замками (как у ученика),
# сообщает о вылезающем, перекрытиях, ошибках и застрявших заданиях, рисует лист каждого урока.
#   tools/content/lessons/check.sh 15a2-xy,15a2-start [папка]     (или префикс: 15a2)
# Папка по умолчанию /tmp/lesson-check; в ней preview.html, слайды и <ключ>-sheet.png. Сначала смотреть листы.
set -e
keys=${1:?ключи уроков через запятую или префикс}
root=$(cd "$(dirname "$0")/../../.." && pwd)
dir=${2:-/tmp/lesson-check}
mkdir -p "$dir"
"$root/tools/content/lessons/preview.sh" "$keys" "$dir/preview.html" >/dev/null
cp "$root/tools/content/lessons/check/play_all.js" "$dir/"
only=$(case "$keys" in *-*) echo "$keys";; *) echo "";; esac)
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$dir:/w" mcr.microsoft.com/playwright:v1.49.0-jammy \
  sh -c "cd /tmp && npm i -s playwright@1.49.0 >/dev/null 2>&1 && cp /w/play_all.js /tmp/ && node /tmp/play_all.js /w/preview.html /w $only" 2>&1 | sort -u
ls "$dir"/*-sheet.png
