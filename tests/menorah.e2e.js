// בדיקת דפדפן לחנוכייה בעמוד הבית: node tests/menorah.e2e.js [תיקיית צילומי מסך]   (BASE=כתובת לבדיקת האתר החי)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), S = process.argv[2] || '/tmp';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const serve = () => new Promise(res => { const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, () => res(srv)); });
const lit = p => p.evaluate(() => [...document.querySelectorAll('.menorah .candle.lit')].map(c => +c.dataset.i).sort((a, b) => a - b));

(async () => {
  let srv, BASE = process.env.BASE;
  if (!BASE) { srv = await serve(); BASE = `http://localhost:${srv.address().port}/`; }
  const b = await chromium.launch();
  for (const [name, vw, vh, mobile] of [['mobile', 360, 740, true], ['desktop', 1280, 900, false]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push('JS ' + e)); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    for (const [q, want, label] of [['2026-12-03', [0], 'before Chanukah'], ['2026-12-04T18:00', [0, 1], 'night 1'], ['2026-12-07T20:00', [0, 1, 2, 3, 4], 'night 4'], ['2026-12-11T19:00', [0, 1, 2, 3, 4, 5, 6, 7, 8], 'night 8'], ['2027-01-10', [0, 1, 2, 3, 4, 5, 6, 7, 8], 'after Chanukah']]) {
      await p.goto(BASE + '?date=' + q); await p.waitForTimeout(2400);
      const got = await lit(p);
      ok(JSON.stringify(got) === JSON.stringify(want), `${name} ${label}: lit candles ${JSON.stringify(got)}`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} ${label}: no horizontal scroll`);
      if (q === '2026-12-07T20:00' || q === '2026-12-03') await p.screenshot({ path: `${S}/mn_${name}_${q.slice(0, 10)}.png`, clip: { x: 0, y: 0, width: vw, height: Math.min(vh * 1.3, 1100) }, fullPage: true });
    }
    // בלי ?date: מצב אמיתי לפי התאריך הנוכחי, רק לוודא שאין שגיאה
    await p.goto(BASE); await p.waitForTimeout(800);
    ok((await lit(p)).includes(0), `${name}: real-date render has shamash lit`);
    // אנימציה רצה על להבה דלוקה ונעצרת מחוץ למסך
    await p.goto(BASE + '?date=2026-12-07T20:00'); await p.waitForTimeout(1500);
    const anim = await p.evaluate(() => { const f = document.querySelector('.candle.lit .flame'); const a = f.getAnimations().map(x => x.animationName + ':' + x.playState); return a; });
    ok(anim.some(x => x === 'flick:running'), `${name}: flame flicker animation running (${anim})`);
    const unlitAnim = await p.evaluate(() => document.querySelector('.candle:not(.lit) .flame').getAnimations().length);
    ok(unlitAnim === 0, `${name}: unlit candles are not animated`);
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.getElementById('menorah-art').classList.contains('is-offscreen')), `${name}: animations paused when menorah off-screen`);
    ok(errs.length === 0, `${name}: no JS errors / 4xx` + (errs.length ? ' ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  // תנועה מופחתת: בלי אנימציות
  const ctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 360, height: 740 } }); const p = await ctx.newPage();
  await p.goto(BASE + '?date=2026-12-07T20:00'); await p.waitForTimeout(800);
  ok(await p.evaluate(() => document.querySelector('.candle.lit .flame').getAnimations().length === 0), 'reduced-motion: no flame animation');
  ok((await lit(p)).length === 5, 'reduced-motion: candles still lit');
  await b.close(); if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
