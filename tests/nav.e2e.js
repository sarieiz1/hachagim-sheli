// בדיקת דפדפן לתפריט הניווט הצדדי: node tests/nav.e2e.js   (BASE=כתובת לבדיקת האתר החי, למשל https://sarieiz1.github.io/hachagim-sheli/)
const { chromium } = require('playwright');
const start = require('./static-server.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const PAGES = ['', 'booklets/chanukah-5787/', 'stories/', 'stories/story-order/', 'stories/guardians-of-light/', 'stories/word-search/', 'stories/tic-tac-toe/', 'stories/catch-holiday/', 'craft/', 'craft/coloring/', 'craft/bakery/', 'craft/bakery/game/', 'treasures/hanukkah/', 'treasures/hanukkah/hayadata/', 'kitchen/hanukkah/', 'kitchen/hanukkah/creative-kitchen/', 'kitchen/hanukkah/creative-kitchen/sweet-dreidels/', 'kitchen/hanukkah/creative-kitchen/vegetable-menorah/', 'kitchen/hanukkah/creative-kitchen/chocolate-jugs/'];
// הפריט שאמור להיות מסומן בכל עמוד (לפי הכותרת בתפריט)
const CURRENT = { '': 'עמוד הבית', 'booklets/chanukah-5787/': 'חוברת החג', 'stories/': 'משחקים וחידות', 'stories/story-order/': 'סדרו את סיפור החנוכה', 'stories/guardians-of-light/': 'מגיני האור', 'stories/word-search/': 'תפזורת האוצרות', 'stories/tic-tac-toe/': 'סופגנייה נגד סביבון', 'stories/catch-holiday/': 'תופסים את חנוכה', 'craft/': 'פינת היצירה', 'craft/coloring/': 'דפי צביעה', 'craft/bakery/': 'מאפיית הסופגניות', 'craft/bakery/game/': 'מעצבים סופגניות', 'treasures/hanukkah/': 'אוצרות החג', 'treasures/hanukkah/hayadata/': 'הידעת?', 'kitchen/hanukkah/': 'חוויות במטבח', 'kitchen/hanukkah/creative-kitchen/': 'יוצרים במטבח', 'kitchen/hanukkah/creative-kitchen/sweet-dreidels/': 'סביבונים מתוקים', 'kitchen/hanukkah/creative-kitchen/vegetable-menorah/': 'חנוכיית ירקות', 'kitchen/hanukkah/creative-kitchen/chocolate-jugs/': 'כדי שמן משוקולד' };

(async () => {
  let srv, BASE = process.env.BASE;
  if (!BASE) { srv = await start(8767); BASE = 'http://127.0.0.1:8767/hachagim-sheli/'; }
  const b = await chromium.launch();
  for (const [name, vw, vh, mobile] of [['mobile', 360, 700, true], ['tablet', 820, 1000, true], ['desktop', 1280, 800, false]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push('JS ' + e)); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    const T = m => `${name}: ${m}`;

    for (const pg of PAGES) {
      await p.goto(BASE + pg); await p.evaluate(() => document.fonts.ready);
      const L = `${name} ${pg || 'home'}`;
      ok(await p.locator('.hg-burger').count() === 1 && await p.locator('.hg-burger').isVisible(), `${L}: burger visible`);
      const bb = await p.locator('.hg-burger').boundingBox();
      ok(bb.x + bb.width / 2 > vw / 2 && bb.width >= (vw >= 760 ? 54 : 50) && bb.height >= (vw >= 760 ? 54 : 50), `${L}: burger at top right, touch-size (${Math.round(bb.width)}px)`);
      ok(!(await p.locator('#hg-drawer').isVisible()), `${L}: drawer closed and hidden`);
      ok(await p.evaluate(() => document.querySelector('#hg-drawer').inert === true), `${L}: drawer inert while closed`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${L}: no horizontal scroll when closed`);
      ok(await p.locator('.hg-connect').count() === 1 && await p.locator('.site-foot').count() === 1, `${L}: footer intact`);
      await p.locator('.hg-burger').click(); await p.waitForTimeout(450);
      ok(await p.locator('#hg-drawer').isVisible() && await p.locator('.hg-nav-overlay').isVisible(), `${L}: opens with overlay`);
      ok(await p.locator('.hg-burger').getAttribute('aria-expanded') === 'true', `${L}: aria-expanded true`);
      const cur = await p.$$eval('#hg-drawer [aria-current]', a => a.map(x => x.innerText.trim()));
      ok(cur.length === 1 && cur[0] === CURRENT[pg], `${L}: current item = ${CURRENT[pg]} (got ${cur})`);
      ok(await p.evaluate(() => getComputedStyle(document.documentElement).overflow === 'hidden'), `${L}: page scroll locked`);
      const exp = await p.evaluate(() => { const o = id => document.querySelector(`#hg-drawer [aria-controls]`) && null; return [...document.querySelectorAll('#hg-drawer [aria-expanded]')].map(x => x.getAttribute('aria-expanded') === 'true'); });
      // המדור "משחקים וחידות" וגם "פינת היצירה" הם קבוצות מתרחבות: נפתחות רק כשהעמוד נמצא בתוכן (בעמוד המדור עצמו או באחד מתתי-הפריטים)
      const grp = await p.$$eval('#hg-drawer button.hg-toggle[aria-expanded]', a => a.map(x => [x.innerText.trim() || x.getAttribute('aria-label'), x.getAttribute('aria-expanded') === 'true']));
      const isOpen = name => (grp.find(g => g[0].startsWith(name)) || [0, null])[1];
      if (pg.startsWith('craft/')) ok(isOpen('חנוכה') && isOpen('פינת היצירה') && isOpen('משחקים') === false, `${L}: craft groups auto-open, games group stays closed`);
      if (pg.startsWith('stories/')) ok(isOpen('חנוכה') && isOpen('משחקים') && isOpen('פינת היצירה') === false, `${L}: games groups auto-open, craft group stays closed`);
      if (pg === '') ok(await p.locator('#hg-drawer a', { hasText: 'חוברת החג' }).isVisible(), `${L}: Hanukkah group open on home`);
      ok(await p.evaluate(() => document.activeElement.classList.contains('hg-d-close')), `${L}: focus moves to close button`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(450);
      ok(!(await p.locator('#hg-drawer').isVisible()), `${L}: Escape closes`);
      ok(await p.evaluate(() => document.activeElement.classList.contains('hg-burger')), `${L}: focus returns to burger`);
      ok(await p.evaluate(() => getComputedStyle(document.documentElement).overflow !== 'hidden'), `${L}: scroll unlocked after close`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${L}: no horizontal scroll after close`);
    }

    // שלושת הקישורים התחתונים, וקישורי התפריט מול ה-Footer
    await p.goto(BASE); await p.locator('.hg-burger').click(); await p.waitForTimeout(400);
    const foot = await p.$$eval('#hg-drawer .hg-d-foot a', a => a.map(x => ({ h: x.href, t: x.target, r: x.rel, s: x.innerText.replace(/\s*\(נפתח.*\)/, '').trim() })));
    const ftr = await p.$$eval('.hg-connect a', a => a.map(x => x.href));
    ok(foot.length === 3 && foot[0].s === 'הצטרפות לקבוצת העלונים' && foot[1].s === 'משוב והצעות בוואטסאפ' && foot[2].s === 'משוב והצעות במייל', T('bottom actions labels'));
    ok(foot[0].h === ftr[0] && foot[1].h === ftr[1] && foot[2].h === ftr[2], T('bottom actions use the same links as the footer'));
    ok(foot[0].t === '_blank' && foot[1].t === '_blank' && /noopener/.test(foot[0].r + foot[1].r), T('WhatsApp links open in new tab'));
    ok(foot[0].h.startsWith('https://chat.whatsapp.com/Hq4MWF9PfyI1gErUv2OjFJ') && foot[1].h.startsWith('https://wa.me/972547119447?text=') && foot[2].h.startsWith('mailto:sarieiz18@gmail.com?subject='), T('link targets'));
    const menuLinks = await p.$$eval('#hg-drawer nav a', a => a.map(x => x.href));
    ok(menuLinks.length === 19, T(`menu has 19 links: home, booklet, games + 5 games, craft + coloring + bakery + bakery game, treasures + hayadata, kitchen + creative kitchen + sweet dreidels + vegetable menorah + chocolate jugs (${menuLinks.length})`));
    for (const u of menuLinks) { const r = await p.request.get(u); ok(r.status() === 200, T(`menu link ok ${r.status()} ${u.replace(BASE, '/')}`)); }
    ok(!/[0-9]{4}|תשפ/.test(await p.locator('#hg-drawer nav').innerText()), T('no year in menu labels'));

    // הרחבה/צמצום, סגירה בלחיצה על הרקע, ניווט בבחירת פריט
    const tog = p.locator('#hg-drawer .hg-toggle').first();
    await tog.click(); await p.waitForTimeout(400);
    ok(await tog.getAttribute('aria-expanded') === 'false' && !(await p.locator('#hg-drawer a', { hasText: 'חוברת החג' }).isVisible()), T('group collapses'));
    await tog.click(); await p.waitForTimeout(400);
    ok(await p.locator('#hg-drawer a', { hasText: 'חוברת החג' }).isVisible(), T('group expands'));
    await p.mouse.click(8, vh / 2); await p.waitForTimeout(450);
    ok(!(await p.locator('#hg-drawer').isVisible()), T('click outside closes'));
    await p.locator('.hg-burger').click(); await p.waitForTimeout(400);
    // מלכודת פוקוס: Tab מעגלי בתוך התפריט
    let inside = true; for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); inside = inside && await p.evaluate(() => document.querySelector('#hg-drawer').contains(document.activeElement)); }
    ok(inside, T('Tab stays inside the open drawer'));
    inside = true; for (let i = 0; i < 4; i++) { await p.keyboard.press('Shift+Tab'); inside = inside && await p.evaluate(() => document.querySelector('#hg-drawer').contains(document.activeElement)); }
    ok(inside, T('Shift+Tab stays inside the open drawer'));
    await p.locator('#hg-drawer a', { hasText: 'משחקים וחידות' }).click(); await p.waitForLoadState('load');
    ok(p.url() === BASE + 'stories/', T('item click navigates (' + p.url() + ')'));
    ok(!(await p.locator('#hg-drawer').isVisible()) && await p.evaluate(() => getComputedStyle(document.documentElement).overflow !== 'hidden'), T('drawer closed after navigation'));
    // קישור לעמוד הנוכחי: רק סוגר
    await p.locator('.hg-burger').click(); await p.waitForTimeout(400);
    await p.locator('#hg-drawer .hg-row[aria-current]').click(); await p.waitForTimeout(450);
    ok(p.url() === BASE + 'stories/' && !(await p.locator('#hg-drawer').isVisible()), T('current-page link just closes'));

    // גלילה פנימית בתפריט במסך נמוך
    if (mobile && vw < 500) {
      await p.setViewportSize({ width: 360, height: 340 }); await p.locator('.hg-burger').click(); await p.waitForTimeout(400);
      const sc = await p.evaluate(() => { const d = document.querySelector('.hg-d-body'); return d.scrollHeight > d.clientHeight; });
      ok(sc, T('drawer body scrolls on a short screen'));
      await p.evaluate(() => document.querySelector('.hg-d-body').scrollTo(0, 9999));
      ok(await p.locator('#hg-drawer a', { hasText: 'משוב והצעות במייל' }).isVisible(), T('bottom action reachable by scrolling'));
      await p.keyboard.press('Escape'); await p.setViewportSize({ width: vw, height: vh });
    }

    // משחקים: כפתור התפריט מוסתר במצב משחק; Escape של המשחק עדיין עובד
    await p.goto(BASE + 'stories/guardians-of-light/'); await p.click('#start'); await p.waitForTimeout(300);
    ok(!(await p.locator('.hg-burger').isVisible()) && !(await p.locator('#hg-drawer').isVisible()), T('guardians: burger hidden while playing'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    ok(await p.locator('#ov-pause.show').count() === 1, T('guardians: Escape still pauses the game'));
    await p.goto(BASE + 'stories/word-search/'); await p.click('#start'); await p.waitForTimeout(300);
    ok(!(await p.locator('.hg-burger').isVisible()), T('word-search: burger hidden while playing'));
    await p.click('#btn-menu'); await p.waitForTimeout(300);
    ok(await p.locator('.hg-burger').isVisible(), T('word-search: burger back after leaving game'));

    // צביעה: אין תפריט במסך הצביעה; כפתור החזרה תקין; הדפסה
    await p.goto(BASE + 'craft/coloring/'); await p.waitForTimeout(400);
    const card = p.locator('a[href*="color/"]').first(); const href = await card.getAttribute('href');
    await p.goto(new URL(href, p.url()).href); await p.waitForTimeout(800);
    ok(await p.locator('.hg-burger, #hg-drawer').count() === 0, T('coloring app: no burger or drawer'));
    ok(await p.locator('#btn-back').getAttribute('href') === '../', T('coloring app: back button intact'));
    await p.goto(BASE); await p.emulateMedia({ media: 'print' });
    ok(!(await p.locator('.hg-burger').isVisible()), T('print: burger hidden'));
    await p.locator('.hg-burger').evaluate(() => 0);
    await p.emulateMedia({ media: 'screen' });
    await p.locator('.hg-burger').click(); await p.waitForTimeout(400); await p.emulateMedia({ media: 'print' });
    ok(!(await p.locator('#hg-drawer').isVisible()) && !(await p.locator('.hg-nav-overlay').isVisible()), T('print: open drawer and overlay hidden'));
    console.log(name, 'errors:', errs); ok(errs.length === 0, T('no console/network errors'));
    await ctx.close();
  }
  await b.close(); if (srv) srv.close(); console.log(fails ? 'FAILS ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
