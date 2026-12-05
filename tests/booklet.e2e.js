// בדיקת דפדפן למדור החוברת: node tests/booklet.e2e.js [תיקיית צילומי מסך]
// מרים שרת סטטי זמני מתיקיית האתר (או BASE=כתובת, למשל האתר החי) ובודק את שני הכפתורים בנייד ובמחשב.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), S = process.argv[2] || '/tmp';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function serve() {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
      r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, () => res(srv));
  });
}

(async () => {
  let srv, BASE = process.env.BASE;
  if (!BASE) { srv = await serve(); BASE = `http://localhost:${srv.address().port}/`; }
  const b = await chromium.launch();
  for (const [name, vw, vh, mobile] of [['mobile', 360, 740, true], ['desktop', 1280, 900, false]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile, acceptDownloads: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push('JS ' + e)); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    await p.goto(BASE); await p.evaluate(() => document.fonts.ready);
    const card = p.locator('.booklet').first();
    ok(await card.isVisible(), `${name}: booklet section visible on home`);
    ok(await p.locator('.booklet h3').innerText() === 'חוברת חנוכה לכל המשפחה', `${name}: title`);
    ok((await card.innerText()).includes('שרי אייזנבך'), `${name}: creator credit shown`);
    const order = await p.evaluate(() => { const a = document.querySelector('.booklets-sec'), c = document.querySelector('.cards'); return !!(c.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING); });
    ok(order, `${name}: activity cards appear before the booklet in option 3`);
    ok(await p.locator('.cards .card').count() >= 1 && await p.locator('.cards .card').first().isVisible(), `${name}: existing section card still visible`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no horizontal scroll`);
    await p.locator('.booklets-sec').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const i = document.querySelector('.booklet-cover img'); i.scrollIntoView(); return i.complete && i.naturalWidth > 0 && /cover(-640)?\.webp/.test(i.currentSrc); }), `${name}: cover image loaded`);
    await p.screenshot({ path: `${S}/bk_home_${name}.png`, fullPage: true });

    // כפתור הורדה
    const dlBtn = card.getByRole('link', { name: 'הורדת החוברת להדפסה' });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), dlBtn.click()]);
    const tmp = `${S}/dl_${name}.pdf`; await dl.saveAs(tmp);
    ok(dl.suggestedFilename().endsWith('.pdf'), `${name}: download filename ${dl.suggestedFilename()}`);
    ok(sha(tmp) === sha(path.join(ROOT, 'booklets/chanukah-5787/booklet.pdf')) && fs.readFileSync(tmp).slice(0, 5).toString() === '%PDF-', `${name}: downloaded PDF identical to original (${fs.statSync(tmp).size} bytes)`);

    // כפתור עיון
    await Promise.all([p.waitForURL(/booklets\/chanukah-5787\/$/), card.getByRole('link', { name: 'עיון בחוברת', exact: true }).click()]);
    await p.waitForLoadState('load');
    ok(await p.locator('.bk-page').count() === 8, `${name}: viewer has 8 pages`);
    for (let i = 1; i <= 8; i++) { await p.locator(`#page-${i}`).scrollIntoViewIfNeeded(); await p.waitForTimeout(150); }
    await p.waitForTimeout(400);
    ok(await p.evaluate(() => [...document.querySelectorAll('.bk-page img')].every(i => i.complete && i.naturalWidth > 900)), `${name}: all 8 page images loaded at full resolution`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: viewer no horizontal scroll`);
    await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${S}/bk_view_${name}.png` });
    const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.locator('.bk-bar a.btn').first().click()]);
    await dl2.saveAs(`${S}/dl2_${name}.pdf`);
    ok(sha(`${S}/dl2_${name}.pdf`) === sha(path.join(ROOT, 'booklets/chanukah-5787/booklet.pdf')), `${name}: download from viewer identical`);
    ok(errs.length === 0, `${name}: no JS errors / 4xx` + (errs.length ? ' ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  await b.close(); if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
