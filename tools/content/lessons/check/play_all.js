// Проходит все шаги всех уроков страницы предпросмотра (tools/content/lessons/preview.sh): играет анимации, отвечает на вопросы, ищет вылезающий текст.
// docker run --rm -u $(id -u):$(id -g) -e HOME=/tmp -v $PWD:/w mcr.microsoft.com/playwright:v1.49.0-jammy sh -c 'cd /tmp && npm i -s playwright@1.49.0 && cp /w/play_all.js /tmp/ && node /tmp/play_all.js /w/preview.html /w/shots [ключ,ключ]'
// На каждый урок - <ключ>-sheet.png: все слайды на одной картинке, слайды с замечаниями в красной рамке. Смотреть сначала его.
const { chromium } = require('playwright');
const fs = require('fs');
const file = process.argv[2], out = process.argv[3], only = process.argv[4];
const segDone = (p, i) => p.evaluate((i) => document.querySelector('[data-seg="' + i + '"]').classList.contains('d'), i);
// свободное перетаскивание (запись отрезка): известное решение
const FREE = { n5: 'a', le1: 'o1', le2: 'o2', n9: 'b', not: 's1' };
async function dragTo(p, from, to) {
  if (!from || !to) return;
  const a = await from.boundingBox(), b = await to.boundingBox();
  if (!a || !b) return;
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(350);
}
async function myTurn(p) { return p.$$eval('.slide .pn.warn .tab', (t) => t.some((e) => e.textContent === 'Ваш ход')); }
// интерактивные задания слайда: пробуем по очереди, пока шаг не засчитан
async function solve(p, k, i) {
  const quiz = await p.evaluate((i) => document.querySelector('[data-seg="' + i + '"]').classList.contains('qz'), i);
  if (!quiz) return;
  for (let round = 0; round < 3 && !(await segDone(p, i)); round++) {
    const chips = await p.$$('.slide .dchip');
    if (chips.length) {
      const free = await p.$$eval('.slide .dchip', (cs) => cs.some((c) => ['le1', 'not'].includes(c.dataset.chip)));
      if (free) { for (const [c, sl] of Object.entries(FREE)) await dragTo(p, await p.$('.slide [data-chip="' + c + '"]'), await p.$('.slide [data-slot="' + sl + '"]')); }
      else {
        for (const id of await p.$$eval('.slide .dchip', (cs) => cs.map((c) => c.dataset.chip))) {
          for (const sl of await p.$$eval('.slide [data-slot]', (ss) => ss.map((x) => x.dataset.slot))) {
            const placed = await p.$eval('.slide [data-chip="' + id + '"]', (c) => !!c.closest('[data-slot]'));
            if (placed) break;
            await dragTo(p, await p.$('.slide [data-chip="' + id + '"]'), await p.$('.slide [data-slot="' + sl + '"]'));
          }
        }
      }
    }
    const nt = (await p.$$('.slide .tog')).length;
    for (let mask = 0; nt && mask < (1 << nt) && !(await segDone(p, i)); mask++) {
      for (let t = 0; t < nt; t++) {
        const want = (mask >> t) & 1;
        for (let n = 0; n < 3; n++) {
          const tog = (await p.$$('.slide .tog'))[t];
          const cur = await tog.evaluate((e) => e.classList.contains('chg') ? 1 : 0);
          if (cur === want) break;
          await tog.click();
        }
      }
      await p.click('.slide .sbtn:not(.sm)');
      for (let w = 0; w < 60; w++) { await p.waitForTimeout(400); if (await p.$eval('.slide .sbtn:not(.sm)', (b) => !b.disabled)) break; }
    }
    // переключатель с тремя значениями: каждое значение по очереди, с запуском
    for (let n = 0; nt === 1 && n < 4 && !(await segDone(p, i)); n++) {
      await (await p.$('.slide .tog')).click();
      await p.click('.slide .sbtn:not(.sm)');
      for (let w = 0; w < 60; w++) { await p.waitForTimeout(400); if (await p.$eval('.slide .sbtn:not(.sm)', (b) => !b.disabled)) break; }
    }
    // ползунок без кнопки ответа: пройти все значения
    if (await p.$('.slide .thumb') && !(await p.$('.slide .qt.ans'))) {
      await p.focus('.slide .thumb');
      for (let n = 0; n < 30; n++) await p.keyboard.press('ArrowLeft');
      for (let n = 0; n < 30 && !(await segDone(p, i)); n++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); }
    }
    if (await p.$('.slide .thumb') && await p.$('.slide .qt.ans')) {
      await p.focus('.slide .thumb');
      for (let n = 0; n < 40; n++) await p.keyboard.press('ArrowLeft');
      for (let n = 0; n < 40 && !(await segDone(p, i)); n++) {
        await p.click('.slide .qt.ans');
        for (let w = 0; w < 60; w++) { await p.waitForTimeout(300); if (await p.evaluate(() => !/Проверим/.test((document.querySelector('.slide .fb') || {}).textContent || ''))) break; }
        if (await segDone(p, i)) break;
        await p.focus('.slide .thumb'); await p.keyboard.press('ArrowRight');
      }
    }
    for (const b of await p.$$('.slide .bp-track button')) {
      if (await segDone(p, i)) break;
      await b.click(); await p.waitForTimeout(150);
      const ans = await p.$('.slide .qt.ans'); if (ans && !(await ans.isDisabled())) { await ans.click(); await p.waitForTimeout(250); }
    }
    for (const c of await p.$$('.slide rect.cl.f[data-xy]')) { await c.click({ force: true }); await p.waitForTimeout(150); }
    for (const b of await p.$$('.slide > button.sbtn:not(:has(svg))')) { if (!(await b.isDisabled())) { await b.click(); await p.waitForTimeout(300); } }
    for (let n = 0; n < 8 && (await p.$('.slide button.abit')) && !(await segDone(p, i)); n++) { const bs = await p.$$('.slide button.abit'); await bs[n % bs.length].click(); await p.waitForTimeout(120); }
    for (let n = 0; n < 10 && (await p.$('.slide .pbtns')); n++) {
      for (const b of await p.$$('.slide .pbtns .qt')) { if (await b.isVisible()) { await b.click(); await p.waitForTimeout(150); } }
    }
    for (const b of await p.$$('.slide .bw')) { await b.click(); await p.waitForTimeout(120); }
    const xb = await p.$$('.slide .xb');
    if (xb.length) for (let n = 1; n < 16; n++) { const bit = Math.log2(n & -n); await xb[3 - bit].click(); await p.waitForTimeout(80); }
  }
}
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errs = [];
  p.on('pageerror', (e) => { errs.push('PAGEERR ' + e.message); console.log('PAGEERR ' + e.message); });
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + file);
  await p.waitForTimeout(1500);
  await p.waitForTimeout(300);
  const tabs = await p.$$eval('#tabs button', (bs) => bs.map((x) => x.dataset.k));
  for (const k of tabs) {
    if (only && !only.split(',').includes(k)) continue;
    const shots = [];
    await p.click(`#tabs button[data-k="${k}"]`);
    await p.waitForTimeout(400);
    const n = await p.$$eval('[data-seg]', (s) => s.length);
    for (let i = 0; i < n; i++) {
      await p.click(`[data-seg="${i}"]`, { force: true });
      await p.waitForTimeout(800);
      const t0 = Date.now();
      while (Date.now() - t0 < 90000) {
        const st = await p.evaluate(() => {
          const btn = document.querySelector('.slide .sbtn:not(.sm)');
          if (!btn) return 'none';
          if (btn.textContent.includes('Ещё раз')) return 'done';
          if (!btn.disabled) { btn.click(); return 'clicked'; }
          return 'busy';
        });
        if (st === 'none' || st === 'done') break;
        // программа ждёт хода ученика на сетке: нажимаем клетки по очереди
        if (st === 'busy' && await myTurn(p)) {
          for (const c of await p.$$('.slide [data-xy]')) { try { await c.click({ force: true }); } catch (e) {} await p.waitForTimeout(60); if (await segDone(p, i)) break; }
        }
        await p.waitForTimeout(st === 'clicked' ? 300 : 500);
      }
      try { await solve(p, k, i); } catch (e) { console.log(k + ' step ' + (i + 1) + ' solver: ' + e.message.split('\n')[0]); }
      for (let round = 0; round < 6; round++) {
        const qs = await p.$$('.slide .qt:not(:disabled)');
        if (!qs.length) break;
        let hit = false;
        for (const q of qs) {
          try { if (await q.isDisabled()) continue; await q.click(); } catch (e) { hit = true; break; }
          await p.waitForTimeout(500);
          for (let w = 0; w < 80; w++) {
            const busy = await p.evaluate(() => /Проверим|Проверим…/.test((document.querySelector('.slide .fb') || {}).textContent || ''));
            if (!busy) break;
            await p.waitForTimeout(500);
          }
          await p.waitForTimeout(1500);
          let yes = true;
          try { yes = await q.evaluate((e) => !e.isConnected || e.classList.contains('yes')); } catch (e) { yes = true; }
          if (yes) { hit = true; break; }
        }
        if (!hit) break;
        await p.waitForTimeout(900);
      }
      const stuck = await p.evaluate((i) => { const b = document.querySelector('[data-seg="' + i + '"]'); return b.classList.contains('qz') && !b.classList.contains('d'); }, i);
      if (stuck) { console.log(k + ' step ' + (i + 1) + ': task not solved, the next steps stay locked'); errs.push(k + ' step ' + (i + 1) + ' locked'); }
      const bad = await p.evaluate(() => {
        const s = document.querySelector('.slide'), r = [];
        s.querySelectorAll('.pn').forEach((pn) => {
          const pr = pn.getBoundingClientRect();
          pn.querySelectorAll('*').forEach((e) => {
            const er = e.getBoundingClientRect();
            if (er.width && getComputedStyle(e).visibility !== 'hidden' && (er.right > pr.right + 2 || er.bottom > pr.bottom + 2 || er.left < pr.left - 2))
              r.push((pn.querySelector('.tab') || {}).textContent + ' > ' + (e.getAttribute('class') || e.tagName) + ' "' + (e.textContent || '').slice(0, 30) + '" ' + Math.round(er.right - pr.right) + ',' + Math.round(er.bottom - pr.bottom));
          });
        });
        // перекрытия: рамки и кнопки слайда друг с другом, содержимое рамки с её вкладкой
        const hit = (a, b, m) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
        const blocks = [...s.querySelectorAll(':scope > .pn, :scope > .sbtn')].filter((e) => getComputedStyle(e).display !== 'none');
        for (let x = 0; x < blocks.length; x++) for (let y = x + 1; y < blocks.length; y++)
          if (hit(blocks[x].getBoundingClientRect(), blocks[y].getBoundingClientRect(), 3)) r.push('OVERLAP ' + ((blocks[x].querySelector('.tab') || blocks[x]).textContent.slice(0, 20)) + ' × ' + ((blocks[y].querySelector('.tab') || blocks[y]).textContent.slice(0, 20)));
        s.querySelectorAll('.pn > .tab').forEach((tab) => {
          const tr = tab.getBoundingClientRect();
          tab.parentNode.querySelectorAll('*').forEach((e) => {
            if (e === tab || tab.contains(e) || e.contains(tab) || e.closest('.dchip') || getComputedStyle(e).visibility === 'hidden') return;
            const er = e.getBoundingClientRect();
            if (er.width && er.height && hit(tr, er, 2) && e.children.length === 0) r.push('ON TAB ' + tab.textContent.slice(0, 20) + ' > ' + (e.getAttribute('class') || e.tagName) + ' "' + (e.textContent || '').slice(0, 20) + '"');
          });
        });
        // всё, что кладётся в рамку координатами, должно быть absolute: иначе встаёт под вкладку
        s.querySelectorAll('.pn > *:not(.tab)').forEach((e) => { const ps = getComputedStyle(e).position; if (ps === 'static' && e.getBoundingClientRect().height) r.push('STATIC in ' + ((e.parentNode.querySelector('.tab') || {}).textContent || '').slice(0, 20) + ' > ' + (e.getAttribute('class') || e.tagName)); });
        const ld = s.querySelector('.s-lead.cmp'), kk = s.getBoundingClientRect().width / 960;
        if (ld && (ld.getBoundingClientRect().bottom - s.getBoundingClientRect().top) / kk > 82) r.push('LEAD too long: ' + ld.textContent.slice(0, 40));
        const sr = s.getBoundingClientRect();
        s.querySelectorAll(':scope > *').forEach((e) => { const er = e.getBoundingClientRect(); if (er.right > sr.right + 2 || er.bottom > sr.bottom + 2) r.push('SLIDE > ' + e.className); });
        return [...new Set(r)].slice(0, 5);
      });
      if (bad.length) console.log(k + ' step ' + (i + 1) + ' overflow: ' + bad.join(' | '));
      if (bad.length) errs.push(k + ' step ' + (i + 1) + ' overflow: ' + bad.join(' | '));
      const shot = `${out}/${k}-${String(i + 1).padStart(2, '0')}.png`;
      await p.screenshot({ path: shot, clip: await p.$eval('.slide', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });
      shots.push({ shot, name: (i + 1) + '. ' + (await p.$eval('[data-seg="' + i + '"] .st', (e) => e.textContent)), bad: bad.length > 0 });
    }
    // лист урока: все слайды мелко на одной картинке, слайды с замечаниями - в красной рамке
    const sheet = await b.newPage({ viewport: { width: 1500, height: 400 } });
    await sheet.setContent('<body style="margin:8px;font:13px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + shots.map((x) =>
      '<figure style="margin:0"><img style="width:100%;border:3px solid ' + (x.bad ? '#e11d48' : '#ccc') + '" src="data:image/png;base64,' + fs.readFileSync(x.shot).toString('base64') + '"><figcaption>' + x.name + '</figcaption></figure>').join('') + '</body>');
    await sheet.screenshot({ path: `${out}/${k}-sheet.png`, fullPage: true });
    await sheet.close();
  }
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
