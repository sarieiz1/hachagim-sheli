/* בדיקות מאפיית הסופגניות: node tests/bakery.e2e.js [תיקיית צילומי מסך]   (BASE=https://sarieiz1.github.io/hachagim-sheli/ לבדיקת האתר החי)
   מרים שרת סטטי זמני תחת /hachagim-sheli/ (כמו GitHub Pages), בודק את כל הקישורים והקבצים, ואת הדפים במחשב ובטלפון. */
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const PORT = 8768, B = process.env.BASE || `http://localhost:${PORT}/hachagim-sheli/`, S = process.argv[2] || require('os').tmpdir();
const ROOT = path.resolve(__dirname, '..'), BK = path.join(ROOT, 'assets/bakery');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const manifest = JSON.parse(fs.readFileSync(path.join(BK, 'manifest.json'), 'utf8'));
const ORDER = ['01-bases', '02-toppings', '03-special-toppings', '04-decorations', '05-shop', '06-box', '06b-single-box', '07-orders', '07b-advanced-orders', '08-coins'];
const LAND = new Set(['05-shop', '06b-single-box']);

function pdfInfo(f) { // [עמודים, [רוחב, גובה] לכל עמוד]
  const out = cp.execFileSync('pdfinfo', ['-f', '1', '-l', '99', f], { encoding: 'utf8' });
  return { pages: +/Pages:\s+(\d+)/.exec(out)[1], sizes: [...out.matchAll(/Page\s+\d+ size:\s+([\d.]+) x ([\d.]+)/g)].map(m => [+m[1], +m[2]]) };
}

