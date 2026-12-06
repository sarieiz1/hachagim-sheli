// בדיקת עשן לסידור סיפור החנוכה: node tests/story-order.e2e.js   (BASE=כתובת לבדיקת האתר החי)
// בודק: 6 תמונות story-01..06 נטענות (כרטיסים, slots, רשימת סיום), הנחה, החזרה, סדר שגוי, תיקון, סיום והתחלה חוזרת.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const serve = () => new Promise(res => { const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, () => res(srv)); });
const TITLES = ['הגזרות', 'הניצחון', 'טיהור ההיכל', 'פך השמן', 'הנס', 'הלל והודאה'];

(async () => {
  let srv, BASE = process.env.BASE;
  if (!BASE) { srv = await serve(); BASE = `http://localhost:${srv.address().port}/`; }
  const b = await chromium.launch();
  for (const [name, vw, vh, mobile] of [['mobile', 390, 844, true], ['desktop', 1440, 900, false]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push('JS ' + e)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
    p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    await p.goto(BASE + 'stories/story-order/');
    await p.waitForSelector('#tray .tcard');
    const imgsOk = async sel => p.evaluate(async s => { const i = [...document.querySelectorAll(s)]; await Promise.all(i.map(x => x.decode ? x.decode().catch(() => {}) : 0)); return i.map(x => x.complete && x.naturalWidth > 0 ? (x.getAttribute('src').match(/story-0\d\.webp$/) || [''])[0] : null); }, sel);

    // 6 תמונות בכרטיסי הבחירה, כולן story-01..06 וכולן נטענות
    const tray = await imgsOk('#tray .tcard img');
    ok(tray.length === 6 && tray.every(Boolean), `${name}: 6 tray images loaded (${tray.join(',')})`);
    ok(JSON.stringify([...tray].sort()) === JSON.stringify([1, 2, 3, 4, 5, 6].map(n => `story-0${n}.webp`)), `${name}: tray uses story-01..06 exactly once`);
    // מיפוי: כל כרטיס מציג את התמונה של הכותרת שלו
    const map = await p.evaluate(() => [...document.querySelectorAll('#tray .tcard')].map(c => [c.querySelector('b').textContent, c.querySelector('img').getAttribute('src').match(/story-0(\d)/)[1]]));
    ok(map.every(([t, n]) => TITLES.indexOf(t) === +n - 1), `${name}: each title matches its story image number`);

    const pick = async title => p.locator('#tray .tcard', { hasText: title }).first().click();
    const slotImg = async i => p.evaluate(i => { const im = document.querySelectorAll('#strip .slot')[i].querySelector('img'); return im ? im.getAttribute('src').match(/story-0\d/)[0] : null; }, i);

    // הנחה
    await pick(TITLES[0]);
    ok(await slotImg(0) === 'story-01', `${name}: placing card 1 fills slot 1 with story-01`);
    ok((await p.locator('#tray .tcard').count()) === 5, `${name}: tray shrinks to 5`);
    const sl = await imgsOk('#strip .slot img'); ok(sl.length === 1 && sl[0] === 'story-01.webp', `${name}: slot image loads`);
    // החזרה
    await p.locator('#strip .slot').nth(0).click();
    ok((await p.locator('#tray .tcard').count()) === 6 && !(await slotImg(0)), `${name}: returning a card puts it back in the tray`);
    // סדר שגוי: הסדר ההפוך
    for (const t of [...TITLES].reverse()) await pick(t);
    await p.waitForSelector('#strip .slot.wrong', { timeout: 4000 });
    const wrongN = await p.locator('#strip .slot.wrong').count();
    ok(wrongN === 6, `${name}: fully reversed order -> all 6 flagged wrong (${wrongN})`);
    ok(await p.locator('#msg.warn').count() === 1, `${name}: warning message shown`);
    await p.waitForFunction(() => document.querySelectorAll('#strip .slot img').length === 0 && document.querySelectorAll('#tray .tcard').length === 6, null, { timeout: 4000 });
    ok(true, `${name}: wrong cards returned to the tray automatically`);
    ok(await p.locator('#done').isHidden(), `${name}: not finished after wrong order`);
    // תיקון: קודם שני נכונים ואז שאר בסדר שגוי, ואז תיקון
    await pick(TITLES[0]); await pick(TITLES[1]); await pick(TITLES[3]); await pick(TITLES[2]); await pick(TITLES[4]); await pick(TITLES[5]);
    await p.waitForSelector('#strip .slot.locked', { timeout: 4000 });
    const locked = await p.locator('#strip .slot.locked').count();
    ok(locked === 4, `${name}: correct cards lock in place (${locked} locked)`);
    await p.waitForFunction(() => document.querySelectorAll('#tray .tcard').length === 2, null, { timeout: 4000 });
    await pick(TITLES[2]); await pick(TITLES[3]);
    // סיום
    await p.waitForSelector('#done:not([hidden])', { timeout: 5000 });
    ok(true, `${name}: completion panel shown`);
    const done = await imgsOk('#story-list img');
    ok(done.length === 6 && done.join(',') === [1, 2, 3, 4, 5, 6].map(n => `story-0${n}.webp`).join(','), `${name}: done list shows 6 images in story order (${done.join(',')})`);
    ok(await p.locator('#story-list li b').allTextContents().then(a => JSON.stringify(a) === JSON.stringify(TITLES)), `${name}: done list titles in order`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no horizontal scroll`);
    // התחלה חוזרת
    await p.click('#again');
    await p.waitForSelector('#tray .tcard');
    ok(await p.locator('#done').isHidden() && (await p.locator('#tray .tcard').count()) === 6 && (await p.locator('#strip .slot img').count()) === 0, `${name}: restart resets the game`);
    ok(errs.length === 0, `${name}: no console errors / 4xx` + (errs.length ? ' ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  await b.close(); if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
