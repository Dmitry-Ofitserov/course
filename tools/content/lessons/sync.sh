#!/bin/bash
# Дешёвая проверка: не изменили ли другие чаты файлы, от которых зависит работа над заданием.
# sync.sh <NN> [--mark]   без флага: показать, что изменилось с прошлой метки (и поставить новую); --mark: только поставить метку.
cd "$(dirname "$0")/../../.." || exit 1
N=${1:?номер задания}
SNAP=/tmp/lesson-sync-$N
FILES="frontend/src/lessons/engine.js frontend/src/lessons/kit15.js frontend/src/lessons/lessons.css frontend/src/lessons/index.js
docs/content/tutor-rules.md docs/content/task-$N.md .claude/skills/fill-task/2-lessons.md tools/content/lessons/lesson-template.js
tools/content/lessons/check/play_all.js"
mark() { rm -rf "$SNAP"; mkdir -p "$SNAP"; for f in $FILES; do [ -f "$f" ] && mkdir -p "$SNAP/$(dirname "$f")" && cp "$f" "$SNAP/$f"; done; }
if [ "$2" = "--mark" ] || [ ! -d "$SNAP" ]; then mark; echo "метка поставлена"; exit 0; fi
any=0
for f in $FILES; do
  [ -f "$f" ] || continue
  if [ ! -f "$SNAP/$f" ]; then echo "== $f: новый файл"; any=1; continue; fi
  if ! cmp -s "$f" "$SNAP/$f"; then
    any=1; echo "== $f: +$(diff "$SNAP/$f" "$f" | grep -c '^>') -$(diff "$SNAP/$f" "$f" | grep -c '^<') строк"
    diff -u "$SNAP/$f" "$f" | grep '^[+-]' | grep -v '^\(+++\|---\)' | cut -c1-160 | head -25
  fi
done
echo "== чужие правки в файлах уроков (git, не закоммичено):"
git status --short frontend/src/lessons | head -20
[ $any = 0 ] && echo "общие файлы без изменений"
mark
