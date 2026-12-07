/* מדידות ביצועים למשחק "מעצבים סופגניות" (Playwright, Chromium).
 * שני פרופילים: מחשב (ללא האטה) וטלפון מדומה (390×844, האטת מעבד ×4 ורשת "4G איטי": 150ms, 1.6Mbps).
 * זו הדמיה בלבד – לא מכשיר אמיתי. המספרים משמשים להשוואה ולזיהוי נסיגות, לא כהבטחה.
 * הרצה: node tests/bakery-game.perf.js [קובץ-JSON-לתוצאות]   (BASE=<כתובת> לאתר אחר) */
const { chromium } = require('playwright');
const fs = require('fs');
const startServer = require('./static-server.js');
const PORT = 8779;
const OUT = process.argv[2] || '/tmp/bakery-game-perf.json';

const PROFILES = [
  { name: 'desktop', ctx: { viewport: { width: 1366, height: 850 } }, cpu: 1, net: null },
  { name: 'mobile-emulated (CPU×4, slow 4G)', ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, cpu: 4,
    net: { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 } }
];

const stat = a => { const s = a.slice().sort((x, y) => x - y), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))]; return { n: a.length, avg: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +s[s.length - 1].toFixed(1) }; };

async function measure(browser, base, prof) {
  const ctx = await browser.newContext(prof.ctx), p = await ctx.newPage();
  await p.route('**/gc.zgo.at/**', r => r.abort());
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (prof.net) await cdp.send('Network.emulateNetworkConditions', prof.net);
  if (prof.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
  const R = { profile: prof.name };

  /* 1. טעינה: עד שהמשחק מוכן, ומשקל ההורדה */
  const t0 = Date.now();
  await p.goto(base + 'craft/bakery/game/', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__bakery, null, { timeout: 120000 });
  R.loadToReadyMs = Date.now() - t0;
  /* 2. בחירת הצורה הראשונה עד שהסופגנייה מצוירת (כולל הורדת שכבות הבסיס) */
  R.firstShapeMs = await p.evaluate(() => new Promise(res => {
    const t = performance.now(); document.querySelector('#shapes [data-shape=round]').click();
    (function w() { if (window.__bakery.painted()) res(+(performance.now() - t).toFixed(1)); else requestAnimationFrame(w); })();
  }));
  await p.waitForLoadState('networkidle');
  const bytes = await p.evaluate(() => performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation'))
    .reduce((a, e) => { const k = /\.(webp|png|jpg)(\?|$)/.test(e.name) ? 'images' : /\.js(\?|$)/.test(e.name) ? 'js' : /\.css/.test(e.name) ? 'css' : /\.(woff2?|ttf)/.test(e.name) ? 'fonts' : 'other'; a[k] = (a[k] || 0) + (e.encodedBodySize || e.transferSize || 0); a.total += (e.encodedBodySize || e.transferSize || 0); return a; }, { total: 0 }));
  R.downloadedKB = Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, Math.round(v / 1024)]));

  /* פונקציה בדף: לוחצים על כפתור ומודדים עד שהשכבה הנכונה צוירה */
  await p.evaluate(() => {
    window.__clickPaint = sel => new Promise(res => {
      const t = performance.now(); document.querySelector(sel).click();
      (function w() { if (window.__bakery.painted()) res(performance.now() - t); else requestAnimationFrame(w); })();
    });
  });
  const ids = async box => p.$$eval(box + ' [data-id]', b => b.map(x => x.dataset.id));
  /* 3. צבע בצק: פעם ראשונה (צביעה מחדש) ופעם שנייה (מהמטמון) */
  const dough = await ids('#dough-colors');
  await p.evaluate(() => { document.getElementById('tab-dough').click(); });
  const doughCold = [], doughWarm = [];
  for (const id of dough) doughCold.push(await p.evaluate(s => window.__clickPaint(s), `#dough-colors [data-id=${id}]`));
  for (const id of dough) doughWarm.push(await p.evaluate(s => window.__clickPaint(s), `#dough-colors [data-id=${id}]`));
  R.doughColorMs = { firstTime: stat(doughCold), cached: stat(doughWarm) };
  /* 4. צבע ציפוי (12 צבעים: חלקם איור מקורי, חלקם צבועים מחדש) */
  await p.evaluate(() => { document.getElementById('tab-coat').click(); });
  const coat = await ids('#coat-colors'), coatCold = [], coatWarm = [];
  for (const id of coat) coatCold.push(await p.evaluate(s => window.__clickPaint(s), `#coat-colors [data-id=${id}]`));
  for (const id of coat) coatWarm.push(await p.evaluate(s => window.__clickPaint(s), `#coat-colors [data-id=${id}]`));
  R.coatingColorMs = { firstTime: stat(coatCold), cached: stat(coatWarm) };
  /* 5. צבע אישי: 40 אירועי input רצופים במחוון הגוון של בוחר הצבע – כמה צביעות בפועל, ותוך כמה זמן הצבע האחרון מוצג אחרי "בחירה" */
  await p.evaluate(() => document.querySelector('#coat-colors .bg-sw--custom').click());
  R.customColor = await p.evaluate(() => new Promise(res => {
    const B = window.__bakery, r = document.querySelector('.hg-cp[open] .hg-cp-h'), r0 = B.renderer.stats.recolorCount;
    let i = 0; const t0 = performance.now();
    (function step() {
      r.value = (i * 9) % 360; r.dispatchEvent(new Event('input', { bubbles: true }));
      if (++i < 40) return setTimeout(step, 16);
      const tLast = performance.now(), want = HG.colorPicker.hslToHex(+r.value, +document.querySelector('.hg-cp-s').value, +document.querySelector('.hg-cp-l').value);
      document.querySelector('.hg-cp .hg-cp-ok').click();
      (function w() { if (B.painted() && B.editor.state.coating.color === want) res({ inputEvents: 40, inputSpanMs: +(tLast - t0).toFixed(0), recolorsPerformed: B.renderer.stats.recolorCount - r0, lastColorShownAfterMs: +(performance.now() - tLast).toFixed(1) }); else requestAnimationFrame(w); })();
    })();
  }));
  /* 6. גרירת קישוט: זמן ציור לכל פריים ומרווחי פריימים בזמן הגרירה */
  await p.evaluate(() => { document.getElementById('tab-deco').click(); });
  for (const sel of ['.bg-cat[data-cat=fruit]', '.bg-deco[data-id=cherries]', '.bg-cat[data-cat=creams]', '.bg-deco[data-id=cream_pink]', '.bg-cat[data-cat=sprinkles]', '.bg-scatter'])
    await p.evaluate(s => window.__clickPaint(s), sel);
  const B = await p.evaluate(() => { const B = window.__bakery, k = B.editor.state.decorations[0]; B.select(k.id); return { k, n: B.editor.state.decorations.length }; });
  const box = await p.locator('#stage-canvas').boundingBox(), s0 = await p.evaluate(([x, y]) => window.__bakery.a2s(x, y), [B.k.x, B.k.y]);
  await p.evaluate(() => {
    const rd = window.__bakery.renderer, orig = rd.drawDonut; window.__draws = []; window.__frames = [];
    rd.drawDonut = function () { const t = performance.now(), r = orig.apply(this, arguments); window.__draws.push(performance.now() - t); return r; };
    let last = performance.now(); window.__rafOn = true; (function f(now) { window.__frames.push(now - last); last = now; if (window.__rafOn) requestAnimationFrame(f); })(last);
  });
  await p.mouse.move(box.x + s0.x, box.y + s0.y); await p.mouse.down();
  for (let i = 1; i <= 60; i++) await p.mouse.move(box.x + s0.x + 70 * Math.sin(i / 9), box.y + s0.y + 40 * Math.sin(i / 6));
  await p.mouse.up();
  const drag = await p.evaluate(() => { window.__rafOn = false; return { draws: window.__draws, frames: window.__frames.slice(2) }; });
  R.drag = { decorationsOnDonut: B.n, drawMsPerFrame: stat(drag.draws), frameIntervalMs: stat(drag.frames), framesOver50ms: drag.frames.filter(x => x > 50).length };
  /* 7. מטמון: מעבר על כל הצורות × צבעי בצק × ציפויים – הזיכרון חסום */
  R.cacheStress = await p.evaluate(async () => {
    const B = window.__bakery, E = B.editor, shapes = ['round', 'heart', 'ring', 'mini'], doughs = ['classic', 'chocolate', 'pistachio', 'red_velvet'], coats = ['blue', 'white', 'chocolate', 'red'];
    const wait = () => new Promise(r => (function w() { if (B.painted()) r(); else requestAnimationFrame(w); })());
    E.run('clearDecorations'); let n = 0; const t = performance.now();
    for (const s of shapes) for (const d of doughs) for (const c of coats) { E.run('setShape', s); E.run('setDough', d); E.run('setCoatingPlain', c); await wait(); n++; }
    const rd = B.renderer;
    return { combinations: n, totalMs: +(performance.now() - t).toFixed(0), layers: rd.layers.stats(), bigImages: rd.bigImages.stats(), decoTints: rd.decoTints.stats(), recolorAvgMs: +(rd.stats.recolorMs / rd.stats.recolorCount).toFixed(2), recolorCount: rd.stats.recolorCount, jsHeapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null };
  });
  /* 8. תוצרים: מגש של 6 – תמונת המגש החגיגית ודפי הגזירה */
  R.outputs = await p.evaluate(async () => {
    const B = window.__bakery, C = B.core, E = B.editor, t = C.newTray();
    const list = [['round', 'chocolate'], ['heart', 'strawberry'], ['ring', 'blue'], ['mini', 'white'], ['round', 'pistachio'], ['heart', 'purple']];
    for (const [s, c] of list) { E.run('setShape', s); E.run('setCoatingPlain', c); C.tray.add(t, E.state); }
    let x = performance.now(); const img = await B.renderer.renderPersonal(t, 'נועה', 1); const personal = performance.now() - x;
    x = performance.now(); const blob = await new Promise(r => img.toBlob(r, 'image/jpeg', 0.92)); const encode = performance.now() - x;
    x = performance.now(); const pages = await B.renderer.renderCutoutPages(t.items); const cut = performance.now() - x;
    return { trayImageRenderMs: +personal.toFixed(0), trayImageSize: img.width + '×' + img.height, jpegEncodeMs: +encode.toFixed(0), jpegKB: Math.round(blob.size / 1024), cutoutRenderMs: +cut.toFixed(0), cutoutPages: pages.length };
  });
  await ctx.close();
  return R;
}

(async () => {
  let server = null, base = process.env.BASE;
  if (!base) { server = await startServer(PORT); base = `http://localhost:${PORT}/hachagim-sheli/`; }
  const browser = await chromium.launch(), all = [];
  try {
    for (const prof of PROFILES) { const r = await measure(browser, base, prof); all.push(r); console.log(JSON.stringify(r, null, 2)); }
  } finally { await browser.close(); if (server) server.close(); }
  fs.writeFileSync(OUT, JSON.stringify({ date: new Date().toISOString(), note: 'Chromium headless; mobile = emulation (CPU throttling ×4 + slow-4G network), not a real device', results: all }, null, 2));
  console.log('saved', OUT);
})().catch(e => { console.error(e); process.exit(1); });