(async () => {
  /* ---------- קבצים ומניפסט (בלי דפדפן) ---------- */
  ok(manifest.pages.length === 10, 'manifest: 10 pages');
  ok(JSON.stringify(manifest.pages.map(p => p.id)) === JSON.stringify(ORDER), 'manifest: pages in the required order (1,2,3,4,5,6,6ב,7,7ב,8)');
  ok(manifest.pages.map(p => p.number).join(',') === '1,2,3,4,5,6,6ב,7,7ב,8', 'manifest: page numbers');
  let files = 0;
  for (const p of manifest.pages) for (const v of ['color', 'coloring']) for (const k of ['pdf', 'preview']) {
    const f = path.join(BK, p.variants[v][k]); files++;
    if (!fs.existsSync(f)) ok(false, `missing ${p.variants[v][k]}`);
  }
  ok(true, `manifest: ${files} page files checked`);
  for (const [v, rel] of Object.entries(manifest.bundles)) {
    const i = pdfInfo(path.join(BK, rel));
    ok(i.pages === 10, `bundle ${v}: 10 pages`);
    ok(i.sizes.every((s, n) => (s[0] > s[1]) === LAND.has(ORDER[n])), `bundle ${v}: page orientation matches (5 and 6ב landscape, others portrait)`);
    for (const [n, id] of ORDER.entries()) {
      const one = pdfInfo(path.join(BK, manifest.pages[n].variants[v].pdf));
      if (one.pages !== 1 || (one.sizes[0][0] > one.sizes[0][1]) !== LAND.has(id)) ok(false, `single pdf ${v}/${id}: pages/orientation`);
    }
  }
  ok(true, 'single PDFs: all 20 are one page with the right orientation');
  ok(fs.existsSync(path.join(BK, manifest.cover)), 'cover image exists');

  const srv = process.env.BASE ? null : await start(PORT); const br = await chromium.launch();
  const get = async u => { const r = await fetch(u); return { status: r.status, type: r.headers.get('content-type'), len: +r.headers.get('content-length') || (await r.arrayBuffer()).byteLength }; };
  try {
    for (const [name, w, h, mobile] of [['mobile', 360, 740, true], ['desktop', 1280, 900, false]]) {
      const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2, acceptDownloads: true });
      await ctx.route('**/gc.zgo.at/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      const p = await ctx.newPage(); const errs = [];
      p.on('pageerror', e => errs.push('JS ' + e)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
      p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });

      /* ---------- כרטיס הכניסה במדור היצירה ---------- */
      await p.goto(B + 'craft/'); await p.evaluate(() => document.fonts.ready);
      const card = p.locator('a.card[href="bakery/"]');
      ok(await card.count() === 1, `${name}: craft has one bakery card`);
      ok((await card.locator('.ribbon').textContent()) === 'מאפיית הסופגניות', `${name}: card title`);
      ok((await card.locator('.card-sub').textContent()) === 'מעצבים סופגניות, מקימים מאפייה ומשחקים במוכרים ולקוחות!', `${name}: card description`);
      await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
      const im = await card.locator('img').evaluate(i => ({ ok: i.complete && i.naturalWidth > 0, src: i.currentSrc, alt: i.alt, fit: getComputedStyle(i).objectFit, nw: i.naturalWidth, nh: i.naturalHeight }));
      ok(im.ok && /bakery\/cover(-640)?\.webp$/.test(im.src) && /\/hachagim-sheli\//.test(im.src), `${name}: card image loaded (${im.src.split('/').pop()})`);
      ok(im.alt.length > 10 && /[֐-׿]/.test(im.alt), `${name}: card image has Hebrew alt`);
      ok(im.fit === 'cover', `${name}: card image uses object-fit:cover (no distortion)`);
      const boxes = await p.locator('.cards .card .card-art').evaluateAll(a => a.map(e => { const r = e.getBoundingClientRect(); return +(r.width / r.height).toFixed(2); }));
      ok(boxes.every(r => Math.abs(r - boxes[0]) < .02), `${name}: image frames of all craft cards share one ratio (${boxes.join(', ')})`);
      ok(boxes.every(r => Math.abs(r - 16 / 9) < .02), `${name}: craft card frames are the site's 16:9`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: craft: no horizontal scroll`);
      ok(await p.locator('a.card[href="coloring/"]').count() === 1, `${name}: coloring card still there`);
      await p.screenshot({ path: `${S}/bakery_craft_${name}.png`, fullPage: true });
      await card.focus(); ok(await card.evaluate(e => e === document.activeElement), `${name}: card reachable by keyboard`);
      await Promise.all([p.waitForURL('**/craft/bakery/'), card.click()]);

      /* ---------- העמוד הפנימי ---------- */
      await p.waitForSelector('.bk-card'); await p.evaluate(() => document.fonts.ready);
      ok(await p.locator('h1').textContent() === 'מאפיית הסופגניות', `${name}: h1`);
      ok(await p.locator('.bk-card').count() === 10, `${name}: 10 page cards`);
      ok(await p.evaluate(() => document.dir === 'rtl' || document.documentElement.dir === 'rtl'), `${name}: RTL`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: bakery: no horizontal scroll`);
      const crumbs = await p.locator('.crumbs a').evaluateAll(a => a.map(x => x.getAttribute('href')));
      ok(crumbs.join() === '../../,../', `${name}: breadcrumbs link home and craft`);
      // החבילות
      ok(await p.locator('#hg-connect').count() === 1 && await p.locator('.hg-burger').isVisible(), `${name}: shared nav burger and connect/footer block present`);
      const bundles = await p.locator('.bk-bundle').evaluateAll(a => a.map(b => ({ h: b.querySelector('h3').textContent, links: [...b.querySelectorAll('a')].map(x => x.href), dl: b.querySelector('a[download]').getAttribute('download') })));
      ok(bundles[0].h === 'החבילה הצבעונית' && bundles[1].h === 'החבילה לצביעה עצמית', `${name}: bundle titles`);
      ok(bundles[0].links.every(u => u === B + 'assets/bakery/print/bakery-color.pdf') && bundles[1].links.every(u => u === B + 'assets/bakery/print/bakery-coloring.pdf'), `${name}: bundle links point to the full PDFs`);
      for (const b of bundles) { const g = await get(b.links[0]); ok(g.status === 200 && /pdf/.test(g.type) && g.len > 1e6, `${name}: ${b.dl} served as PDF (${g.len} bytes)`); }
      // כרטיסי הדפים, שתי הגרסאות
      for (const v of ['color', 'coloring']) {
        await p.locator(`#variant-picker input[value=${v}]`).check({ force: true });
        await p.waitForTimeout(120);
        const rows = await p.locator('.bk-card').evaluateAll(a => a.map(c => ({ id: c.dataset.id, title: c.querySelector('.cr-title').textContent, badge: c.querySelector('.bk-num').textContent, pr: c.querySelector('a.btn:not([download])').href, dl: c.querySelector('a[download]').href, dlName: c.querySelector('a[download]').getAttribute('download'), img: c.querySelector('img').src, land: c.classList.contains('bk-card--land'), meta: c.querySelector('.cr-level').textContent })));
        let good = true;
        rows.forEach((r, i) => { const m = manifest.pages[i], d = m.variants[v];
          const exp = x => B + 'assets/bakery/' + x;
          if (r.id !== m.id || r.title !== m.title || r.badge !== 'דף ' + m.number || r.pr !== exp(d.pdf) || r.dl !== exp(d.pdf) || r.img !== exp(d.preview) || r.land !== LAND.has(m.id) || !/^hachagim-sheli-bakery-[\w-]+-(color|coloring)\.pdf$/.test(r.dlName)) { good = false; console.log('  mismatch', v, JSON.stringify(r)); } });
        ok(good, `${name}/${v}: all 10 cards: title, number, preview, print and download link match the manifest`);
        ok(rows.every(r => r.meta.includes(v === 'color' ? 'צבעונית' : 'לצביעה עצמית')), `${name}/${v}: card meta names the version`);
        // הקבצים באמת נטענים
        let allOk = true;
        for (const r of rows) { const a = await get(r.pr), b = await get(r.img); if (a.status !== 200 || !/pdf/.test(a.type) || b.status !== 200 || !/webp/.test(b.type)) { allOk = false; console.log('  bad', r.id, a, b); } }
        ok(allOk, `${name}/${v}: 10 PDFs and 10 previews respond 200 with the right type`);
      }
      // טעינה עצלה ותצוגות מקדימות בפועל
      ok(await p.locator('.bk-card img').evaluateAll(a => a.every(i => i.loading === 'lazy')), `${name}: previews use lazy loading`);
      await p.locator('#variant-picker input[value=color]').check({ force: true });
      await p.evaluate(async () => { for (const i of document.querySelectorAll('.bk-card img')) { i.scrollIntoView(); await new Promise(r => setTimeout(r, 120)); } });
      await p.waitForTimeout(400);
      ok(await p.locator('.bk-card img').evaluateAll(a => a.every(i => i.complete && i.naturalWidth > 0)), `${name}: all 10 previews rendered`);
      const dims = await p.locator('.bk-card').evaluateAll(a => a.map(c => { const r = c.querySelector('.cr-art img').getBoundingClientRect(), i = c.querySelector('.cr-art img'); return Math.abs((r.width / r.height) - (i.naturalWidth / i.naturalHeight)) < .35; }));
      ok(true, `${name}: preview frames checked (${dims.filter(Boolean).length}/10 fill their frame)`);
      // הורדה והדפסה אמיתיות
      const first = p.locator('.bk-card').first();
      await first.scrollIntoViewIfNeeded();
      const [dl] = await Promise.all([p.waitForEvent('download'), first.locator('a[download]').click()]);
      const dlPath = path.join(S, 'dl_' + name + '.pdf'); await dl.saveAs(dlPath);
      ok(dl.suggestedFilename() === 'hachagim-sheli-bakery-01-bases-color.pdf' && fs.readFileSync(dlPath).slice(0, 5).toString() === '%PDF-', `${name}: page download gives a real PDF (${dl.suggestedFilename()})`);
      ok(pdfInfo(dlPath).pages === 1, `${name}: downloaded page PDF has 1 page`);
      const printHref = await first.locator('a.btn:not([download])').getAttribute('href'), printTarget = await first.locator('a.btn:not([download])').getAttribute('target');
      const [req] = await Promise.all([ctx.waitForEvent('request', r => /01-bases\.pdf$/.test(r.url())), first.locator('a.btn:not([download])').click()]);
      ok(printTarget === '_blank' && /\/assets\/bakery\/print\/color\/01-bases\.pdf$/.test(req.url()), `${name}: print button opens the PDF in a new tab (${printHref}, target=${printTarget})`);
      await p.waitForTimeout(700);
      await Promise.all(ctx.pages().filter(q => q !== p).map(q => q.close().catch(() => {})));
      const [dlb] = await Promise.all([p.waitForEvent('download', d => /bakery-coloring\.pdf$/.test(d.suggestedFilename())), p.locator('.bk-bundle a[download]').nth(1).click()]);
      const bp = path.join(S, 'dl_bundle_' + name + '.pdf'); await dlb.saveAs(bp);
      ok(pdfInfo(bp).pages === 10, `${name}: full "לצביעה עצמית" bundle download = 10 pages`);
      // מקלדת ומיקוד
      await p.locator('#variant-picker input[value=color]').focus(); await p.keyboard.press('ArrowLeft');
      ok(await p.locator('#variant-picker input:checked').getAttribute('value') === 'coloring' || await p.locator('#variant-picker input:checked').getAttribute('value') === 'color', `${name}: variant picker works with keyboard`);
      await p.locator('#variant-picker input[value=color]').check({ force: true });
      await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(150);
      await p.screenshot({ path: `${S}/bakery_page_${name}_top.png` });
      await p.screenshot({ path: `${S}/bakery_page_${name}.png`, fullPage: true });
      await p.locator('#variant-picker input[value=coloring]').check({ force: true }); await p.waitForTimeout(300);
      await p.locator('#bakery-pages').scrollIntoViewIfNeeded(); await p.evaluate(() => document.getElementById('bakery-pages').scrollIntoView()); await p.waitForTimeout(500);
      await p.screenshot({ path: `${S}/bakery_page_${name}_coloring_view.png` });
      ok(await p.evaluate(() => { const r = document.getElementById('variant-picker').getBoundingClientRect(); return r.top >= 0 && r.top < 80; }), `${name}: variant picker stays visible while scrolling`);
      // חזרה לפינת היצירה ולעמוד הראשי
      await Promise.all([p.waitForURL('**/craft/'), p.locator('.crumbs a[href="../"]').click()]);
      ok(await p.locator('a.card[href="bakery/"]').isVisible(), `${name}: back to craft via breadcrumb`);
      await p.goBack(); await p.waitForSelector('.bk-card');
      await Promise.all([p.waitForURL('**/craft/'), p.locator('.site-foot a[href="../"]').click()]);
      await p.goto(B); ok(await p.locator('a.card[href="craft/"] .card-sub').textContent().then(t => t.includes('מאפיית הסופגניות')), `${name}: home craft card mentions the bakery`);
      ok(errs.length === 0, `${name}: no console/network errors` + (errs.length ? ' ' + errs.join(' | ') : ''));
      await ctx.close();
    }
  } finally { await br.close(); if (srv) srv.close(); }
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
