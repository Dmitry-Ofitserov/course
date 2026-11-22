// Движок интерактивных уроков: рисование на слайде 960×540, анимации с отменой, переходы, викторины, итоги и оценка урока.
// Уроки задания лежат в своих модулях (task15a1.js) и берут отсюда всё общее; index.js связывает ключ урока с модулем.
/* eslint-disable */
export var NS = 'http://www.w3.org/2000/svg';
/* ---------- helpers ---------- */
export function S(tag, a, p) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
export function T(p, x, y, txt, a) { var t = S('text', Object.assign({ x: x, y: y }, a || {}), p); t.textContent = txt; return t; }
export function H(tag, cls, html, p) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (p) p.appendChild(e); return e; }
export function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
export function esc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
export function num(v) { v = Math.round(v * 10) / 10; if (v === 0) v = 0; return (v < 0 ? '−' : '') + String(Math.abs(v)).replace('.', ','); }
export function at(el, x, y, w, h) { el.style.left = x + 'px'; el.style.top = y + 'px'; if (w != null) el.style.width = w + 'px'; if (h != null) el.style.height = h + 'px'; return el; }
export function panel(p, x, y, w, h, role, tab) { var e = at(H('div', 'pn' + (role ? ' ' + role : ''), null, p), x, y, w, h); if (tab) H('div', 'tab', tab, e); return e; }
export function txt(p, html, top) { var e = H('div', 'txt', html, p); if (top != null) e.style.top = top + 'px'; return e; }
export function eq(p, text, cls) { return H('div', 'eq' + (cls ? ' ' + cls : ''), text, p); }
export var PLAY = '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
export function sbtn(p, x, y, w, label) { var b = at(H('button', 'sbtn', PLAY + '<span>' + label + '</span>', p), x, y, w); b.type = 'button'; return b; }
export function pos(el, s) { var r = el.getBoundingClientRect(), q = s.getBoundingClientRect(), k = q.width / 960; return { x: (r.left - q.left) / k, y: (r.top - q.top) / k, w: r.width / k, h: r.height / k }; }
/* ---------- animation runtime: every slide change or replay cancels what was running ---------- */
export var RUN = 0, STOP = { stop: true };
export function ctx(instant) { var id = RUN; return { instant: instant, alive: function () { return id === RUN; } }; }
export function swallow(e) { if (e !== STOP) console.error(e); }
export function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
export function wait(c, ms) {
  if (!c.alive()) return Promise.reject(STOP);
  if (c.instant) return Promise.resolve();
  return new Promise(function (res, rej) { setTimeout(function () { if (c.alive()) res(); else rej(STOP); }, ms); });
}
export function tween(c, ms, fn) {
  if (!c.alive()) return Promise.reject(STOP);
  if (c.instant) { fn(1); return Promise.resolve(); }
  return new Promise(function (res, rej) {
    var t0 = performance.now();
    function step(now) { if (!c.alive()) { rej(STOP); return; } var t = Math.min(1, (now - t0) / ms); fn(t); if (t < 1) requestAnimationFrame(step); else res(); }
    requestAnimationFrame(step);
  });
}
export function fly(c, s, from, to, text, cls, ms) {
  if (c.instant) return Promise.resolve();
  var a = pos(from, s), b = pos(to, s), w = 40, h = 30;
  var e = at(H('div', 'fly' + (cls ? ' ' + cls : ''), esc(text), s), 0, 0, w, h);
  var ax = a.x + a.w / 2 - w / 2, ay = a.y + a.h / 2 - h / 2, bx = b.x + b.w / 2 - w / 2, by = b.y + b.h / 2 - h / 2;
  e.style.transform = 'translate(' + ax + 'px,' + ay + 'px)';
  return tween(c, ms, function (t) { var k = ease(t); e.style.transform = 'translate(' + (ax + (bx - ax) * k) + 'px,' + (ay + (by - ay) * k - Math.sin(Math.PI * t) * 26) + 'px)'; })
    .then(function () { e.remove(); }, function (err) { e.remove(); throw err; });
}
/* ---------- graphs, number lines, tables ---------- */
export var gid = 0;
export function graph(p, x, y, w, h, o) {
  o = o || {};
  var xr = o.xr || [-0.5, 6.5], yr = o.yr || [-6, 10], pl = 34, pr = 14, pt = 8, pb = 22;
  var svg = S('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h, class: 'gr' }, p); svg.style.left = x + 'px'; svg.style.top = y + 'px';
  var X = function (v) { return pl + (v - xr[0]) / (xr[1] - xr[0]) * (w - pl - pr); };
  var Y = function (v) { return pt + (yr[1] - v) / (yr[1] - yr[0]) * (h - pt - pb); };
  var id = 'cp' + (++gid), cp = S('clipPath', { id: id }, S('defs', {}, svg));
  S('rect', { x: pl, y: pt, width: w - pl - pr, height: h - pt - pb }, cp);
  var clip = { 'clip-path': 'url(#' + id + ')' };
  var g = { svg: svg, X: X, Y: Y, xr: xr, yr: yr, top: pt, bot: h - pb };
  g.bg = S('g', clip, svg);
  var grid = S('g', {}, svg);
  for (var i = Math.ceil(xr[0]); i <= xr[1]; i++) { S('line', { x1: X(i), x2: X(i), y1: pt, y2: h - pb, class: 'gl' }, grid); T(grid, X(i), h - pb + 12, i, { 'text-anchor': 'middle' }); }
  var step = o.ystep || 2;
  for (var j = Math.ceil(yr[0] / step) * step; j <= yr[1]; j += step) { S('line', { x1: pl, x2: w - pr, y1: Y(j), y2: Y(j), class: 'gl' }, grid); T(grid, pl - 6, Y(j), num(j), { 'text-anchor': 'end' }); }
  S('line', { x1: pl, x2: w - pr, y1: Y(0), y2: Y(0), class: 'ax' }, svg);
  S('line', { x1: X(0), x2: X(0), y1: pt, y2: h - pb, class: 'ax' }, svg);
  T(svg, w - pr - 3, Y(0) - 10, 'x', { 'text-anchor': 'end', style: 'fill:#141a2a;font-size:13px' });
  T(svg, X(0) + 9, pt + 7, 'y', { style: 'fill:#141a2a;font-size:13px' });
  g.curves = S('g', clip, svg); g.dots = S('g', {}, svg); g.over = S('g', {}, svg);
  return g;
}
export function pathD(g, fn) {
  // только видимая часть (плюс точка за краем): иначе отрисовка «тратит» время на невидимые хвосты
  var n = 200, lo = g.yr[0] - 1, hi = g.yr[1] + 1, pts = [];
  for (var i = 0; i <= n; i++) { var x = g.xr[0] + (g.xr[1] - g.xr[0]) * i / n; pts.push([x, fn(x)]); }
  var a = 0, b = n;
  while (a < n && (pts[a][1] < lo || pts[a][1] > hi)) a++;
  while (b > a && (pts[b][1] < lo || pts[b][1] > hi)) b--;
  a = Math.max(0, a - 1); b = Math.min(n, b + 1);
  var d = '';
  for (var j = a; j <= b; j++) d += (j === a ? 'M' : 'L') + g.X(pts[j][0]).toFixed(1) + ' ' + g.Y(pts[j][1]).toFixed(1);
  return d;
}
export function curve(g, fn, cls, drawn, color) {
  var e = S('path', { d: pathD(g, fn), class: cls || 'cv', pathLength: 1 }, g.curves);
  if (color) e.style.stroke = color;
  if (!drawn) { e.style.strokeDasharray = '1 1'; e.style.strokeDashoffset = 1; }
  return e;
}
export function drawCurve(c, e, ms) { return tween(c, ms, function (t) { e.style.strokeDashoffset = 1 - ease(t); }).then(function () { e.style.strokeDasharray = 'none'; }); }
export function dot(g, x, y, c, fill) { var d = S('circle', { cx: g.X(x), cy: g.Y(y), r: 5.5, class: 'dt' + (c && !c.instant ? ' pop' : '') }, g.dots); if (fill) d.style.fill = fill; return d; }
// промежутки [a, b, истина?] между точками cuts
export function ivsOf(fn, cuts) {
  var pts = [-1e9].concat(cuts.slice().sort(function (a, b) { return a - b; })).concat([1e9]), r = [];
  for (var i = 0; i < pts.length - 1; i++) { var a = pts[i], b = pts[i + 1], m = a < -1e8 ? b - 1 : b > 1e8 ? a + 1 : (a + b) / 2; r.push([a, b, !!fn(m)]); }
  return r;
}
export function fillBg(g, ivs, upto) {
  g.bg.innerHTML = '';
  var lim = upto == null ? g.xr[1] : upto;
  ivs.forEach(function (v) {
    var a = Math.max(v[0], g.xr[0]), b = Math.min(v[1], lim);
    if (!v[2] && v[1] - v[0] < 0.06) { if (v[0] > lim) return; a = v[0] - 0.035; b = v[0] + 0.035; }
    if (b <= a) return;
    S('rect', { x: g.X(a), y: g.top, width: g.X(b) - g.X(a), height: g.bot - g.top, fill: v[2] ? '#1eb861' : '#ee2b54', opacity: v[2] ? .16 : .2 }, g.bg);
  });
}
export function numline(p, x, y, w, h, o) {
  o = o || {};
  var xr = o.xr || [-0.5, 6.5], pl = o.pl != null ? o.pl : 34, pr = 14, cy = 14;
  var svg = S('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h, class: 'gr' }, p); svg.style.left = x + 'px'; svg.style.top = y + 'px';
  var X = function (v) { return pl + (v - xr[0]) / (xr[1] - xr[0]) * (w - pl - pr); };
  var n = { svg: svg, X: X, xr: xr };
  if (o.label) T(svg, 4, cy, o.label, { style: 'fill:#141a2a;font-size:15px' });
  n.bands = S('g', {}, svg);
  S('line', { x1: pl, x2: w - pr, y1: cy, y2: cy, class: 'ax' }, svg);
  (o.ticks || range(Math.ceil(xr[0]), Math.floor(xr[1]))).forEach(function (t) { S('line', { x1: X(t), x2: X(t), y1: cy - 9, y2: cy + 9, class: 'ax', style: 'stroke-width:1.5' }, svg); T(svg, X(t), cy + 20, t, { 'text-anchor': 'middle' }); });
  T(svg, w - pr + 4, cy, 'x', { style: 'fill:#141a2a;font-size:13px' });
  n.pts = S('g', {}, svg);
  n.paint = function (ivs, upto) {
    n.bands.innerHTML = '';
    var lim = upto == null ? xr[1] : upto;
    ivs.forEach(function (v) {
      var a = Math.max(v[0], xr[0]), b = Math.min(v[1], xr[1], lim);
      if (!v[2] && v[1] - v[0] < 0.06) { if (v[0] > lim) return; a = v[0] - 0.04; b = v[0] + 0.04; }
      if (b <= a) return;
      S('rect', { x: X(a), y: cy - 7, width: X(b) - X(a), height: 14, rx: 2, fill: v[2] ? '#7fdca4' : '#ffb3c1', class: 'band' }, n.bands);
    });
  };
  n.open = function (vals) { n.pts.innerHTML = ''; vals.forEach(function (v) { S('circle', { cx: X(v), cy: cy, r: 6, class: 'open' }, n.pts); }); };
  return n;
}
export function table(p, x, y, cols, head, rows) {
  var t = at(H('div', 'bt', null, p), x, y);
  t.style.gridTemplateColumns = cols.map(function (c) { return c + 'px'; }).join(' ');
  var all = [head].concat(rows), cells = all.map(function (row, r) {
    return row.map(function (v, c) { return H('div', (r === 0 ? 'h' : '') + (c === cols.length - 1 ? ' r' : '') + (r === all.length - 1 ? ' b' : ''), v == null ? '' : v, t); });
  });
  return { el: t, cell: function (r, c) { return cells[r + 1][c]; }, head: function (c) { return cells[0][c]; } };
}
// текст в рамке никогда не вылезает и не прокручивается: уменьшаем шрифт, пока не влезет
export function fitTexts(s) {
  s.querySelectorAll('.pn > .txt').forEach(function (t) {
    // высота рамки - из её стиля: во время перехода рамка ещё анимируется и меньше, чем будет
    var box = t.parentNode, size = parseFloat(t.style.fontSize || getComputedStyle(t).fontSize), room = (parseFloat(box.style.height) - 4 || box.clientHeight) - 6;
    while (t.offsetTop + t.offsetHeight > room && size > 10) { size -= 0.5; t.style.fontSize = size + 'px'; }
  });
  s.querySelectorAll('.tile .td, .tile .tt').forEach(function (t) {
    var size = parseFloat(getComputedStyle(t).fontSize), room = t.parentNode.clientHeight - 10, nx = t.nextElementSibling;
    while ((t.offsetTop + t.offsetHeight > room || (nx && nx.classList.contains('td') && t.offsetTop + t.offsetHeight > nx.offsetTop - 4)) && size > 10) { size -= 0.5; t.style.fontSize = size + 'px'; }
  });
}
export function title(s, text, big) { H('div', 's-title' + (big ? ' big' : ''), text, s); }
export function lead(s, html, big) { H('div', 's-lead' + (big ? ' big' : ''), html, s); }
export function ig(inner) {
  // подписи по центру - не мельче 13 px: плитки должны читаться
  inner = inner.replace(/(text-anchor="middle" style="font-size:)(\d+(?:\.\d+)?)px/g, function (m, a, b) { return a + Math.max(14, +b) + 'px'; });
  return '<svg class="ig" viewBox="0 0 178 138" aria-hidden="true">' + inner + '</svg>';
}
/* ---------- плавный переход: рамки с тем же data-k переезжают на новое место, остальное проявляется ---------- */
export var LAST = null;
export function key(el, k) { el.dataset.k = k; return el; }
export function snapshot(s) {
  var m = {};
  s.querySelectorAll(':scope > [data-k]').forEach(function (e) { m[e.dataset.k] = { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }; });
  return m;
}
export function morph(s, prev) {
  if (!s.animate) return;
  var moved = false;
  s.querySelectorAll(':scope > [data-k]').forEach(function (e) {
    var a = prev[e.dataset.k]; if (!a) return;
    e.dataset.same = 1;
    var b = { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight };
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 2) return;
    moved = true;
    e.animate([{ left: a.x + 'px', top: a.y + 'px', width: a.w + 'px', height: a.h + 'px' }, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }], { duration: 650, easing: 'cubic-bezier(.3,.7,.2,1)' });
  });
  Array.prototype.forEach.call(s.children, function (e) {
    if (e.dataset.same || (e.classList.contains('appear') && !e.classList.contains('in'))) return;
    e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: moved ? 320 : 80, easing: 'ease-out', fill: 'backwards' });
  });
}
/* ---------- общие кусочки ---------- */
export function TV(b) { return '<b class="tv ' + (b ? 't' : 'f') + '">' + (b ? 'истина' : 'ложь') + '</b>'; }
export function boolTxt(b) { return '<b class="tv ' + (b ? 't' : 'f') + '">' + (b ? 'True' : 'False') + '</b>'; }
export function onDrag(el, start, move) {
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', function (ev) {
    if (start(ev) === false) return;
    ev.preventDefault(); el.setPointerCapture(ev.pointerId);
    var mv = function (e) { move(e); }, up = function () { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}
export function arrows(el, step) {
  el.tabIndex = 0;
  el.addEventListener('keydown', function (e) {
    var d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); step(d); }
  });
}
// ползунок A, как в уроке 1: пройденные значения окрашиваются
export function aSlider(p, min, max, o) {
  var alab = H('div', 'alab', '', p), track = H('div', 'track', null, p), n = max - min + 1;
  var segs = range(min, max).map(function () { return H('i', null, null, track); });
  var thumb = H('div', 'thumb', null, track);
  thumb.setAttribute('role', 'slider'); thumb.setAttribute('aria-label', 'Параметр A'); thumb.setAttribute('aria-valuemin', min); thumb.setAttribute('aria-valuemax', max);
  H('div', 'tends', '<span>' + min + '</span><span>' + max + '</span>', p);
  var clamp = function (v) { return Math.max(min, Math.min(max, v)); };
  var val = function (ev) { var r = track.getBoundingClientRect(); return clamp(min + Math.round((ev.clientX - r.left) / r.width * n - 0.5)); };
  onDrag(track, function (ev) { thumb.focus({ preventScroll: true }); o.set(val(ev), true); }, function (ev) { o.set(val(ev), true); });
  arrows(thumb, function (d) { o.set(clamp(o.get() + d), true); });
  return { draw: function () {
    var A = o.get(), inner = track.clientWidth - 4, segw = (inner - 2 * (n - 1)) / n;
    alab.textContent = (o.name || 'A') + ' = ' + A;
    segs.forEach(function (e, i) { var v = min + i; e.className = o.seen[v] ? (o.good(v) ? 't' : 'f') : ''; });
    thumb.style.left = (2 + (A - min) * (segw + 2) + segw / 2) + 'px';
    thumb.className = 'thumb' + (o.seen[A] ? (o.good(A) ? ' t' : ' f') : '');
    thumb.setAttribute('aria-valuenow', A);
  } };
}
export function setRole(p, role, tab) { var keep = p.classList.contains('appear') ? ' appear in' : ''; p.className = 'pn' + (role ? ' ' + role : '') + keep; if (tab) p.querySelector('.tab').textContent = tab; }
export var PYK = { def: 'k', or: 'k', and: 'k', not: 'k', True: 'k', False: 'k', return: 'c', for: 'c', in: 'c', if: 'c', break: 'c' }, PYF = { all: 1, range: 1, print: 1 };
export function py(src) {
  var out = '', re = /(#.*$)|([A-Za-z_]\w*)|(\d+)/gm, last = 0, m;
  while ((m = re.exec(src))) {
    out += esc(src.slice(last, m.index));
    var cls = m[1] ? 'cm' : m[3] ? 'n' : PYK[m[2]] ? PYK[m[2]] : PYF[m[2]] ? 'f' : 'v';
    out += '<span class="c-' + cls + '">' + esc(m[0]) + '</span>';
    last = re.lastIndex;
  }
  return out + esc(src.slice(last));
}
export function codeBlock(p, x, y, w, lines) {
  var e = at(H('div', 'code', lines.map(function (l, i) { return '<div class="ln"><span class="no">' + (i + 1) + '</span>' + (typeof l === 'string' ? py(l) || ' ' : l.html) + '</div>'; }).join(''), p), x, y, w);
  return { el: e, mark: function (n) { e.querySelectorAll('.ln').forEach(function (l, i) { l.classList.toggle('on', i + 1 === n); }); } };
}
export var CODE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m18 16 4-4-4-4M6 8l-4 4 4 4M14.5 4l-5 16"/></svg>';
export function editorBtn(p, x, y, w, code) {
  var b = at(H('button', 'sbtn sm', CODE_ICON + '<span>В редактор</span>', p), x, y, w); b.type = 'button';
  b.title = 'Открыть код в панели справа и запустить самому';
  if (OPTS.onCode) b.onclick = function () { OPTS.onCode(code); }; else b.style.display = 'none';
  return b;
}
// летящий кусочек: код или значение. Код приземляется ровно на место своего текста (тот же размер), значение - в центр гнезда
export function flyText(c, s, from, to, html, cls, ms) {
  if (c.instant) return Promise.resolve();
  cls = cls || 'code1';
  var e = H('div', 'flyc', '<span class="' + cls + '"><i class="fi">' + html + '</i></span>', s);
  var box = e.firstChild, inner = box.firstChild;
  var w = e.offsetWidth, h = e.offsetHeight, a = pos(from, s), b = pos(to, s);
  var ax = a.x + a.w / 2 - w / 2, ay = a.y + a.h / 2 - h / 2, bx, by, k = 1;
  if (/code1/.test(cls)) {
    var chip = to.classList && to.classList.contains('code1');
    var rw = chip ? w : inner.offsetWidth, rh = chip ? h : inner.offsetHeight, rx = chip ? 0 : inner.offsetLeft + box.offsetLeft, ry = chip ? 0 : inner.offsetTop + box.offsetTop;
    k = Math.max(0.55, Math.min(1.8, b.w / rw));
    bx = b.x - rx * k; by = b.y + (b.h - rh * k) / 2 - ry * k;
  } else { bx = b.x + b.w / 2 - w / 2; by = b.y + b.h / 2 - h / 2; }
  e.style.transformOrigin = '0 0';
  e.style.transform = 'translate(' + ax + 'px,' + ay + 'px)';
  return tween(c, ms, function (t) { var q = ease(t), sc = 1 + (k - 1) * q; e.style.transform = 'translate(' + (ax + (bx - ax) * q) + 'px,' + (ay + (by - ay) * q - Math.sin(Math.PI * t) * 26) + 'px) scale(' + sc + ')'; })
    .then(function () { e.remove(); }, function (err) { e.remove(); throw err; });
}
export var RATES = [['1', '😫'], ['2', '😕'], ['3', '😐'], ['4', '🙂'], ['5', '😀'], ['5+', '🤩']];
export var BURST = [
  { n: 6, dir: 1, spin: 0 }, { n: 7, dir: 1, spin: 0 }, { n: 8, dir: -0.4, spin: 0 },
  { n: 10, dir: -1, spin: 90 }, { n: 14, dir: -1, spin: 180 }, { n: 22, dir: -1.3, spin: 360, confetti: true }];
export function burst(s, b, k) {
  if (!s.animate) return;
  var r = pos(b, s), cx = r.x + r.w / 2, cy = r.y + r.h / 2, cfg = BURST[k], em = RATES[k][1];
  var cols = ['#f5bf03', '#1eb861', '#2f5bd3', '#ee2b54', '#a855f7'];
  for (var i = 0; i < cfg.n; i++) {
    var conf = cfg.confetti && i % 2, e = H('div', 'brst' + (conf ? ' cf' : ''), conf ? '' : em, s);
    if (conf) e.style.background = cols[i % cols.length];
    var ang = (cfg.dir < 0 ? -Math.PI / 2 : Math.PI / 2) + (Math.random() - 0.5) * (cfg.dir < 0 ? 2.4 : 1.4);
    var dist = (cfg.dir < 0 ? 90 + Math.random() * 120 : 40 + Math.random() * 50) * Math.abs(cfg.dir);
    var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist + (cfg.dir > 0 ? 30 : 0);
    e.style.left = cx + 'px'; e.style.top = cy + 'px';
    var an = e.animate([{ transform: 'translate(-50%,-50%) scale(.4) rotate(0)', opacity: 1 },
      { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(' + (cfg.dir < 0 ? 1.2 : 0.9) + ') rotate(' + (cfg.spin * (Math.random() - 0.5) * 2) + 'deg)', opacity: 0 }],
      { duration: cfg.dir > 0 ? 1400 : 1000 + Math.random() * 400, easing: cfg.dir > 0 ? 'ease-in' : 'cubic-bezier(.2,.7,.3,1)', delay: Math.random() * 120, fill: 'forwards' });
    an.onfinish = (function (el) { return function () { el.remove(); }; })(e);
  }
  if (k === 5) b.animate([{ boxShadow: '0 0 0 0 rgba(245,191,3,.9)' }, { boxShadow: '0 0 0 18px rgba(245,191,3,0)' }], { duration: 900 });
  else if (k <= 1) b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 400 });
}
export function rating(box, st, s) {
  box.innerHTML = '<div class="rate">' + RATES.map(function (r) { return '<button type="button" class="rt' + (st.rate === r[0] ? ' on' : '') + '" data-r="' + r[0] + '"><span class="em">' + r[1] + '</span><b>' + r[0] + '</b></button>'; }).join('') + '</div><div class="cmt"></div>';
  var cm = box.querySelector('.cmt');
  box.querySelectorAll('.rt').forEach(function (b, k) { b.onclick = function () { st.rate = b.dataset.r; box.querySelectorAll('.rt').forEach(function (e) { e.classList.toggle('on', e === b); }); burst(s, b, k); }; });
  function edit() {
    cm.innerHTML = '<input type="text" maxlength="300" placeholder="Можете поделиться впечатлениями: что понравилось? Что было непонятно?"><button type="button" class="cbtn">Отправить</button>';
    var inp = cm.querySelector('input'); inp.value = st.comment || '';
    cm.querySelector('.cbtn').onclick = function () { st.comment = inp.value.trim(); st.sent = true; shown(); fitTexts(s); };
  }
  function shown() {
    cm.innerHTML = '<span class="sent">' + (st.comment ? 'Ваш отзыв: «' + esc(st.comment) + '»' : 'Спасибо за оценку!') + '</span><button type="button" class="cbtn">Изменить</button>';
    cm.querySelector('.cbtn').onclick = function () { edit(); fitTexts(s); };
  }
  if (st.sent) shown(); else edit();
}
export function review(s, st, items) {
  title(s, 'Итоги урока', true);
  var qp = key(panel(s, 32, 96, 896, 152, 'warn', 'Вспомним'), 'dano'), body = txt(qp, '', 18);
  var tiles = items.map(function (it, i) { return key(at(H('div', 'tile w3 rv3 empty', '<span class="tab">' + (i + 1) + '</span><div class="q">?</div>', s), 32 + i * 307, 276, 282, 236), 'tile' + i); });
  function fill(i, anim) {
    var it = items[i], b = tiles[i];
    b.className = 'tile w3 rv3 done' + (anim ? ' pop' : '');
    b.innerHTML = '<span class="tab">' + (i + 1) + '</span>' + it.ig + '<div class="tt">' + it.title + '</div><div class="td">' + it.learned + '</div>';
  }
  for (var i = 0; i < st.rev; i++) fill(i);
  function ask() {
    body.style.fontSize = '';
    if (st.rev >= items.length) {
      setRole(qp, 'good', 'Урок пройден');
      body.innerHTML = '<b>Урок пройден ✅</b> Оцените, насколько понятен был урок 🤔<div class="rbox"></div>';
      rating(body.querySelector('.rbox'), st, s);
      if (!L().fin) finish();
      fitTexts(s);
      return;
    }
    var it = items[st.rev];
    setRole(qp, 'warn', 'Вопрос ' + (st.rev + 1) + ' из ' + items.length);
    body.innerHTML = '<b>' + it.q + '</b><div class="qts"></div><div class="fb"></div>';
    var qs = body.querySelector('.qts'), fb = body.querySelector('.fb');
    it.opts.forEach(function (o, j) {
      var b = H('button', 'qt wide', esc(o), qs); b.type = 'button';
      b.onclick = function () {
        if (j === it.ok) {
          qs.querySelectorAll('.qt').forEach(function (e) { e.disabled = true; });
          b.className = 'qt wide yes'; fb.innerHTML = '';
          st.rev++; fill(st.rev - 1, true);
          setTimeout(function () { if (s.isConnected) { ask(); fitTexts(s); renderBar(); } }, 800);
        } else { b.className = 'qt wide'; void b.offsetWidth; b.className = 'qt wide no'; fb.innerHTML = it.why[j]; fitTexts(s); }
      };
    });
  }
  ask();
  return {};
}
export function cellsIg(y, cols, x0, w, gap, h) {
  x0 = x0 || 9; w = w || 14; gap = gap || 2; h = h || 20;
  return cols.split('').map(function (c, i) { return '<rect class="' + (c === 'g' ? 'g' : c === 'r' ? 'r' : 'n') + '" x="' + (x0 + i * (w + gap)) + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3"/>'; }).join('');
}
export function rowIg(rows) {
  return rows.map(function (r, i) { var y = 14 + i * 40; return '<text x="2" y="' + (y + 9) + '" style="font-size:11px">' + r[0] + '</text>' + cellsIg(y, r[1], 42, 10, 1.5, 18) + (r[2] ? '<text x="176" y="' + (y + 9) + '" text-anchor="end" style="font-size:13px;fill:' + (r[2] === '✓' ? '#147b40' : '#e11d48') + '">' + r[2] + '</text>' : ''); }).join('');
}
/* ---------- общий вид уроков 2–4: компактная шапка, всё остальное - картинка ---------- */
export function hd(s, t, l) { H('div', 's-title cmp', t, s); if (l) H('div', 's-lead cmp', l, s); }
export function CP(s, tab, g) { g = g || [32, 96, 500, 190]; return key(panel(s, g[0], g[1], g[2], g[3], '', tab || 'Подставляем'), 'calc'); }
export function LP(s, tab) { return key(panel(s, 32, 308, 896, 212, '', tab || 'Какие x подходят'), 'line'); }
/* ---------- сетка слайда: рамки ставятся строками, ширина - доли строки, координат руками нет ----------
   rows: [{ h: высота px (без h строки делят остаток поровну), cells: [{ k: ключ, w: доля (1) | px: ширина, role, tab, btn: надпись }] }]
   Поле от y = 96 до 520 (o.top / o.bottom), зазор 24: вкладка рамки (14 px над краем) никогда не наезжает на соседа.
   btn - кнопка запуска вместо рамки (высота строки 48). Возвращает { ключ: элемент, rect: { ключ: [x, y, w, h] } }. */
export function grid(s, rows, o) {
  o = o || {};
  var X0 = 32, W = 896, top = o.top || 96, bottom = o.bottom || 520, G = 24, fixed = 0, free = 0;
  rows.forEach(function (r) { if (r.h) fixed += r.h; else free++; });
  var restH = free ? (bottom - top - fixed - G * (rows.length - 1)) / free : 0, y = top, out = { rect: {} };
  rows.forEach(function (r) {
    var h = r.h || restH, fw = 0, fr = 0;
    r.cells.forEach(function (c) { if (c.px) fw += c.px; else fr += c.w || 1; });
    var unit = fr ? (W - fw - G * (r.cells.length - 1)) / fr : 0, x = X0;
    r.cells.forEach(function (c) {
      var w = c.px || unit * (c.w || 1), g = [Math.round(x), Math.round(y), Math.round(w), Math.round(c.btn ? 48 : h)];
      out[c.k] = c.btn ? key(sbtn(s, g[0], g[1], g[2], c.btn), c.k) : key(panel(s, g[0], g[1], g[2], g[3], c.role || '', c.tab), c.k);
      out.rect[c.k] = g; x += w + G;
    });
    y += h + G;
  });
  return out;
}
export function BTN(s, label, x, y, w) { return key(sbtn(s, x == null ? 548 : x, y == null ? 96 : y, w || 220, label), 'btn'); }
export function NOTE(s, role, tab, html, g) {
  g = g || [548, 166, 380, 120];
  var p = key(panel(s, g[0], g[1], g[2], g[3], role, tab), 'note'), t = txt(p, html || '', 20);
  return { p: p, t: t, set: function (r, tb, h) { setRole(p, r, tb); t.style.fontSize = ''; t.innerHTML = h; fitTexts(s); } };
}
export var ONE = { cw: 52, ch: 40, y0: 58, h: 140 };
// перенос: сначала подсвечиваем, откуда и куда, потом везём (быстрые повторы - без паузы)
export async function drag(c, s, from, tos, html, cls, ms) {
  if (c.instant) return;
  tos = [].concat(tos); ms = ms || 550;
  var all = ms >= 300 ? [from].concat(tos) : [];
  all.forEach(function (e) { e.classList.add('dsel'); });
  try {
    if (all.length) await wait(c, 750);
    await Promise.all(tos.map(function (t) { return flyText(c, s, from, t, html, cls, ms); }));
  } finally { all.forEach(function (e) { e.classList.remove('dsel'); }); }
}
// уже показанный перенос: только подсветка - откуда и куда
export async function glow(c, els, ms) {
  if (c.instant) return;
  els.forEach(function (e) { e.classList.add('dsel'); });
  try { await wait(c, ms || 650); } finally { els.forEach(function (e) { e.classList.remove('dsel'); }); }
}
export function cellFly(c, s, from, to, v, math, ms) { return drag(c, s, from, to, v ? (math ? 'истина' : 'True') : (math ? 'ложь' : 'False'), 'flyv ' + (v ? 't' : 'f'), ms || 450); }
// пошаговое проигрывание: кнопка называет следующую часть, нажатие её играет
export function stepper(btn, total) {
  var left = total;
  var f = async function (c, label) {
    if (c.instant) return;
    var orig = btn.onclick;
    btn.innerHTML = PLAY + '<span>' + label + '</span><span class="clk">×' + left-- + '</span>'; btn.disabled = false; btn.classList.add('stepb');
    await new Promise(function (res) { btn.onclick = function () { res(); }; });
    btn.onclick = orig; btn.disabled = true; btn.classList.remove('stepb'); btn.innerHTML = PLAY + '<span>' + label + '</span>';
    if (!c.alive()) throw STOP;
  };
  f.reset = function () { left = total; };
  return f;
}
// вывод программы: последние строки
export function conBox(s, g, n) {
  g = g || [496, 96, 432, 112]; n = n || 3;
  var p = key(panel(s, g[0], g[1], g[2], g[3], '', 'Вывод'), 'out'), box = H('div', 'con', '', p), lines = [];
  return { p: p, box: box, print: function (t) { lines.push(t); lines = lines.slice(-n); box.innerHTML = lines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join(''); }, clear: function () { lines = []; box.innerHTML = ''; } };
}
export function codeP(s, lines, fresh, g) {
  g = g || [32, 96, 440];
  var h = lines.length * 22 + 68, p = key(panel(s, g[0], g[1], g[2], h, '', 'Программа'), 'code');
  var cb = codeBlock(p, 16, 24, g[2] - 44, lines); cb.el.classList.add('fit');
  if (Math.max.apply(null, lines.map(function (l) { return l.length; })) * 8.4 + 48 > g[2] - 44) cb.el.classList.add('sm');
  cb.el.querySelectorAll('.ln').forEach(function (l, i) { if (fresh && fresh.indexOf(i) >= 0) l.classList.add('new'); });
  return { p: p, cb: cb, bottom: g[1] + h };
}
export function chipRow(p, left, top, cw, n) {
  var items = range(1, n).map(function (i) { return at(H('div', 'chp', '', p), left + (i - 1) * cw + 2, top, cw - 4); });
  return { items: items,
    set: function (i, v) { items[i].className = 'chp' + (v === true ? ' t' : v === false ? ' f' : v ? ' ' + v : ''); items[i].textContent = v === true ? 'True' : v === false ? 'False' : ''; },
    look: function (i) { items.forEach(function (e, j) { e.classList.toggle('look', j === i); }); },
    clear: function () { for (var i = 0; i < n; i++) this.set(i, null); this.look(-1); } };
}
// шаги вычисления: подсвечиваем часть, ниже появляется строка с её значением
export function stepStack(p, left, top, w, first, steps) {
  var e = at(H('div', 'code big2', '', p), left, top, w), lines = [];
  for (var i = 0; i <= steps.length; i++) lines.push(H('div', 'ln' + (i ? ' off' : ''), '', e));
  return {
    reset: function () { lines.forEach(function (l, i) { l.className = 'ln' + (i ? ' off' : ''); l.innerHTML = i ? '' : py(first); }); },
    run: async function (c, ms, step, say) {
      for (var i = 0; i < steps.length; i++) {
        var st = steps[i];
        if (i && step) await step(c, 'Следующий шаг');
        lines[i].innerHTML = py(st.pre) + '<span class="wk">' + py(st.from) + '</span>' + py(st.post);
        await wait(c, ms);
        lines[i + 1].className = 'ln'; lines[i + 1].innerHTML = py(st.pre) + '<u>' + py(st.to) + '</u>' + py(st.post);
        lines[i].innerHTML = py(st.pre + st.from + st.post);
        if (say) say(st.say);
        await wait(c, ms * 0.5);
      }
    }
  };
}
export async function typeIn(c, el, text, ms) {
  if (c.instant) { el.innerHTML = py(text); return; }
  for (var i = 1; i <= text.length; i++) {
    el.innerHTML = py(text.slice(0, i)) + '<i class="caret"></i>';
    if (text[i - 1] !== ' ') await wait(c, typeof ms === 'function' ? ms(i) : ms);
  }
  el.innerHTML = py(text);
}
// «угадайте»: сначала ответ ученика, потом картинка показывает, как на самом деле
export function guessSlide(s, o) {
  hd(s, o.title, o.lead || 'Сначала подумайте, потом выберите ответ. Картинка покажет, как на самом деле.');
  var top = 96;
  if (o.lines) { var code = codeP(s, o.lines, null); top = code.bottom + 24; }
  if (o.line) { var lp = key(panel(s, 32, 96, 896, 76, '', 'Код'), 'code'); o.lineEl = at(H('div', 'code1 big', o.line, lp), 14, 22); top = 196; }
  var qg = o.qg || (o.rows ? [32, top, 896, 120] : [32, top, 440, 520 - top]);
  var qp = key(panel(s, qg[0], qg[1], qg[2], qg[3], 'warn', 'Угадайте'), 'note'), body = txt(qp, '', 20);
  var pic = o.build(s, o);
  body.innerHTML = '<b>' + o.q + '</b><div class="qts' + (o.rows ? '' : ' col') + '"></div><div class="fb"></div>';
  var qs = body.querySelector('.qts'), fb = body.querySelector('.fb'), busy = false, st = o.st;
  o.opts.forEach(function (t, j) {
    var b = H('button', 'qt wide' + (st.tried[j] ? (j === o.ok ? ' yes' : ' no') : ''), esc(t), qs); b.type = 'button';
    if (st.done || st.tried[j]) b.disabled = true;
    b.onclick = async function () {
      if (busy) return; busy = true; st.tried[j] = true;
      var c = ctx(false);
      try {
        qs.querySelectorAll('.qt').forEach(function (e) { e.disabled = true; });
        if (j === o.ok) { fb.innerHTML = 'Проверим…'; fitTexts(s); pic.reset(); await pic.show(c); }
        if (j === o.ok) { b.className = 'qt wide yes'; fb.innerHTML = '<b>Верно!</b> ' + o.right; st.done = true; setRole(qp, 'good', 'Верно'); renderBar(); }
        else { b.className = 'qt wide no'; fb.innerHTML = o.why[j]; qs.querySelectorAll('.qt').forEach(function (e, k) { e.disabled = !!st.tried[k]; }); }
      } catch (e) { swallow(e); }
      busy = false; fitTexts(s);
    };
  });
  if (st.done) { pic.show(ctx(true)).catch(swallow); fb.innerHTML = '<b>Верно!</b> ' + o.right; setRole(qp, 'good', 'Верно'); }
  return {};
}
// строгое определение: что принимает, что возвращает, что делает
export function defSlide(s, o) {
  hd(s, o.title);
  o.cards.forEach(function (c, i) {
    var p = key(panel(s, 32 + i * 464, 76, 432, 444, 'key', c.name), 'def' + i);
    at(H('div', 'defn', '<div class="dh"><span class="code1">' + py(c.head) + '</span></div>' + c.rows.map(function (r) { return '<div class="dr"><span class="dl">' + r[0] + '</span><span class="dt2">' + r[1] + '</span></div>'; }).join('') +
      '<div class="dr"><span class="dl">Пример</span><span class="dexr"><span class="code1">' + py(c.ex[0]) + '</span><span class="arr">→</span><span class="' + (c.ex[2] ? 'dt2' : 'code1') + '">' + (c.ex[2] ? c.ex[1] : py(c.ex[1])) + '</span></span></div>', p), 16, 26).style.right = '16px';
  });
  return {};
}
export function fitTitle(s) {
  // описание в две строки: чуть мельче и выше, чтобы не наезжать на рамки
  var l = s.querySelector('.s-lead.cmp');
  if (l && l.offsetHeight > 26) { l.style.fontSize = '13.5px'; l.style.lineHeight = '1.25'; l.style.top = '47px'; }
  var t = s.querySelector('.s-title'); if (!t) return;
  var size = parseFloat(getComputedStyle(t).fontSize), line = size * 1.2;
  while (t.offsetHeight > line * 1.4 && size > 16) { size -= 1; line = size * 1.2; t.style.fontSize = size + 'px'; }
}

/* ================= Проигрыватель урока: шаги сбоку, слайд 960×540 вписан в рамку ================= */
// Один урок на странице: состояние — у текущего урока (поля pos, done, fin и его state).
var CUR = null, ROOT = null, OPTS = {}, SAVE_TIMER = 0, RO = null;
export var ST = { fresh: {} };
['pos', 'done', 'fin'].forEach(function (k) { Object.defineProperty(ST, k, { get: function () { return CUR[k]; }, set: function (v) { CUR[k] = v; } }); });
export function L() { return CUR; }
function el(name) { return ROOT && ROOT.querySelector('[data-r="' + name + '"]'); }

export function stepDone(i) { var s = CUR.steps[i]; return s.done ? !!s.done() : !!CUR.done[i]; }
export function isQuiz(i) { return !!CUR.steps[i].done; }
export function lockAt() {
  if (OPTS.free) return CUR.steps.length;
  for (var i = 0; i < CUR.steps.length; i++) if (isQuiz(i) && !stepDone(i)) return i;
  return CUR.steps.length;
}
var PLAYI = '<svg viewBox="0 0 16 16"><path d="M5 3.5v9l7-4.5z" fill="currentColor"/></svg>';
function barHtml() {
  var p = CUR.pos, last = p === CUR.steps.length - 1, lk = lockAt();
  var segs = CUR.steps.map(function (s, i) {
    var q = isQuiz(i);
    return '<button data-seg="' + i + '" class="' + (stepDone(i) ? 'd' : '') + (i === p ? ' c' : '') + (q ? ' qz' : '') + (i > lk ? ' lk' : '') + '" title="Шаг ' + (i + 1) + ': ' + esc(s.name) + (q ? ' (задание)' : '') +
      (i > lk ? '. Откроется, когда выполните задание на шаге ' + (lk + 1) : '') + '"><span class="sn">' + (i + 1) + '</span><span class="st">' + esc(s.name) + '</span>' + (q ? '<span class="qi">✎</span>' : '') + '</button>';
  }).join('');
  var next = !last ? '<button class="lb next" id="next"' + (p >= lk ? ' disabled title="Сначала выполните задание на этом шаге"' : '') + '>Далее →</button>'
    : CUR.fin ? '<button class="lb next" id="after">' + esc(OPTS.afterLabel || 'К задачам →') + '</button>'
    : '<button class="lb next" id="next" disabled title="Ответьте на вопросы на слайде">Далее →</button>';
  var conds = '';
  if (last && OPTS.tags && OPTS.tags.length) {
    conds = '<div class="lconds"><div class="lch">Условия урока</div>' + OPTS.tags.map(function (t) {
      return '<div class="cc ' + (CUR.fin ? 'les' : '') + (ST.fresh[t] ? ' fresh' : '') + '">' + (CUR.fin ? PLAYI : '') + esc(t) + '</div>';
    }).join('') + '<div class="lcn">' + (CUR.fin ? 'Пройдены: отмечены жёлтым.' : 'Отметятся жёлтым, когда ответите на вопросы.') + '</div></div>';
  }
  return '<div class="lsegs">' + segs + '</div>' + conds + '<div class="lpn"><button class="lb sq" id="prev" aria-label="Назад"' + (p === 0 ? ' disabled' : '') + '>←</button>' + next + '</div>';
}
export function renderBar() {
  var b = el('bar'); if (!b) return;
  b.innerHTML = barHtml();
  var g = function (id) { return b.querySelector('#' + id); };
  g('prev').onclick = function () { go(CUR.pos - 1); };
  if (g('next')) g('next').onclick = function () { go(CUR.pos + 1); };
  if (g('after')) g('after').onclick = function () { if (OPTS.onAfter) OPTS.onAfter(); };
  b.querySelectorAll('[data-seg]').forEach(function (s) { s.onclick = function () { go(+s.dataset.seg); }; });
  scheduleSave();
}
export function toast(msg) {
  if (!ROOT) return;
  var t = ROOT.querySelector('.toast'); if (t) t.remove();
  t = H('div', 'toast', esc(msg), ROOT.firstChild); clearTimeout(toast.tm); toast.tm = setTimeout(function () { t.remove(); }, 2600);
}
export function showSlide(autoplay) {
  RUN++;
  var p = CUR.pos, st = el('stage'), was = st.querySelector('.slide'), here = CUR.key + ':' + p;
  var prev = was && LAST !== here ? snapshot(was) : null;
  LAST = here;
  st.innerHTML = '';
  var s = H('div', 'slide', null, st);
  var obj = CUR.steps[p].build(s) || {}, k = obj.key != null ? obj.key : p;
  if (!CUR.steps[p].done) { var me = CUR; setTimeout(function () { if (CUR === me && CUR.pos === p && !CUR.done[p]) { CUR.done[p] = true; renderBar(); } }, 1000); }
  fitStage(); fitTitle(s); fitTexts(s);
  if (prev) morph(s, prev);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (s.isConnected) { fitTitle(s); fitTexts(s); } });
  if (obj.btn) {
    var again = function () { obj.btn.innerHTML = '<span>↻ Ещё раз</span>'; };
    obj.btn.onclick = function () { showSlide(true); };
    if (autoplay) {
      obj.btn.disabled = true;
      obj.play(ctx(false)).then(function () { CUR.done[k] = true; obj.btn.disabled = false; again(); renderBar(); }, swallow);
    } else if (CUR.done[k]) obj.play(ctx(true)).then(again, swallow);
  }
  renderBar();
}
export var K = 1;
export function fitStage() {
  var st = el('stage'), s = st && st.querySelector('.slide'); if (!s) return;
  var w = st.clientWidth, h = st.clientHeight; K = Math.min(w / 960, h / 540);
  s.style.transform = 'translate(' + (w - 960 * K) / 2 + 'px,' + (h - 540 * K) / 2 + 'px) scale(' + K + ')';
}
export function go(i) {
  if (i < 0 || i >= CUR.steps.length) return;
  var lk = lockAt();
  if (i > lk) { toast('Сначала выполните задание на шаге ' + (lk + 1) + '.'); return; }
  CUR.pos = i; showSlide(false);
}
export function finish() {
  CUR.fin = true; ST.fresh = {};
  (OPTS.tags || []).forEach(function (t) { ST.fresh[t] = 1; });
  renderBar(); saveNow();
  if (OPTS.onFinish) OPTS.onFinish();
  setTimeout(function () { ST.fresh = {}; }, 2600);
}
function snapshotState() {
  var data = CUR.state ? JSON.parse(JSON.stringify(CUR.state)) : {};
  return { pos: CUR.pos, done: CUR.done, fin: !!CUR.fin, state: data, rating: data.rate || null, comment: data.sent ? (data.comment || '') : null };
}
function scheduleSave() {
  if (!OPTS.onSave) return;
  clearTimeout(SAVE_TIMER);
  SAVE_TIMER = setTimeout(saveNow, 600);
}
function saveNow() {
  clearTimeout(SAVE_TIMER); SAVE_TIMER = 0;
  if (OPTS.onSave && CUR) OPTS.onSave(snapshotState());
}
function restore(target, fresh, saved) {
  Object.keys(target).forEach(function (k) { delete target[k]; });
  Object.assign(target, fresh, saved || {});
}

/* Показать урок в root. saved — то, что вернул onSave в прошлый раз (или null).
   opts: { saved, tags: [названия условий], free: учитель ходит по шагам без замков,
           onSave(progress), onFinish(), onAfter(), afterLabel } */
export function mountLesson(root, lesson, opts) {
  if (CUR) unmount();
  ROOT = root; CUR = lesson; OPTS = opts || {};
  var saved = OPTS.saved || {};
  lesson.pos = Math.max(0, Math.min(lesson.steps.length - 1, saved.pos || 0));
  lesson.done = Object.assign({}, saved.done || {});
  lesson.fin = !!saved.fin;
  if (lesson.state) restore(lesson.state, lesson.init(), saved.state);
  ST.fresh = {}; LAST = null;
  root.innerHTML = '<div class="ilesson"><div class="card cardbox"><div class="lrow"><div class="lnav" data-r="bar"></div><div class="lesson"><div class="stage" data-r="stage"></div></div></div></div></div>';
  if (window.ResizeObserver) { RO = new ResizeObserver(function () { fitStage(); }); RO.observe(el('stage')); }
  showSlide(false);
  return { unmount: unmount };
}
function unmount() {
  if (!CUR) return;
  saveNow();
  RUN++;
  if (RO) { RO.disconnect(); RO = null; }
  if (ROOT) ROOT.innerHTML = '';
  CUR = null; ROOT = null; OPTS = {};
}
