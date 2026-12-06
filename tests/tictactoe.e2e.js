// בדיקת דפדפן מלאה למשחק "סופגנייה נגד סביבון" (Playwright). הרצה: node tests/tictactoe.e2e.js [תיקיית צילומי מסך]
// השרת הסטטי מגיש את האתר תחת /hachagim-sheli/ (כמו ב-GitHub Pages), כך שגם נתיבי תת-הנתיב נבדקים.
'use strict';
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path');
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const PORT = 8803, B = `http://127.0.0.1:${PORT}/hachagim-sheli/`, URL = B + 'stories/tic-tac-toe/';
const cell = (p, i) => p.locator(`.cell[data-i="${i}"]`);
const shot = (p, name, opt) => SHOTS ? p.screenshot(Object.assign({ path: path.join(SHOTS, name + '.png') }, opt || {})) : null;

async function open(br, w, h, mobile, extra) {
  const ctx = await br.newContext(Object.assign({ viewport: { width: w, height: h }, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: mobile ? 2 : 1 }, extra || {}));
  await ctx.route('**://gc.zgo.at/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' })); // מונה הביקורים החיצוני של האתר: לא נבדק כאן (וגם אינו זמין בסביבת הבדיקה)
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push('JS ' + e)); p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()); });
  p.on('response', r => { if (r.status() >= 400) p.errs.push(r.status() + ' ' + r.url()); });
  p.on('requestfailed', r => p.errs.push('failed ' + r.url()));
  await p.goto(URL); await p.waitForLoadState('networkidle'); p.ctx = ctx; return p;
}
const snapState = p => p.evaluate(() => ({
  filled: [...document.querySelectorAll('.cell')].map(c => c.classList.contains('filled-S') ? 'S' : c.classList.contains('filled-D') ? 'D' : '.').join(''),
  win: [...document.querySelectorAll('.cell.win')].length, resultHidden: document.getElementById('result').hidden,
  scores: ['S', 'draw', 'D'].map(k => +document.getElementById('num-' + k).textContent), turn: document.getElementById('turn-text').textContent,
  locked: document.getElementById('board').classList.contains('locked')
}));
async function startGame(p, o) {
  o = o || {};
  if (o.mode === 'cpu') { await p.check('input[name=mode][value=cpu]', { force: true }); await p.check(`input[name=human][value=${o.human || 'S'}]`, { force: true }); await p.check(`input[name=level][value=${o.level || 'medium'}]`, { force: true }); }
  await p.click('#start'); await p.waitForSelector('#game:not([hidden])');
}
// גאומטריה: הגריד בתוך הלוח, ריבועיות המשבצות, ללא גלילה אופקית וגודל אזורי לחיצה
async function geometry(p, label, minTap) {
  const g = await p.evaluate(() => {
    const r = e => { const b = document.querySelector(e).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    const cs = [...document.querySelectorAll('.cell')].map(c => { const b = c.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    return { board: r('#board'), grid: r('#grid'), cs, sw: document.documentElement.scrollWidth, iw: innerWidth };
  });
  const inside = g.grid.x >= g.board.x && g.grid.y >= g.board.y && g.grid.x + g.grid.w <= g.board.x + g.board.w && g.grid.y + g.grid.h <= g.board.y + g.board.h;
  const square = g.cs.every(c => Math.abs(c.w - c.h) < 1.5) && Math.abs(g.board.w - g.board.h) < 1.5;
  const equal = g.cs.every(c => Math.abs(c.w - g.cs[0].w) < 1.5);
  const minCell = Math.min(...g.cs.map(c => Math.min(c.w, c.h)));
  ok(inside && square && equal, `${label}: grid inside the frame, 9 equal square cells (${Math.round(g.cs[0].w)}px, board ${Math.round(g.board.w)}px)`);
  ok(g.sw <= g.iw, `${label}: no horizontal scroll (${g.sw} <= ${g.iw})`);
  ok(minCell >= minTap, `${label}: tap target ${Math.round(minCell)}px >= ${minTap}px`);
  // מרכז הגריד קרוב למרכז האזור השמנת של המסגרת (המסגרת כמעט סימטרית: מרכז הקרם ~49.6%, 50%)
  const cx = (g.grid.x + g.grid.w / 2 - g.board.x) / g.board.w, cy = (g.grid.y + g.grid.h / 2 - g.board.y) / g.board.h;
  ok(Math.abs(cx - 0.496) < 0.01 && Math.abs(cy - 0.5) < 0.01, `${label}: grid centred on the cream area (${cx.toFixed(3)}, ${cy.toFixed(3)})`);
}
// בדיקת קו ניצחון: הקצוות קרובים למרכזי התאים בפועל (הקו מתארך מעט מעבר למרכזים)
async function lineCheck(p, line, label) {
  const r = await p.evaluate(line => {
    const svg = document.getElementById('winline'), l = svg.querySelector('.t'), sb = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const k = sb.width / vb.width, pt = (x, y) => ({ x: sb.x + x * k, y: sb.y + y * k });
    const a = pt(+l.getAttribute('x1'), +l.getAttribute('y1')), z = pt(+l.getAttribute('x2'), +l.getAttribute('y2'));
    const cen = i => { const b = document.querySelector(`.cell[data-i="${i}"]`).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width }; };
    const c0 = cen(line[0]), c2 = cen(line[2]), c1 = cen(line[1]);
    // המרחק של מרכז התא האמצעי מהישר, ושל שני הקצוות מהישר המחבר את המרכזים
    const d = (P, A, Z) => Math.abs((Z.y - A.y) * P.x - (Z.x - A.x) * P.y + Z.x * A.y - Z.y * A.x) / Math.hypot(Z.x - A.x, Z.y - A.y);
    return { onLine: Math.max(d(c0, a, z), d(c1, a, z), d(c2, a, z)), w: c0.w, on: svg.classList.contains('on'), len: Math.hypot(z.x - a.x, z.y - a.y), span: Math.hypot(c2.x - c0.x, c2.y - c0.y) };
  }, line);
  ok(r.on && r.onLine < r.w * 0.04 && r.len >= r.span, `${label}: win line passes through the 3 cell centres (max offset ${r.onLine.toFixed(2)}px, cell ${Math.round(r.w)}px)`);
}
async function play(p, moves, wait) { for (const i of moves) { await cell(p, i).click({ force: true }); await p.waitForTimeout(wait === undefined ? 60 : wait); } }

(async () => {
  const srv = await start(PORT), br = await chromium.launch();
  try {
    /* ---------- כרטיס בעמוד המדור ---------- */
    let p = await open(br, 390, 844, true);
    await p.goto(B + 'stories/'); await p.waitForLoadState('networkidle');
    const card = p.locator('a.card[href="tic-tac-toe/"]');
    ok(await card.count() === 1, 'stories section: tic-tac-toe card present');
    ok((await card.locator('img').getAttribute('src')).endsWith('assets/games/tictactoe/card.webp'), 'card uses the text-free 16:9 card image');
    ok((await card.locator('.ribbon').textContent()) === 'סופגנייה נגד סביבון', 'card has the same visible title as the other cards');
    ok((await card.innerText()).includes('משחק איקס־עיגול בגרסת חנוכה, בשניים או מול המחשב.'), 'card description text');
    const artH = await p.locator('a.card .card-art').evaluateAll(a => a.map(e => Math.round(e.getBoundingClientRect().height)));
    ok(artH.length === 4 && new Set(artH).size === 1, 'cover image area has the same height as the other games\' cards ' + JSON.stringify(artH));
    ok(await card.locator('.card-art img').evaluate(i => i.naturalWidth === 1200 && Math.abs(i.naturalWidth / i.naturalHeight - 16 / 9) < 0.01), 'card image is a native 16:9 file (no cropping needed)');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'stories section: no horizontal scroll at 390px');
    await card.scrollIntoViewIfNeeded(); await shot(p, '01-section-card-390');
    // הכרטיסים הקיימים מחליפים איור זמני באיור מעודכן (redesign-art.js), ולכן בקשת האיור הזמני עלולה להתבטל; זו אינה שגיאה
    const secErrs = p.errs.filter(e => !/^failed .*\/assets\/img\/(scenes|story)\//.test(e));
    ok(secErrs.length === 0, 'stories section: no errors ' + JSON.stringify(secErrs));
    await p.ctx.close();
    p = await open(br, 1280, 900, false); await p.goto(B + 'stories/'); await p.waitForLoadState('networkidle');
    await shot(p, '01-section-cards-1280', { fullPage: true });
    // אפשר להגיע למשחק מהכרטיס וחזרה למדור
    await p.click('a.card[href="tic-tac-toe/"]'); await p.waitForURL('**/stories/tic-tac-toe/');
    ok(await p.locator('h1').textContent() === 'סופגנייה נגד סביבון', 'card opens the game page');
    await p.click('footer a[href="../"]'); await p.waitForURL('**/stories/'); ok(true, 'footer link returns to the games section');
    await p.goBack(); await p.click('.crumbs a[href="../"]'); await p.waitForURL('**/stories/'); ok(true, 'breadcrumb returns to the games section');
    await p.ctx.close();

    /* ---------- מסך פתיחה ---------- */
    p = await open(br, 390, 844, true);
    ok(await p.locator('html').getAttribute('dir') === 'rtl' && await p.locator('html').getAttribute('lang') === 'he', 'page is RTL Hebrew');
    ok(await p.locator('.site-head .brand img').getAttribute('src') === '../../assets/img/logo-640.webp' && await p.locator('.site-head .brand img').evaluate(i => i.complete && i.naturalWidth > 0), 'existing site logo and shell are used');
    ok((await p.locator('.ttt-how p').textContent()).trim() === 'בחרו משבצת פנויה. הראשון שמסדר שלוש סופגניות או שלושה סביבונים בשורה, בטור או באלכסון – מנצח!', 'intro text matches the brief');
    ok(await p.locator('#setup:not([hidden])').count() === 1 && await p.locator('#game[hidden]').count() === 1, 'opens on the setup screen');
    ok(await p.locator('input[name=mode][value=two]').isChecked(), 'two-player mode is the default');
    ok(await p.locator('#opts-cpu').isHidden() && await p.locator('#opts-two').isVisible(), 'two players: both characters shown, no picker or difficulty');
    ok(await p.locator('#start').innerText() === 'בואו נשחק', 'start button text');
    await shot(p, '02-setup-two-390', { fullPage: true });
    await p.check('input[name=mode][value=cpu]', { force: true });
    ok(await p.locator('#opts-cpu').isVisible() && await p.locator('#opts-two').isHidden(), 'computer mode: picker and difficulty shown');
    ok((await p.locator('.opt--char img').count()) === 2 && (await p.locator('.opt--lvl b').allTextContents()).join() === 'קל,בינוני,קשה', 'character images and easy/medium/hard levels');
    ok(await p.locator('input[name=human][value=S]').isChecked() && await p.locator('input[name=level][value=medium]').isChecked(), 'defaults: Sufganiyah, medium');
    ok((await p.locator('.opt--lvl').nth(2).locator('small').textContent()) === 'נסו להגיע לתיקו מול המחשב', 'hard level description: "נסו להגיע לתיקו מול המחשב"');
    const setupH = await p.evaluate(() => Math.round(document.getElementById('setup').getBoundingClientRect().height));
    ok(setupH < 850, 'compact setup on mobile: computer-mode setup area is ' + setupH + 'px tall (<850)');
    await shot(p, '03-setup-computer-390', { fullPage: true });
    await p.ctx.close();

    /* ---------- שני שחקנים: משחק מלא במחשב (1280) ---------- */
    p = await open(br, 1280, 900, false);
    await shot(p, '04-setup-1280', { fullPage: true });
    await startGame(p);
    ok(await p.locator('.cell').count() === 9 && await p.locator('.cell').first().evaluate(e => e.tagName) === 'BUTTON', '9 real <button> cells');
    ok(await p.locator('#board img.frame').count() === 1 && await p.locator('#board img.frame').getAttribute('src') === '../../assets/games/tictactoe/board-frame.webp', 'board frame is a single image (not repeated)');
    ok(await p.locator('#board').evaluate(e => getComputedStyle(e).aspectRatio.replace(/\s/g, '') === '1/1' && getComputedStyle(e).position === 'relative'), 'board is position:relative with aspect-ratio 1');
    ok(await p.locator('#grid').evaluate(e => getComputedStyle(e).display === 'grid' && getComputedStyle(e).gridTemplateColumns.split(' ').length === 3 && getComputedStyle(e).gridTemplateRows.split(' ').length === 3 && getComputedStyle(e).direction === 'ltr'), 'real 3x3 CSS grid, LTR local to the board');
    ok((await p.locator('#turn-text').textContent()) === 'התור של הסופגנייה', 'turn text: "התור של הסופגנייה"');
    ok((await cell(p, 4).getAttribute('aria-label')) === 'שורה 2, עמודה 2: ריקה', 'cell accessible name: row/column/state');
    await geometry(p, 'desktop 1280', 44);
    await shot(p, '05-game-start-1280', { fullPage: true });
    // מהלך ראשון: סופגנייה (אנימציה על הכלי החדש בלבד)
    await cell(p, 0).click(); await p.waitForTimeout(60);
    ok(await cell(p, 0).locator('img.piece.pop-S').count() === 1, 'new Sufganiyah piece animates (bounce)');
    ok(await cell(p, 0).locator('.sugar').count() > 0, 'sugar-powder particles appear for the Sufganiyah');
    ok((await cell(p, 0).getAttribute('aria-label')) === 'שורה 1, עמודה 1: סופגנייה', 'cell label updates with the piece');
    ok((await p.locator('#turn-text').textContent()) === 'התור של הסביבון', 'turn switches to Dreidel');
    await cell(p, 4).click(); await p.waitForTimeout(60);
    ok(await cell(p, 4).locator('img.piece.pop-D').count() === 1 && await cell(p, 0).locator('img.piece.pop-S').count() === 1, 'Dreidel piece spins in; earlier piece keeps its own state');
    await p.waitForTimeout(800);
    const objFit = await cell(p, 0).locator('img.piece').evaluate(e => getComputedStyle(e).objectFit);
    const pr = await cell(p, 0).evaluate(c => { const i = c.querySelector('img.piece').getBoundingClientRect(), b = c.getBoundingClientRect(); return i.width / b.width; });
    ok(objFit === 'contain' && pr > 0.86 && pr < 0.93, `pieces: object-fit contain at ~90% of the cell (${(pr * 100).toFixed(0)}%)`);
    // תא תפוס אינו נדרס
    await cell(p, 0).click({ force: true }); ok((await snapState(p)).filled.startsWith('S...D') && (await p.locator('#turn-text').textContent()) === 'התור של הסופגנייה', 'clicking an occupied cell does nothing (piece kept, turn unchanged)');
    // אותו מהלך, לחיצה כפולה מהירה על תא פנוי: רק מהלך אחד
    await p.locator('.cell[data-i="8"]').dblclick({ delay: 0 }); await p.waitForTimeout(100);
    let st = await snapState(p); ok(st.filled === 'S...D...S' && st.turn === 'התור של הסביבון', 'rapid double-click on a free cell makes exactly one move (and passes the turn once)');
    await p.click('#btn-next'); await p.waitForSelector('#confirm:not([hidden])'); ok((await p.locator('#confirm-t').textContent()).includes('סיבוב'), 'new round mid-play asks for confirmation (inline, not blocking)');
    await p.click('#confirm-no'); ok(await p.locator('#actions:not([hidden])').count() === 1 && (await snapState(p)).filled === 'S...D...S', 'cancel keeps the round');
    ok(await p.evaluate(() => document.activeElement.id) === 'btn-next', 'focus returns to the button after cancel');
    await p.locator('#btn-next').click(); await p.keyboard.press('Escape'); ok(await p.locator('#confirm').isHidden(), 'Escape closes the confirmation');
    await p.keyboard.press('Escape');
    await play(p, [6, 2, 3, 1], 40); // D6, S2, D3, S1 -> סופגנייה 0-1-2
    st = await snapState(p);
    ok(st.filled.replace(/\./g, '').length === 7 && st.win === 3, 'moves continue normally and the round ends with a win');
    await p.ctx.close();

    /* ---------- ניצחון ב-390 ובמחשב: צילומים וקו הניצחון בכל 8 הצירופים ---------- */
    const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    p = await open(br, 390, 844, true); await startGame(p);
    await geometry(p, 'mobile 390', 44);
    ok((await p.locator('#board').boundingBox()).width >= 376, 'mobile: board enlarged into the outer margins (' + Math.round((await p.locator('#board').boundingBox()).width) + 'px of 390)');
    for (const [ln, other] of LINES.map(l => [l, [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => l.indexOf(i) < 0).slice(0, 2)])) {
      // S משחק את הצירוף, D משחק שני תאים אחרים (ללא ניצחון)
      await play(p, [ln[0], other[0], ln[1], other[1], ln[2]], 25);
      const s = await snapState(p);
      ok(s.win === 3 && !s.resultHidden, `line ${ln.join('-')}: 3 winning cells highlighted and result shown`);
      await p.waitForTimeout(250); await lineCheck(p, ln, `line ${ln.join('-')} (390px)`);
      if (ln.join() === '0,4,8') { await p.waitForTimeout(1200); await shot(p, '07-win-diagonal-390', { fullPage: true }); }
      if (ln.join() === '2,4,6') { await p.waitForTimeout(1200); await shot(p, '08-win-antidiagonal-390', { fullPage: true }); }
      await p.click('#btn-next'); await p.waitForTimeout(30);
      // סיבוב הבא מתחיל D; כדי לשמור על סדר פשוט, מחליפים סיבוב נוסף כדי ש-S יתחיל שוב
      await p.click('#btn-next'); await p.waitForTimeout(30);
    }
    ok((await snapState(p)).scores[0] === 8, 'score counted once per round: Sufganiyah has 8 wins after 8 rounds');
    await p.ctx.close();

    /* ---------- ניצחון סביבון, תיקו, הצגת תוצאה ---------- */
    p = await open(br, 390, 844, true); await startGame(p);
    await play(p, [0, 1, 3, 4, 8, 7], 30); // D: 1,4,7 -> עמודה אמצעית
    let s = await snapState(p);
    ok(s.win === 3 && s.scores[2] === 1 && (await p.locator('#result-h').textContent()) === 'הסביבון ניצח!', 'Dreidel win: "הסביבון ניצח!" and Dreidel score +1');
    ok((await p.locator('#result-img').getAttribute('src')).endsWith('dreidel-win.webp') && await p.locator('#result-img').evaluate(i => i.complete && i.naturalWidth === 768), 'Dreidel win image shown (768px asset)');
    ok(await p.locator('#board').isVisible() && await p.locator('.cell.filled').count() === 6, 'board stays visible after the game ends');
    const before = (await snapState(p)).filled; await cell(p, 2).click({ force: true }); ok((await snapState(p)).filled === before, 'cannot play after a win');
    await p.waitForTimeout(1500); await shot(p, '09-win-dreidel-390', { fullPage: true });
    await p.click('#btn-next'); s = await snapState(p);
    ok(s.filled === '.........' && s.resultHidden && s.scores[2] === 1 && (await p.locator('#turn-text').textContent()) === 'התור של הסביבון', 'next round: empty board, score kept, Dreidel starts');
    // תיקו: D מתחיל; ... S D S / S D D / D S S  עם D ראשון. בונים תיקו עם התחלה של D
    await play(p, [4, 0, 8, 2, 1, 7, 6, 3, 5], 30);
    s = await snapState(p);
    ok(s.win === 0 && !s.resultHidden && s.scores[1] === 1 && (await p.locator('#result-h').textContent()) === 'איזה משחק צמוד!', 'draw: "איזה משחק צמוד!" and draw count +1');
    ok((await p.locator('#result-img').getAttribute('src')).endsWith('draw.webp') && await p.locator('#result-img').evaluate(i => i.complete && i.naturalWidth === 900), 'draw image shown (900x675 asset)');
    await p.waitForTimeout(600); await shot(p, '10-draw-390', { fullPage: true });
    // איפוס ניקוד אחרי סיום משאיר את הלוח
    await p.click('#btn-reset'); s = await snapState(p);
    ok(s.scores.join() === '0,0,0' && s.filled.replace(/\./g, '').length === 9 && !s.resultHidden, 'reset scores: zeroed, finished board and result remain');
    // שינוי מצב משחק אחרי סיום: בלי אישור, חוזר לפתיחה ומאפס
    await p.click('#btn-mode'); ok(await p.locator('#setup').isVisible() && await p.locator('#game').isHidden() && await p.locator('#confirm').isHidden(), 'change game mode after a finished round: no confirmation needed');
    await p.click('#start'); s = await snapState(p); ok(s.filled === '.........' && s.scores.join() === '0,0,0', 'starting again gives a fresh board and zeroed scores');
    // באמצע סיבוב דורש אישור
    await cell(p, 0).click(); await p.click('#btn-mode'); await p.waitForSelector('#confirm:not([hidden])');
    ok(await p.locator('#game').isVisible(), 'change mode mid-round: asks first, still in the game');
    await p.click('#confirm-yes'); ok(await p.locator('#setup').isVisible(), 'confirming leaves the round');
    ok(p.errs.length === 0, 'two-player mobile session: no JS errors / 404s ' + JSON.stringify(p.errs));
    await p.ctx.close();

    /* ---------- מול המחשב ---------- */
    // סביבון + מחשב (סופגנייה) מתחיל לבד; נעילת קלט בזמן חשיבה
    p = await open(br, 390, 844, true);
    await startGame(p, { mode: 'cpu', human: 'D', level: 'easy' });
    ok((await p.locator('#turn-text').textContent()) === 'המחשב חושב...' && (await snapState(p)).locked, 'human is Dreidel: computer thinks first, input locked');
    ok(await p.locator('#role-S').innerText() === 'המחשב' && await p.locator('#role-D').innerText() === 'השחקן', 'score cards show who is the user and who is the computer');
    await cell(p, 4).click({ force: true }); ok((await snapState(p)).filled === '.........', 'clicking while the computer thinks is ignored');
    await p.waitForFunction(() => document.querySelectorAll('.cell.filled').length === 1, null, { timeout: 1200 });
    ok((await p.locator('#turn-text').textContent()) === 'התור שלך', 'computer opened automatically; "התור שלך"');
    // לחיצות מהירות: מהלך אנושי אחד בלבד, ורק תשובה אחת של המחשב
    const free = (await snapState(p)).filled.split('').map((c, i) => c === '.' ? i : -1).filter(i => i >= 0);
    await cell(p, free[0]).click(); await cell(p, free[1]).click({ force: true }); await cell(p, free[2]).click({ force: true });
    await p.waitForTimeout(1000);
    ok((await snapState(p)).filled.replace(/\./g, '').length === 3, 'fast clicks: one human move + one computer reply (3 pieces)');
    await shot(p, '11-vs-computer-390', { fullPage: true });
    // החלפת מצב באמצע חשיבה מבטלת את הטיימר: אין מהלך מחשב אחרי מעבר למסך הפתיחה
    await cell(p, (await snapState(p)).filled.indexOf('.')).click(); await p.click('#btn-mode'); await p.waitForSelector('#confirm:not([hidden])'); await p.click('#confirm-yes');
    await p.waitForTimeout(800); await p.click('input[name=mode][value=two]', { force: true }); await p.click('#start'); await p.waitForTimeout(900);
    ok((await snapState(p)).filled === '.........', 'leaving mid-thinking cancels the pending computer move (no stray piece in the new game)');
    await p.ctx.close();

    // סופגנייה + קשה: המחשב לא מפסיד אף פעם מול משתמש שמשחק אקראי; מסירים צעדי המתנה על ידי מילוי רצפים
    p = await open(br, 390, 844, true);
    let lost = 0, rounds = 0;
    await startGame(p, { mode: 'cpu', human: 'S', level: 'hard' });
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 12; g++) {
        const st2 = await snapState(p); if (st2.win || !st2.resultHidden) break;
        await p.waitForFunction(() => !document.getElementById('board').classList.contains('locked') || !document.getElementById('result').hidden, null, { timeout: 2000 });
        const s3 = await snapState(p); if (!s3.resultHidden) break;
        const fr = s3.filled.split('').map((c, i) => c === '.' ? i : -1).filter(i => i >= 0);
        await cell(p, fr[Math.floor(Math.random() * fr.length)]).click(); await p.waitForTimeout(30);
      }
      await p.waitForSelector('#result:not([hidden])', { timeout: 2000 }); rounds++;
      const t = await p.locator('#result-h').textContent(); if (t === 'הסופגנייה ניצחה!' && await p.locator('#role-S').innerText() === 'המחשב') lost++;
      const sc = await snapState(p); if (r === 0) await shot(p, '12-hard-result-390', { fullPage: true });
      ok(sc.scores[0] + sc.scores[1] + sc.scores[2] === r + 1, `round ${r + 1}: exactly one score increment`);
      await p.click('#btn-next'); await p.waitForTimeout(80);
    }
    ok(lost === 0 && rounds === 6, `hard computer vs random clicks: ${rounds} rounds, human won ${lost}`);
    ok(p.errs.length === 0, 'computer mobile session: no JS errors / 404s ' + JSON.stringify(p.errs));
    // החלפת מתחיל גם מול המחשב: בסיבוב שני המחשב (סביבון) מתחיל לבד
    await p.click('#btn-mode'); await p.click('input[name=mode][value=cpu]', { force: true }); await p.click('input[name=level][value=easy]', { force: true }); await p.click('#start');
    await cell(p, 0).click(); await p.waitForTimeout(700);
    let guard = 0; while (!(await snapState(p)).win && (await p.locator('#result').isHidden()) && guard++ < 6) { const f = (await snapState(p)).filled.indexOf('.'); await p.waitForFunction(() => !document.getElementById('board').classList.contains('locked') || !document.getElementById('result').hidden); if (!(await p.locator('#result').isHidden())) break; await cell(p, (await snapState(p)).filled.indexOf('.')).click(); await p.waitForTimeout(700); }
    await p.waitForSelector('#result:not([hidden])'); await p.click('#btn-next');
    ok((await p.locator('#turn-text').textContent()) === 'המחשב חושב...', 'round 2 vs computer: the computer (Dreidel) starts automatically');
    await p.waitForTimeout(700); ok((await snapState(p)).filled.indexOf('D') >= 0 && (await snapState(p)).filled.replace(/\./g, '').length === 1, 'the automatic opening move is a Dreidel');
    await p.ctx.close();

    /* ---------- מקלדת ונגישות ---------- */
    p = await open(br, 1280, 900, false); await startGame(p);
    ok(await p.locator('#live[role=status][aria-live=polite]').count() === 1, 'aria-live status region exists');
    ok(await p.locator('#turn').getAttribute('aria-hidden') === 'true', 'visible turn bar is not announced twice (single live region)');
    ok(await p.locator('.cell[tabindex="0"]').count() === 1 && await p.locator('.cell[tabindex="-1"]').count() === 8, 'roving tabindex: one tab stop for the board');
    await p.locator('.cell[tabindex="0"]').focus();
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp');
    ok(await p.evaluate(() => document.activeElement.dataset.i) === '0', 'arrow keys move between cells (left/up from centre → top-left)');
    await p.keyboard.press('Enter'); ok((await snapState(p)).filled === 'S........', 'Enter places a piece');
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('Space'); ok((await snapState(p)).filled === 'SD.......', 'Space places a piece (keyboard-only play)');
    await shot(p, '13-focus-1280');
    await p.waitForFunction(() => document.getElementById('live').textContent.includes('התור של הסופגנייה'), null, { timeout: 2000 }).catch(() => {});
    ok((await p.locator('#live').textContent()).includes('התור של הסופגנייה'), 'live region announces the move and the turn');
    ok(await p.locator('.cell:focus-visible').count() === 1 && await p.evaluate(() => { const c = document.activeElement; return parseFloat(getComputedStyle(c).outlineWidth) >= 3; }), 'visible focus ring on the focused cell');
    const sw = await p.locator('#btn-sound'); ok(await sw.getAttribute('aria-pressed') === 'false' && (await sw.innerText()).includes('כבויים'), 'sound is off by default');
    await sw.click(); ok(await sw.getAttribute('aria-pressed') === 'true' && (await sw.innerText()).includes('מופעלים'), 'sound toggle works');
    ok(await p.evaluate(() => localStorage.getItem('hachagim-ttt-sound')) === '1', 'sound preference stored in localStorage');
    await p.reload(); await p.waitForLoadState('networkidle'); ok(await p.locator('#btn-sound').getAttribute('aria-pressed') === 'true', 'preference restored on reload');
    await p.ctx.close();
    // localStorage חסום: אין שגיאה והמתג עדיין עובד
    p = await open(br, 390, 844, true);
    await p.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
    await p.reload(); await p.waitForLoadState('networkidle');
    await p.click('#btn-sound'); ok(await p.locator('#btn-sound').getAttribute('aria-pressed') === 'true' && p.errs.filter(e => !/blocked/.test(e)).length === 0, 'blocked localStorage: toggle still works without errors');
    await p.ctx.close();

    /* ---------- תנועה מופחתת ---------- */
    p = await open(br, 390, 844, true, { reducedMotion: 'reduce' }); await startGame(p);
    await cell(p, 0).click(); await p.waitForTimeout(50);
    ok(await cell(p, 0).locator('.sugar').count() === 0 && await cell(p, 0).locator('img.piece').evaluate(e => getComputedStyle(e).animationName === 'none'), 'prefers-reduced-motion: no sugar particles and no piece animation');
    await play(p, [3, 1, 4, 2], 20); // S: 0,1,2 מנצחת
    await p.waitForSelector('#result:not([hidden])'); ok(await p.locator('#fx i').count() === 0, 'reduced motion: no celebration stars'); await p.ctx.close();

    /* ---------- התאמות רוחב: 320 / 768 / 1280 ---------- */
    for (const [w, h, mob, name, tap] of [[320, 640, true, '320', 44], [768, 1024, false, '768', 44], [1280, 800, false, '1280', 44]]) {
      p = await open(br, w, h, mob); await startGame(p); await play(p, [0, 4, 1, 3], 40);
      await geometry(p, `${name}px`, tap); await p.waitForTimeout(700);
      await cell(p, 2).click(); await p.waitForSelector('.cell.win', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(900); const sh = await snapState(p);
      ok(sh.win === 3, `${name}px: win highlighted`); await lineCheck(p, [0, 1, 2], `${name}px`);
      await shot(p, `14-win-${name}`, { fullPage: true });
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}px: no horizontal scroll after win`);
      ok(p.errs.length === 0, `${name}px: no errors ` + JSON.stringify(p.errs)); await p.ctx.close();
    }

    /* ---------- נפילת תמונות: אפשר לשחק עם תווית טקסט ---------- */
    p = await open(br, 390, 844, true);
    await p.route('**/assets/games/tictactoe/sufganiyah.webp', r => r.abort()); await p.route('**/assets/games/tictactoe/sufganiyah-win.webp', r => r.abort()); await p.reload(); await p.waitForLoadState('networkidle'); // טוענים מחדש כדי שהתמונות לא יגיעו ממטמון הדפדפן
    p.errs.length = 0; await startGame(p); await cell(p, 0).click(); await p.waitForTimeout(300);
    ok((await cell(p, 0).locator('.pt').textContent()) === 'סופגנייה' && (await cell(p, 0).getAttribute('aria-label')).includes('סופגנייה'), 'broken piece image: text label keeps the game playable');
    await play(p, [3, 1, 4, 2], 20); await p.waitForTimeout(500);
    ok((await p.locator('#result-h').textContent()) === 'הסופגנייה ניצחה!' && await p.locator('#result-img').evaluate(i => i.hidden), 'broken result image: title and message remain');
    await shot(p, '15-image-fallback-390', { fullPage: true });
    await p.ctx.close();

    /* ---------- תת-הנתיב ונכסים ---------- */
    p = await open(br, 1280, 900, false);
    const urls = []; p.on('request', r => urls.push(r.url())); await startGame(p); await play(p, [0, 3, 1, 4, 2], 20); await p.waitForTimeout(800);
    ok(urls.filter(u => u.includes('/assets/games/tictactoe/')).every(u => u.startsWith(B + 'assets/games/tictactoe/')), 'all game assets load from the /hachagim-sheli/ sub-path');
    ok(!urls.some(u => /board-reference|originals-reference/.test(u)), 'reference-only assets are not used');
    ok(p.errs.length === 0, 'desktop session: no JS errors / 404s ' + JSON.stringify(p.errs));
    const files = fs.readdirSync(path.join(__dirname, '..', 'assets', 'games', 'tictactoe')).sort().join();
    ok(files === 'board-frame.webp,card.webp,cell-texture.webp,draw.webp,dreidel-win.webp,dreidel.webp,sufganiyah-win.webp,sufganiyah.webp', 'only publish:true assets are in the repo');
    await p.ctx.close();

    // לא נטענים איורי התוצאה בדפי האתר האחרים
    p = await open(br, 1280, 900, false); const o = []; p.on('request', r => o.push(r.url())); await p.goto(B); await p.goto(B + 'stories/word-search/'); await p.waitForLoadState('networkidle');
    ok(!o.some(u => u.includes('tictactoe')), 'other pages do not load tic-tac-toe images'); await p.ctx.close();
  } catch (e) { console.log('FAIL (exception) ' + e.stack); fails++; }
  await br.close(); srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
