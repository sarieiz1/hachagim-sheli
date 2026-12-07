/* בדיקות דפדפן מלאות לפינת היצירה: node tests/coloring.e2e.js [תיקיית צילומי מסך]
   מרים בעצמו שרת סטטי זמני (tests/static-server.js) ומשתמש ב-Playwright. */
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path');
const PORT = 8767, B = `http://localhost:${PORT}/hachagim-sheli/`, S = process.argv[2] || require('os').tmpdir();
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/coloring/pages.json'), 'utf8')).pages;

async function open(browser, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.w || 390, height: opts.h || 844 }, isMobile: !!opts.mobile, hasTouch: !!opts.mobile, deviceScaleFactor: 1, acceptDownloads: true, ...(opts.ctx || {}) });
  const p = await ctx.newPage(); p.errs = []; p.ctx = ctx;
  p.on('pageerror', e => p.errs.push('JS ' + e)); p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()); }); p.on('response', r => { if (r.status() >= 400) p.errs.push(r.status() + ' ' + r.url()); });
  await p.goto(B + url);
  if (url.includes('/color/')) await p.waitForSelector('html[data-ready]', { timeout: 20000 });
  return p;
}
// צבע פיקסל בשכבת הצבע (בקואורדינטות הציור) וגם ערך אלפא של שכבת הקווים
const px = (p, x, y) => p.evaluate(([x, y]) => Array.from(document.getElementById('paint').getContext('2d').getImageData(x, y, 1, 1).data), [x, y]);
const linesHash = p => p.evaluate(() => { const d = document.getElementById('lines').getContext('2d').getImageData(0, 0, document.getElementById('lines').width, document.getElementById('lines').height).data; let h = 0; for (let i = 3; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; });
// נקודת מסך של פיקסל בציור, לפי המלבן שהדפדפן באמת מצייר (בלתי תלוי במתמטיקה של האפליקציה)
const screenOf = (p, x, y) => p.evaluate(([x, y]) => { const r = document.getElementById('world').getBoundingClientRect(), c = window.__coloring; return { x: r.left + (x + .5) / c.W * r.width, y: r.top + (y + .5) / c.H * r.height }; }, [x, y]);
// מוצא נקודה בתוך אזור קטן וברור (לבדיקת דיוק): אזור בגודל בינוני שרחוק מקווים
const findPoint = (p, minArea, maxArea, skip = 0) => p.evaluate(([a, b, skip]) => { const m = window.__coloring.map, { w, h, labels, area } = m; const seen = new Set(); let n = 0;
  for (let y = 40; y < h - 40; y += 7) for (let x = 40; x < w - 40; x += 7) { const L = labels[y * w + x]; if (!L || seen.has(L)) continue; if (area[L] >= a && area[L] <= b) { seen.add(L); if (n++ >= skip) return { x, y, L }; } } return null; }, [minArea, maxArea, skip]);
const tap = async (p, x, y) => { const s = await screenOf(p, x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(40); };
const hex = a => '#' + a.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
const st = p => p.evaluate(() => window.__coloring.state());
const zoomPct = p => p.evaluate(() => parseInt(document.getElementById('z-pct').textContent));

// פינץ' אמיתי עם שתי אצבעות דרך CDP
async function pinch(p, cx, cy, d0, d1, steps = 8) {
  const c = await p.ctx.newCDPSession(p); const pts = d => [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
  for (let i = 1; i <= steps; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + (d1 - d0) * i / steps) });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(60); await c.detach();
}
async function touchDrag(p, x0, y0, x1, y1, steps = 8) {
  const c = await p.ctx.newCDPSession(p);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  for (let i = 1; i <= steps; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps, id: 1 }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(60); await c.detach();
}
async function touchTap(p, x, y) { const c = await p.ctx.newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(60); await c.detach(); }

(async () => {
  const srv = await start(PORT); const br = await chromium.launch();
  try {
    /* ---------- גלריה ---------- */
    let p = await open(br, 'craft/coloring/', { mobile: true, w: 360, h: 740 });
    await p.waitForSelector('.cr-card');
    ok(await p.locator('.cr-card').count() === manifest.length, `gallery: ${manifest.length} cards loaded from pages.json`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'gallery: no horizontal scroll at 360px');
    for (const pg of manifest) {
      const c = p.locator(`.cr-card[data-id="${pg.id}"]`);
      ok((await c.locator('.cr-title').textContent()) === pg.title_he, `card "${pg.title_he}": title`);
      ok((await c.locator('a.cr-go').getAttribute('href')) === 'color/?page=' + pg.id, `card ${pg.id}: "צביעה באתר" points at the right page`);
      ok((await c.locator('a[download]').getAttribute('href')).includes(pg.file), `card ${pg.id}: download link is the blank original`);
      ok(await c.locator('.cr-level b').textContent() === pg.difficulty, `card ${pg.id}: difficulty shown (${pg.difficulty})`);
    }
    await p.evaluate(async () => { for (const i of document.querySelectorAll('.cr-art img')) { i.loading = 'eager'; } await Promise.all([...document.querySelectorAll('.cr-art img')].map(i => i.decode().catch(() => {}))); });
    ok(await p.evaluate(() => [...document.querySelectorAll('.cr-art img')].every(i => i.naturalWidth > 100)), 'gallery: every preview image loads');
    await p.screenshot({ path: S + '/cr_gallery.png', fullPage: true });
    // הורדה של הדף הריק
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.cr-card').first().locator('a[download]').click()]);
    ok(/blank\.png$/.test(dl.suggestedFilename()), 'gallery: blank page download works (' + dl.suggestedFilename() + ')');
    // הדפסת הדף הריק: דף הדפסה נקי
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    await p.locator('.cr-card').first().locator('button').click(); await p.waitForFunction(() => window.__printed === 1);
    ok(await p.locator('#print-sheet img').count() === 1, 'gallery: print builds a clean print sheet with the blank page');
    await p.emulateMedia({ media: 'print' });
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('main')).display === 'none' && getComputedStyle(document.getElementById('print-sheet')).display !== 'none'), 'print media: everything hidden except the print sheet');
    const pdf = await p.pdf({ preferCSSPageSize: true }); const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    ok(pages === 1, `print: exactly one A4 page (${pages})`);
    fs.writeFileSync(S + '/cr_print_blank.pdf', pdf);
    await p.emulateMedia({ media: 'screen' }); await p.ctx.close(); ok(p.errs.length === 0, 'gallery: no console errors ' + p.errs.join('|'));

    /* ---------- כל דף נפתח נכון ---------- */
    for (const pg of manifest) {
      p = await open(br, 'craft/coloring/color/?page=' + pg.id, { mobile: true });
      const t = await p.textContent('#name'), dim = await p.evaluate(() => [window.__coloring.W, window.__coloring.H, window.__coloring.map.count]);
      ok(t === pg.title_he && dim[0] > 1000 && dim[2] > 50, `page ${pg.id}: opens with right title, ${dim[0]}x${dim[1]}, ${dim[2]} regions`);
      ok(p.errs.length === 0, `page ${pg.id}: no errors ` + p.errs.join('|')); await p.ctx.close();
    }
    p = await open(br, 'craft/coloring/color/?page=nope', { mobile: true, ctx: {} }).catch(() => null);
    /* ---------- v3: מסכת גבולות נפרדת לארבעת הציורים, והמקור מוצג בלי שינוי ---------- */
    const MASKED = { 'family-around-menorah': [248, '73b61abaa0c3674869f704bbd0d2f77c9e9f71b7ba7a148bae36ee37679fd7ed'], 'olive-harvest': [368, 'd08bed347220f689e74eb0f2025cdb6ef7e641b77783b768bd35ada67f82e7eb'],
      'hanukkah-heroes-judean-hills': [377, 'ae84f395af3187668fa8242c96f83f2b54d6e78551a267e8f08a1fd18878b59e'], 'jerusalem-hanukkah': [678, 'e2cee94888544d66742969678a0e5b5c2f4e799db8a540bba22f294ee0de6285'] };
    for (const pg of manifest) {
      const q = await open(br, 'craft/coloring/color/?page=' + pg.id, { mobile: true });
      const info = await q.evaluate(async () => ({ mask: document.documentElement.dataset.mask, n: window.__coloring.map.count, blend: getComputedStyle(document.getElementById('lines')).mixBlendMode,
        imgs: [...document.images].map(i => i.src).filter(u => /masks\//.test(u)).length }));
      if (MASKED[pg.id]) {
        ok(info.mask === '1' && info.n === MASKED[pg.id][0], `${pg.id}: regions come from the mask (${info.n} regions = expected ${MASKED[pg.id][0]}, no extra preprocessing)`);
        const sha = await q.evaluate(async u => { const b = await (await fetch(u)).arrayBuffer(); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join(''); }, pg.file ? new URL('../assets/coloring/' + pg.file, B + 'craft/').href : '');
        ok(sha === MASKED[pg.id][1], `${pg.id}: the served artwork is byte-identical to the original`);
      } else ok(info.mask === '0', `${pg.id}: no mask -> engine unchanged`);
      ok(info.blend === 'multiply' && info.imgs === 0, `${pg.id}: outlines are the original drawing (multiply layer), mask is never shown`);
      await q.ctx.close();
    }
    {   // מצב ריק: הציור המיוצא זהה למקור (ללא סף ובלי קווים מדורגים)
      const q = await open(br, 'craft/coloring/color/?page=olive-harvest', { w: 1100, h: 800 });
      const [d] = await Promise.all([q.waitForEvent('download'), q.click('#btn-png')]); const f = S + '/cr_blank_export.png'; await d.saveAs(f);
      const diff = await q.evaluate(async ([b64, url]) => { const L = async src => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
        const a = await L('data:image/png;base64,' + b64), o = await L(url); if (a.width !== o.width || a.height !== o.height) return { size: false }; let sum = 0, max = 0, mid = 0; for (let i = 0; i < a.data.length; i += 4) { const g = (o.data[i] + o.data[i + 1] + o.data[i + 2]) / 3, e = Math.abs(a.data[i] - g); sum += e; if (e > max) max = e; if (o.data[i] > 20 && o.data[i] < 235) mid++; } return { size: true, mean: sum / (a.data.length / 4), max, aa: mid }; }, [fs.readFileSync(f).toString('base64'), B + 'assets/coloring/05-olive-harvest.png']);
      ok(diff.size && diff.mean < 0.6 && diff.max <= 12 && diff.aa > 10000, `blank export equals the original incl. anti-aliasing (mean diff ${diff.mean && diff.mean.toFixed(3)}, max ${diff.max}, ${diff.aa} soft-edge pixels preserved)`);
      // נקודות מייצגות במסיק הזיתים (קואורדינטות פיקסלים בציור 1055×1491)
      const pts = await q.evaluate(() => { const m = window.__coloring.map; const at = (x, y) => { const L = m.labels[y * m.w + x]; return [L, m.area[L]]; }; return { boyFace: at(900, 470), girlFace: at(214, 743), millstone: at(643, 843) }; });
      ok(new Set(Object.values(pts).map(v => v[0])).size === 3 && pts.boyFace[1] < 30000 && pts.girlFace[1] < 30000 && pts.millstone[1] < 60000, 'olive-harvest: faces and millstone are small separate regions ' + JSON.stringify(pts));
      await q.ctx.close();
    }
    /* ---------- v4: שמיים / גבעות / שדה / שמש מופרדים, נבדק בלחיצות אמיתיות בממשק ---------- */
    const PROBES = { 'olive-harvest': { sky: [969, 142], hills: [820, 376], nearHill: [671, 687], field: [447, 828] },
      'hanukkah-heroes-judean-hills': { sky: [924, 149], sun: [711, 282], hills: [566, 334], nearField: [231, 477] } };
    for (const id of Object.keys(PROBES)) {
      const q = await open(br, 'craft/coloring/color/?page=' + id, { w: 1100, h: 800 }); const P = PROBES[id], names = Object.keys(P);
      const labels = await q.evaluate(P => { const m = window.__coloring.map, o = {}; for (const k in P) o[k] = m.labels[P[k][1] * m.w + P[k][0]]; return o; }, P);
      ok(new Set(Object.values(labels)).size === names.length, `${id}: ${names.join(' / ')} are different regions in the app ${JSON.stringify(labels)}`);
      const cols = ['#e53935', '#1e88e5', '#43a047', '#8e24aa'];
      for (let i = 0; i < names.length; i++) {   // צובעים כל אחד בצבע אחר ובודקים שרק הוא השתנה
        await q.click(`#palette button[data-c="${cols[i]}"]`); await tap(q, P[names[i]][0], P[names[i]][1]);
        for (let j = 0; j < names.length; j++) { const c = await px(q, P[names[j]][0], P[names[j]][1]); const want = j <= i ? cols[j] : null; ok(want ? hex(c) === want : c[3] === 0, `${id}: after colouring ${names[i]}, ${names[j]} is ${want ? 'its own colour' : 'still empty'}`); }
      }
      // צבע של שמיים אפשר להחליף בלי להשפיע על הגבעות
      await q.click('#palette button[data-c="#ffd600"]'); await tap(q, P.sky[0], P.sky[1]);
      ok(hex(await px(q, P.sky[0], P.sky[1])) === '#ffd600' && hex(await px(q, P[names[1]][0], P[names[1]][1])) === cols[1], `${id}: recolouring the sky does not touch ${names[1]}`);
      await q.screenshot({ path: S + `/cr_v4_${id}.png` });
      await q.ctx.close();
    }
  } catch (e) { console.log('FAIL (exception) ' + e.stack); fails++; }
  /* מקרים שלא נטענים: מצב שגיאה ידידותי */
  try {
    const ctx = await br.newContext(); const q = await ctx.newPage(); await q.goto(B + 'craft/coloring/color/?page=nope'); await q.waitForSelector('#error:not([hidden])');
    ok((await q.textContent('#error-msg')).includes('לא נמצא'), 'unknown page id: friendly message with link back'); await ctx.close();

    /* ---------- צביעה: דלי, החלפת צבע, קווים נשמרים, ביטול/ביצוע ---------- */
    p = await open(br, 'craft/coloring/color/?page=family-around-menorah', { w: 1100, h: 800 });
    const pt = await findPoint(p, 2500, 20000, 3); ok(!!pt, 'found a mid-size region to test');
    const h0 = await linesHash(p);
    await p.click('#palette button[data-c="#e53935"]');
    await tap(p, pt.x, pt.y); let c1 = await px(p, pt.x, pt.y);
    ok(hex(c1) === '#e53935' && c1[3] === 255, 'bucket fill colours the tapped area (' + hex(c1) + ')');
    const filled = await p.evaluate(L => { const m = window.__coloring.map, d = document.getElementById('paint').getContext('2d').getImageData(0, 0, m.w, m.h).data; let n = 0, out = 0; for (let i = 0; i < m.labels.length; i++) { const a = d[i * 4 + 3] > 0; if (a) { n++; if (m.labels[i] !== L) out++; } } return { n, out, area: m.area[L] }; }, pt.L);
    ok(filled.out === 0 && filled.n >= filled.area, `fill is confined to the region (${filled.n}px painted, 0 outside)`);
    ok(await linesHash(p) === h0, 'black outlines are untouched by filling');
    await p.click('#palette button[data-c="#1e88e5"]'); await tap(p, pt.x, pt.y);
    ok(hex(await px(p, pt.x, pt.y)) === '#1e88e5', 'tapping an already coloured area replaces its colour');
    let s = await st(p); ok(s.undo === 2 && !(await p.locator('#btn-undo').isDisabled()), 'undo available after two fills');
    await p.click('#btn-undo'); ok(hex(await px(p, pt.x, pt.y)) === '#e53935', 'undo restores the previous colour');
    await p.click('#btn-undo'); ok((await px(p, pt.x, pt.y))[3] === 0, 'second undo returns to empty');
    await p.click('#btn-redo'); await p.click('#btn-redo'); ok(hex(await px(p, pt.x, pt.y)) === '#1e88e5', 'redo re-applies both fills');
    await p.keyboard.press('Control+z'); ok(hex(await px(p, pt.x, pt.y)) === '#e53935', 'Ctrl+Z works');
    await p.click('#btn-redo');
    /* בוחר הצבע של האתר: שלושה מחוונים משמאל לימין, "בחירה" */
    await p.evaluate(() => { document.getElementById('custom').click(); });
    const want = await p.evaluate(() => { const d = document.querySelector('.hg-cp[open]'); for (const [k, x] of [['h', 140], ['s', 82], ['l', 37]]) { const r = d.querySelector('.hg-cp-' + k); r.value = x; r.dispatchEvent(new Event('input', { bubbles: true })); }
      return getComputedStyle(d.querySelector('.hg-cp-l')).direction === 'ltr' ? HG.colorPicker.hslToHex(140, 82, 37) : 'rtl'; });
    await p.click('.hg-cp .hg-cp-ok');
    await tap(p, pt.x, pt.y); ok(hex(await px(p, pt.x, pt.y)) === want, 'free colour picker colour is used (site picker, LTR sliders) ' + want);
    ok(await p.locator('#palette button').count() >= 24, `palette has ${await p.locator('#palette button').count()} colours (≥24)`);
    await p.screenshot({ path: S + '/cr_filled.png' });

    // ---------- מכחול, עובי, מחק ----------
    await p.click('#t-brush'); await p.click('#sizes button[data-size="34"]'); await p.click('#palette button[data-c="#43a047"]');
    const bp = await findPoint(p, 20000, 400000, 0); const s0 = await screenOf(p, bp.x, bp.y);
    await p.mouse.move(s0.x, s0.y); await p.mouse.down(); await p.mouse.move(s0.x + 60, s0.y + 20, { steps: 6 }); await p.mouse.up();
    ok(hex(await px(p, bp.x, bp.y)) === '#43a047', 'brush paints a stroke');
    s = await st(p); const u1 = s.undo; ok(u1 >= 1, 'brush stroke recorded in history');
    await p.click('#btn-undo'); ok((await px(p, bp.x, bp.y))[3] === 0, 'undo removes the stroke');
    await p.click('#btn-redo');
    await p.click('#t-erase'); await p.click('#sizes button[data-size="60"]'); await p.mouse.move(s0.x, s0.y); await p.mouse.down(); await p.mouse.move(s0.x + 4, s0.y + 2, { steps: 2 }); await p.mouse.up();
    ok((await px(p, bp.x, bp.y))[3] === 0, 'eraser clears paint');
    ok(await linesHash(p) === h0, 'outlines still untouched after brush and eraser');
    // עובי: קו עבה יותר צובע יותר פיקסלים
    const cnt = () => p.evaluate(() => { const c = document.getElementById('paint'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    await p.click('#btn-undo'); await p.click('#btn-undo'); // לנקות בחזרה לפני ההשוואה
    await p.click('#t-brush'); await p.click('#sizes button[data-size="6"]'); const base = await cnt();
    await p.mouse.move(s0.x, s0.y + 80); await p.mouse.down(); await p.mouse.move(s0.x + 100, s0.y + 80, { steps: 5 }); await p.mouse.up(); const thin = (await cnt()) - base;
    await p.click('#sizes button[data-size="60"]'); const base2 = await cnt();
    await p.mouse.move(s0.x, s0.y + 160); await p.mouse.down(); await p.mouse.move(s0.x + 100, s0.y + 160, { steps: 5 }); await p.mouse.up(); const thick = (await cnt()) - base2;
    ok(thick > thin * 3, `brush thickness works (thin ${thin}px vs thick ${thick}px)`);

    /* ---------- איפוס ---------- */
    const before = await cnt(); ok(before > 0, 'canvas has paint before reset');
    await p.click('#btn-menu'); await p.click('#m-reset'); ok(await p.locator('#ov-reset').isVisible(), 'reset asks for confirmation');
    await p.click('#reset-no'); ok(await cnt() === before, 'cancel keeps the drawing');
    await p.click('#btn-menu'); await p.click('#m-reset'); await p.click('#reset-yes'); ok(await cnt() === 0, 'confirmed reset clears the drawing');
    await p.click('#btn-undo'); ok(await cnt() === before, 'reset can be undone');

    /* ---------- זום (כפתורים, גלגלת, מגבלות, התאם למסך) ---------- */
    await p.click('#t-fill');
    ok(await zoomPct(p) === 100, 'starts at 100% (fit to screen)');
    ok(await p.locator('#z-out').isDisabled(), 'zoom-out disabled at 100%');
    for (let i = 0; i < 8 && !(await p.locator('#z-in').isDisabled()); i++) await p.click('#z-in'); await p.waitForTimeout(300);
    ok(await zoomPct(p) === 600, 'zoom-in reaches 600% and stops (' + await zoomPct(p) + '%)');
    ok(await p.locator('#z-in').isDisabled(), 'zoom-in disabled at max');
    await p.click('#z-fit'); await p.waitForTimeout(300); ok(await zoomPct(p) === 100, '"fit to screen" returns to 100%');
    const vb = await p.locator('#view').boundingBox(); await p.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2); await p.mouse.wheel(0, -600); await p.waitForTimeout(80);
    ok(await zoomPct(p) > 150, 'mouse wheel zooms (' + await zoomPct(p) + '%)');

    /* ---------- דיוק מיפוי אחרי זום וגרירה ---------- */
    await p.click('#z-fit'); await p.waitForTimeout(300);
    for (let i = 0; i < 4; i++) await p.click('#z-in'); await p.waitForTimeout(300);
    await p.click('#t-hand'); const a = await p.locator('#view').boundingBox(); const t0 = await p.evaluate(() => ({ ...window.__coloring.T }));
    await p.mouse.move(a.x + 300, a.y + 300); await p.mouse.down(); await p.mouse.move(a.x + 220, a.y + 250, { steps: 6 }); await p.mouse.up();
    const t1 = await p.evaluate(() => ({ ...window.__coloring.T })); ok(Math.abs((t1.tx - t0.tx) + 80) < 2 && Math.abs((t1.ty - t0.ty) + 50) < 2, 'hand tool pans the zoomed drawing exactly with the pointer');
    const edge = await p.evaluate(() => { const r = document.getElementById('world').getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect(); return { l: r.left <= v.left + 8, r: r.right >= v.right - 8, t: r.top <= v.top + 8, b: r.bottom >= v.bottom - 8 }; });
    ok(edge.l && edge.r && edge.t && edge.b, 'zoomed drawing always covers the viewport (no empty edges)');
    await p.mouse.move(a.x + 100, a.y + 100); await p.mouse.down(); await p.mouse.move(a.x + 900, a.y + 700, { steps: 4 }); await p.mouse.up();
    const edge2 = await p.evaluate(() => { const r = document.getElementById('world').getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect(); return r.left <= v.left + 8 && r.top <= v.top + 8; });
    ok(edge2, 'panning is clamped at the drawing edge');
    // כעת מקישים על אזור קטן שנמצא על המסך, לפי מיקום ה-DOM האמיתי
    await p.click('#t-fill'); await p.click('#palette button[data-c="#8e24aa"]');
    const vis = await p.evaluate(() => { const m = window.__coloring.map, r = document.getElementById('world').getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect();
      for (let y = 20; y < m.h - 20; y += 5) for (let x = 20; x < m.w - 20; x += 5) { const L = m.labels[y * m.w + x]; if (m.area[L] < 300 || m.area[L] > 4000) continue; const sx = r.left + (x + .5) / m.w * r.width, sy = r.top + (y + .5) / m.h * r.height; if (sx > v.left + 80 && sx < v.right - 80 && sy > v.top + 80 && sy < v.bottom - 80) return { x, y, L, sx, sy }; } return null; });
    ok(!!vis, 'found a small on-screen region while zoomed+panned');
    await p.mouse.click(vis.sx, vis.sy); await p.waitForTimeout(50);
    ok(hex(await px(p, vis.x, vis.y)) === '#8e24aa', 'tap after zoom+pan fills exactly the region under the finger');
    const outside = await p.evaluate(L => { const m = window.__coloring.map, d = document.getElementById('paint').getContext('2d').getImageData(0, 0, m.w, m.h).data; let out = 0; for (let i = 0; i < m.labels.length; i++) if (d[i * 4 + 3] && d[i * 4] === 0x8e && m.labels[i] !== L) out++; return out; }, vis.L);
    ok(outside === 0, 'zoomed fill did not leak');

    /* ---------- מגע: פינץ', גרירה, הקשה, ללא צביעה בטעות ---------- */
    await p.ctx.close();
    p = await open(br, 'craft/coloring/color/?page=hanukkah-heroes-judean-hills', { mobile: true });
    const vbm = await p.locator('#view').boundingBox(); const cx = vbm.x + vbm.width / 2, cy = vbm.y + vbm.height / 2;
    const z0 = await zoomPct(p), s00 = await st(p);
    await pinch(p, cx, cy, 80, 240); const z1 = await zoomPct(p); ok(z1 > z0 * 2, `pinch-out zooms in (${z0}% -> ${z1}%)`);
    ok((await st(p)).undo === 0 && (await st(p)).mode === 'none', 'pinch with the bucket does not fill anything');
    await pinch(p, cx, cy, 240, 60); ok(await zoomPct(p) < z1, 'pinch-in zooms out');
    await pinch(p, cx, cy, 60, 900, 12); ok(await zoomPct(p) === 600, 'pinch clamps at 600%');
    // גרירה בלי כלי יד (דלי): מזיזה ולא צובעת
    const tb = await p.evaluate(() => ({ ...window.__coloring.T }));
    await touchDrag(p, cx, cy, cx - 90, cy - 60); const ta = await p.evaluate(() => ({ ...window.__coloring.T }));
    ok(Math.abs(ta.tx - tb.tx + 90) < 3 && Math.abs(ta.ty - tb.ty + 60) < 3 && (await st(p)).undo === 0, 'one-finger drag with the bucket pans and does not paint');
    // הקשה במגע ממלאת
    await p.click('#palette button[data-c="#ffd600"]'); await touchTap(p, cx, cy); ok((await st(p)).undo === 1, 'touch tap fills (undo=1)');
    // מכחול + פינץ' לא משאיר צבע
    await p.click('#z-fit'); await p.waitForTimeout(300); await p.click('#t-brush'); await p.click('#sizes button[data-size="34"]');
    const u0 = (await st(p)).undo; await pinch(p, cx, cy, 80, 220);
    ok((await st(p)).undo === u0, 'pinch with the brush leaves no stray stroke');
    await touchDrag(p, cx - 40, cy, cx + 40, cy + 30, 6); ok((await st(p)).undo === u0 + 1, 'one-finger drag with the brush paints');
    await p.screenshot({ path: S + '/cr_mobile_zoom.png' });

    /* ---------- תצוגה מלאה ---------- */
    await p.click('#t-fill'); await p.click('#z-fit'); await p.waitForTimeout(300);
    const v1 = await p.locator('#view').boundingBox(); await p.click('#z-max'); await p.waitForTimeout(400);
    const v2 = await p.locator('#view').boundingBox();
    ok(v2.height > v1.height + 40, `maximise gives the drawing more room (${Math.round(v1.height)} -> ${Math.round(v2.height)}px)`);
    ok(await p.locator('#maxbar').isVisible() && await p.locator('#btn-colors').isVisible(), 'max mode: exit/undo bar and colour button visible');
    await p.click('#btn-colors'); ok(await p.locator('#palette').isVisible(), 'max mode: palette opens as a popover');
    await p.click('#palette button[data-c="#00acc1"]'); await p.screenshot({ path: S + '/cr_max.png' });
    await p.click('#exit-max'); await p.waitForTimeout(400); ok(await p.locator('#top').isVisible(), 'exit max mode restores the toolbar');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll at 390px');
    await p.ctx.close();

    /* ---------- שמירה כתמונה והדפסת הציור הצבוע ---------- */
    p = await open(br, 'craft/coloring/color/?page=bonus-menorah-simple', { w: 1100, h: 800 });
    const sp = await findPoint(p, 3000, 30000, 1); await p.click('#palette button[data-c="#ffd600"]'); await tap(p, sp.x, sp.y);
    const [d2] = await Promise.all([p.waitForEvent('download'), p.click('#btn-png')]); const f = S + '/cr_saved.png'; await d2.saveAs(f);
    const png = fs.readFileSync(f); ok(png.slice(0, 8).toString('hex') === '89504e470d0a1a0a', 'save as PNG produces a PNG file (' + d2.suggestedFilename() + ')');
    const chk = await p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let y = 0, k = 0, w = 0; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], bl = d[i + 2]; if (r > 240 && g > 200 && bl < 40) y++; else if (r < 40 && g < 40 && bl < 40) k++; else if (r > 245 && g > 245 && bl > 245) w++; } return { w: im.width, h: im.height, y, k, white: w }; }, png.toString('base64'));
    ok(chk.w === 1054 && chk.h === 1492 && chk.y > 3000 && chk.k > 50000 && chk.white > 100000, `saved PNG is full size with colour (${chk.y}px yellow), black outlines (${chk.k}px) and white paper`);
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    await p.click('#btn-print'); await p.waitForFunction(() => window.__printed === 1); ok(await p.locator('#print-sheet img').count() === 1, 'print coloured version: print sheet built');
    await p.emulateMedia({ media: 'print' }); ok(await p.evaluate(() => getComputedStyle(document.getElementById('app')).display === 'none'), 'print media: toolbar/app hidden');
    const pdf2 = await p.pdf({ preferCSSPageSize: true }); ok((pdf2.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length === 1, 'coloured print is a single A4 page'); fs.writeFileSync(S + '/cr_print_colored.pdf', pdf2);
    await p.emulateMedia({ media: 'screen' });
    await p.click('#btn-menu'); await p.evaluate(() => { window.__printed = 0; }); await p.click('#m-pr-blank'); await p.waitForFunction(() => window.__printed === 1);
    ok((await p.locator('#print-sheet img').getAttribute('src')).includes('bonus-menorah-simple.png'), 'menu: print blank prints the original page');
    await p.click('#btn-menu'); const [d3] = await Promise.all([p.waitForEvent('download'), p.click('#m-dl-blank')]); ok(/blank\.png$/.test(d3.suggestedFilename()), 'menu: download blank page');

    /* ---------- שמירה מקומית וחזרה לציור ---------- */
    await p.waitForTimeout(2200); // שמירה אוטומטית
    await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForTimeout(300);
    ok(hex(await px(p, sp.x, sp.y)) === '#ffd600', 'drawing is restored after reload (saved locally in the browser)');
    await p.goto(B + 'craft/coloring/'); await p.waitForSelector('.cr-card');
    ok(await p.locator('.cr-card[data-id="bonus-menorah-simple"] .badge').textContent() === 'הציור שלכם שמור', 'gallery marks the saved drawing');
    ok((await p.locator('.cr-card[data-id="bonus-menorah-simple"] a.cr-go').textContent()).includes('המשיכו'), 'gallery offers "continue colouring"');
    // איפוס מוחק את השמירה
    await p.click('.cr-card[data-id="bonus-menorah-simple"] a.cr-go'); await p.waitForSelector('html[data-ready]'); await p.click('#btn-menu'); await p.click('#m-reset'); await p.click('#reset-yes'); await p.waitForTimeout(2200);
    await p.goto(B + 'craft/coloring/'); await p.waitForSelector('.cr-card'); ok(!(await p.locator('.cr-card[data-id="bonus-menorah-simple"] .badge').allTextContents()).includes('הציור שלכם שמור'), 'resetting also clears the local save');
    await p.ctx.close();

    /* ---------- דף עמוד הבית ---------- */
    p = await open(br, '', { w: 1000, h: 900 }); await p.waitForTimeout(300);
    ok(await p.locator('a.card[href="craft/"]').count() === 1 && await p.locator('a.card[href="stories/"]').count() === 1, 'home: both section cards present (stories kept, craft added)');
    await p.click('a.card[href="craft/"]'); await p.waitForURL('**/craft/'); ok(await p.locator('h1').textContent() === 'פינת היצירה', 'home card opens the craft section');
    ok(await p.locator('a.card[href="coloring/"]').count() === 1 && await p.locator('a.card[href="bakery/"]').count() === 1 && await p.locator('.cr-card').count() === 0, 'craft section shows activity cards (coloring pages + bakery), not the gallery itself');
    await p.click('a.card[href="coloring/"]'); await p.waitForURL('**/craft/coloring/'); await p.waitForSelector('.cr-card'); ok(await p.locator('h1').textContent() === 'דפי צביעה' && await p.locator('.cr-card').count() === 10, 'clicking it opens the coloring-pages gallery');
    await p.goto(B + 'craft/color/?page=olive-harvest'); await p.waitForURL('**/craft/coloring/color/?page=olive-harvest'); await p.waitForSelector('html[data-ready]'); ok(true, 'old /craft/color/ link redirects to the new location');
    await p.ctx.close();
  } catch (e) { console.log('FAIL (exception) ' + e.stack); fails++; }
  await br.close(); srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
