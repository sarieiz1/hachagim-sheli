// בדיקת חנוכיית הזהב v3: node tests/menorah-v3.e2e.js [תיקיית צילומי מסך]   (BASE=כתובת לבדיקת האתר החי)
// מוודא את תשעת מצבי ההדלקה: ספירה, מיקום הלהבות על הפתילים, סדר מימין לשמאל, שמש גבוהה, בלי להבות בנרות כבויים,
// הילה/השתקפות, עצירה מחוץ למסך, תנועה מופחתת, טעינת הנכסים מתת-נתיב, והיעדר חפיפה/חיתוך.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// שרת עם תת-נתיב /hachagim-sheli/ כמו ב-GitHub Pages
const serve = () => new Promise(res => { const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith('/hachagim-sheli/')) { r.writeHead(404); return r.end(); } const f = path.join(ROOT, u.slice('/hachagim-sheli/'.length).replace(/\/$/, '/index.html') || 'index.html'); const ff = fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : (u === '/hachagim-sheli/' ? path.join(ROOT, 'index.html') : f); if (!ff.startsWith(ROOT) || !fs.existsSync(ff)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(ff)] || 'application/octet-stream' }); fs.createReadStream(ff).pipe(r); }).listen(0, () => res(srv)); });
// date -> [candles lit besides shamash]
const STATES = [['2026-12-03', 0, 'before'], ['2026-12-04T12:00', 0, 'day 24 Kislev before sunset'], ['2026-12-04T18:00', 1, 'night 1'], ['2026-12-05T20:00', 2, 'night 2'], ['2026-12-06T20:00', 3, 'night 3'], ['2026-12-07T20:00', 4, 'night 4'], ['2026-12-08T20:00', 5, 'night 5'], ['2026-12-09T20:00', 6, 'night 6'], ['2026-12-10T20:00', 7, 'night 7'], ['2026-12-11T19:00', 8, 'night 8'], ['2027-01-10', 8, 'after Chanukah']];

