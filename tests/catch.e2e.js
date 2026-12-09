// בדיקת דפדפן ל"תופסים את חנוכה!" (Playwright). הרצה: node tests/catch.e2e.js [תיקיית צילומי מסך]
'use strict';
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path');
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const PORT = 8811, B = `http://127.0.0.1:${PORT}/hachagim-sheli/`, URL = B + 'stories/catch-holiday/';
const shot = (p, n, o) => SHOTS ? p.screenshot(Object.assign({ path: path.join(SHOTS, n + '.png') }, o || {})) : null;

async function open(br, w, h, mobile) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: mobile ? 2 : 1 });
  await ctx.route('**://gc.zgo.at/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push('JS ' + e)); p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()); });
  p.on('response', r => { if (r.status() >= 400) p.errs.push(r.status() + ' ' + r.url()); });
  p.on('requestfailed', r => p.errs.push('failed ' + r.url()));
  await p.goto(URL); await p.waitForLoadState('networkidle'); await p.waitForFunction(() => !document.getElementById('btn-start').disabled); p.ctx = ctx; return p;
}
const st = p => p.evaluate(() => { const s = window.CatchGame.state(); const c = s.core; return { mode: s.mode, training: s.training, score: c && c.score, lives: c && c.lives, streak: c && c.streak, level: c && c.level, elapsed: c && c.elapsed, n: c && c.objects.length }; });
// מציבים פריט ממש מעל קו התפיסה ומרחיקים את הסל/מקרבים אליו: בודקים תפיסה אמיתית דרך הלולאה
const drop = (p, kind, good, x) => p.evaluate(([kind, good, x]) => { const g = window.CatchGame._test.game(); g.state.objects.length = 0; g.state.spawnIn = 99; g.setBasket(x); g.state.objects.push({ id: 5000 + Math.random(), kind, good, x, p: window.CatchGame._test.catchY() - 0.06, angle: 0, done: false }); }, [kind, good, x]);
const clearSpawns = p => p.evaluate(() => { const g = window.CatchGame._test.game(); g.state.spawnIn = 99; g.state.objects.length = 0; });


// שלב מתקדם: כמה פריטים נופלים במקביל; בודקים שאין חפיפה (בפיקסלים) ומצלמים
async function crowd(p, label, shotName) {
  const saved = await p.evaluate(() => { const t = window.CatchGame._test.game().state; return { score: t.score, streak: t.streak, lives: t.lives, elapsed: t.elapsed, level: t.level }; });
  await p.evaluate(() => { const g = window.CatchGame._test.game(); g.state.elapsed = 85; g.state.level = 4; g.state.objects.length = 0; g.state.spawnIn = 0.1; g.setBasket(0.02); });
  let maxN = 0, overlaps = 0, shotDone = false;
  for (let i = 0; i < 90; i++) {
    await p.waitForTimeout(100);
    const r = await p.evaluate(() => { const g = window.CatchGame._test.game(), f = document.getElementById('field').getBoundingClientRect(); g.setBasket(0.02); g.state.lives = 3; g.state.elapsed = Math.min(g.state.elapsed, 98); const sz = Math.max(48, Math.min(80, Math.min(f.width, f.height) * 0.16)); const o = g.state.objects.filter(a => a.p > -0.05 && a.p < 1); let ov = 0; for (let a = 0; a < o.length; a++) for (let b = a + 1; b < o.length; b++) { const dx = Math.abs(o[a].x - o[b].x) * f.width, dy = Math.abs(o[a].p - o[b].p) * f.height; if (dx < sz * 0.8 && dy < sz * 0.8) ov++; } return { n: o.length, ov }; });
    maxN = Math.max(maxN, r.n); overlaps += r.ov;
    if (!shotDone && r.n >= 3) { shotDone = true; await shot(p, shotName); }
  }
  await p.evaluate((sv) => { const g = window.CatchGame._test.game(); Object.assign(g.state, sv); g.state.objects.length = 0; g.state.spawnIn = 99; }, saved);
  ok(maxN >= 3, `${label}: several items fall at once (max ${maxN})`);
  ok(overlaps === 0, `${label}: no significant overlap between falling items (${overlaps})`);
}

