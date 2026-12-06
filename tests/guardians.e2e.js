// בדיקות רגרסיה למשחק "מגיני האור" (Playwright): node tests/guardians.e2e.js   (BASE=כתובת לבדיקת האתר החי)
// הבדיקות לא נוגעות בקוד הפרודקשן: הן מחליפות Math.random ושעון (page.clock) בדפדפן בלבד, כדי לאלץ הופעות של סוגי דמויות ולהריץ זמן במדויק.
const { chromium } = require('playwright');
const start = require('./static-server.js');
let fails = 0, passes = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? passes++ : fails++; };

const GAME = 'stories/guardians-of-light/';
const V4 = ['soldier', 'commander', 'shield-soldier', 'oil-bonus', 'hasmonean', 'elephant', 'rock'].map(n => n + '.webp');   // ששת הספרייטים והסלע (v4/)
const V5 = ['background-landscape.webp', 'background-portrait.webp'];                                                       // רקע הלוח (v5/)
// משקלי הסוגים לכל רמה, כפי שהוגדרו במנוע (סדר המפתחות חשוב: כך נבחר הסוג לפי Math.random). משמשים רק לאילוץ הופעה בבדיקה.
const WEIGHTS = {
  1: { soldier: 70, oil: 14, hasmonean: 16 },
  2: { soldier: 42, commander: 16, shield: 16, oil: 10, hasmonean: 16 },
  3: { soldier: 34, commander: 14, shield: 16, oil: 8, hasmonean: 14, elephant: 14 }
};
const IMG = { soldier: 'soldier', commander: 'commander', shield: 'shield-soldier', oil: 'oil-bonus', hasmonean: 'hasmonean', elephant: 'elephant' };
const HOLES = { 1: 4, 2: 6, 3: 9 };
const STORE = 'hachagim.guardians.v1';

function typeFrac(level, type) {
  const w = WEIGHTS[level], total = Object.values(w).reduce((a, b) => a + b, 0); let cum = 0;
  for (const k of Object.keys(w)) { if (k === type) return (cum + w[k] / 2) / total; cum += w[k]; }
  throw new Error('type not in level ' + level + ': ' + type);
}

async function open(browser, { vw = 390, vh = 844, mobile = true, reduced = false, clock = true, det = true, storage = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(([det, storage, key]) => {
    const orig = Math.random; window.__q = []; window.__det = det;
    Math.random = () => window.__q.length ? window.__q.shift() : (window.__det ? 0.5 : orig());
    window.__acN = 0; const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { const W = function () { window.__acN++; return new AC(); }; window.AudioContext = W; window.webkitAudioContext = W; }
    if (storage && !sessionStorage.getItem('__seeded')) { localStorage.setItem(key, storage); sessionStorage.setItem('__seeded', '1'); }
  }, [det, storage, STORE]);
  const p = await ctx.newPage(); p.errs = []; p.reqs = [];
  p.on('pageerror', e => p.errs.push('JS ' + e));
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()); });
  p.on('response', r => { if (r.status() >= 400) p.errs.push(r.status() + ' ' + r.url()); });
  p.on('request', r => p.reqs.push(r.url()));
  if (clock) { await p.clock.install({ time: 0 }); await p.clock.pauseAt(1000); }   // הזמן מושהה: מתקדם רק ב-runFor
  return p;
}
const goto = async (p, BASE) => { await p.goto(BASE + GAME); await p.evaluate(() => document.fonts.ready); };
async function begin(p, level) {                       // בחירת רמה, התחלה, וסיום ספירת 3-2-1
  await p.check(`input[name=level][value="${level}"]`, { force: true });
  await p.click('#start');
  await p.clock.runFor(3100);
}
const read = p => p.evaluate(() => ({
  score: +document.getElementById('score').textContent, time: +document.getElementById('time').textContent,
  hearts: document.querySelectorAll('#hearts .heart:not(.lost)').length, heartsHidden: document.getElementById('hearts').hidden,
  end: document.getElementById('ov-end').classList.contains('show'), pause: document.getElementById('ov-pause').classList.contains('show'),
  endReason: document.getElementById('end-reason').textContent, endNew: !document.getElementById('end-new').hidden,
  endScore: document.getElementById('end-score').textContent, playing: document.body.classList.contains('playing')
}));
// מאלץ את ההופעה הבאה לסוג מסוים ומחכה (בזמן מדומה) עד שהיא מופיעה. מחזיר את אינדקס הסלע.
async function force(p, level, type) {
  await p.evaluate(([r]) => { window.__q.push(0.5, r, 0.5, 0.5); }, [typeFrac(level, type)]);
  for (let i = 0; i < 40; i++) {
    await p.clock.runFor(100);
    const idx = await p.evaluate(([img]) => [...document.querySelectorAll('.hole')].findIndex(h => h.dataset.phase === 'up' && h.querySelector('.char').src.endsWith('/' + img + '.webp')), [IMG[type]]);
    if (idx >= 0) return idx;
  }
  return -1;
}
const phase = (p, i) => p.evaluate(i => document.querySelectorAll('.hole')[i].dataset.phase, i);
const charSrc = (p, i) => p.evaluate(i => document.querySelectorAll('.hole')[i].querySelector('.char').src.split('/').pop(), i);
const tapHole = (p, i) => p.locator('.hole').nth(i).click();