(async () => {
  let srv, BASE = process.env.BASE;
  if (!BASE) { srv = await serve(); BASE = `http://localhost:${srv.address().port}/hachagim-sheli/`; }
  const S = process.argv[2];
  const b = await chromium.launch();
  for (const [name, vw, vh, mobile] of [['320', 320, 640, true], ['360', 360, 740, true], ['390', 390, 844, true], ['768', 768, 1024, false], ['1280', 1280, 800, false], ['1440', 1440, 900, false], ['landscape', 844, 390, true]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile });
    const p = await ctx.newPage(); const errs = [], assets = {};
    p.on('pageerror', e => errs.push('JS ' + e)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
    p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); if (/menorah-v3\/(body|candle)\.webp/.test(r.url())) assets[r.url().split('/').pop()] = r.status(); });
    let refl = {};
    for (const [q, want, label] of STATES) {
      await p.goto(BASE + '?date=' + q); await p.waitForTimeout(2600);
      const g = await p.evaluate(() => {
        const svg = document.getElementById('menorah'), art = document.getElementById('menorah-art');
        const cs = [...svg.querySelectorAll('.candle')].map(c => {
          const i = +c.dataset.i, lit = c.classList.contains('lit'), fl = c.querySelector('.flame').getBoundingClientRect(), img = c.querySelector('image').getBoundingClientRect(), lw = c.querySelector('.lw');
          return { i, lit, fx: fl.x + fl.width / 2, ftop: fl.y, fbot: fl.y + fl.height, ix: img.x + img.width / 2, itop: img.y, ibot: img.y + img.height, op: +getComputedStyle(lw).opacity, anim: c.querySelector('.flame').getAnimations().length };
        });
        const a = art.getBoundingClientRect(), hero = document.querySelector('.hero').getBoundingClientRect();
        const R = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
        const refl = +getComputedStyle(svg.querySelector('.mn3-reflection')).opacity;
        return { cs, art: { l: a.left, r: a.right, t: a.top, b: a.bottom }, hero: { t: hero.top, b: hero.bottom }, lead: R('.hero .lead'), h1: R('.hero h1'), brand: R('.site-head .brand img'), burger: R('.hg-burger'), refl, vw: innerWidth, sw: document.documentElement.scrollWidth, n: art.style.getPropertyValue('--n'), imgsOk: [...svg.querySelectorAll('image')].length, aria: svg.getAttribute('aria-label') };
      });
      const litIdx = g.cs.filter(c => c.lit).map(c => c.i).sort((x, y) => x - y);
      ok(JSON.stringify(litIdx) === JSON.stringify([0, ...Array.from({ length: want }, (_, k) => k + 1)]), `${name} ${label}: lit candles ${JSON.stringify(litIdx)}`);
      // להבות דלוקות מחוברות לפתיל (מרכז הלהבה מעל מרכז הנר) ומונפשות; כבויות: בלי להבה גלויה ובלי אנימציה
      const lit = g.cs.filter(c => c.lit), unlit = g.cs.filter(c => !c.lit);
      ok(lit.every(c => Math.abs(c.fx - c.ix) < Math.max(3, g.art.r - g.art.l) * 0.012 + 2 && c.op > 0.95 && c.anim > 0), `${name} ${label}: lit flames sit on their wicks and animate`);
      ok(unlit.every(c => c.op === 0 && c.anim === 0), `${name} ${label}: unlit candles have no flame/glow and no animation`);
      // סדר: נר 1 הימני ביותר, ואז שמאלה; השמש במרכז וגבוה מהאחרים
      const holiday = g.cs.filter(c => c.i > 0).sort((x, y) => x.i - y.i);
      ok(holiday.every((c, k) => k === 0 || c.ix < holiday[k - 1].ix - 4), `${name} ${label}: candles 1..8 run right-to-left`);
      const sh = g.cs.find(c => c.i === 0);
      ok(holiday.every(c => sh.itop < c.itop - 10) && holiday.slice(0, 4).every(c => c.ix > sh.ix) && holiday.slice(4).every(c => c.ix < sh.ix), `${name} ${label}: shamash raised and in the centre`);
      ok(holiday.every(c => Math.abs(c.itop - holiday[0].itop) < 1.5), `${name} ${label}: holiday candles at one height`);
      // חיתוך וחפיפה
      ok(g.sw <= g.vw, `${name} ${label}: no horizontal scroll`);
      const topFlame = Math.min(...lit.map(c => c.ftop));
      ok(topFlame >= g.hero.t + 2, `${name} ${label}: highest flame not clipped by hero top (${Math.round(topFlame - g.hero.t)}px below)`);
      const lead = g.lead, ov = (a, b) => b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
      // כל נר (ולהבה דלוקה) נבדק בנפרד מול כותרת/לוגו/המבורגר/טקסט, כדי שתיבת ה-SVG הריקה סביבם לא תיחשב חפיפה
      const boxes = g.cs.flatMap(c => [{ l: c.ix - 34, r: c.ix + 34, t: c.lit ? c.ftop : c.itop, b: c.ibot }]);
      ok(boxes.every(bx => !ov(bx, g.h1) && !ov(bx, g.brand) && !ov(bx, g.burger) && !ov(bx, lead)), `${name} ${label}: candles/flames do not cover title/logo/burger/text`);
      ok(g.imgsOk === 10, `${name} ${label}: 9 candle images + body image present`);
      refl[want] = g.refl;
      if (S && ['2026-12-03', '2026-12-05T20:00', '2026-12-07T20:00', '2026-12-11T19:00'].includes(q) && ['390', '1440', '768', '320', '1280'].includes(name)) await p.screenshot({ path: `${S}/m3_${name}_${want}.png`, clip: { x: 0, y: 0, width: vw, height: Math.min(vh, 760) } });
    }
    ok(refl[0] < refl[4] && refl[4] < refl[8], `${name}: reflection grows with candle count (${refl[0].toFixed(2)} < ${refl[4].toFixed(2)} < ${refl[8].toFixed(2)})`);
    ok(assets['body.webp'] === 200 && assets['candle.webp'] === 200, `${name}: assets loaded from /hachagim-sheli/ subpath (${JSON.stringify(assets)})`);
    ok(errs.length === 0, `${name}: no console/JS/404 errors` + (errs.length ? ' ' + [...new Set(errs)].join(' | ') : ''));
    // בלי פרמטר date: רנדור בתאריך האמיתי, רק השמש לפחות
    await p.goto(BASE); await p.waitForTimeout(1500);
    ok(await p.evaluate(() => document.querySelectorAll('.candle.lit').length >= 1 && !!document.querySelector('.candle[data-i="0"].lit')), `${name}: no ?date -> renders, shamash lit`);
    await ctx.close();
  }
  // ריצוד נעצר מחוץ למסך; תנועה מופחתת: להבות נכונות בלי אנימציה
  { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true }); const p = await ctx.newPage();
    await p.goto(BASE + '?date=2026-12-07T20:00'); await p.waitForTimeout(2000);
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.candle.lit .flame')).animationName === 'flick' && document.querySelector('.candle.lit .flame').getAnimations()[0].playState === 'running'), 'flicker runs on screen');
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.getElementById('menorah-art').classList.contains('is-offscreen') && document.querySelector('.candle.lit .flame').getAnimations().every(a => a.playState === 'paused')), 'flicker paused while off-screen');
    // קצבים שונים בין הלהבות
    const durs = await p.evaluate(() => [...document.querySelectorAll('.candle.lit')].map(c => getComputedStyle(c).getPropertyValue('--d').trim())); ok(new Set(durs).size > 1, `flames flicker at different rates (${durs.join(',')})`);
    await ctx.close(); }
  { const ctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, isMobile: true }); const p = await ctx.newPage();
    await p.goto(BASE + '?date=2026-12-07T20:00'); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ lit: document.querySelectorAll('.candle.lit').length, anim: [...document.querySelectorAll('.candle .flame, .candle .glow')].reduce((n, e) => n + e.getAnimations().length, 0), vis: [...document.querySelectorAll('.candle.lit .lw')].every(e => +getComputedStyle(e).opacity === 1) }));
    ok(r.lit === 5 && r.anim === 0 && r.vis, `reduced motion: 5 lit, flames visible, 0 animations (${JSON.stringify(r)})`); await ctx.close(); }
  await b.close(); if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
