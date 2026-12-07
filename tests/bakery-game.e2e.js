/* בדיקות דפדפן למשחק "מעצבים סופגניות": node tests/bakery-game.e2e.js [תיקיית צילומי מסך]
   מרים שרת סטטי זמני תחת /hachagim-sheli/ (כמו GitHub Pages); BASE=<כתובת> מפנה לאתר אחר.
   לא תלוי ב-GoatCounter (הבקשה אליו נחסמת בבדיקה). בודק: כניסה מעמוד המאפייה, תפריט, מחשב/טלפון לאורך ולרוחב, עכבר ומגע,
   לחיצה בלי גרירה, גרירה מהבורר, עריכה, ביטול/שחזור, מקלדת, מגש 1–6, שמירת PNG שקוף, תמונת מגש, הדפסה ו-PDF, הדפסה לגזירה בקנה מידה. */
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const PORT = 8769, B = process.env.BASE || `http://localhost:${PORT}/hachagim-sheli/`, S = process.argv[2] || os.tmpdir();
const GAME = B + 'craft/bakery/game/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DL = fs.mkdtempSync(path.join(os.tmpdir(), 'bakery-dl-'));
const shot = (p, name) => p.screenshot({ path: path.join(S, name + '.png') });

function watch(p, label, errors) {
  p.on('pageerror', e => errors.push(label + ' pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/gc\.zgo\.at|ERR_FAILED/.test(m.text() + (m.location().url || ''))) errors.push(label + ' console: ' + m.text()); });
  p.on('response', r => { if (r.status() >= 400 && !/gc\.zgo\.at/.test(r.url())) errors.push(label + ' HTTP ' + r.status() + ' ' + r.url()); });
}
async function open(browser, opts, label, errors, url) {
  const ctx = await browser.newContext(Object.assign({ acceptDownloads: true, deviceScaleFactor: 1 }, opts));
  const p = await ctx.newPage(); watch(p, label, errors);
  await p.route('**/gc.zgo.at/**', r => r.abort());
  await p.goto(url || GAME, { waitUntil: 'networkidle' });
  if (!url) { await p.waitForFunction(() => window.__bakery); await p.evaluate(() => document.getElementById('bakery-game').scrollIntoView()); }
  return p;
}
const noHScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const state = p => p.evaluate(() => JSON.parse(JSON.stringify(window.__bakery.editor.state)));
const settle = p => p.waitForTimeout(350);
/* טקסט שנחתך: כפתורים/תוויות גלויים שהתוכן שלהם רחב מהקופסה */
const clipped = p => p.evaluate(() => [...document.querySelectorAll('#bakery-game button, #bakery-game .bg-h, .bg-dlg[open] button')].filter(e => {
  if (!e.offsetParent) return false; const cs = getComputedStyle(e); return e.scrollWidth > e.clientWidth + 2 && cs.overflow !== 'auto' && cs.overflowX !== 'auto';
}).map(e => (e.id || e.className) + ':' + e.textContent.trim().slice(0, 20)));
async function download(p, trigger) {
  const [d] = await Promise.all([p.waitForEvent('download'), trigger()]);
  const f = path.join(DL, d.suggestedFilename()); await d.saveAs(f); return f;
}
async function imgInfo(p, file, type) {   // מפענח בדפדפן: מידות ו-alpha בפינות
  const b64 = fs.readFileSync(file).toString('base64');
  return p.evaluate(async ([b64, type]) => {
    const im = new Image(); im.src = 'data:' + type + ';base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, a = (i, j) => d[(j * c.width + i) * 4 + 3];
    let opaque = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) opaque++;
    return { w: c.width, h: c.height, corners: [a(0, 0), a(c.width - 1, 0), a(0, c.height - 1), a(c.width - 1, c.height - 1)], opaqueFrac: opaque / (c.width * c.height) };
  }, [b64, type]);
}
function pdfInfo(f) { const o = cp.execFileSync('pdfinfo', [f], { encoding: 'utf8' }); return { pages: +/Pages:\s+(\d+)/.exec(o)[1], size: /Page size:\s+([\d.]+) x ([\d.]+)/.exec(o).slice(1).map(Number) }; }
let hasPdfinfo = true; try { cp.execFileSync('pdfinfo', ['-v'], { stdio: 'ignore' }); } catch (e) { hasPdfinfo = false; }

/* מכינים סופגנייה דרך הממשק */
async function make(p, { shape = 'round', dough, coat, special, decos = [] } = {}) {
  await p.click('#tab-shape'); await p.click(`#shapes [data-shape=${shape}]`);
  if (dough) { await p.click('#tab-dough'); await p.click(`#dough-colors [data-id=${dough}]`); }
  if (coat || special) await p.click('#tab-coat');
  if (special) await p.click(`#coat-styles [data-asset=${special}]`);
  if (coat) await p.click(`#coat-colors [data-id=${coat}]`);
  for (const [catId, id] of decos) {
    await p.click('#tab-deco'); await p.click(`.bg-cat[data-cat=${catId}]`);
    await p.click(id === 'scatter' ? '.bg-scatter' : `.bg-deco[data-id=${id}]`);
  }
  await settle(p);
}

(async () => {
  const srv = process.env.BASE ? null : await start(PORT);
  const browser = await chromium.launch(), errors = [];

  /* ---------- עמוד המאפייה: שני המסלולים, מודול ההדפסה שלם ---------- */
  {
    const p = await open(browser, { viewport: { width: 1280, height: 900 } }, 'bakery', errors, B + 'craft/bakery/');
    const game = p.locator('.bk-entry a.card[href="game/"]');
    ok(await game.count() === 1, 'bakery: game entry card');
    ok(/game-cover\.webp/.test(await game.locator('img').getAttribute('src')), 'bakery: game card uses game-cover.webp');
    ok(await p.locator('.bk-entry a.card[href="#print"]').count() === 1, 'bakery: print path card');
    const entryY = await p.locator('.bk-entry').evaluate(e => e.getBoundingClientRect().top), printY = await p.locator('#print').evaluate(e => e.getBoundingClientRect().top);
    ok(entryY < printY, 'bakery: game entry is before the print module');
    await p.waitForSelector('#bakery-pages .bk-card');
    ok(await p.locator('#bakery-pages .bk-card').count() === 10, 'bakery: 10 print pages still listed');
    ok(await p.locator('a[href$=".pdf"]').count() === 2 * 2 + 10 * 3, 'bakery: PDF links intact');
    await shot(p, 'bg-01-bakery-entry-desktop');
    await p.close();
    const m = await open(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, 'bakery-m', errors, B + 'craft/bakery/');
    await shot(m, 'bg-02-bakery-entry-phone');
    await m.click('.hg-burger'); await m.waitForTimeout(400);
    const link = m.locator('.hg-drawer a[href$="craft/bakery/game/"]');
    ok(await link.count() === 1, 'menu: game entry under the bakery (mobile)');
    await shot(m, 'bg-03-menu-phone');
    await link.click(); await m.waitForURL(/bakery\/game\/$/); await m.waitForFunction(() => window.__bakery);
    ok(true, 'menu: navigates to the game');
    await m.close();
  }

  /* ---------- מחשב: עורך ---------- */
  {
    const p = await open(browser, { viewport: { width: 1366, height: 850 } }, 'desktop', errors);
    ok(await p.evaluate(() => document.documentElement.lang === 'he' && document.documentElement.dir === 'rtl'), 'desktop: Hebrew RTL');
    ok(!(await p.evaluate(() => window.__bakery.started())), 'desktop: starts without a ready-made donut');
    ok(await p.locator('#start-hint').isVisible(), 'desktop: start hint visible');
    ok(await p.locator('.crumbs a[href="../"]').count() === 1, 'desktop: breadcrumbs back to the bakery');
    ok(await p.locator('.hg-drawer a[aria-current="page"]').evaluate(a => /bakery\/game\/$/.test(a.href)).catch(() => false), 'desktop: menu marks the game page as current');
    await shot(p, 'bg-04-desktop-start');
    await p.click('#shapes [data-shape=round]'); await settle(p);
    ok(await p.evaluate(() => window.__bakery.started()), 'desktop: shape starts a donut');
    ok(await p.locator('#tab-dough').getAttribute('aria-selected') === 'true', 'desktop: moves on to dough tab');
    await p.click('#dough-colors [data-id=blue]');
    let st = await state(p); ok(st.dough.id === 'blue' && st.dough.color === '#98cbdc', 'desktop: dough color');
    ok(await p.locator('#dough-colors [data-id=blue]').getAttribute('aria-pressed') === 'true', 'desktop: aria-pressed on dough swatch');
    await p.click('#tab-coat'); await p.click('#coat-colors [data-id=strawberry]'); await settle(p);
    st = await state(p); ok(st.coating.mode === 'plain' && st.coating.id === 'strawberry', 'desktop: plain coating color');
    await shot(p, 'bg-05-desktop-dough-coat');
    /* צבע אישי */
    /* בוחר הצבע של האתר (לא <input type=color>: בכרום לאנדרואיד בעברית המחוונים שם מוצגים הפוכים) */
    const slide = (p, vals) => p.evaluate(v => { for (const [k, x] of Object.entries(v)) { const r = document.querySelector('.hg-cp[open] .hg-cp-' + k);
      for (let i = 1; i <= 4; i++) { r.value = +r.min + (x - r.min) * i / 4; r.dispatchEvent(new Event('input', { bubbles: true })); } } }, vals);
    await p.click('#coat-colors .bg-sw--custom');
    const cp = await p.evaluate(() => { const d = document.querySelector('.hg-cp[open]'); if (!d) return null; const rs = [...d.querySelectorAll('input[type=range]')];
      const l = d.querySelector('.hg-cp-l'), b = l.getBoundingClientRect(), ends = [...d.querySelectorAll('.hg-cp-ends')][0].children;
      return { n: rs.length, ltr: rs.every(r => getComputedStyle(r).direction === 'ltr'), darkLeft: ends[0].getBoundingClientRect().left < ends[1].getBoundingClientRect().left && ends[0].textContent === 'כהה', w: b.width }; });
    ok(cp && cp.n === 3 && cp.ltr && cp.darkLeft, 'custom color: site picker opens with 3 left-to-right sliders, dark on the left ' + JSON.stringify(cp));
    await slide(p, { h: 130, s: 45, l: 44 }); await p.waitForTimeout(200);
    st = await state(p); const want = await p.evaluate(() => HG.colorPicker.hslToHex(130, 45, 44));
    ok(st.coating.id === 'custom' && st.coating.color === want, 'custom color: live preview while sliding');
    await p.click('.hg-cp .hg-cp-ok'); await settle(p); st = await state(p);
    ok(st.coating.id === 'custom' && st.coating.color === want && !(await p.locator('.hg-cp[open]').count()), 'desktop: custom coating color (🌈) ' + want);
    await p.click('#btn-undo'); st = await state(p); ok(st.coating.id === 'strawberry', 'desktop: custom color drag = one undo step');
    await p.click('#coat-colors .bg-sw--custom'); await slide(p, { h: 250, l: 30 }); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await settle(p);
    st = await state(p); ok(st.coating.id === 'strawberry' && !(await p.locator('.hg-cp[open]').count()), 'custom color: cancel (Esc) restores the previous coating');
    await p.click('#btn-undo'); st = await state(p); ok(st.coating.id !== 'custom', 'custom color: cancel leaves no history step');
    await p.click('#btn-redo'); st = await state(p); ok(st.coating.id === 'strawberry', 'custom color: redo back to strawberry');
    /* קישוט בלחיצה */
    await p.click('#tab-deco'); await p.click('.bg-deco[data-id=strawberry]'); await settle(p);
    st = await state(p); ok(st.decorations.length === 1, 'desktop: click adds a decoration');
    ok(await p.locator('#selbar').isVisible(), 'desktop: new decoration selected with toolbar');
    /* גרירה מהבורר לנקודה רצויה */
    const cvBox = await p.locator('#stage-canvas').boundingBox(), src = await p.locator('.bg-deco[data-id=cherries]').boundingBox();
    const target = await p.evaluate(() => { const s = window.__bakery.a2s(0.36, 0.36); return s; });
    await p.mouse.move(src.x + src.width / 2, src.y + src.height / 2); await p.mouse.down();
    await p.mouse.move(src.x - 40, src.y + 10, { steps: 4 }); await p.mouse.move(cvBox.x + target.x, cvBox.y + target.y, { steps: 10 }); await p.mouse.up(); await settle(p);
    st = await state(p); const ch = st.decorations.find(d => d.assetId === 'cherries');
    ok(ch && Math.abs(ch.x - 0.36) < 0.02 && Math.abs(ch.y - 0.36) < 0.02, 'desktop: drag from picker drops at the pointer');
    /* הזזה בגרירה על המשטח = צעד אחד */
    const s0 = await p.evaluate(id => window.__bakery.a2s(...(d => [d.x, d.y])(window.__bakery.editor.state.decorations.find(k => k.id === id))), ch.id);
    await p.mouse.move(cvBox.x + s0.x, cvBox.y + s0.y); await p.mouse.down();
    for (let i = 1; i <= 8; i++) await p.mouse.move(cvBox.x + s0.x + i * 8, cvBox.y + s0.y + i * 3);
    await p.mouse.up(); await settle(p);
    st = await state(p); const moved = st.decorations.find(d => d.id === ch.id);
    ok(moved.x > ch.x + 0.05, 'desktop: drag moves the decoration');
    await p.click('#btn-undo'); st = await state(p);
    ok(Math.abs(st.decorations.find(d => d.id === ch.id).x - ch.x) < 1e-6, 'desktop: whole drag undone in one step');
    await p.click('#btn-redo'); st = await state(p); ok(st.decorations.find(d => d.id === ch.id).x > ch.x + 0.05, 'desktop: redo');
    /* כלי הקישוט שנבחר */
    const before = st.decorations.find(d => d.id === ch.id);
    await p.click('#selbar [data-act=rot-r]'); await p.click('#selbar [data-act=bigger]');
    st = await state(p); const aft = st.decorations.find(d => d.id === ch.id);
    ok(aft.rotation === before.rotation + 15 && aft.scale > before.scale, 'desktop: rotate and enlarge');
    await p.click('#selbar [data-act=dup]'); st = await state(p); ok(st.decorations.filter(d => d.assetId === 'cherries').length === 2, 'desktop: duplicate');
    await p.click('#selbar [data-act=del]'); st = await state(p); ok(st.decorations.filter(d => d.assetId === 'cherries').length === 1, 'desktop: delete');
    /* צבע לקישוט מתאים */
    await p.click('.bg-cat[data-cat=sweets]'); await p.click('.bg-deco[data-id=heart_white]'); await settle(p);
    ok(await p.locator('#selbar [data-act=color]').isVisible(), 'desktop: tintable decoration offers color');
    await p.click('#selbar [data-act=color]'); await p.click('#deco-colors .bg-sw[aria-label="תכלת"]'); st = await state(p);
    ok(st.decorations[st.decorations.length - 1].color === '#69bddc', 'desktop: decoration recolored');
    await p.click('.bg-cat[data-cat=fruit]'); await p.click('.bg-deco[data-id=banana_slice]'); await settle(p);
    ok(!(await p.locator('#selbar [data-act=color]').isVisible()), 'desktop: fruit stays natural (no color)');
    /* פיזור */
    await p.click('.bg-cat[data-cat=sprinkles]'); const n0 = (await state(p)).decorations.length;
    await p.click('.bg-scatter'); await settle(p); const n1 = (await state(p)).decorations.length;
    ok(n1 - n0 >= 8, 'desktop: scatter adds separate sprinkles (' + (n1 - n0) + ')');
    await p.click('#btn-undo'); ok((await state(p)).decorations.length === n0, 'desktop: scatter undone in one step'); await p.click('#btn-redo');
    /* מקלדת */
    await p.locator('#stage-canvas').focus(); await p.keyboard.press('PageDown');
    ok(!!(await p.evaluate(() => window.__bakery.selected())), 'keyboard: PageDown selects a decoration');
    const ks = await p.evaluate(() => window.__bakery.selected()), kx = (await state(p)).decorations.find(d => d.id === ks).x;
    await p.keyboard.press('ArrowRight'); ok((await state(p)).decorations.find(d => d.id === ks).x > kx, 'keyboard: arrow moves');
    await p.keyboard.press('Delete'); ok(!(await state(p)).decorations.find(d => d.id === ks), 'keyboard: Delete removes');
    await p.keyboard.press('Control+z'); ok(!!(await state(p)).decorations.find(d => d.id === ks), 'keyboard: Ctrl+Z');
    /* שינוי צורה: בצק וציפוי נשמרים, אין מחיקה */
    const cnt = (await state(p)).decorations.length;
    await p.click('#tab-shape'); await p.click('#shapes [data-shape=ring]'); await settle(p); st = await state(p);
    ok(st.shape === 'ring' && st.dough.id === 'blue' && st.coating.id === 'strawberry' && st.decorations.length === cnt, 'desktop: shape change keeps colors and decorations');
    await p.evaluate(() => window.__bakery.select(null));
    await shot(p, 'bg-06-desktop-decorated-ring');
    ok(await noHScroll(p), 'desktop: no horizontal scroll');
    ok((await clipped(p)).length === 0, 'desktop: no clipped text ' + JSON.stringify(await clipped(p)));
    const small = await p.evaluate(() => [...document.querySelectorAll('#bakery-game button')].filter(b => b.offsetParent && (b.offsetWidth < 40 || b.offsetHeight < 40)).map(b => b.id || b.className));
    ok(small.length === 0, 'desktop: touch targets ≥ 40px ' + JSON.stringify(small));
    const noName = await p.evaluate(() => [...document.querySelectorAll('#bakery-game button')].filter(b => b.offsetParent && !(b.getAttribute('aria-label') || b.textContent.trim())).length);
    ok(noName === 0, 'desktop: every button has an accessible name');

    /* שמירת סופגנייה בודדת: PNG שקוף */
    await p.click('#btn-save-one'); await p.waitForSelector('#out-acts [data-out=png]');
    await shot(p, 'bg-07-desktop-save-single');
    const png = await download(p, () => p.click('#out-acts [data-out=png]'));
    const pi = await imgInfo(p, png, 'image/png');
    ok(/\.png$/.test(png) && pi.corners.every(a => a === 0) && pi.opaqueFrac > 0.3, 'single PNG: transparent corners, opaque donut (' + pi.w + '×' + pi.h + ')');
    fs.copyFileSync(png, path.join(S, 'bg-out-single-donut.png'));
    /* הדפסה לגזירה של סופגנייה אחת */
    await p.click('#out-acts [data-out=cut]'); await p.waitForSelector('#out-acts [data-out=pdf]');
    const cutPdf = await download(p, () => p.click('#out-acts [data-out=pdf]'));
    if (hasPdfinfo) { const i = pdfInfo(cutPdf); ok(i.pages === 1 && Math.abs(i.size[0] - 595.28) < 0.5 && Math.abs(i.size[1] - 841.89) < 0.5, 'cutout PDF: A4 portrait'); }
    await p.click('#out-close');

    /* מגש: 6 סופגניות, מלא, החלפה, שכפול, הסרה וביטול */
    await p.click('#btn-add-tray'); await settle(p);
    ok(await p.locator('#tray-count').textContent() === '1/6', 'tray: added (1/6)');
    const recipes = [{ shape: 'round', coat: 'chocolate', decos: [['creams', 'cream_vanilla'], ['fruit', 'strawberry']] }, { shape: 'heart', dough: 'pink', special: 'vanilla_candies' },
      { shape: 'mini', dough: 'vanilla', coat: 'blue', decos: [['sprinkles', 'scatter']] }, { shape: 'round', dough: 'chocolate', coat: 'purple', decos: [['chocolate_cookies', 'wafer']] },
      { shape: 'ring', dough: 'red_velvet', special: 'chocolate_sprinkles' }];
    for (const r of recipes) { await p.click('#btn-new'); if (await p.locator('#dlg-confirm[open]').count()) await p.click('#confirm-acts button[value=new]'); await make(p, r); await p.click('#btn-add-tray'); await settle(p); }
    ok(await p.locator('#tray-count').textContent() === '6/6', 'tray: six donuts');
    await p.click('#btn-new'); await make(p, { shape: 'mini', coat: 'red' }); await p.click('#btn-add-tray'); await settle(p);
    ok(await p.evaluate(() => window.__bakery.view()) === 'tray' && await p.locator('#tray-full').isVisible(), 'tray: full message, nothing lost');
    ok((await p.evaluate(() => window.__bakery.tray().items.length)) === 6, 'tray: still 6');
    await p.locator('#tray-items .bg-mini--go').first().click(); await settle(p);
    ok(await p.evaluate(() => window.__bakery.tray().items[0].coating.id) === 'red', 'tray: replace with the new donut');
    await p.locator('#tray-items .bg-danger').last().click(); ok(await p.evaluate(() => window.__bakery.tray().items.length) === 5, 'tray: remove');
    await p.click('#toast .bg-toast-btn'); ok(await p.evaluate(() => window.__bakery.tray().items.length) === 6, 'tray: undo removal');
    await p.locator('#tray-items .bg-mini[aria-label^="הזזה אחורה"]').first().click();
    ok(await p.evaluate(() => window.__bakery.tray().items[1].coating.id) === 'red', 'tray: reorder');
    for (const sv of ['tray', 'stand', 'box']) {
      await p.click(`#servings [data-serving=${sv}]`); await p.waitForTimeout(700);
      await shot(p, 'bg-08-desktop-' + sv + '-6');
    }
    /* עריכה של פריט מהמגש וחזרה */
    await p.locator('#tray-items .bg-mini[aria-label^="עריכה"]').nth(2).click(); await settle(p);
    ok(await p.evaluate(() => window.__bakery.view()) === 'editor' && (await p.locator('#btn-add-tray span').textContent()) === 'עדכון במגש', 'tray: edit item in the editor');
    await p.click('#tab-dough'); await p.click('#dough-colors [data-id=purple]'); await p.click('#btn-add-tray');
    ok(await p.evaluate(() => window.__bakery.tray().items[2].dough.id) === 'purple', 'tray: update in place');
    await p.click('.bg-view-btn[data-view=tray]'); await settle(p);

    /* תמונת המגש: שם ריק, עברי, ארוך */
    await p.click('.bg-outputs [data-out=image]'); await p.waitForSelector('#out-acts [data-out=jpg]');
    ok(await p.locator('#out-title-preview').textContent() === 'הסופגניות שלי', 'export: empty name → default title');
    const jpg0 = await download(p, () => p.click('#out-acts [data-out=jpg]')); const ji = await imgInfo(p, jpg0, 'image/jpeg');
    ok(ji.w === 3508 && ji.h === 2480, 'export: tray image 3508×2480');
    await p.fill('#out-name', 'נועה'); await p.waitForTimeout(900); await p.waitForSelector('#out-acts [data-out=jpg]');
    ok(await p.locator('#out-title-preview').textContent() === 'הסופגניות של נועה', 'export: Hebrew name in title');
    await shot(p, 'bg-09-desktop-name-and-preview');
    const jpg1 = await download(p, () => p.click('#out-acts [data-out=jpg]')); fs.copyFileSync(jpg1, path.join(S, 'bg-out-tray-noa.jpg'));
    await p.fill('#out-name', 'אלכסנדרה-מרגריטה בת שבע ושות׳ הגדולה'); await p.waitForTimeout(900);
    ok((await p.inputValue('#out-name')).length <= 24, 'export: long name limited');
    ok(await p.evaluate(() => !localStorage.length && !sessionStorage.length), 'export: name not stored');
    await p.click('#out-close');
    /* הדפסה: רק התוצר, A4 לרוחב */
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; window.__printHTML = document.getElementById('bg-print').innerHTML; window.__printCls = document.body.className; }; });
    await p.click('.bg-outputs [data-out=print]'); await p.waitForSelector('#out-acts [data-out=print]');
    await p.click('#out-acts [data-out=print]'); await p.waitForFunction(() => window.__printed > 0);
    ok(await p.evaluate(() => /bg-print-page--landscape/.test(window.__printHTML) && /bg-printing/.test(window.__printCls)), 'print: tray page landscape, print-only mode');
    await p.emulateMedia({ media: 'print' });
    ok(await p.evaluate(() => !document.body.classList.contains('bg-printing') || (getComputedStyle(document.getElementById('main')).display === 'none' && getComputedStyle(document.getElementById('bg-print')).display !== 'none')), 'print: app hidden when printing');
    await p.emulateMedia({ media: 'screen' });
    await p.click('.bg-outputs [data-out=print]'); await p.waitForSelector('#out-acts [data-out=pdf]');
    const tpdf = await download(p, () => p.click('#out-acts [data-out=pdf]'));
    if (hasPdfinfo) { const i = pdfInfo(tpdf); ok(i.pages === 1 && Math.abs(i.size[0] - 841.89) < 0.5 && Math.abs(i.size[1] - 595.28) < 0.5, 'tray PDF: A4 landscape'); }
    fs.copyFileSync(tpdf, path.join(S, 'bg-out-tray-print.pdf'));
    await p.click('#out-close');
    /* הדפסה לגזירה של המגש */
    await p.click('.bg-outputs [data-out=cut]'); await p.waitForSelector('#out-acts [data-out=pdf]');
    await shot(p, 'bg-10-desktop-cutout-preview');
    const cpdf = await download(p, () => p.click('#out-acts [data-out=pdf]'));
    if (hasPdfinfo) { const i = pdfInfo(cpdf); ok(i.pages >= 1 && Math.abs(i.size[0] - 595.28) < 0.5, 'tray cutout PDF: A4 portrait, ' + i.pages + ' page(s)'); }
    fs.copyFileSync(cpdf, path.join(S, 'bg-out-cutout.pdf'));
    await p.click('#out-close');
    /* קנה מידה פיזי: רוחב הבצק בדף הגזירה (300DPI) */
    const mm = await p.evaluate(async () => {
      const { core: C, renderer: rd } = window.__bakery, out = {};
      for (const s of ['round', 'heart', 'mini', 'ring']) { const it = (await rd.cutoutItems([C.newDonut(rd.cat, { shape: s })]))[0]; out[s] = +((it.img.width - 4) / (300 / 25.4)).toFixed(1); }
      return out;
    });
    ok(Math.abs(mm.round - 53.3) < 1 && Math.abs(mm.heart - 46.4) < 1 && Math.abs(mm.mini - 31.1) < 1 && Math.abs(mm.ring - 53) < 1, 'cutout: physical dough widths ' + JSON.stringify(mm));
    /* cache מוגבל */
    const cs = await p.evaluate(() => window.__bakery.renderer.layers.stats());
    ok(cs.items <= 18 && cs.bytes <= 26e6, 'cache: bounded (' + cs.items + ' layers, ' + (cs.bytes / 1e6).toFixed(1) + 'MB)');
    await p.close();
  }

  /* ---------- טלפון לאורך: מגע ---------- */
  {
    const p = await open(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'phone', errors);
    await shot(p, 'bg-11-phone-start');
    await p.tap('#shapes [data-shape=heart]');
    /* הנגיעה הראשונה מביאה את המשחק למלוא המסך בגלילה חלקה – ממתינים לסיומה */
    await p.waitForTimeout(900); await p.evaluate(() => document.getElementById('bakery-game').scrollIntoView());
    await p.waitForFunction(() => Math.abs(document.getElementById('bakery-game').getBoundingClientRect().top) < 3, null, { timeout: 5000 });
    await p.tap('#dough-colors [data-id=pistachio]');
    await p.tap('#tab-coat'); await p.tap('#coat-colors [data-id=white]');
    await p.tap('#tab-deco'); await p.tap('.bg-cat[data-cat=creams]'); await p.tap('.bg-deco[data-id=cream_pink]'); await settle(p);
    let st = await state(p); ok(st.shape === 'heart' && st.decorations.length === 1, 'phone: tap (no drag) adds decoration');
    /* גרירה במגע של קישוט על המשטח */
    const cdp = await p.context().newCDPSession(p), box = await p.locator('#stage-canvas').boundingBox();
    const k = st.decorations[0], s0 = await p.evaluate(([x, y]) => window.__bakery.a2s(x, y), [k.x, k.y]);
    const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + x, y: box.y + y }] });
    await tp('touchStart', s0.x, s0.y); for (let i = 1; i <= 6; i++) await tp('touchMove', s0.x - i * 6, s0.y + i * 3); await tp('touchEnd'); await settle(p);
    st = await state(p); ok(st.decorations[0].x < k.x - 0.03, 'phone: touch drag moves decoration' + (st.decorations[0].x < k.x - 0.03 ? '' : ' ' + JSON.stringify({ k, s0, box, now: await p.locator('#stage-canvas').boundingBox(), hit: await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.id || e.className); }, [box.x + s0.x, box.y + s0.y]), d: st.decorations })));
    await p.tap('#btn-undo'); st = await state(p); ok(Math.abs(st.decorations[0].x - k.x) < 1e-6, 'phone: touch drag undone in one step');
    /* גרירת קישוט מהבורר כלפי מעלה אל הסופגנייה */
    await p.tap('.bg-cat[data-cat=fruit]'); const src = await p.locator('.bg-deco[data-id=cherries]').boundingBox();
    const dest = await p.evaluate(() => window.__bakery.a2s(0.5, 0.42)), box2 = await p.locator('#stage-canvas').boundingBox();
    const sx = src.x + src.width / 2, sy = src.y + src.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
    for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx + (box2.x + dest.x - sx) * i / 12, y: sy + (box2.y + dest.y - sy) * i / 12 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(p);
    st = await state(p); const cherry = st.decorations.find(d => d.assetId === 'cherries');
    ok(cherry && Math.abs(cherry.x - 0.5) < 0.03 && Math.abs(cherry.y - 0.42) < 0.03, 'phone: drag from picker (touch, upward) drops on the donut' + (cherry ? '' : ' ' + JSON.stringify({ src, box, box2 })));
    await p.tap('.bg-cat[data-cat=sweets]'); ok(await p.locator('.bg-scatter').count() === 1, 'phone: tap right after a picker drag still works (no swallowed tap)'); await p.tap('.bg-scatter'); await settle(p);
    await p.evaluate(() => window.__bakery.select(null)); await settle(p);
    await shot(p, 'bg-12-phone-portrait-decorated');
    const vis = await p.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(), s = window.__bakery.a2s(0.5, 0.55); return r.height > 250 && s.y < r.height; });
    ok(vis, 'phone: donut stays visible above the picker');
    ok(await noHScroll(p), 'phone: no horizontal scroll');
    ok((await clipped(p)).length === 0, 'phone: no clipped text ' + JSON.stringify(await clipped(p)));
    await p.tap('#tab-dough'); await shot(p, 'bg-13-phone-dough-colors');
    await p.tap('#tab-coat'); await shot(p, 'bg-14-phone-coatings');
    await p.tap('#btn-add-tray'); await settle(p);
    await p.tap('.bg-view-btn[data-view=tray]'); await p.waitForTimeout(700);
    await shot(p, 'bg-15-phone-tray');
    await p.tap('.bg-outputs [data-out=image]'); await p.waitForSelector('#out-acts [data-out=jpg]');
    await p.fill('#out-name', 'שירה'); await p.waitForTimeout(900); await p.waitForSelector('#out-acts [data-out=jpg]');
    await shot(p, 'bg-16-phone-name-dialog');
    const f = await download(p, () => p.tap('#out-acts [data-out=jpg]')); ok(fs.statSync(f).size > 100000, 'phone: tray image download works');
    await p.close();
  }
  /* ---------- טלפון לרוחב ---------- */
  {
    const p = await open(browser, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'landscape', errors);
    await p.tap('#shapes [data-shape=ring]'); await p.tap('#tab-coat'); await p.tap('#coat-styles [data-asset=vanilla_candies]');
    await p.tap('#tab-deco'); await p.tap('.bg-cat[data-cat=creams]'); await p.tap('.bg-deco[data-id=cream_chocolate]'); await settle(p);
    await shot(p, 'bg-17-phone-landscape');
    const lay = await p.evaluate(() => { const a = document.getElementById('stage').getBoundingClientRect(), b = document.getElementById('panel').getBoundingClientRect(); return { side: a.top < b.bottom && b.top < a.bottom, h: a.height }; });
    ok(lay.side && lay.h > 300, 'landscape: picker beside the donut, no rotation needed');
    ok(await noHScroll(p), 'landscape: no horizontal scroll');
    await p.close();
  }
  /* ---------- טאבלט לאורך ---------- */
  {
    const p = await open(browser, { viewport: { width: 820, height: 1180 }, hasTouch: true }, 'tablet', errors);
    await make(p, { shape: 'round', dough: 'red_velvet', coat: 'vanilla', decos: [['fruit', 'cherries'], ['nuts', 'pistachio']] });
    await shot(p, 'bg-18-tablet-portrait');
    ok(await noHScroll(p), 'tablet: no horizontal scroll');
    await p.close();
  }

  /* ---------- ליטוש: גובה המסך, צלחת העבודה, סרגל הקישוט, סידור בקופסה ---------- */
  {
    /* הדף נפתח כמו אצל משתמש (בלי גלילה של הבדיקה) */
    const fresh = async (opts, label) => { const p = await open(browser, opts, label, errors, GAME); await p.waitForFunction(() => window.__bakery); await p.waitForTimeout(400); return p; };
    const inView = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.height > 0; }, sel);
    /* מחשב 1366×850: כל המשחק בחלון בלי גלילה */
    let p = await fresh({ viewport: { width: 1366, height: 850 } }, 'fit-desktop');
    const fit = await p.evaluate(() => { const a = document.getElementById('bakery-game').getBoundingClientRect(); return { top: a.top, bottom: a.bottom, sy: scrollY, vh: innerHeight }; });
    ok(fit.sy === 0 && fit.top > 100 && fit.bottom <= fit.vh, 'fit desktop: whole game visible under the title without scrolling ' + JSON.stringify(fit));
    ok(await inView(p, '#shapes [data-shape=round]') && await inView(p, '#btn-add-tray'), 'fit desktop: pickers and main actions in view');
    await p.click('#shapes [data-shape=round]'); await settle(p);
    const plate = await p.evaluate(() => { const B = window.__bakery, cv = document.getElementById('stage-canvas'), x = cv.getContext('2d'), d = cv.width / cv.clientWidth;
      const at = (u, v) => { const q = B.a2s(u, v); return x.getImageData(Math.round(q.x * d), Math.round(q.y * d), 1, 1).data[3]; };
      return { rim: at(0.5, 0.95), side: at(0.03, 0.8), size: B.a2s(1, 0).x - B.a2s(0, 0).x }; });
    ok(plate.rim > 200 && plate.side > 200, 'plate: work plate drawn under and beside the donut ' + JSON.stringify(plate));
    ok(plate.size >= 600, 'plate: donut keeps its large size on desktop (' + Math.round(plate.size) + 'px canvas)');
    ok(await p.locator('#stage.is-corners').count() === 1, 'fit desktop: actions moved to the corner on a wide stage');
    await p.click('#tab-deco'); await p.click('.bg-cat[data-cat=fruit]'); await p.click('.bg-deco[data-id=strawberry]'); await settle(p);
    const sb = await p.evaluate(() => { const B = window.__bakery, k = B.editor.state.decorations[0], st = document.getElementById('stage').getBoundingClientRect(), bar = document.getElementById('selbar').getBoundingClientRect(), c = B.a2s(k.x, k.y);
      const labels = [...document.querySelectorAll('#selbar button:not([hidden]) span')].filter(s => s.offsetWidth > 0 && s.textContent.trim()).length;
      return { over: c.x + st.left > bar.left && c.x + st.left < bar.right && c.y + st.top > bar.top && c.y + st.top < bar.bottom, labels, h: bar.height }; });
    ok(!sb.over, 'selbar: does not cover the selected decoration');
    ok(sb.labels >= 6, 'selbar: buttons have visible labels for young kids (' + sb.labels + ')');
    /* הקישוט למטה – הסרגל עובר למעלה */
    await p.evaluate(() => { const B = window.__bakery, k = B.editor.state.decorations[0]; B.editor.run('moveDecoration', k.id, 0.5, 0.9); B.select(k.id); }); await settle(p);
    const sb2 = await p.evaluate(() => { const B = window.__bakery, k = B.editor.state.decorations[0], st = document.getElementById('stage').getBoundingClientRect(), bar = document.getElementById('selbar').getBoundingClientRect(), c = B.a2s(k.x, k.y);
      return !(c.x + st.left > bar.left && c.x + st.left < bar.right && c.y + st.top > bar.top - 10 && c.y + st.top < bar.bottom + 10); });
    ok(sb2, 'selbar: moves away when the decoration is low on the donut');
    await shot(p, 'bg-19-desktop-plate-fit');
    /* גרירה עם שכבות מוכנות: פריים באמצע גרירה זהה לציור רגיל של אותו מצב */
    for (const s of ['.bg-cat[data-cat=sprinkles]', '.bg-scatter', '.bg-cat[data-cat=creams]', '.bg-deco[data-id=cream_pink]']) await p.click(s);
    await settle(p);
    const dk = await p.evaluate(() => { const B = window.__bakery, k = B.editor.state.decorations[0]; B.select(k.id); return B.a2s(k.x, k.y); });
    await p.waitForTimeout(450);                                                  // הסרגל מסיים לזוז (מעבר CSS)
    const cb = await p.locator('#stage-canvas').boundingBox();
    const grab = () => p.evaluate(() => { const c = document.getElementById('stage-canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 0; return { n }; });
    await p.mouse.move(cb.x + dk.x, cb.y + dk.y); await p.mouse.down(); await p.mouse.move(cb.x + dk.x + 30, cb.y + dk.y + 10, { steps: 5 }); await p.waitForTimeout(120);
    const mid = await grab(), inGesture = await p.evaluate(() => !!window.__bakery.editor.gesture);
    await p.mouse.up(); await p.waitForTimeout(120); const after = await grab();
    ok(inGesture && Math.abs(mid.n - after.n) < 50, 'drag: cached-layer frame matches the normal paint (' + mid.n + ' vs ' + after.n + ' px)');
    /* קופסה עם מיני מלפנים ומאחור: שום סופגנייה לא "מרחפת", והקטנות גלויות */
    const box = await p.evaluate(async () => {
      const B = window.__bakery, C = B.core, rd = B.renderer, cat = rd.cat, mk = sh => { const e = new C.Editor(cat, C.newDonut(cat, { shape: sh })); e.run('setCoatingPlain', 'blue'); return e.state; };
      const t = { v: 1, serving: 'box', items: ['mini', 'round', 'mini', 'round', 'mini', 'mini'].map(mk) };
      const c = document.createElement('canvas'); c.width = 900; c.height = 800; const r = await rd.drawServing(c.getContext('2d'), t, { x: 0, y: 0, w: 900, h: 800 });
      const wall = rd.walls.box, out = [];
      r.layout.placed.forEach(q => { const b = C.doughBounds(cat, q.d.shape), s = q.p.scale, cx = q.p.dx + b.cx * s, bot = q.p.dy + b.y1 * s, top = q.p.dy + b.y0 * s, wt = wall(cx);
        out.push({ shape: q.d.shape, lift: q.lift, hiddenByWall: wt != null && bot > wt ? (bot - wt) / (bot - top) : 0, bottomHidden: q.lift === 0 || (wt != null && bot > wt) || r.layout.placed.some(o => { if (o.slot.y <= q.slot.y) return false;
          const ob = C.doughBounds(cat, o.d.shape), os = o.p.scale, ox0 = o.p.dx + ob.x0 * os, ox1 = o.p.dx + ob.x1 * os, otop = o.p.dy + ob.y0 * os;
          return Math.min(ox1, q.p.dx + b.x1 * s) > Math.max(ox0, q.p.dx + b.x0 * s) && bot > otop; }) }); });
      return out; });
    ok(box.every(b => b.hiddenByWall <= 0.26), 'box: front wall hides at most ~25% of any donut ' + JSON.stringify(box.map(b => +b.hiddenByWall.toFixed(2))));
    ok(box.every(b => b.bottomHidden), 'box: lifted donuts keep their bottom hidden (no floating)');
    await p.close();
    /* טלפון 390×844: המשחק מיושר לחלון בטעינה, הבחירה גלויה בלי גלילה */
    p = await fresh({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'fit-phone');
    ok(Math.abs(await p.evaluate(() => document.getElementById('bakery-game').getBoundingClientRect().top)) < 3, 'fit phone: game aligned to the screen on load');
    ok(await inView(p, '#shapes [data-shape=mini]') && await inView(p, '#tab-deco'), 'fit phone: shape picker and tabs visible without scrolling');
    await p.tap('#shapes [data-shape=heart]'); await p.tap('#tab-deco'); await settle(p);
    ok(await inView(p, '#deco-grid') && await inView(p, '#btn-add-tray'), 'fit phone: decoration grid and add-to-tray in view');
    ok(await p.evaluate(() => window.__bakery.a2s(1, 0).x - window.__bakery.a2s(0, 0).x) >= 390, 'fit phone: donut larger than before (canvas ≥ 390px)');
    await shot(p, 'bg-20-phone-plate-fit');
    await p.close();
    /* טלפונים קטנים */
    for (const [w, h] of [[360, 640], [320, 568]]) {
      p = await fresh({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'fit-' + w);
      await p.tap('#shapes [data-shape=round]'); await p.tap('#tab-deco'); await settle(p);
      ok(await inView(p, '#deco-grid') && await inView(p, '#tab-coat') && await inView(p, '#btn-add-tray'), `fit ${w}×${h}: tabs, decorations and actions all in view`);
      ok(await noHScroll(p), `fit ${w}×${h}: no horizontal scroll`);
      await p.tap('.bg-cat[data-cat=fruit]'); await p.tap('.bg-deco[data-id=cherries]'); await settle(p);
      const bar = await p.evaluate(() => { const r = document.getElementById('selbar').getBoundingClientRect(); return { h: r.height, w: r.width, vw: innerWidth }; });
      ok(bar.h < 70 && bar.w <= bar.vw, `fit ${w}×${h}: selection toolbar on one row`);
      await shot(p, `bg-21-phone-${w}x${h}`);
      await p.close();
    }
    /* מחשב נמוך 1280×720: אין מקום מתחת לכותרת – המשחק מיושר לחלון בטעינה ובגודל מלא */
    p = await fresh({ viewport: { width: 1280, height: 720 } }, 'fit-laptop');
    const lp = await p.evaluate(() => ({ top: document.getElementById('bakery-game').getBoundingClientRect().top, size: window.__bakery.a2s(1, 0).x - window.__bakery.a2s(0, 0).x }));
    ok(Math.abs(lp.top) < 8, 'fit 1280×720: game aligned to the window on load');
    ok(await inView(p, '#bakery-game'), 'fit 1280×720: whole game in view');
    await p.close();
  }

  ok(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n  ' + errors.join('\n  ') : ''));
  await browser.close(); if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