(async () => {
  let srv, BASE = process.env.BASE;
  if (!BASE) { srv = await start(8771); BASE = 'http://127.0.0.1:8771/hachagim-sheli/'; }
  const b = await chromium.launch();

  // ---------- נכסים, preload ונתיבים ----------
  {
    const p = await open(b, { clock: false });
    await goto(p, BASE);
    await p.waitForTimeout(600);
    const seen = f => p.reqs.some(u => u.endsWith('/assets/games/guardians/v4/' + f));
    ok(V4.every(seen), 'preload: all 6 characters and the rock requested from assets/games/guardians/v4/ on page load');
    ok(V5.every(f => p.reqs.some(u => u.endsWith('/assets/games/guardians/v5/' + f))), 'preload: both v5 backgrounds (landscape + portrait) requested on page load');
    ok(!p.reqs.some(u => u.endsWith('/v4/background.webp')), 'the old v4 background is no longer requested');
    ok(!p.reqs.some(u => /\/assets\/games\/guardians\/[a-z-]+\.svg/.test(u)), 'no request for the old game SVG assets');
    ok(p.reqs.every(u => u.startsWith(BASE) || u.startsWith('data:') || u.startsWith('blob:')), 'no external (network) requests');
    for (const f of V4) { const r = await p.request.get(BASE + 'assets/games/guardians/v4/' + f); ok(r.status() === 200 && /image\/webp/.test(r.headers()['content-type'] || ''), 'asset 200 image/webp: v4/' + f); }
    for (const f of V5) { const r = await p.request.get(BASE + 'assets/games/guardians/v5/' + f); ok(r.status() === 200 && /image\/webp/.test(r.headers()['content-type'] || ''), 'asset 200 image/webp: v5/' + f); }
    const dims = await p.evaluate(async ws => Promise.all(ws.map(f => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r(null); i.src = '../../assets/games/guardians/v5/' + f; }))), V5);
    ok(JSON.stringify(dims) === '[[1440,900],[640,1280]]', 'v5 backgrounds decode at 1440x900 (landscape) and 640x1280 (portrait)');
    const legend = await p.$$eval('.legend img', a => a.map(i => ({ src: i.getAttribute('src'), w: i.naturalWidth, alt: i.alt })));
    ok(legend.length === 6 && legend.every(l => /assets\/games\/guardians\/v4\/[a-z-]+\.webp$/.test(l.src) && l.w === 320), 'legend: six v4 sprites (no rock crop), all decoded');
    ok(legend.map(l => l.src.split('/').pop().replace('.webp', '')).join() === 'soldier,commander,shield-soldier,oil-bonus,hasmonean,elephant', 'legend order unchanged: soldier, commander, shield, oil, hasmonean, elephant');
    const txt = await p.locator('.legend').innerText();
    ok(['חייל', '10 נקודות', 'מפקד', '30 נקודות', 'חייל עם מגן', 'שתי לחיצות, 20 נקודות', 'פך שמן', '5 שניות בונוס', 'חשמונאי', 'לוחצים ומאבדים לב', 'פיל', 'בלי נקודות'].every(t => txt.includes(t)), 'legend keeps all character descriptions');
    const marks = await p.$$eval('.lg', a => a.map(l => [l.classList.contains('no'), getComputedStyle(l, '::after').content]));
    ok(marks.filter(m => !m[0]).every(m => /✓/.test(m[1])) && marks.filter(m => m[0]).every(m => /✕/.test(m[1])), 'legend: ✓ on 4 "click" cards and ✕ on 2 "do not click" cards (not colour only)');
    ok(/לוחצים!/.test(await p.locator('.legend h3.yes').innerText()) && /לא לוחצים!/.test(await p.locator('.legend h3.no').innerText()), 'legend headings kept');
    ok(await p.locator('header .brand img[src$="logo-640.webp"]').count() === 1 && await p.locator('.hg-burger').count() === 1, 'original logo and hamburger button intact');
    ok(await p.locator('meta[property="og:image"]').getAttribute('content') === 'https://sarieiz1.github.io/hachagim-sheli/assets/games/guardians/game-card.jpg', 'OG image unchanged');
    ok(await p.locator('.levels .lvl').count() === 3 && (await p.locator('.levels').innerText()).includes('חשמונאי צעיר') && (await p.locator('.levels').innerText()).includes('גיבור המכבים'), 'level names and descriptions kept');
    ok(p.errs.length === 0, 'menu: 0 console errors / 404s' + (p.errs.length ? ' ' + p.errs : ''));
    await p.context().close();
  }

  // ---------- מסך הכניסה: סדר, פוקוס והתחלה מפורשת ----------
  for (const [vw, vh, label] of [[360, 740, 'mobile 360x740'], [390, 844, 'mobile 390x844'], [820, 1180, 'tablet 820x1180'], [1440, 900, 'desktop 1440x900']]) {
    const p = await open(b, { vw, vh, mobile: vw < 900, clock: false, det: false });
    await goto(p, BASE);
    const g = await p.evaluate(() => { const s = document.getElementById('start').getBoundingClientRect(), r = document.querySelector('input[name=level]:checked + .lvl-in').getBoundingClientRect(); return { sTop: s.top, sBot: s.bottom, lTop: r.top, vh: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
    ok(g.sBot <= g.vh && g.lTop >= 0, `${label}: level choice and Start button are visible without scrolling (start bottom ${Math.round(g.sBot)}px of ${g.vh}px)`);
    ok(g.sw <= g.iw, `${label}: no horizontal scroll on the intro screen`);
    ok(await p.evaluate(() => document.getElementById('stage').classList.contains('open') === false && !document.body.classList.contains('playing')), `${label}: game does not start without an explicit action`);
    await p.waitForTimeout(1200);
    ok(await p.evaluate(() => !document.getElementById('stage').classList.contains('open')), `${label}: still on the intro screen after 1.2s`);
    await p.context().close();
  }
  {
    const p = await open(b, { clock: false, det: false }); await goto(p, BASE);
    const order = await p.evaluate(() => { const q = [...document.querySelectorAll('a[href="#who-h"], input[name=level], #start, .legend')]; return q.map(e => e.id || e.name || e.className || e.getAttribute('href')); });
    ok(order[0] === '#who-h' || order[0] === 'level', 'DOM order: level choice and Start come before the long legend');
    const dom = await p.evaluate(() => { const a = document.getElementById('start'), l = document.querySelector('.legend'); return !!(a.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING); });
    ok(dom, 'DOM order: #start precedes the legend');
    const jump = await p.locator('.g-jump a').getAttribute('href');
    ok(jump === '#who-h' && await p.locator('#who-h').count() === 1, 'clear link to the character legend (#who-h) near the top');
    await p.context().close();
  }

  // ---------- פריסות, שכבות ואזורי לחיצה ----------
  for (const level of [1, 2, 3]) {
    const p = await open(b, { clock: true }); await goto(p, BASE);
    await begin(p, level);
    const info = await p.evaluate(() => {
      const hs = [...document.querySelectorAll('.hole')];
      const z = (e) => parseInt(getComputedStyle(e).zIndex) || 0;
      const first = hs[0];
      return { n: hs.length, kids: first.firstElementChild.className + '|' + [...first.children].map(c => c.className).join(','),
        order: [...first.children].map(c => c.tagName.toLowerCase() + '.' + c.className.split(' ')[0]).join(' '),
        rockOverChar: z(first.querySelector('.rock')) > z(first.querySelector('.char')),
        domAfter: !!(first.querySelector('.char').compareDocumentPosition(first.querySelector('.rock')) & Node.DOCUMENT_POSITION_FOLLOWING),
        rockOff: (() => { const hr = first.getBoundingClientRect(), rr = first.querySelector('.rock').getBoundingClientRect(), cr = first.querySelector('.char').getBoundingClientRect(); return [Math.abs(rr.left + rr.width / 2 - hr.left - hr.width / 2), Math.abs(cr.left + cr.width / 2 - hr.left - hr.width / 2), rr.width / hr.width]; })(),
        rockSrc: first.querySelector('.rock').getAttribute('src'), pe: [getComputedStyle(first.querySelector('.rock')).pointerEvents, getComputedStyle(first.querySelector('.char')).pointerEvents],
        rects: hs.map(h => { const r = h.getBoundingClientRect(); return [r.width, r.height]; }), tag: first.tagName, type: first.type, phase: first.dataset.phase,
        cols: getComputedStyle(document.getElementById('board')).gridTemplateColumns.split(' ').length };
    });
    ok(info.n === HOLES[level], `level ${level}: ${HOLES[level]} rocks`);
    ok(info.order === 'img.char span.dust img.rock', `level ${level}: structure .char / .dust / .rock kept`);
    ok(info.rockOverChar && info.domAfter, `level ${level}: rock is above the character (z-index and DOM order)`);
    ok(info.rockSrc.endsWith('/v4/rock.webp') && info.pe.every(x => x === 'none'), `level ${level}: rock uses v4/rock.webp; rock and character do not capture input`);
    ok(info.tag === 'BUTTON' && info.type === 'button' && info.phase === 'empty', `level ${level}: rocks remain <button data-phase>`);
    ok(info.rects.every(r => Math.abs(r[1] / r[0] - 1.3) < 0.02 && r[0] <= 300.5), `level ${level}: hit areas keep the 1:1.3 ratio and max width 300px`);
    ok(info.rockOff[0] < 1 && info.rockOff[1] < 1 && Math.abs(info.rockOff[2] - 1) < 0.01, `level ${level}: rock and character are horizontally centered in the rock box (v4 had the rock shifted 4% left); rock is 100% wide`);
    ok(info.cols === (level === 1 ? 2 : 3), `level ${level}: ${level === 1 ? '2x2' : level === 2 ? '3x2' : '3x3'} layout`);
    ok(p.errs.length === 0, `level ${level}: 0 console errors / 404s` + (p.errs.length ? ' ' + p.errs : ''));
    await p.context().close();
  }

  // ---------- חוקי משחק, ניקוד ועונשים ----------
  {
    const p = await open(b); await goto(p, BASE); await begin(p, 2);
    let r = await read(p);
    ok(r.score === 0 && r.time === 45 && r.hearts === 3 && !r.heartsHidden, 'level 2 start: score 0, 45 seconds, 3 hearts');

    let i = await force(p, 2, 'soldier'); ok(i >= 0, 'soldier appears (data-phase=up)');
    await tapHole(p, i); r = await read(p);
    ok(r.score === 10 && await phase(p, i) === 'hit', 'soldier: +10 and hit animation phase');
    await p.clock.runFor(700); ok(await phase(p, i) === 'empty', 'soldier: returns to empty after the hit animation');

    i = await force(p, 2, 'commander'); ok(i >= 0, 'commander appears');
    await tapHole(p, i); ok((await read(p)).score === 40, 'commander: +30 (10 -> 40)');
    await p.clock.runFor(700);

    i = await force(p, 2, 'shield'); ok(i >= 0, 'shield soldier appears');
    ok(await charSrc(p, i) === 'shield-soldier.webp', 'shield soldier shows the shield sprite');
    await tapHole(p, i); r = await read(p);
    ok(r.score === 40 && await phase(p, i) === 'up' && await charSrc(p, i) === 'soldier.webp', 'shield, 1st tap: no points, still up, sprite swaps to a regular soldier (soldier.webp)');
    ok(await p.evaluate(i => document.querySelectorAll('.hole')[i].classList.contains('crack'), i), 'shield, 1st tap: crack animation class');
    await tapHole(p, i); r = await read(p);
    ok(r.score === 60 && await phase(p, i) === 'hit', 'shield, 2nd tap: +20 (40 -> 60)');
    await p.clock.runFor(700);

    i = await force(p, 2, 'elephant').catch(() => -1); // לא קיים ברמה 2; ראו רמה 3
    await p.context().close();
  }
  {
    // פך שמן: +5 שניות (עם תקרה 60) – מריצים כ-10 שניות כדי שיהיה מקום לבונוס
    const p = await open(b); await goto(p, BASE); await begin(p, 2);
    await p.clock.runFor(10000);
    const before = await read(p);
    const i = await force(p, 2, 'oil'); ok(i >= 0, 'oil jar appears');
    const t0 = (await read(p)).time;
    await tapHole(p, i); const r = await read(p);
    ok(r.time - t0 >= 4 && r.time - t0 <= 5 && r.score === before.score, `oil jar: +5 seconds, no points (${t0} -> ${r.time})`);
    ok(await p.locator('#fx .pop.time').count() === 1, 'oil jar: floating "+5 שניות" indicator');
    await p.context().close();
  }
  {
    // חשמונאי ברמה 1: עונש 5 נקודות (לא מתחת ל-0), בלי לבבות
    const p = await open(b); await goto(p, BASE); await begin(p, 1);
    let r = await read(p); ok(r.heartsHidden, 'level 1: hearts hidden');
    let i = await force(p, 1, 'hasmonean'); ok(i >= 0, 'level 1: hasmonean appears');
    await tapHole(p, i); r = await read(p);
    ok(r.score === 0 && r.hearts === 3 && await phase(p, i) === 'wrong', 'level 1: hasmonean at score 0 -> score stays 0 (floor), "wrong" phase');
    await p.clock.runFor(700);
    i = await force(p, 1, 'soldier'); await tapHole(p, i); ok((await read(p)).score === 10, 'level 1: soldier +10');
    await p.clock.runFor(700);
    i = await force(p, 1, 'hasmonean'); await tapHole(p, i); r = await read(p);
    ok(r.score === 5, 'level 1: hasmonean penalty -5 (10 -> 5)');
    ok(await p.locator('#fx .pop.bad').count() >= 1, 'level 1: penalty indicator shown');
    await p.context().close();
  }
  for (const level of [2, 3]) {
    // חשמונאי ברמות 2-3: לב אחד; שלושה לבבות מסיימים את המשחק; בלי הורדת נקודות
    const p = await open(b); await goto(p, BASE); await begin(p, level);
    let i = await force(p, level, 'soldier'); await tapHole(p, i); await p.clock.runFor(700);
    for (let k = 1; k <= 3; k++) {
      i = await force(p, level, 'hasmonean'); ok(i >= 0, `level ${level}: hasmonean #${k} appears`);
      await tapHole(p, i); const r = await read(p);
      ok(r.hearts === 3 - k && r.score === 10, `level ${level}: hasmonean #${k} -> ${3 - k} hearts, score untouched`);
      if (k < 3) await p.clock.runFor(700);
    }
    const r = await read(p);
    ok(r.end && /נגמרו הלבבות/.test(r.endReason) && r.endScore === '10', `level ${level}: game ends when hearts run out`);
    ok(await p.evaluate(() => document.activeElement.id === 'e-again'), `level ${level}: focus moves to "שחקו שוב" on the end screen`);
    await p.context().close();
  }
  {
    const p = await open(b); await goto(p, BASE); await begin(p, 3);
    const i = await force(p, 3, 'elephant'); ok(i >= 0, 'level 3: elephant appears');
    const r0 = await read(p);
    await tapHole(p, i); await p.clock.runFor(120); const r = await read(p);
    ok(r.score === r0.score && r.hearts === r0.hearts && r.time <= r0.time && await phase(p, i) === 'up', 'elephant: no points, no heart lost, stays up (gentle bump only)');
    ok(await p.evaluate(i => document.querySelectorAll('.hole')[i].classList.contains('bump'), i), 'elephant: bump animation');
    // ללא ניקוד כפול: לחיצה כפולה מהירה על חייל נותנת 10 בלבד
    await p.clock.runFor(1500);
    const j = await force(p, 3, 'soldier');
    if (j >= 0) { const s0 = (await read(p)).score; await p.locator('.hole').nth(j).dispatchEvent('pointerdown', { button: 0 }); await p.locator('.hole').nth(j).dispatchEvent('pointerdown', { button: 0 }); ok((await read(p)).score === s0 + 10, 'double tap on one soldier scores once'); }
    await p.context().close();
  }

  // ---------- סוף זמן, שיאים, השהיה, יציאה, השתקה, מקלדת ----------
  {
    const p = await open(b); await goto(p, BASE); await begin(p, 1);
    const i = await force(p, 1, 'soldier'); await tapHole(p, i);
    await p.clock.runFor(46000);
    let r = await read(p);
    ok(r.end && r.endReason === 'נגמר הזמן!' && r.endScore === '10' && r.endNew, 'time out at 45s: end screen, reason, score and "שיא חדש"');
    ok(JSON.parse(await p.evaluate(k => localStorage.getItem(k), STORE)).best[1] === 10, 'best score saved to localStorage (key hachagim.guardians.v1)');
    const keys = Object.keys(JSON.parse(await p.evaluate(k => localStorage.getItem(k), STORE))).sort().join();
    ok(keys === 'best,muted', 'localStorage format unchanged (best, muted only)');
    await p.click('#e-again'); await p.clock.runFor(3100);
    r = await read(p); ok(!r.end && r.score === 0 && r.time >= 44, '"שחקו שוב" starts a fresh game');
    await p.clock.runFor(47000); r = await read(p);
    ok(r.end && r.endScore === '0' && !r.endNew, 'lower score is not a new record');
    ok((await p.locator('#end-best').innerText()).includes('10'), 'end screen shows previous record (10)');
    await p.click('#e-menu'); ok(await p.locator('[data-best="1"]').innerText() === '10', 'menu shows best score for the level after returning');
    ok(await p.evaluate(() => !document.body.classList.contains('playing') && document.activeElement.id === 'start'), 'return to menu: not playing, focus on Start');
    await p.reload(); await p.evaluate(() => document.fonts.ready);
    ok(await p.locator('[data-best="1"]').innerText() === '10' && await p.locator('[data-best="2"]').innerText() === '0', 'records persist after reload (per level)');
    await p.context().close();
  }
  {
    const p = await open(b, { storage: JSON.stringify({ best: { 1: 40, 2: 70, 3: 120 }, muted: false }) }); await goto(p, BASE);
    ok((await p.$$eval('[data-best]', a => a.map(x => x.textContent))).join() === '40,70,120', 'pre-existing local records (old format) are read and shown unchanged');
    await p.context().close();
  }
  {
    const p = await open(b); await goto(p, BASE); await begin(p, 2);
    await p.clock.runFor(2000); let r = await read(p); const t0 = r.time;
    await p.keyboard.press('Escape'); await p.clock.runFor(5000); r = await read(p);
    ok(r.pause && r.time === t0, 'Esc pauses; the timer does not advance while paused');
    ok(await p.evaluate(() => document.activeElement.id === 'p-resume'), 'pause: focus on "המשיכו"');
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.hole .char')).animationPlayState !== undefined && document.getElementById('stage').classList.contains('paused')), 'pause: stage marked paused (animations frozen)');
    await p.keyboard.press('Escape'); await p.clock.runFor(3000); r = await read(p);
    ok(!r.pause && r.time < t0, 'Esc again resumes; timer continues');
    await p.click('#btn-pause'); ok((await read(p)).pause, 'pause button works');
    await p.click('#p-resume'); ok(!(await read(p)).pause, 'resume button works');
    await p.click('#btn-pause'); await p.click('#p-restart'); await p.clock.runFor(3100); r = await read(p);
    ok(!r.pause && r.score === 0 && r.time >= 44, 'restart from pause starts a new game');
    await p.click('#btn-menu'); r = await read(p);
    ok(!r.playing && !(await p.evaluate(() => document.getElementById('stage').classList.contains('open'))), 'exit button returns to the menu');
    await p.context().close();
  }
  {
    // מקלדת: מקשי 1-9 ללחיצה על סלעים, Enter/רווח על סלע ממוקד
    const p = await open(b); await goto(p, BASE); await begin(p, 3);
    let i = await force(p, 3, 'commander'); await p.keyboard.press(String(i + 1));
    ok((await read(p)).score === 30, `keyboard: key ${i + 1} taps rock ${i + 1} (commander +30)`);
    await p.clock.runFor(700);
    i = await force(p, 3, 'soldier'); await p.locator('.hole').nth(i).focus(); await p.keyboard.press('Enter');
    ok((await read(p)).score === 40, 'keyboard: Enter on a focused rock taps it');
    await p.context().close();
    const q = await open(b); await goto(q, BASE); await begin(q, 1);
    const j = await force(q, 1, 'soldier'); await q.keyboard.press('9');
    ok((await read(q)).score === 0 && await phase(q, j) === 'up', 'keyboard: key 9 ignored on a 4-rock level');
    await q.context().close();
  }
  {
    const p = await open(b); await goto(p, BASE);
    // כפתור ההשתקה נמצא במסך המשחק: בודקים אחרי התחלה
    await begin(p, 1);
    const pressed = () => p.getAttribute('#btn-mute', 'aria-pressed');
    const was = await pressed(); await p.click('#btn-mute'); const now = await pressed();
    ok(was !== now && (await p.getAttribute('#btn-mute', 'aria-label')).length > 0, 'mute button toggles aria-pressed and label');
    ok(JSON.parse(await p.evaluate(k => localStorage.getItem(k), STORE)).muted === (now === 'true'), 'mute state saved to localStorage');
    await p.context().close();
    // כשמושתק מראש: לא נוצר AudioContext בכלל
    const q = await open(b, { storage: JSON.stringify({ best: {}, muted: true }) }); await goto(q, BASE); await begin(q, 1);
    const i = await force(q, 1, 'soldier'); await tapHole(q, i);
    ok(await q.evaluate(() => window.__acN) === 0 && (await q.getAttribute('#btn-mute', 'aria-pressed')) === 'true', 'muted: no AudioContext is created, tapping works silently');
    await q.click('#btn-mute'); await q.clock.runFor(100);
    ok(await q.evaluate(() => window.__acN) >= 1, 'unmuting creates audio (tone plays)');
    await q.context().close();
  }

  // ---------- ללא אנימציות (prefers-reduced-motion) ----------
  {
    const p = await open(b, { reduced: true }); await goto(p, BASE); await begin(p, 2);
    const i = await force(p, 2, 'commander'); ok(i >= 0, 'reduced motion: character still appears');
    const css = await p.evaluate(i => { const c = document.querySelectorAll('.hole')[i].querySelector('.char'); const cs = getComputedStyle(c); return [parseFloat(cs.animationDuration), cs.visibility, document.querySelectorAll('.hole')[i].dataset.phase]; }, i);
    ok(css[0] <= 0.02 && css[1] === 'visible' && css[2] === 'up', 'reduced motion: rise animation is instant (<=0.01s) and the character is visible');
    await tapHole(p, i); ok((await read(p)).score === 30, 'reduced motion: gameplay unchanged (+30)');
    const css2 = await p.evaluate(i => parseFloat(getComputedStyle(document.querySelectorAll('.hole')[i].querySelector('.char')).animationDuration), i);
    ok(css2 <= 0.02, 'reduced motion: hit animation is instant');
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.hole .dust i')).animationName === 'none'), 'reduced motion: dust puff disabled');
    await p.context().close();
  }
  {
    // תנועה רגילה: הופעה והיעלמות באמת מונפשות (לא קפיצה), בשעון אמיתי
    const p = await open(b, { clock: false, det: true }); await goto(p, BASE);
    await p.check('input[name=level][value="1"]', { force: true }); await p.click('#start');
    await p.waitForFunction(() => document.querySelector('.hole[data-phase="up"]'), null, { timeout: 8000 });
    const tr = await p.evaluate(() => new Promise(res => {
      const h = document.querySelector('.hole[data-phase="up"]'), c = h.querySelector('.char'), ys = [];
      const t0 = performance.now();
      (function f() { ys.push(new DOMMatrixReadOnly(getComputedStyle(c).transform).m42); if (performance.now() - t0 < 160) requestAnimationFrame(f); else res(ys); })();
    }));
    ok(new Set(tr.map(v => Math.round(v))).size >= 3, 'rise is a continuous motion (>=3 distinct positions in 160ms), not a jump');
    await p.waitForFunction(() => document.querySelector('.hole[data-phase="leaving"]'), null, { timeout: 8000 });
    const tr2 = await p.evaluate(() => new Promise(res => {
      const h = document.querySelector('.hole[data-phase="leaving"]'), c = h.querySelector('.char'), ys = [];
      const t0 = performance.now();
      (function f() { ys.push(new DOMMatrixReadOnly(getComputedStyle(c).transform).m42); if (performance.now() - t0 < 200 && h.dataset.phase === 'leaving') requestAnimationFrame(f); else res(ys); })();
    }));
    ok(tr2.length >= 2 && tr2[tr2.length - 1] > tr2[0], 'disappearance sinks downwards behind the rock');
    await p.context().close();
  }

  // ---------- שכבות: הדמות מוסתרת בירידה, גלויה בשיא העלייה ----------
  {
    const p = await open(b); await goto(p, BASE); await begin(p, 2);
    const i = await force(p, 2, 'commander'); await p.waitForTimeout(450);   // אנימציות CSS רצות בזמן אמיתי
    const m = await p.evaluate(i => {
      const h = document.querySelectorAll('.hole')[i], hr = h.getBoundingClientRect(), c = h.querySelector('.char').getBoundingClientRect(), r = h.querySelector('.rock').getBoundingClientRect();
      return { charTopInHole: (c.top - hr.top) / hr.height, charLeft: c.left >= hr.left - 1, rockTopInHole: (r.top + r.height * 89 / 320 - hr.top) / hr.height, rockBottomOverflows: r.bottom - hr.bottom };
    }, i);
    ok(m.charTopInHole >= 0 && m.charTopInHole < 0.1, `peak: crest/head start inside the hit area (char top at ${(m.charTopInHole * 100).toFixed(1)}% of the rock box)`);
    ok(m.rockTopInHole > 0.4 && m.rockTopInHole < 0.65, `peak: visible rock top (stone, not the transparent margin) sits well below the head (at ${(m.rockTopInHole * 100).toFixed(0)}% of the rock box)`);
    await p.context().close();
  }

  // ---------- הדמות מוסתרת לגמרי בתחילת ההופעה ובסוף ההיעלמות (אף חלק ממנה, כולל הציצה, לא מבצבץ מתחת לסלע) ----------
  for (const level of [2, 3]) {
    const p = await open(b); await goto(p, BASE); await begin(p, level);
    const i = await force(p, level, 'commander');
    const m = await p.evaluate(i => {
      const h = document.querySelectorAll('.hole')[i], c = h.querySelector('.char'), hb = h.getBoundingClientRect().bottom, out = {};
      c.getAnimations().forEach(a => { a.pause(); a.currentTime = 0; }); out.riseStartTop = c.getBoundingClientRect().top - hb;
      return out;
    }, i);
    ok(m.riseStartTop >= -0.5, `level ${level}: at the start of the rise the whole character is below the hole (nothing peeks out under the rock)`);
    await p.evaluate(i => document.querySelectorAll('.hole')[i].querySelector('.char').getAnimations().forEach(a => a.finish()), i);
    for (let k = 0; k < 120 && await phase(p, i) === 'up'; k++) await p.clock.runFor(25);
    const e = await p.evaluate(i => { const h = document.querySelectorAll('.hole')[i], c = h.querySelector('.char'); c.getAnimations().forEach(a => a.finish()); return { ph: h.dataset.phase, top: c.getBoundingClientRect().top - h.getBoundingClientRect().bottom }; }, i);
    ok(e.ph === 'leaving' && e.top >= -0.5, `level ${level}: at the end of the disappearance the whole character is hidden below the rock`);
    await p.context().close();
  }

  // ---------- v5: תצוגת שיא 0 (לא "undefined") ושיאים בין רמות ----------
  {
    const endText = p => p.locator('#end-best').innerText();
    const play = async (p, level, taps) => { await begin(p, level); for (let k = 0; k < taps; k++) { const i = await force(p, level, 'soldier'); await tapHole(p, i); await p.clock.runFor(700); } await p.clock.runFor(47000); };
    // 1. ניקוד 0 וללא שיא שמור
    let p = await open(b); await goto(p, BASE); await play(p, 1, 0);
    let t = await endText(p), r = await read(p);
    ok(r.end && !/undefined|NaN|null/.test(t) && /: 0$/.test(t.trim()), `end screen at score 0 with no saved record shows 0, not "undefined" (${JSON.stringify(t)})`);
    ok(!r.endNew && r.endScore === '0', 'score 0 with no record: no "new record" badge');
    ok(!(await p.locator('#end-new').isVisible()), 'score 0 with no record: "שיא חדש!" badge is not actually visible (isVisible, not just [hidden])');
    ok(await p.locator('#end-new').evaluate(e => getComputedStyle(e).display === 'none'), 'score 0 with no record: badge computed display is none');
    ok(JSON.stringify(JSON.parse(await p.evaluate(k => localStorage.getItem(k), STORE) || '{}').best || {}) === '{}', 'score 0 with no record: nothing is written to best (storage structure unchanged)');
    await p.context().close();
    // 2. ניקוד 0 עם שיא קודם
    p = await open(b, { storage: JSON.stringify({ best: { 1: 40 }, muted: false }) }); await goto(p, BASE); await play(p, 1, 0);
    t = await endText(p); r = await read(p);
    ok(/: 40$/.test(t.trim()) && !r.endNew, `score 0 with a previous record of 40: shows 40 and no new-record badge (${JSON.stringify(t)})`);
    ok(!(await p.locator('#end-new').isVisible()), 'score 0 with a previous record: badge is not visible (isVisible)');
    ok(JSON.parse(await p.evaluate(k => localStorage.getItem(k), STORE)).best[1] === 40, 'previous record is not overwritten');
    await p.context().close();
    // 3. שיא חדש, ואז רמה אחרת עם 0: השיאים נשמרים לפי רמה
    p = await open(b); await goto(p, BASE); await play(p, 1, 2);
    t = await endText(p); r = await read(p);
    ok(r.endScore === '20' && r.endNew && /: 20$/.test(t.trim()), `new record: score 20 shows "שיא חדש" and 20 (${JSON.stringify(t)})`);
    ok(await p.locator('#end-new').isVisible(), 'real new record: "שיא חדש!" badge is visible (isVisible)');
    await p.click('#e-menu'); await play(p, 2, 0);
    t = await endText(p); r = await read(p);
    ok(!/undefined/.test(t) && /: 0$/.test(t.trim()) && !r.endNew, 'level 2 at score 0 shows 0 (records are per level), no badge');
    ok(!(await p.locator('#end-new').isVisible()), 'level 2 at score 0: badge is not visible (isVisible)');
    const st = JSON.parse(await p.evaluate(k => localStorage.getItem(k), STORE));
    ok(st.best[1] === 20 && st.best[2] === undefined && Object.keys(st).sort().join() === 'best,muted', 'level 1 record kept (20), level 2 untouched, storage structure unchanged');
    await p.context().close();
  }

  // ---------- v5: אחוז הדמות הגלוי בשיא העלייה (מדידה על ערוץ השקיפות של הספרייט והסלע) ----------
  {
    const p = await open(b, { vw: 390, vh: 844 }); await goto(p, BASE);
    const stats = {};
    for (const type of ['soldier', 'commander', 'shield', 'oil', 'hasmonean', 'elephant']) {
      await begin(p, 3);
      const i = await force(p, 3, type); await p.waitForTimeout(450);
      stats[type] = await p.evaluate(async i => {
        const h = document.querySelectorAll('.hole')[i], hr = h.getBoundingClientRect(), c = h.querySelector('.char'), r = h.querySelector('.rock'), S = 3;
        const W = Math.ceil(hr.width * S), H = Math.ceil(hr.height * S);
        const alpha = (img, rect, mask) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.drawImage(img, (rect.left - hr.left) * S, (rect.top - hr.top) * S, rect.width * S, rect.height * S); return x.getImageData(0, 0, W, H).data; };
        const cr = c.getBoundingClientRect(), rr = r.getBoundingClientRect(), ca = alpha(c, cr), ra = alpha(r, rr);
        let tot = 0, vis = 0, headTot = 0, headVis = 0; const headY = (cr.top - hr.top + cr.height * 0.55) * S;
        for (let y = 0; y < H; y++) { const f = Math.max(0, Math.min(1, (0.96 - (y / S - (cr.top - hr.top)) / cr.height) / 0.08));   // המסכה הרכה בתחתית שכבת הדמות
          for (let x = 0; x < W; x++) { const k = (y * W + x) * 4 + 3; if (ca[k] > 40) { const v = ra[k] <= 128 ? f : 0; tot++; vis += v; if (y < headY) { headTot++; headVis += v; } } } }
        return { vis: vis / tot, head: headVis / headTot, topIn: cr.top - hr.top };
      }, i);
      await p.click('#btn-menu');
    }
    const vs = Object.entries(stats).map(([k, v]) => `${k} ${(v.vis * 100).toFixed(0)}%`).join(', ');
    const min = Math.min(...Object.values(stats).map(v => v.vis)), mean = Object.values(stats).reduce((a, v) => a + v.vis, 0) / 6;
    console.log('INFO visible share of each character at peak: ' + vs + ` (min ${(min * 100).toFixed(1)}%, mean ${(mean * 100).toFixed(1)}%)`);
    ok(min >= 0.72, `peak: at least 72% of every character is visible (v4 as actually rendered: soldier 68%, mean 76%; measured min ${(min * 100).toFixed(1)}%, mean ${(mean * 100).toFixed(1)}%)`);
    ok(Object.values(stats).every(v => v.head >= 0.97), 'peak: head/crest/shield/jar region (top 55% of the sprite) is >= 97% visible for all six types');
    ok(Object.values(stats).every(v => v.topIn >= -0.5), 'peak: the character stays inside its rock box (nothing clipped at the top)');
    await p.context().close();
  }

  // ---------- v5: אין רצועה מתחת לבסיס הסלע בזמן עלייה וירידה (פריימים בודדים של אנימציית ה-CSS) ----------
  {
    const p = await open(b, { vw: 390, vh: 844 }); await goto(p, BASE);
    const diff = (a, c) => p.evaluate(async ([a, c]) => { const px = async b64 => { const bm = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()); const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; const x = cv.getContext('2d'); x.drawImage(bm, 0, 0); return x.getImageData(0, 0, bm.width, bm.height).data; };
      const A = await px(a), B = await px(c); let n = 0; for (let k = 0; k < A.length; k += 4) if (Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2]) > 40) n++; return [n, A.length / 4]; }, [a, c]);
    for (const type of ['soldier', 'commander', 'shield', 'oil', 'hasmonean', 'elephant']) {
      await begin(p, 3);
      const i = await force(p, 3, type), hole = p.locator('.hole').nth(i), bx = await hole.boundingBox();
      const strip = { x: bx.x, y: bx.y + bx.height - 4, width: bx.width, height: 4 };       // 4px מתחת לקו האדמה (בסיס הסלע)
      const setT = t => p.evaluate(([i, t]) => document.querySelectorAll('.hole')[i].querySelector('.char').getAnimations().forEach(a => { a.pause(); a.currentTime = t; }), [i, t]);
      await setT(0); const base = (await p.screenshot({ clip: strip })).toString('base64');
      let worst = 0, total = 1;
      for (const t of [40, 80, 120, 160, 200]) { await setT(t); const [n, tt] = await diff(base, (await p.screenshot({ clip: strip })).toString('base64')); worst = Math.max(worst, n); total = tt; }
      await p.evaluate(i => document.querySelectorAll('.hole')[i].querySelector('.char').getAnimations().forEach(a => a.finish()), i);
      for (let k = 0; k < 400 && await phase(p, i) === 'up'; k++) await p.clock.runFor(10);
      for (let t = 0; t <= 230; t += 10) { await setT(t); const [n, tt] = await diff(base, (await p.screenshot({ clip: strip })).toString('base64')); worst = Math.max(worst, n); total = tt; }
      ok(worst <= total * 0.01, `${type}: nothing of the character shows below the rock base during rise and sink (max ${worst} of ${total} strip pixels differ; v4 had up to 30%)`);
      await p.click('#btn-menu');
    }
    await p.context().close();
  }

  // ---------- v5: צל מגע מאחורי הסלע ובתוך הקופסה ----------
  {
    const p = await open(b); await goto(p, BASE); await begin(p, 3);
    const m = await p.evaluate(() => { const h = document.querySelector('.hole'), cs = getComputedStyle(h, '::before'), hr = h.getBoundingClientRect();
      return { z: cs.zIndex, pe: cs.pointerEvents, pos: cs.position, hgt: parseFloat(cs.height) / hr.height, bottom: cs.bottom, left: cs.left, right: cs.right, cz: getComputedStyle(h.querySelector('.char')).zIndex, rz: getComputedStyle(h.querySelector('.rock')).zIndex, bg: cs.backgroundImage.startsWith('radial-gradient') }; });
    ok(m.pos === 'absolute' && m.pe === 'none' && +m.z === 0 && +m.z < +m.cz && +m.cz < +m.rz, 'contact shadow: behind the character and the rock (z 0 < 1 < 2), no pointer events');
    ok(m.bg && m.hgt <= 0.09 && m.bottom === '0px' && m.left === '0px' && m.right === '0px', `contact shadow: a soft radial ellipse inside the rock box (height ${(m.hgt * 100).toFixed(1)}% of the box, bottom edge flush)`);
    await p.context().close();
  }

  // ---------- v5: מעבר כיוון מסך ורקע לפי יחס הלוח ----------
  {
    const p = await open(b, { vw: 390, vh: 844 }); await goto(p, BASE); await begin(p, 3);
    const bg = () => p.evaluate(() => { const bd = document.getElementById('board'), r = bd.getBoundingClientRect(), img = getComputedStyle(bd, '::before').backgroundImage; return { img: /portrait/.test(img) ? 'portrait' : /landscape/.test(img) ? 'landscape' : img, ratio: r.width / r.height, pos: getComputedStyle(bd, '::before').backgroundPosition, size: getComputedStyle(bd, '::before').backgroundSize }; });
    let g = await bg(); ok(g.img === 'portrait' && g.ratio < 0.9, `portrait board (${g.ratio.toFixed(2)}) uses background-portrait.webp`);
    ok(/^50% 0%|center top/.test(g.pos) && g.size === 'cover', 'background is positioned center top and covers (not stretched)');
    await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(150);
    g = await bg(); ok(g.img === 'landscape' && g.ratio >= 0.9, `after rotating to landscape (${g.ratio.toFixed(2)}) the board switches to background-landscape.webp`);
    const inside = await p.evaluate(() => { const bd = document.getElementById('board').getBoundingClientRect(); return [...document.querySelectorAll('.hole')].every(h => { const r = h.getBoundingClientRect(); return r.left >= bd.left - 0.5 && r.right <= bd.right + 0.5 && r.top >= bd.top - 0.5 && r.bottom <= bd.bottom + 0.5; }) && document.documentElement.scrollWidth <= innerWidth; });
    ok(inside, 'after rotation: all rocks inside the board, no horizontal scroll');
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(150);
    g = await bg(); ok(g.img === 'portrait', 'rotating back restores the portrait background');
    ok(p.errs.length === 0, 'orientation change: 0 console errors / 404s' + (p.errs.length ? ' ' + p.errs : ''));
    await p.context().close();
  }

  // ---------- v5: השהיה אוטומטית כשהדף מוסתר ----------
  {
    const p = await open(b); await goto(p, BASE); await begin(p, 2);
    await p.clock.runFor(1500); const t0 = (await read(p)).time;
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    let r = await read(p); ok(r.pause, 'visibilitychange (page hidden) pauses the game');
    await p.clock.runFor(5000); r = await read(p); ok(r.time === t0, 'timer does not advance while the page is hidden');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
    await p.click('#p-resume'); await p.clock.runFor(2000); ok((await read(p)).time < t0 && !(await read(p)).pause, 'game resumes from the pause screen after the page is visible again');
    await p.context().close();
  }

  // ---------- תצוגות: 320/360/390/820/1440 ואופקי ----------
  const VIEWS = [[320, 640, true, '320'], [360, 740, true, '360'], [390, 844, true, '390'], [820, 1180, true, '820'], [1440, 900, false, '1440'], [844, 390, true, 'landscape 844x390'], [667, 375, true, 'landscape 667x375']];
  for (const [vw, vh, mobile, label] of VIEWS) {
    for (const level of [1, 2, 3]) {
      const p = await open(b, { vw, vh, mobile, clock: true }); await goto(p, BASE);
      const menu = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
      if (level === 1) ok(menu.sw <= menu.iw, `${label}: intro screen has no horizontal scroll`);
      await begin(p, level);
      const g = await p.evaluate(() => {
        const bd = document.getElementById('board').getBoundingClientRect(), hud = document.querySelector('.hud'), hr = hud.getBoundingClientRect();
        const holes = [...document.querySelectorAll('.hole')].map(h => h.getBoundingClientRect());
        const inside = holes.every(r => r.left >= bd.left - 0.5 && r.right <= bd.right + 0.5 && r.top >= bd.top - 0.5 && r.bottom <= bd.bottom + 0.5);
        let overlap = false; for (let a = 0; a < holes.length; a++) for (let c = a + 1; c < holes.length; c++) { const A = holes[a], B = holes[c]; if (A.left < B.right - 0.5 && B.left < A.right - 0.5 && A.top < B.bottom - 0.5 && B.top < A.bottom - 0.5) overlap = true; }
        const kids = [...hud.querySelectorAll('.pill,.hearts,.ibtn')].map(e => e.getBoundingClientRect());
        const hudIn = kids.every(r => r.left >= -0.5 && r.right <= innerWidth + 0.5);
        const btns = [...hud.querySelectorAll('.ibtn')].map(e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height));
        // כל סלע נגיש: נקודת המרכז שלו מחזירה את אותו כפתור סלע
        const reach = [...document.querySelectorAll('.hole')].every(h => { const r = h.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === h; });
        const minHole = Math.min(...holes.map(r => r.width));
        return { sw: document.documentElement.scrollWidth, iw: innerWidth, inside, overlap, hudIn, hudH: hr.height, hudOver: hud.scrollWidth > hud.clientWidth + 1, minBtn: Math.min(...btns), reach, minHole, pauseTop: document.getElementById('btn-pause').getBoundingClientRect().top, vh: innerHeight };
      });
      const bgm = await p.evaluate(() => { const bd = document.getElementById('board'), r = bd.getBoundingClientRect(), img = getComputedStyle(bd, '::before').backgroundImage; return [r.width / r.height, /background-portrait/.test(img) ? 'portrait' : /background-landscape/.test(img) ? 'landscape' : img]; });
      ok(bgm[1] === (bgm[0] < 0.9 ? 'portrait' : 'landscape'), `${label} L${level}: board ratio ${bgm[0].toFixed(2)} -> ${bgm[1]} background (v5)`);
      const ground = await p.evaluate(() => { const bd = document.getElementById('board').getBoundingClientRect(), portrait = /background-portrait/.test(getComputedStyle(document.getElementById('board'), '::before').backgroundImage);
        const [iw, ih, horizon] = portrait ? [640, 1280, 210] : [1440, 900, 206];                      // שורת האופק (תחילת האדמה) בתמונה, נמדדה על הנכס
        const sc = Math.max(bd.width / iw, bd.height / ih), wide = bd.width / bd.height >= 1.9, horizonY = horizon * sc - (wide ? (ih * sc - bd.height) * 0.35 : 0);   // cover; center top (או center 35% בלוח רחב מאוד)
        return Math.min(...[...document.querySelectorAll('.hole')].map(h => { const r = h.getBoundingClientRect(); return (r.bottom - r.height * 0.032) - bd.top - horizonY; })); });
      ok(ground >= 0, `${label} L${level}: every rock base is on the ground, below the horizon (margin ${Math.round(ground)}px)`);
      ok(g.sw <= g.iw, `${label} L${level}: no horizontal scroll in game`);
      ok(g.inside && !g.overlap && g.reach, `${label} L${level}: all ${HOLES[level]} rocks inside the board, not overlapping, reachable (smallest ${Math.round(g.minHole)}px wide)`);
      ok(g.hudIn && !g.hudOver, `${label} L${level}: HUD does not overflow (HUD height ${Math.round(g.hudH)}px)`);
      ok(g.minBtn >= 40, `${label} L${level}: HUD buttons >= 40px (${Math.round(g.minBtn)}px)`);
      if (level === 3) { // כל הכפתורים של המשחק נגישים גם במסכי השהיה וסיום
        await p.click('#btn-pause');
        const pr = await p.evaluate(() => [...document.querySelectorAll('#ov-pause .btn')].map(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
        ok(pr.length === 3 && pr.every(Boolean), `${label}: all three pause-screen buttons are inside the viewport`);
        await p.click('#p-resume');
        for (let k = 0; k < 3; k++) { const i = await force(p, 3, 'hasmonean'); if (i >= 0) { await tapHole(p, i); await p.clock.runFor(650); } }
        const er = await p.evaluate(() => ({ end: document.getElementById('ov-end').classList.contains('show'), btns: [...document.querySelectorAll('#ov-end .btn')].map(e => { const r = e.getBoundingClientRect(); return [r.top >= 0 && r.bottom <= innerHeight + 1, r.width > 0]; }), ovScroll: document.getElementById('ov-end').scrollHeight > document.getElementById('ov-end').clientHeight + 1 }));
        ok(er.end && er.btns.length === 3, `${label}: end screen appears with its three buttons`);
        ok(er.btns.every(x => x[1]) && (er.btns.every(x => x[0]) || er.ovScroll), `${label}: end-screen buttons reachable (inside viewport or the overlay scrolls)`);
      }
      ok(p.errs.length === 0, `${label} L${level}: 0 console errors / 404s` + (p.errs.length ? ' ' + p.errs : ''));
      await p.context().close();
    }
  }

  await b.close(); if (srv) srv.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
