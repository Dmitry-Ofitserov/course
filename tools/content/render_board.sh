#!/bin/sh
# Читает JSON доски ({objects, stage}) из stdin и печатает HTML слайда — тем же renderBoardHtml, что и редактор.
# Нужен образ course-fe-deps: docker build --target deps -t course-fe-deps frontend
set -e
root=$(cd "$(dirname "$0")/../.." && pwd)
docker run --rm -i -v "$root/frontend:/host:ro" course-fe-deps sh -c '
cp -r /host/src /host/tsconfig.json /app/ && cd /app &&
npx esbuild src/lib/utils/slideBoard.ts --bundle --platform=node --format=cjs --alias:@=./src --log-level=error --outfile=/tmp/slideBoard.cjs &&
node -e "
const { renderBoardHtml } = require(\"/tmp/slideBoard.cjs\");
let raw = \"\";
process.stdin.on(\"data\", (chunk) => { raw += chunk; });
process.stdin.on(\"end\", () => { process.stdout.write(renderBoardHtml(JSON.parse(raw))); });
"'
