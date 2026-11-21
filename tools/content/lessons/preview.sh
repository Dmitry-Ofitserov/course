#!/bin/sh
# Предпросмотр набора интерактивных уроков одной HTML-страницей — из тех же модулей, что и на сайте.
#   tools/content/lessons/preview.sh 15a2 [out.html]
# Берёт frontend/src/lessons/engine.js + модуль набора (по SETS в index.js) + lessons.css, собирает esbuild
# в образе course-fe-deps (docker build --target deps -t course-fe-deps frontend) и пишет страницу
# с переключателем уроков. Её публикуют артефактом для репетитора; правки — только в модулях.
set -e
set_key=${1:?набор уроков, например 15a2}
root=$(cd "$(dirname "$0")/../../.." && pwd)
out=${2:-$root/tools/content/lessons/preview-$set_key.html}
module=$(sed -n "s|^ *'$set_key': () => import('./\([a-z0-9]*\)').*|\1|p" "$root/frontend/src/lessons/index.js")
[ -n "$module" ] || { echo "набор $set_key не найден в frontend/src/lessons/index.js" >&2; exit 1; }
js=$(docker run --rm -v "$root/frontend/src/lessons:/lessons:ro" course-fe-deps sh -c "
cat > /tmp/entry.js <<EOF
import { mountLesson } from '/lessons/engine.js';
import { lessons } from '/lessons/$module.js';
window.PREVIEW = { mountLesson, lessons };
EOF
node_modules/.bin/esbuild /tmp/entry.js --bundle --format=iife --minify-syntax --log-level=error")
title="Уроки $set_key"
{
cat <<EOF
<title>Уроки $set_key</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400..900&family=JetBrains+Mono:wght@400..800&family=Unbounded:wght@400..900&display=swap">
<style>
:root { --pv-bg: #eef0f4; --pv-ink: #141a2a; --pv-tab: #ffffff; --pv-on: #fde68a; color-scheme: light; }
body { background: var(--pv-bg); color: var(--pv-ink); font-family: "Golos Text", Arial, sans-serif; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); padding-block: 12px; }
.pv-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
.pv-top h1 { font: 700 16px Unbounded, "Golos Text", sans-serif; margin: 0 12px 0 0; }
.pv-top button { font: 600 13px "Golos Text", sans-serif; border: 2px solid var(--pv-ink); border-radius: 8px; background: var(--pv-tab); padding: 5px 10px; cursor: pointer; box-shadow: 2px 2px 0 var(--pv-ink); color: var(--pv-ink); }
.pv-top button.on { background: var(--pv-on); }
.pv-top label { font-size: 13px; display: flex; gap: 6px; align-items: center; margin-left: auto; }
#host { height: calc(100vh - 80px); min-height: 420px; display: flex; flex-direction: column; }
EOF
sed 's|url(/fonts/|url(https://clickstudy.ru/fonts/|g' "$root/frontend/src/lessons/lessons.css"
cat <<EOF
</style>
<div class="pv-top"><h1>$title</h1><span id="tabs" style="display:contents"></span><label><input type="checkbox" id="free"> свободный переход по шагам</label></div>
<div id="host"></div>
<script>
$js
</script>
<script>
(function () {
  var P = window.PREVIEW, keys = Object.keys(P.lessons), tabs = document.getElementById('tabs'), host = document.getElementById('host'), free = document.getElementById('free');
  var saved = {}, cur = keys[0];
  try { cur = keys.indexOf(location.hash.slice(1)) >= 0 ? location.hash.slice(1) : keys[0]; } catch (e) {}
  function mount() {
    host.innerHTML = '';
    var l = P.lessons[cur];
    P.mountLesson(host, l, { saved: saved[cur] || null, tags: l.tags || [], free: free.checked, afterLabel: 'Следующий урок →',
      onSave: function (p) { saved[cur] = p; },
      onAfter: function () { var i = keys.indexOf(cur); if (i < keys.length - 1) pick(keys[i + 1]); } });
    tabs.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === cur); });
  }
  function pick(k) { cur = k; try { history.replaceState(null, '', '#' + k); } catch (e) {} mount(); }
  keys.forEach(function (k, i) { var b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = (i + 1) + '. ' + P.lessons[k].title; b.onclick = function () { pick(k); }; tabs.appendChild(b); });
  free.onchange = mount;
  mount();
})();
</script>
EOF
} > "$out"
echo "$out"