async function layout(p, label) {
  const g = await p.evaluate(() => { const r = document.getElementById('field').getBoundingClientRect(); return { w: r.width, h: r.height, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  ok(g.sw <= g.iw, `${label}: no horizontal scroll (${g.sw} <= ${g.iw})`);
  ok(g.w > 250 && g.h > 190, `${label}: field ${Math.round(g.w)}x${Math.round(g.h)}`);
}

(async () => {
  const srv = await start(PORT), br = await chromium.launch();
  // ---------- מחשב ----------
  let p = await open(br, 1280, 800);
  ok((await p.title()).includes('תופסים את חנוכה'), 'title');
  ok(await p.locator('#sample-0, #sample-1, #sample-2').count() === 3, 'intro shows 3 sample symbols');
  const sampleOk = await p.evaluate(() => [0, 1, 2].every(i => { const im = document.getElementById('sample-' + i); return im.complete && im.naturalWidth > 0; }));
  ok(sampleOk, 'sample images loaded from relative paths under /hachagim-sheli/');
  await shot(p, 'catch-setup-desktop');
  ok(await p.locator('.hg-burger').isVisible(), 'shared hamburger menu present');
  ok(await p.locator('#hg-connect').count() === 1 && await p.locator('.site-foot').count() === 1, 'shared footer/connect area present');
  await p.click('#btn-start'); await p.waitForTimeout(300);
  let s = await st(p); ok(s.mode === 'playing' && !s.training && s.lives === 3 && s.score === 0, 'start: playing, 3 lives, score 0');
  ok((await p.textContent('#hud-level')).includes('1 מתוך 5') && (await p.textContent('#hud-lives')).trim() !== '', 'HUD shows score, stage and hearts with words');
  await layout(p, 'desktop');
  // הסל בעכבר
  const box = await p.locator('#field').boundingBox();
  await p.mouse.move(box.x + box.width * 0.25, box.y + 100); await p.waitForTimeout(80);
  let bx = await p.evaluate(() => window.CatchGame._test.game().state.basketX);
  ok(Math.abs(bx - 0.25) < 0.03, `mouse moves basket physically (x=${bx.toFixed(2)})`);
  // מקשי חצים: שמאלה מקטין x (לא מתהפך ב-RTL)
  await p.evaluate(() => window.CatchGame._test.game().setBasket(0.5));
  await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(250); await p.keyboard.up('ArrowLeft');
  bx = await p.evaluate(() => window.CatchGame._test.game().state.basketX); ok(bx < 0.45, `ArrowLeft moves left (x=${bx.toFixed(2)})`);
  await p.keyboard.down('ArrowRight'); await p.waitForTimeout(500); await p.keyboard.up('ArrowRight');
  const bx2 = await p.evaluate(() => window.CatchGame._test.game().state.basketX); ok(bx2 > bx + 0.2, `ArrowRight moves right (x=${bx2.toFixed(2)})`);
  // כפתורי חצים
  await p.evaluate(() => window.CatchGame._test.game().setBasket(0.5));
  const lb = await p.locator('#btn-left').boundingBox(), rb = await p.locator('#btn-right').boundingBox();
  ok(lb.x < rb.x, 'on-screen arrows: left button is on the left (physical)');
  await p.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2); await p.mouse.down(); await p.waitForTimeout(300); await p.mouse.up();
  bx = await p.evaluate(() => window.CatchGame._test.game().state.basketX); ok(bx < 0.45, `left arrow button moves basket (x=${bx.toFixed(2)})`);
  // תפיסה נכונה / שגויה / פספוס / בונוס
  await drop(p, 'dreidel', true, 0.5); await p.waitForTimeout(700); s = await st(p);
  ok(s.score === 10 && s.streak === 1, `correct catch +10 (${s.score})`);
  await p.waitForTimeout(100); ok(await p.locator('#banner:not([hidden])').count() === 1, 'feedback banner shown');
  await drop(p, 'gelt', true, 0.9); await p.evaluate(() => window.CatchGame._test.game().setBasket(0.1)); await p.waitForTimeout(1200); s = await st(p);
  ok(s.score === 10 && s.lives === 3 && s.streak === 1, 'missed item: no penalty, streak kept');
  await drop(p, 'shofar', false, 0.5); await p.waitForTimeout(700); s = await st(p);
  ok(s.lives === 2 && s.streak === 0 && s.score === 10, 'wrong item: -1 heart, streak reset, score kept');
  ok((await p.textContent('#banner')).includes('חג אחר') && (await p.getAttribute('#hud-lives', 'aria-label')) === '2 לבבות', 'wrong-item feedback in words; hearts label updated');
  const hc = await p.evaluate(() => ({ on: getComputedStyle(document.querySelector('#hud-lives .on')).color, off: getComputedStyle(document.querySelector('#hud-lives .off')).color, fs: Math.min(...[...document.querySelectorAll('#hud-lives .on, #hud-lives .off')].map(e => parseFloat(getComputedStyle(e).fontSize))), h: document.getElementById('hud-lives').getBoundingClientRect().height, n: [document.querySelectorAll('#hud-lives .on').length, document.querySelectorAll('#hud-lives .off').length], bg: getComputedStyle(document.getElementById('field')).backgroundImage }));
  ok(hc.n[0] === 2 && hc.n[1] === 1 && hc.on === 'rgb(211, 17, 47)' && hc.off === 'rgb(154, 154, 154)' && hc.fs >= 28 && hc.h < 60, `hearts: 2 active red, 1 lost grey outline, large (${hc.fs}px)`);
  ok(hc.bg.includes('assets/games/catch/hanukkah/background.webp'), 'background comes from the holiday config');
  for (let i = 0; i < 5; i++) { await drop(p, 'latkes', true, 0.5); await p.waitForTimeout(650); }
  s = await st(p); ok(s.score === 80, `5 in a row: bonus +20 (${s.score})`);
  await shot(p, 'catch-play-desktop');
  await shot(p, 'catch-hearts-desktop', { clip: { x: 250, y: 200, width: 780, height: 80 } });
  await crowd(p, 'desktop', 'catch-crowd-desktop');
  // השהיה
  await clearSpawns(p);
  await p.click('#btn-pause'); const e0 = (await st(p)).elapsed; await p.waitForTimeout(700); s = await st(p);
  ok(s.mode === 'paused' && Math.abs(s.elapsed - e0) < 0.05 && await p.locator('#overlay:not([hidden])').count() === 1, 'pause freezes the clock and shows overlay');
  await shot(p, 'catch-pause-desktop');
  await p.click('#ov-resume'); await p.waitForTimeout(300); s = await st(p); ok(s.mode === 'playing' && s.elapsed > e0, 'resume continues');
  await p.keyboard.press('Escape'); s = await st(p); ok(s.mode === 'paused', 'Escape pauses');
  await p.keyboard.press('Escape'); s = await st(p); ok(s.mode === 'playing', 'Escape resumes');
  // עצירה באובדן פוקוס / טאב מוסתר
  await p.evaluate(() => window.dispatchEvent(new Event('blur'))); s = await st(p); ok(s.mode === 'paused', 'blur pauses'); await p.click('#ov-resume');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  s = await st(p); ok(s.mode === 'paused', 'hidden tab pauses'); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); }); await p.click('#ov-resume');
  // מעבר שלב וסיום זמן
  await p.evaluate(() => { const g = window.CatchGame._test.game(); g.state.elapsed = 19.97; g.state.spawnIn = 99; g.state.objects.length = 0; }); await p.waitForTimeout(250);
  s = await st(p); ok(s.level === 1 && (await p.textContent('#hud-level')).includes('2 מתוך 5'), 'level advances after 20s');
  await p.evaluate(() => { const g = window.CatchGame._test.game(); g.state.elapsed = 99.97; g.state.spawnIn = 99; g.state.objects.length = 0; }); await p.waitForTimeout(300);
  s = await st(p); ok(s.mode === 'over', 'game ends after the 5th stage');
  ok((await p.textContent('#ov-h')).includes('כל הכבוד') && (await p.textContent('#ov-p')).includes('80'), 'positive finish screen with score');
  await shot(p, 'catch-end-desktop');
  // שיא מקומי + רענון
  ok((await p.textContent('#ov-best')).includes('80'), 'best score updated');
  const keysSaved = await p.evaluate(() => Object.keys(localStorage));
  ok(keysSaved.length === 1 && keysSaved[0] === 'hachagim-sheli:catch:hanukkah:best:v1', `separate per-holiday key only (${keysSaved})`);
  await p.reload(); await p.waitForFunction(() => !document.getElementById('btn-start').disabled);
  ok((await p.textContent('#best-setup')).includes('80'), 'best score survives refresh');
  // אימון: לא מוריד לבבות, לא נשמר כשיא
  await p.click('#btn-practice'); await p.waitForTimeout(200);
  await drop(p, 'gelt', true, 0.5); await p.waitForTimeout(900);
  for (let i = 0; i < 9; i++) { await drop(p, 'gelt', true, 0.5); await p.waitForTimeout(950); }
  await drop(p, 'matzah', false, 0.5); await p.waitForTimeout(700); s = await st(p);
  ok(s.training && s.lives === 3 && s.streak === 0 && s.mode === 'playing', 'training: wrong item costs no heart; streak reset');
  ok((await p.textContent('#hud-lives')).includes('ללא') && (await p.textContent('#hud-level')) === 'אימון', 'training HUD shows words');
  ok(await p.evaluate(() => { const b = document.getElementById('hud-lives'), r = b.getBoundingClientRect(), p = b.parentNode.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.left >= p.left - 1 && r.right <= p.right + 1; }), 'training: "ללא הגבלה" fits inside its HUD box');
  ok((await p.textContent('#btn-exit')).includes('סיום אימון') && await p.locator('#btn-exit').isVisible(), 'exit-training always visible');
  ok(s.score > 80, `practice score (${s.score}) is higher than the saved best`);
  await p.click('#btn-exit'); await p.waitForTimeout(150);
  ok(await p.locator('#setup:not([hidden])').count() === 1 && (await p.textContent('#best-setup')).includes('80') && await p.evaluate(() => localStorage.getItem('hachagim-sheli:catch:hanukkah:best:v1')) === '80', 'exit training: back to intro, best score unchanged');
  // משחק רגיל נגמר באובדן 3 לבבות
  await p.click('#btn-start'); await p.waitForTimeout(150);
  for (let i = 0; i < 3; i++) { await drop(p, 'gragger', false, 0.5); await p.waitForTimeout(650); }
  s = await st(p); ok(s.mode === 'over' && s.lives === 0, 'game over at 0 hearts');
  ok((await p.textContent('#ov-h')).includes('הסתיים'), 'game-over message');
  ok(await p.evaluate(() => localStorage.getItem('hachagim-sheli:catch:hanukkah:best:v1')) === '80', 'lower score does not overwrite best');
  await p.click('#ov-again'); await p.waitForTimeout(200); s = await st(p); ok(s.mode === 'playing' && s.lives === 3 && s.score === 0, 'new game resets');
  // אין שגיאות; ללא גלילת דף בגרירה בתוך המגרש
  ok(p.errs.length === 0, 'no console/network errors: ' + p.errs.join(' | '));
  // איפוס רספונסיבי בלי לאפס משחק
  await drop(p, 'gelt', true, 0.5); await p.evaluate(() => { window.CatchGame._test.game().state.score = 40; });
  await p.setViewportSize({ width: 700, height: 900 }); await p.waitForTimeout(250);
  s = await st(p); ok(s.mode === 'playing' && s.score === 40, 'resize does not reset the game');
  await p.ctx.close();

  // ---------- פריסת טלפון ----------
  for (const [w, h, name, mob] of [[360, 740, 'phone-360', true], [320, 640, 'phone-320', true], [740, 360, 'phone-landscape', true]]) {
    p = await open(br, w, h, mob);
    await shot(p, `catch-setup-${name}`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': intro has no horizontal scroll');
    await p.tap('#btn-start'); await p.waitForTimeout(250);
    await layout(p, name + ' playing');
    await p.locator('#btn-left').scrollIntoViewIfNeeded(); const tb = await p.locator('#btn-left').boundingBox(); ok(tb.width >= 44 && tb.height >= 44, `${name}: arrow tap target ${Math.round(tb.width)}x${Math.round(tb.height)}`);
    await p.locator('#field').scrollIntoViewIfNeeded(); const f = await p.locator('#field').boundingBox();
    // גרירה באצבע בתוך המגרש מזיזה את הסל ואינה גוללת את הדף
    const y0 = await p.evaluate(() => scrollY);
    const cdp = await p.ctx.newCDPSession(p);
    const x1 = f.x + f.width * 0.2, x2 = f.x + f.width * 0.8, yy = f.y + f.height * 0.5;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: yy }] });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + (x2 - x1) * i / 6, y: yy + i * 8 }] });
    await p.waitForTimeout(60);
    const bxx = await p.evaluate(() => window.CatchGame._test.game().state.basketX);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    ok(bxx > 0.6 && (await p.evaluate(() => scrollY)) === y0, `${name}: finger drag moves basket (x=${bxx.toFixed(2)}) without scrolling page`);
    // כפתורי חצים במגע
    await p.evaluate(() => window.CatchGame._test.game().setBasket(0.5));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tb.x + tb.width / 2, y: tb.y + tb.height / 2 }] }); await p.waitForTimeout(250);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const bl = await p.evaluate(() => window.CatchGame._test.game().state.basketX); ok(bl < 0.45, `${name}: touch on left arrow moves basket (x=${bl.toFixed(2)})`);
    await shot(p, `catch-play-${name}`);
    await crowd(p, name, `catch-crowd-${name}`);
    if (w < 640) { const ar = await p.evaluate(() => { const a = document.querySelector('.catch-arrows').getBoundingClientRect(), f = document.getElementById('field').getBoundingClientRect(); return { ac: a.x + a.width / 2, fc: f.x + f.width / 2, ay: a.y, fb: f.bottom }; }); ok(Math.abs(ar.ac - ar.fc) < 2 && ar.ay > ar.fb, `${name}: arrow buttons centred under the field`); }
    await drop(p, 'dreidel', true, 0.5); await p.waitForFunction(() => window.CatchGame.state().core.score >= 10, null, { timeout: 8000 }).catch(() => {}); s = await st(p); ok(s.score === 10, `${name}: catch works`);
    console.log('   state', JSON.stringify(await p.evaluate(() => window.CatchGame.state().keys)), JSON.stringify(await st(p)));
    ok(p.errs.length === 0, `${name}: no errors ${p.errs.join('|')}`);
    await p.ctx.close();
  }

  for (const [w, h] of [[320, 640], [360, 740], [740, 360]]) {
    const q = await open(br, w, h, true); await q.tap('#btn-practice'); await q.waitForTimeout(200);
    const r = await q.evaluate(() => { const b = document.getElementById('hud-lives'), a = b.getBoundingClientRect(), c = b.parentNode.getBoundingClientRect(); return { fits: b.scrollWidth <= b.clientWidth + 1 && a.left >= c.left - 1 && a.right <= c.right + 1, noScroll: document.documentElement.scrollWidth <= innerWidth }; });
    ok(r.fits && r.noScroll, `training ${w}px: "ללא הגבלה" fits, no horizontal overflow`); await q.ctx.close();
  }
  // ---------- ניווט פנימה והחוצה, כרטיס ----------
  p = await open(br, 1280, 800);
  await p.goto(B + 'stories/'); await p.waitForLoadState('networkidle'); await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(600); p.errs.length = 0;
  const card = p.locator('a.card[href="catch-holiday/"]');
  ok(await card.count() === 1 && (await card.locator('.ribbon').textContent()) === 'תופסים את חנוכה!' && (await card.locator('.card-sub').textContent()) === 'הזיזו את הסל ותפסו רק את סמלי חנוכה!', 'one card with the requested title and description');
  const loaded = await card.locator('img').evaluate(i => new Promise(r => { if (i.complete) return r(i.naturalWidth); i.onload = () => r(i.naturalWidth); }));
  ok(loaded === 1200, 'card cover image loads');
  await shot(p, 'catch-games-page');
  await card.click(); await p.waitForURL('**/stories/catch-holiday/'); ok(true, 'card navigates to the game');
  await p.click('.crumbs a[href="../"]'); await p.waitForURL('**/stories/'); ok(true, 'breadcrumb back to games');
  await p.goBack(); await p.waitForLoadState('networkidle');
  await p.waitForFunction(() => !document.getElementById('btn-start').disabled); await p.click('#btn-start');
  // ניווט החוצה בזמן משחק עוצר ומנקה
  await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
  s = await st(p); ok(s.mode === 'paused', 'pagehide pauses the game');
  ok(p.errs.length === 0, 'no errors in navigation: ' + p.errs.join(' | '));
  await br.close(); srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
