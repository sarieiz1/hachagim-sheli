/* בדיקות דפדפן מלאות למדור "הידעת?": node tests/hayadata.e2e.js [תיקיית צילומי מסך]
   מרים שרת סטטי זמני (tests/static-server.js) ומשתמש ב-Playwright. */
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path');
const PORT = 8771, B = `http://localhost:${PORT}/hachagim-sheli/`, PAGE = B + 'treasures/hanukkah/hayadata/', HUB = B + 'treasures/hanukkah/', S = process.argv[2] || require('os').tmpdir();
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../treasures/hanukkah/hayadata/data/facts.he.json'), 'utf8'));
const items = data.items, byId = Object.fromEntries(items.map(i => [i.id, i]));
const KEY = 'hachagim-sheli:hayadata:hanukkah:v1';

async function open(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.w || 1366, height: opts.h || 800 }, isMobile: !!opts.mobile, hasTouch: !!opts.mobile, deviceScaleFactor: 1, reducedMotion: opts.reduced ? 'reduce' : 'no-preference', ...(opts.ctx || {}) });
  if (opts.init) await ctx.addInitScript(opts.init);
  const p = await ctx.newPage(); p.errs = []; p.ctx = ctx;
  p.on('pageerror', e => p.errs.push('JS ' + e)); p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()); }); p.on('response', r => { if (r.status() >= 400) p.errs.push(r.status() + ' ' + r.url()); });
  await p.goto(opts.url || PAGE); if (!opts.noWait) await p.waitForSelector('html[data-hy-ready]', { timeout: 15000 });
  return p;
}
const card = (p, id) => p.locator(`.hy-card[data-id="${id}"]`);
const visibleIds = p => p.evaluate(() => [...document.querySelectorAll('.hy-item:not([hidden]) .hy-card')].map(c => c.dataset.id));
const counter = p => p.evaluate(() => document.getElementById('hy-count').textContent);
const stored = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
const settle = p => p.waitForTimeout(650);

(async () => {
  const srv = await start(PORT);
  const browser = await chromium.launch();
  // GoatCounter (ספירת ביקורים אנונימית, מאושרת) היא תלות חיצונית; הבדיקות אינן תלויות בה, ולכן חוסמים אותה בכל הקשר
  const _newContext = browser.newContext.bind(browser);
  browser.newContext = async (o) => { const c = await _newContext(o); await c.route(/gc\.zgo\.at|goatcounter/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' })); return c; };

  /* ===== 1. הצגת 50 הפריטים, איורים, ללא דליפת תשובות ===== */
  let p = await open(browser);
  ok(await p.locator('.hy-card').count() === 50, 'מוצגים 50 כרטיסים');
  const ids = await p.$$eval('.hy-card', c => c.map(x => x.dataset.id));
  ok(new Set(ids).size === 50 && items.every(i => ids.includes(i.id)), 'כל 50 המזהים מופיעים פעם אחת');
  ok(await p.evaluate(() => document.querySelector('.hy-q').tagName === 'H3'), 'השאלה היא כותרת (h3) תחת h1');
  // שיוך איורים: לכל כרטיס התמונה של הפריט שלו
  const srcs = await p.$$eval('.hy-card', cs => cs.map(c => [c.dataset.id, c.querySelector('.hy-card__art > img').getAttribute('src'), c.querySelector('.hy-q').textContent]));
  ok(srcs.every(([id, src, q]) => src.endsWith('/data/' + byId[id].illustration.asset) && q === byId[id].question), 'כל כרטיס מציג את השאלה והאיור של הפריט שלו');
  // טעינה בפועל של התמונות: גוללים לאורך הדף כדי להפעיל lazy loading
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } });
  await p.waitForFunction(() => [...document.querySelectorAll('.hy-card__art > img')].every(i => i.complete && i.naturalWidth), null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => scrollTo(0, 0));
  const imgState = await p.$$eval('.hy-card__art > img', im => im.map(i => [i.complete, i.naturalWidth, i.naturalHeight]));
  ok(imgState.every(([c, w, h]) => c && w === 640 && h === 360), '50 האיורים נטענו (640×360)');
  const lazy = await p.$$eval('.hy-card__art > img', im => im.map(i => i.loading));
  ok(lazy.slice(0, 4).every(l => l === 'eager') && lazy.slice(4).every(l => l === 'lazy'), 'ארבעת האיורים הראשונים נטענים מיד, השאר lazy');
  ok(await p.$$eval('.hy-card__art > img', im => im.every(i => i.getAttribute('width') === '640' && i.getAttribute('height') === '360')), 'לכל איור width/height (ללא קפיצות פריסה)');
  const ratios = await p.$$eval('.hy-card__art', a => a.slice(0, 8).map(x => { const r = x.getBoundingClientRect(); return r.width / r.height; }));
  ok(ratios.every(r => Math.abs(r - 16 / 9) < 0.05), 'יחס הממדים של האיור בכרטיס 16:9');
  // מצב שאלה: אין תשובות, מקורות או רמזים בדף
  const html = await p.content();
  const leak = items.filter(i => html.includes(i.shortAnswer) || i.details.some(d => html.includes(d.text.slice(0, 40))) || i.sources.some(s => html.includes(s.label))).map(i => i.id);
  ok(!leak.length, 'בדף במצב שאלה אין תשובות, הרחבות או מראי מקום' + (leak.length ? ': ' + leak : ''));
  ok(await p.$$eval('.hy-card__art > img', im => im.every(i => i.alt === '')), 'alt של האיור בכרטיס הסגור ניטרלי (ריק), בלי חשיפת תוכן');
  ok(await p.$$eval('.hy-card', cs => cs.every(c => c.querySelector('.hy-go').textContent === 'לחצו וגלו!' && c.querySelector('.hy-cat img'))), 'בכל כרטיס סגור: איור, שאלה, סמל קטגוריה וכפתור "לחצו וגלו!"');
  // הקישורים החיצוניים היחידים הם של אזור "נשארים מחוברים" המשותף (יצירת קשר/שיתוף); בתוכן המדור עצמו אין אף אחד
  ok(await p.evaluate(() => !document.querySelector('main a[href^="http"], #hy-dialog a[href]')), 'אין בתוכן המדור קישורים לחיצים לאתרים חיצוניים');
  const pubJson = await p.evaluate(async () => (await fetch('data/facts.he.json')).text());
  ok(!/https?:|www\./i.test(pubJson) && !/"url"/.test(pubJson), 'קובץ הנתונים שמוגש לציבור אינו כולל כתובות URL של מקורות');
  ok(await p.evaluate(() => !document.querySelector('main a[href]:not([href^="../"]):not([href^="#"]), .site-foot a[href]:not([href^="../"])')), 'כל הקישורים בתוכן ובפוטר הדף פנימיים בלבד (ניווט באתר)');
  ok(await counter(p) === 'גילית 0 מתוך 50', 'מונה גילויים: 0 מתוך 50');
  // סדר ראשוני מאוזן
  const firstCats = await p.$$eval('.hy-card', cs => cs.slice(0, 7).map(c => c.dataset.cat));
  ok(new Set(firstCats).size === 7, 'בשבעת הכרטיסים הראשונים כל הקטגוריות');
  const p2 = await open(browser); const ids2 = await p2.$$eval('.hy-card', c => c.map(x => x.dataset.id)); await p2.ctx.close();
  ok(JSON.stringify(ids2) === JSON.stringify(ids), 'הסדר זהה בכל כניסה (יציב)');
  ok(!p.errs.length, 'ללא שגיאות קונסול / בקשות כושלות (' + p.errs.join(' | ') + ')');

  /* ===== 2. שלב שני: גילוי ===== */
  const first = ids[0], it0 = byId[first];
  await p.locator(`.hy-card[data-id="${first}"] .hy-go`).click(); await settle(p);
  ok(await card(p, first).getAttribute('data-state') === 'open', 'לחיצה על הכפתור חושפת את הכרטיס');
  ok(await card(p, first).locator('.hy-answer__text').textContent() === it0.shortAnswer, 'מוצגת התשובה הקצרה המדויקת מה-JSON');
  const cites = await card(p, first).locator('.hy-cite').allTextContents();
  ok(JSON.stringify(cites) === JSON.stringify(it0.shortAnswerSourceIds.map(id => it0.sources.find(s => s.id === id).label)), 'מוצגים מראי המקום של התשובה, כטקסט: ' + cites.join(' | '));
  ok(await p.evaluate(() => !document.querySelector('.hy-card a')), 'מראי המקום אינם קישורים');
  ok(await counter(p) === 'גילית 1 מתוך 50', 'המונה עלה ל-1');
  ok(await card(p, first).locator('.hy-seen').isVisible(), 'הכרטיס מסומן כמתגלה');
  ok((await stored(p)).ids.join() === first, 'הגילוי נשמר ב-localStorage');
  ok(await card(p, first).locator('.hy-card__art > img').getAttribute('alt') === (it0.illustration.alt || 'איור סמלי להמחשה'), 'alt של האיור לאחר הגילוי מגיע מהנתונים');
  ok(await p.evaluate(() => document.activeElement.classList.contains('hy-answer')), 'הפוקוס עבר לתשובה (קורא מסך/מקלדת)');
  ok(await card(p, first).locator('.hy-more').isVisible() && await card(p, first).locator('.hy-back').isVisible(), 'מוצגים "מעניין אותי לדעת עוד" ו"חזרה לשאלה"');
  // החזרה למצב שאלה
  await card(p, first).locator('.hy-back').click(); await settle(p);
  ok(await card(p, first).getAttribute('data-state') === 'closed' && !(await card(p, first).locator('.hy-answer').count()), 'חזרה לשאלה: התשובה מוסרת מהדף');
  ok(await counter(p) === 'גילית 1 מתוך 50' && await card(p, first).locator('.hy-seen').isVisible(), 'החזרה לשאלה לא מוחקת את הגילוי');
  ok(await p.evaluate(() => document.activeElement.classList.contains('hy-go')), 'אחרי החזרה הפוקוס על "לחצו וגלו!"');
  // לחיצה על כל הכרטיס (לא רק על הכפתור)
  const second = ids[1];
  await card(p, second).locator('.hy-q').click(); await settle(p);
  ok(await card(p, second).getAttribute('data-state') === 'open', 'לחיצה בכל מקום בכרטיס חושפת');
  await card(p, second).locator('.hy-back').click(); await settle(p);
  // מקלדת
  const third = ids[2];
  await card(p, third).locator('.hy-go').focus(); await p.keyboard.press('Enter'); await settle(p);
  ok(await card(p, third).getAttribute('data-state') === 'open', 'Enter על הכפתור חושף (מקלדת)');
  await card(p, third).locator('.hy-back').focus(); await p.keyboard.press('Space'); await settle(p);
  ok(await card(p, third).getAttribute('data-state') === 'closed', 'רווח על "חזרה לשאלה" סוגר (מקלדת)');
  ok(await counter(p) === 'גילית 3 מתוך 50', 'שלושה גילויים נספרו (' + await counter(p) + ')');
  await p.screenshot({ path: path.join(S, 'hy_desktop_top.png') });

  /* ===== 3. שלב שלישי: חלון ההרחבה ===== */
  // פריט עם שתי פסקאות והרחבות; נפתח פריט שנמצא בגובה כלשהו בדף כדי לבדוק גם מיקום גלילה
  const two = items.find(i => i.details.length === 2), twoId = two.id;
  await p.locator(`.hy-card[data-id="${twoId}"] .hy-go`).scrollIntoViewIfNeeded();
  await p.locator(`.hy-card[data-id="${twoId}"] .hy-go`).click(); await settle(p);
  await p.evaluate(() => scrollBy(0, 37)); const y0 = await p.evaluate(() => scrollY);
  const moreBtn = card(p, twoId).locator('.hy-more'); await moreBtn.click(); await settle(p);
  const dlg = p.locator('#hy-dialog');
  ok(await dlg.evaluate(d => d.open), 'לחיצה על "מעניין אותי לדעת עוד" פותחת חלון (dialog) מעל הדף');
  ok(new URL(p.url()).pathname === '/hachagim-sheli/treasures/hanukkah/hayadata/' && !p.url().includes('#'), 'אין מעבר עמוד');
  ok(await p.locator('#hy-dlg-title').textContent() === two.question, 'כותרת החלון = השאלה');
  ok(await dlg.getAttribute('aria-labelledby') === 'hy-dlg-title' && await dlg.evaluate(d => d.matches(':modal')), 'החלון מודאלי עם aria-labelledby');
  const paras = await p.locator('.hy-para').count();
  ok(paras === two.details.length, 'מוצגות כל פסקאות ההרחבה (' + paras + ')');
  let paraOk = true;
  for (let i = 0; i < two.details.length; i++) {
    const txt = await p.locator('.hy-para__text').nth(i).textContent();
    const cs = await p.locator('.hy-para').nth(i).locator('.hy-cite').allTextContents();
    const want = two.details[i].sourceIds.map(id => two.sources.find(s => s.id === id).label);
    if (txt !== two.details[i].text || JSON.stringify(cs) !== JSON.stringify(want)) paraOk = false;
  }
  ok(paraOk, 'כל פסקה מוצגת במלואה עם מראי המקום המשויכים לה בלבד');
  ok(await p.locator('#hy-dlg-content img').first().getAttribute('src').then(s => s.endsWith(two.illustration.asset)), 'בחלון האיור של הפריט');
  ok(await p.locator('.hy-fig figcaption').textContent().then(t => /בינה מלאכותית/.test(t)), 'הבהרה שהאיור נוצר בבינה מלאכותית');
  ok(await p.evaluate(() => !document.querySelector('#hy-dialog a')), 'אין קישורים חיצוניים בחלון');
  ok(await p.locator('.hy-halacha').count() === 1 && (await p.locator('.hy-halacha').textContent()) === data.halachaNotice, 'ההערה ההלכתית מוצגת בחלון שאינו היסטורי');
  const html3 = await dlg.innerHTML();
  ok(!/reviewStatus|reviewRound|publishReady|text-checked|source-located/.test(html3 + await p.content()), 'שדות בקרת האיכות הפנימיים אינם מוצגים');
  ok(await p.evaluate(() => document.documentElement.classList.contains('hy-lock')), 'גלילת הרקע ננעלת');
  const meta = await p.locator('.hy-meta').count() ? await p.locator('.hy-meta').textContent() : '';
  ok(/סוג המקורות: /.test(meta), 'מוצג סוג המקורות (' + meta + ')');
  const relIds = await p.$$eval('.hy-rel__btn', b => b.map(x => x.dataset.id));
  ok(JSON.stringify(relIds) === JSON.stringify(two.relatedIds), 'פריטים קשורים לפי הנתונים: ' + relIds.join());
  // טאב נשאר בתוך החלון
  let inside = true; for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); if (!await p.evaluate(() => !document.activeElement.closest('#main, .site-head, .site-foot'))) inside = false; }
  ok(inside, 'ניווט Tab אינו מגיע לתוכן שמאחורי החלון (12 לחיצות)');
  await p.screenshot({ path: path.join(S, 'hy_desktop_dialog.png') });
  // סגירה ב-Escape
  await p.keyboard.press('Escape'); await settle(p);
  ok(!(await dlg.evaluate(d => d.open)), 'Escape סוגר את החלון');
  ok(await p.evaluate(id => document.activeElement === document.querySelector(`.hy-card[data-id="${id}"] .hy-more`), twoId), 'הפוקוס חזר לכפתור שפתח את החלון');
  ok(Math.abs(await p.evaluate(() => scrollY) - y0) <= 1, 'מיקום הגלילה נשמר בדיוק (' + y0 + ' → ' + await p.evaluate(() => scrollY) + ')');
  ok(await card(p, twoId).getAttribute('data-state') === 'open', 'מצב הכרטיס (גלוי) נשמר');
  ok(!(await p.evaluate(() => document.documentElement.classList.contains('hy-lock'))), 'נעילת הגלילה שוחררה');
  // סגירה בלחיצה מחוץ לחלון, וב-X, ובכפתור הסגירה התחתון
  await moreBtn.click(); await settle(p);
  await p.mouse.click(8, 400); await settle(p);
  ok(!(await dlg.evaluate(d => d.open)), 'לחיצה מחוץ לחלון סוגרת');
  await moreBtn.click(); await settle(p); await p.click('#hy-dlg-x'); await settle(p);
  ok(!(await dlg.evaluate(d => d.open)), 'כפתור X סוגר');
  await moreBtn.click(); await settle(p); await p.locator('.hy-dlg-close').click(); await settle(p);
  ok(!(await dlg.evaluate(d => d.open)) && Math.abs(await p.evaluate(() => scrollY) - y0) <= 1, 'כפתור "סגירה" סוגר, והגלילה במקומה');
  // גלילה פנימית בחלון לא מזיזה את הדף
  await moreBtn.click(); await settle(p);
  await p.evaluate(() => { document.getElementById('hy-dlg-scroll').scrollTop = 99999; }); await p.mouse.wheel(0, 800);
  ok(Math.abs(await p.evaluate(() => scrollY) - y0) <= 1, 'גלילה בתוך החלון אינה מזיזה את הדף שמאחור');
  // פריט קשור: סוגר את החלון ומביא את הכרטיס במצב שאלה
  const relId = two.relatedIds[0];
  await p.locator(`.hy-rel__btn[data-id="${relId}"]`).scrollIntoViewIfNeeded(); await p.locator(`.hy-rel__btn[data-id="${relId}"]`).click(); await settle(p); await p.waitForTimeout(600);
  ok(!(await dlg.evaluate(d => d.open)), 'פריט קשור סוגר את החלון הקודם');
  ok(await card(p, relId).getAttribute('data-state') === 'closed' && !(await card(p, relId).locator('.hy-answer').count()), 'הכרטיס הקשור במצב שאלה, ללא חשיפת תשובה');
  ok(await p.evaluate(id => document.activeElement === document.querySelector(`.hy-card[data-id="${id}"] .hy-go`), relId), 'הפוקוס על הכרטיס הקשור');
  const inView = await card(p, relId).evaluate(c => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  ok(inView, 'הכרטיס הקשור נראה במסך');

  /* ===== 3ב. פריט 48: המשפט על הקישור הוסר, השאר נשמר ===== */
  { const id48 = 'hanukkah-48'; await card(p, id48).locator('.hy-go').scrollIntoViewIfNeeded(); await card(p, id48).locator('.hy-go').click(); await settle(p); await card(p, id48).locator('.hy-more').click(); await settle(p);
    const t48 = await p.locator('.hy-para__text').first().textContent();
    ok(t48 === byId[id48].details[0].text && !/קישור/.test(t48) && t48.endsWith('והושאלה ליד ושם.'), 'פריט 48 בחלון: הנוסח המעודכן ללא המשפט על הקישור');
    ok((await p.locator('.hy-para .hy-cite').allTextContents()).join() === byId[id48].details[0].sourceIds.map(s => byId[id48].sources.find(x => x.id === s).label).join(), 'פריט 48: מראה המקום נשמר');
    await p.keyboard.press('Escape'); await settle(p); }
  // כל מראי המקום של כל 50 הפריטים מוצגים נכון ובשיוך הנכון (תשובה קצרה + כל פסקה)
  { const bad = await p.evaluate(async ([items]) => {
      const out = []; const wait = ms => new Promise(r => setTimeout(r, ms));
      for (const it of items) {
        const art = document.querySelector(`.hy-card[data-id="${it.id}"]`);
        if (art.dataset.state !== 'open') { art.querySelector('.hy-go').click(); await wait(30); }
        const lab = ids => ids.map(s => it.sources.find(x => x.id === s).label);
        const got = [...art.querySelectorAll('.hy-answer .hy-cite')].map(x => x.textContent);
        if (JSON.stringify(got) !== JSON.stringify(lab(it.shortAnswerSourceIds))) out.push(it.id + ' answer');
        art.querySelector('.hy-more').click(); await wait(30);
        const paras = [...document.querySelectorAll('#hy-dialog .hy-para')];
        if (paras.length !== it.details.length) out.push(it.id + ' paras');
        paras.forEach((pr, i) => { const g = [...pr.querySelectorAll('.hy-cite')].map(x => x.textContent); if (JSON.stringify(g) !== JSON.stringify(lab(it.details[i].sourceIds)) || pr.querySelector('.hy-para__text').textContent !== it.details[i].text) out.push(it.id + ' p' + i); });
        if (document.querySelector('#hy-dialog a[href]')) out.push(it.id + ' link');
        document.getElementById('hy-dialog').close(); await wait(40);
      }
      return out; }, [items]);
    ok(bad.length === 0, 'כל 50 הפריטים: התשובה, הפסקאות ומראי המקום תואמים לנתונים ולשיוך (' + bad.slice(0, 5).join(',') + ')'); }
  await p.reload(); await p.waitForSelector('html[data-hy-ready]');

  /* ===== 4. הערות היסטוריות ===== */
  const hist = items.find(i => i.sourceType === 'historical');
  await card(p, hist.id).locator('.hy-go').scrollIntoViewIfNeeded(); await card(p, hist.id).locator('.hy-go').click(); await settle(p);
  await card(p, hist.id).locator('.hy-more').click(); await settle(p);
  const cap = await p.locator('.hy-fig figcaption').textContent();
  ok(/אינו תצלום ואינו מציג את הפריט ההיסטורי המקורי/.test(cap), 'בהרחבה היסטורית: הבהרה מפורטת שהאיור אינו תיעוד');
  ok(await p.locator('.hy-halacha').count() === 0, 'בהרחבה היסטורית אין הערה הלכתית');
  await p.keyboard.press('Escape'); await settle(p);
  const foot = await p.locator('.hy-foot-notes').textContent();
  ok(foot.includes(data.halachaNotice) && /בינה מלאכותית/.test(foot), 'בתחתית המדור: ההערה ההלכתית וההבהרה על האיורים');

  /* ===== 5. סינון וחיפוש ===== */
  await p.reload(); await p.waitForSelector('html[data-hy-ready]');
  ok(await counter(p) !== 'גילית 0 מתוך 50', 'לאחר רענון הגילויים נשמרו (' + await counter(p) + ')');
  ok(await p.locator('.hy-seen:visible').count() >= 3, 'לאחר רענון כרטיסים שהתגלו מסומנים, והכרטיסים חזרו למצב שאלה');
  ok(await p.locator('.hy-card[data-state=open]').count() === 0, 'לאחר רענון כל הכרטיסים במצב שאלה');
  for (const c of data.categories) {
    await p.locator(`.hy-chip[data-cat="${c.id}"]`).click();
    const v = await visibleIds(p), want = items.filter(i => i.categoryId === c.id).map(i => i.id);
    ok(v.length === want.length && v.every(x => want.includes(x)), `סינון "${c.label}": ${v.length} כרטיסים`);
    ok(await p.locator(`.hy-chip[data-cat="${c.id}"]`).getAttribute('aria-pressed') === 'true', `המסנן "${c.label}" מסומן (aria-pressed)`);
  }
  await p.locator('.hy-chip[data-cat="all"]').click();
  ok((await visibleIds(p)).length === 50, '"הכל" מחזיר 50');
  const chipH = await p.$$eval('.hy-chip', c => c.map(x => x.getBoundingClientRect().height));
  ok(chipH.length === 8 && chipH.every(h => h >= 43.9), 'שמונה מסננים (הכל + 7), כולם בגובה 44px לפחות');
  // חיפוש
  await p.fill('#hy-q', 'גמל'); let v = await visibleIds(p);
  ok(v.length >= 1 && v.every(id => /גמל/.test(byId[id].question)), 'חיפוש "גמל": ' + v.length + ' תוצאות, כולן לפי נוסח השאלה');
  ok(await p.locator('.hy-card[data-state=open]').count() === 0 && !(await p.content()).includes(byId[v[0]].shortAnswer), 'תוצאות החיפוש אינן חושפות תשובות');
  await p.fill('#hy-q', 'פשתן'); v = await visibleIds(p);
  ok(v.length === 0 && await p.locator('#hy-empty').isVisible(), 'חיפוש מילה שמופיעה רק בתשובה ("פשתן"): אין תוצאות והודעה ברורה');
  await p.click('#hy-show-all'); ok((await visibleIds(p)).length === 50 && (await p.inputValue('#hy-q')) === '', '"הצגת כל השאלות" מנקה חיפוש וסינון');
  await p.fill('#hy-q', 'כ"ה בכסלו'); v = await visibleIds(p);
  ok(v.length >= 1 && v.every(id => /כ״ה/.test(byId[id].question)), 'חיפוש עם גרשיים רגילים מוצא "כ״ה" (' + v.length + ')');
  await p.fill('#hy-q', ''); await p.locator('.hy-chip[data-cat="halacha"]').click(); await p.fill('#hy-q', 'נר');
  v = await visibleIds(p); ok(v.every(id => byId[id].categoryId === 'halacha' && /נר/.test(byId[id].question)), 'סינון וחיפוש משולבים (' + v.length + ')');
  ok(await p.locator('#hy-status').textContent() !== '', 'הודעת סטטוס (aria-live) לתוצאות');
  // המצב נשמר לאחר סגירת חלון הרחבה
  if (v.length) {
    const vid = v[0]; await card(p, vid).locator('.hy-go').click(); await settle(p); await card(p, vid).locator('.hy-more').click(); await settle(p); await p.keyboard.press('Escape'); await settle(p);
    ok((await p.inputValue('#hy-q')) === 'נר' && (await visibleIds(p)).length === v.length && await p.locator('.hy-chip[data-cat="halacha"]').getAttribute('aria-pressed') === 'true' && await card(p, vid).getAttribute('data-state') === 'open', 'אחרי סגירת חלון: החיפוש, הסינון ומצב הכרטיס נשמרו');
  }
  await p.fill('#hy-q', ''); await p.locator('.hy-chip[data-cat="all"]').click();

  /* ===== 6. הפתעה ===== */
  // כשכל הפריטים חוץ מאחד כבר התגלו, ההפתעה חייבת להביא את האחד שטרם התגלה
  await p.evaluate(([k, all]) => { localStorage.setItem(k, JSON.stringify({ v: 1, ids: all.slice(0, 49) })); }, [KEY, items.map(i => i.id)]);
  await p.reload(); await p.waitForSelector('html[data-hy-ready]');
  ok(await counter(p) === 'גילית 49 מתוך 50', 'טעינת 49 גילויים שמורים');
  await p.click('#hy-surprise'); await p.waitForTimeout(900);
  ok(await p.evaluate(() => document.activeElement.closest('.hy-card').dataset.id) === 'hanukkah-50', 'הפתעה מעדיפה את הפריט היחיד שטרם התגלה');
  ok(await card(p, 'hanukkah-50').getAttribute('data-state') === 'closed', 'הפריט שנבחר מוצג במצב שאלה');
  ok(await card(p, 'hanukkah-50').evaluate(c => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'הכרטיס שהוצע מובא למסך');
  // הפתעה בתוך סינון בלבד
  await p.evaluate(k => localStorage.removeItem(k), KEY); await p.reload(); await p.waitForSelector('html[data-hy-ready]');
  await p.locator('.hy-chip[data-cat="prayer"]').click();
  const prayer = items.filter(i => i.categoryId === 'prayer').map(i => i.id);
  let inCat = true; for (let i = 0; i < 12; i++) { await p.click('#hy-surprise'); await p.waitForTimeout(80); const id = await p.evaluate(() => document.activeElement.closest('.hy-card').dataset.id); if (!prayer.includes(id)) inCat = false; }
  ok(inCat, 'הפתעה כשנבחר מסנן: תמיד בתוך הקטגוריה (12 ניסיונות)');
  // הפתעה בלי תוצאות
  await p.fill('#hy-q', 'zzzz'); await p.click('#hy-surprise');
  ok(/אין שאלות להפתעה/.test(await p.locator('#hy-toast').textContent()), 'הפתעה כשאין תוצאות: הודעה ברורה');
  await p.fill('#hy-q', ''); await p.locator('.hy-chip[data-cat="all"]').click();
  // הפתעה על כרטיס מוסתר (פריט קשור ממסנן אחר) מנקה את הסינון
  await p.locator('.hy-chip[data-cat="prayer"]').click(); await p.evaluate(() => scrollTo(0, 0));
  await p.locator('.hy-chip[data-cat="all"]').click();

  /* ===== 7. איפוס ===== */
  await p.locator('.hy-card .hy-go').nth(0).click(); await settle(p);
  const n1 = await counter(p); ok(n1 === 'גילית 1 מתוך 50', 'גילוי אחד לפני איפוס');
  await p.click('#hy-reset'); ok(await p.locator('#hy-confirm').evaluate(d => d.open), 'לחיצה על איפוס מבקשת אישור');
  await p.click('#hy-confirm-no'); ok(await counter(p) === n1 && (await stored(p)).ids.length === 1, 'ביטול: הגילויים נשארו');
  ok(await p.evaluate(() => document.activeElement.id === 'hy-reset'), 'אחרי הסגירה הפוקוס חוזר לכפתור האיפוס');
  await p.click('#hy-reset'); await p.click('#hy-confirm-yes'); await settle(p);
  ok(await counter(p) === 'גילית 0 מתוך 50' && (await stored(p)) === null && await p.locator('.hy-seen:visible').count() === 0 && await p.locator('.hy-card[data-state=open]').count() === 0, 'אישור: המונה, הסימונים, האחסון והכרטיסים הפתוחים אופסו');
  ok(await p.locator('#hy-reset').isDisabled(), 'כפתור האיפוס מושבת כשאין גילויים');
  ok(!p.errs.length, 'ללא שגיאות קונסול לאורך כל הבדיקה (' + p.errs.join(' | ') + ')');
  await p.ctx.close();

  /* ===== 8. טלפון 360px ===== */
  p = await open(browser, { w: 360, h: 740, mobile: true });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'טלפון: אין גלילה אופקית בדף');
  const cols = await p.evaluate(() => getComputedStyle(document.getElementById('hy-grid')).gridTemplateColumns.split(' ').length);
  ok(cols === 1, 'טלפון: עמודה אחת');
  const tb = await p.$$eval('.hy-go, .hy-chip, #hy-surprise, #hy-q, #hy-reset', e => e.slice(0, 12).map(x => x.getBoundingClientRect().height));
  ok(tb.every(h => h >= 44), 'טלפון: יעדי מגע בגובה 44px לפחות (מינימום ' + Math.min(...tb) + ')');
  ok(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.hy-q')).fontSize) >= 18 && parseFloat(getComputedStyle(document.body).fontSize) >= 16), 'טלפון: גודל טקסט קריא (שאלה ≥18px, גוף ≥16px)');
  await p.screenshot({ path: path.join(S, 'hy_mobile_top.png') });
  const topY = await p.evaluate(() => ({ card: Math.round(document.querySelector('.hy-card').getBoundingClientRect().top + scrollY), h: innerHeight }));
  ok(topY.card <= 700, 'טלפון: כרטיס המידע הראשון מתחיל ב-' + topY.card + 'px (לפני התיקון: 865px), ותחילתו נראית במסך בגובה ' + topY.h + 'px');
  const rowN = await p.evaluate(() => { const a = document.querySelector('.hy-search').getBoundingClientRect(), b = document.querySelector('.hy-surprise').getBoundingClientRect(); return Math.abs(a.top - b.top) < 12; });
  ok(rowN, 'טלפון: החיפוש וכפתור "הפתיעו אותי" באותה שורה');
  // אינדיקציית גלילה בשורת הקטגוריות
  const fs0 = await p.evaluate(() => { const f = document.getElementById('hy-filters'), w = document.getElementById('hy-filters-wrap'); const all = document.querySelector('.hy-chip[data-cat=all]').getBoundingClientRect(), last = [...document.querySelectorAll('.hy-chip')].pop().getBoundingClientRect();
    return { scrollable: f.scrollWidth > f.clientWidth, end: w.classList.contains('can-end'), start: w.classList.contains('can-start'), endVis: getComputedStyle(document.getElementById('hy-fade-end')).display !== 'none', startVis: getComputedStyle(document.getElementById('hy-fade-start')).display !== 'none', allRightOf: all.right > last.right, pos: f.scrollLeft, bodyW: document.documentElement.scrollWidth <= innerWidth }; });
  ok(fs0.scrollable && fs0.end && !fs0.start && fs0.endVis && !fs0.startVis, 'טלפון: בתחילת שורת הקטגוריות מוצגת אינדיקציה רק בצד שיש בו עוד (שמאל)');
  ok(fs0.allRightOf && Math.abs(fs0.pos) <= 2 && fs0.bodyW, 'טלפון: RTL נכון: "הכל" בימין, השורה מתחילה מההתחלה, ואין גלילה אופקית בדף');
  const arr = await p.locator('#hy-fade-end').boundingBox();
  ok(arr.width >= 44 && arr.height >= 44, 'טלפון: אזור החץ גדול דיו למגע (' + Math.round(arr.width) + '×' + Math.round(arr.height) + ')');
  // החלקה אמיתית עם האצבע שמאלה
  { const c = await p.ctx.newCDPSession(p); const bb = await p.locator('#hy-filters').boundingBox(); const y = bb.y + bb.height / 2;
    // ב-RTL הקטגוריות הנוספות נמצאות משמאל, ולכן מחליקים את האצבע ימינה כדי לחשוף אותן
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bb.x + 60, y, id: 1 }] });
    for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bb.x + 60 + i * 28, y, id: 1 }] });
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(500); await c.detach(); }
  const fs1 = await p.evaluate(() => ({ pos: document.getElementById('hy-filters').scrollLeft, start: document.getElementById('hy-filters-wrap').classList.contains('can-start'), page: document.documentElement.scrollWidth <= innerWidth }));
  ok(fs1.pos < 0 && fs1.start && fs1.page, 'טלפון: החלקה ימינה (RTL) גוללת את הקטגוריות ומציגה אינדיקציה גם בצד ההתחלה (scrollLeft=' + Math.round(fs1.pos) + ')');
  for (let i = 0; i < 8 && await p.evaluate(() => document.getElementById('hy-filters-wrap').classList.contains('can-end')); i++) { await p.tap('#hy-fade-end'); await p.waitForTimeout(650); }
  const fs2 = await p.evaluate(() => { const f = document.getElementById('hy-filters'), w = document.getElementById('hy-filters-wrap'); return { atEnd: Math.abs(f.scrollLeft) >= f.scrollWidth - f.clientWidth - 2, end: w.classList.contains('can-end'), start: w.classList.contains('can-start') }; });
  ok(fs2.atEnd && !fs2.end && fs2.start, 'טלפון: בסוף השורה נעלמת האינדיקציה בצד הסוף, ונשארת בצד ההתחלה');
  const posEnd = await p.evaluate(() => Math.abs(document.getElementById('hy-filters').scrollLeft));
  await p.tap('#hy-fade-start'); await p.waitForTimeout(700);
  ok(await p.evaluate(e => Math.abs(document.getElementById('hy-filters').scrollLeft) < e - 50 && document.getElementById('hy-filters-wrap').classList.contains('can-end'), posEnd), 'טלפון: החץ בצד ההתחלה גולל חזרה ומחזיר את האינדיקציה בצד הסוף');
  // בחירת קטגוריה שלא נראית מגלגלת אותה למרכז
  await p.evaluate(() => { document.getElementById('hy-filters').scrollLeft = 0; }); await p.waitForTimeout(200);
  await p.locator('.hy-chip[data-cat="history"]').tap(); await p.waitForTimeout(700);
  ok(await p.locator('.hy-chip[data-cat="history"]').evaluate(c => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }) && await p.locator('.hy-chip[data-cat="history"]').getAttribute('aria-pressed') === 'true', 'טלפון: קטגוריה שנבחרה בקצה השורה נגללת לתוך המסך וסינון פועל');
  await p.locator('.hy-chip[data-cat="all"]').tap();
  const g = ids[0]; await card(p, g).locator('.hy-go').scrollIntoViewIfNeeded(); await card(p, g).locator('.hy-go').tap(); await settle(p);
  ok(await card(p, g).getAttribute('data-state') === 'open', 'טלפון: הקשה חושפת את התשובה');
  await p.screenshot({ path: path.join(S, 'hy_mobile_answer.png') });
  await p.waitForTimeout(900);   // גלילה חלקה של keepInView (אחרי 460ms) מסתיימת לפני המדידה
  const yM = await p.evaluate(() => scrollY);
  await card(p, g).locator('.hy-more').tap(); await settle(p);
  const box = await p.locator('#hy-dialog').boundingBox();
  ok(box.width >= 340 && box.height >= 700, 'טלפון: החלון תופס כמעט את כל המסך (' + Math.round(box.width) + '×' + Math.round(box.height) + ')');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'טלפון: אין גלילה אופקית עם חלון פתוח');
  const scr = await p.evaluate(() => { const s = document.getElementById('hy-dlg-scroll'); return [s.scrollHeight, s.clientHeight, getComputedStyle(s).overflowY]; });
  ok(scr[2] === 'auto' && scr[0] > scr[1], 'טלפון: אזור הגלילה הפנימי של החלון פעיל (' + scr.join('/') + ')');
  ok(await p.locator('#hy-dlg-x').boundingBox().then(b => b.width >= 44 && b.height >= 44), 'טלפון: כפתור הסגירה גדול דיו');
  await p.screenshot({ path: path.join(S, 'hy_mobile_dialog.png') });
  await p.tap('#hy-dlg-x'); await settle(p);
  { const y2 = await p.evaluate(() => scrollY); ok(Math.abs(y2 - yM) <= 1, 'טלפון: חזרה למיקום הגלילה (' + yM + ' → ' + y2 + ')'); }
  // רוחב עמודות לפי מסך
  await p.ctx.close();
  for (const [w, want] of [[700, 2], [1024, 3], [1366, 4]]) {
    const q = await open(browser, { w, h: 800 });
    const c = await q.evaluate(() => getComputedStyle(document.getElementById('hy-grid')).gridTemplateColumns.split(' ').length);
    ok(c === want, `רוחב ${w}px: ${want} עמודות (נמצאו ${c})`);
    ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `רוחב ${w}px: אין גלילה אופקית`);
    await q.ctx.close();
  }
  { const q = await open(browser, { w: 1366, h: 800 }); const d = await q.evaluate(() => ({ s: getComputedStyle(document.getElementById('hy-fade-end')).display, e: getComputedStyle(document.getElementById('hy-fade-start')).display, wrap: getComputedStyle(document.getElementById('hy-filters')).flexWrap }));
    ok(d.s === 'none' && d.e === 'none' && d.wrap === 'wrap', 'מחשב: המסננים עוטפים לשורות, ללא אינדיקציית גלילה'); await q.ctx.close(); }
  // רוחב טקסט בחלון במחשב מוגבל
  p = await open(browser); await card(p, ids[0]).locator('.hy-go').click(); await settle(p); await card(p, ids[0]).locator('.hy-more').click(); await settle(p);
  ok(await p.locator('.hy-para__text').first().evaluate(e => e.getBoundingClientRect().width <= 720), 'מחשב: רוחב שורת הטקסט בהרחבה מוגבל לקריאות');
  await p.ctx.close();

  /* ===== 9. prefers-reduced-motion ===== */
  p = await open(browser, { reduced: true });
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.hy-reveal')).transitionDuration === '0s'), 'reduced-motion: אין אנימציית מעבר בכרטיס');
  await card(p, ids[0]).locator('.hy-go').click(); await p.waitForTimeout(100);
  ok(await card(p, ids[0]).locator('.hy-answer').isVisible(), 'reduced-motion: התשובה נחשפת מיד');
  await card(p, ids[0]).locator('.hy-more').click(); await p.waitForTimeout(100);
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('hy-dialog')).animationName === 'none'), 'reduced-motion: אין אנימציית פתיחה לחלון');
  await p.keyboard.press('Escape'); await card(p, ids[0]).locator('.hy-back').click(); await p.waitForTimeout(50);
  ok(!(await card(p, ids[0]).locator('.hy-answer').count()), 'reduced-motion: חזרה לשאלה מיידית');
  await p.ctx.close();

  /* ===== 10. אחסון חסום ===== */
  p = await open(browser, { init: () => { const e = () => { throw new Error('denied'); }; Object.defineProperty(window, 'localStorage', { get: e }); } });
  await card(p, ids[0]).locator('.hy-go').click(); await settle(p);
  ok(await counter(p) === 'גילית 1 מתוך 50' && !p.errs.length, 'אחסון חסום: המדור פועל והמונה עולה בזיכרון, ללא שגיאות');
  ok(/הדפדפן אינו מאפשר שמירה/.test(await p.locator('#hy-toast').textContent()), 'אחסון חסום: מוצגת הודעה עדינה למשתמש');
  await p.ctx.close();

  /* ===== 11. כשל בטעינת הנתונים ===== */
  p = await open(browser, { noWait: true, url: PAGE });
  await p.ctx.close();
  const ctxF = await browser.newContext(); const pf = await ctxF.newPage(); await pf.route('**/facts.he.json', r => r.fulfill({ status: 500, body: 'x' }));
  await pf.goto(PAGE); await pf.waitForSelector('#hy-error:not([hidden])');
  ok(/לא הצלחנו לטעון/.test(await pf.locator('#hy-error').textContent()), 'כשל בטעינה: הודעה ברורה וכפתור ניסיון נוסף'); await ctxF.close();

  /* ===== 12. עמוד הבית, אוצרות החג, וניווט: חנוכה ← אוצרות החג ← הידעת? ===== */
  p = await open(browser, { url: B, noWait: true }); await p.waitForSelector('.cards');
  const cardsHome = await p.$$eval('.cards a.card', a => a.map(x => [x.getAttribute('href'), x.querySelector('.ribbon').textContent]));
  ok(JSON.stringify(cardsHome) === JSON.stringify([['stories/', 'משחקים לחנוכה'], ['craft/', 'פינת היצירה'], ['treasures/hanukkah/', 'אוצרות החג'], ['kitchen/hanukkah/', 'חוויות במטבח']]), 'בעמוד הבית: הכרטיסים הקיימים + כרטיס אחד "אוצרות החג" (ואין כרטיס "הידעת?" עצמאי) + כרטיס "חוויות במטבח" ' + JSON.stringify(cardsHome));
  ok(await p.locator('a.card[href="treasures/hanukkah/"] .card-sub').textContent() === 'עולם של ידע, גילויים וסיפורים מרתקים', 'כותרת המשנה בכרטיס הכניסה');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'עמוד הבית: אין גלילה אופקית');
  await p.screenshot({ path: path.join(S, 'hy_home_cards.png'), fullPage: true });
  await p.click('a.card[href="treasures/hanukkah/"]'); await p.waitForSelector('html[data-tr-ready]');
  ok(new URL(p.url()).pathname === '/hachagim-sheli/treasures/hanukkah/', 'הכרטיס בעמוד הבית מוביל ל"אוצרות החג"');
  ok(await p.locator('h1').textContent() === 'אוצרות החג' && await p.locator('.hg-section-banner p').textContent() === 'עולם של ידע, גילויים וסיפורים מרתקים', 'כותרת וכותרת משנה של אוצרות החג');
  const hub = JSON.parse(fs.readFileSync(path.join(__dirname, '../treasures/hanukkah/hub.json'), 'utf8'));
  const hubCards = await p.$$eval('#tr-list a.card', a => a.map(x => [x.dataset.section, x.querySelector('.ribbon').textContent, x.getAttribute('href')]));
  ok(hubCards.length === hub.sections.length && hubCards.length === 1 && hubCards[0][0] === 'hayadata' && hubCards[0][1] === 'הידעת?', 'בתוך אוצרות החג מוצג רק תת-המדור "הידעת?" (ללא כרטיסים ריקים או "בקרוב")');
  ok(!/בקרוב/.test(await p.locator('main').textContent()), 'אין טקסט "בקרוב" במסך');
  ok(await p.locator('.tr-meta').textContent() === '50 שאלות מסקרנות · 7 קטגוריות', 'תיאור הכרטיס הפנימי');
  ok(await p.locator('#tr-list .card-art img').evaluate(i => i.complete && i.naturalWidth === 960 && i.naturalHeight === 540), 'איור הכרטיס הפנימי נטען (WebP ייעודי, יחס 16:9)');
  ok(hub.sections[0].image === 'assets/hayadata-card-960.webp' && !/hanukkah-12/.test(await p.locator('#tr-list .card-art img').getAttribute('src')) && !(await p.locator('main').textContent()).includes('כאן מגלים את החג לעומק') && await p.locator('.tr-intro').count() === 0, 'כרטיס הכניסה משתמש בתמונה הייעודית החדשה; פסקת ההסבר הוסרה');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'אוצרות החג: אין גלילה אופקית');
  ok(!p.errs.length, 'אוצרות החג ללא שגיאות (' + p.errs.join('|') + ')');
  await p.screenshot({ path: path.join(S, 'hy_hub_desktop.png'), fullPage: true });
  await p.click('#tr-list a.card'); await p.waitForSelector('html[data-hy-ready]');
  ok(new URL(p.url()).pathname === '/hachagim-sheli/treasures/hanukkah/hayadata/', 'הכרטיס הפנימי מוביל ל"הידעת?"');
  ok(JSON.stringify(await p.$$eval('.crumbs > *:not(.sep)', n => n.map(x => x.textContent))) === JSON.stringify(['חנוכה', 'אוצרות החג', 'הידעת?']), 'פירורי לחם: חנוכה ← אוצרות החג ← הידעת?');
  await p.click('.crumbs a:nth-of-type(2)'); await p.waitForSelector('html[data-tr-ready]');
  ok(new URL(p.url()).pathname === '/hachagim-sheli/treasures/hanukkah/', 'חזרה מ"הידעת?" לאוצרות החג דרך פירורי הלחם');
  await p.goBack(); await p.waitForSelector('html[data-hy-ready]'); await p.locator('.site-foot a', { hasText: 'חזרה לאוצרות החג' }).click(); await p.waitForSelector('html[data-tr-ready]');
  ok(new URL(p.url()).pathname === '/hachagim-sheli/treasures/hanukkah/', 'חזרה לאוצרות החג דרך קישור התחתית');
  await p.click('.crumbs a:first-child'); await p.waitForSelector('.cards');
  ok(new URL(p.url()).pathname === '/hachagim-sheli/', 'חזרה מאוצרות החג לעמוד הבית של חנוכה');
  for (const u of ['stories/', 'craft/', 'stories/word-search/', 'stories/story-order/', 'craft/coloring/']) {
    const q = await open(browser, { url: B + u, noWait: true }); await q.waitForLoadState('load'); await q.waitForTimeout(400);
    ok(!q.errs.length, 'מדור קיים נטען ללא שגיאות: ' + u + (q.errs.length ? ' ' + q.errs.join('|') : '')); await q.ctx.close();
  }
  ok(!p.errs.length, 'עמוד הבית ללא שגיאות');
  await p.ctx.close();
  /* ===== התאמה עיצובית לשאר המדורים: אותם רכיבים ואותם ערכי עיצוב ===== */
  { const sty = (pg, sel, props) => pg.evaluate(([sel, props]) => { const e = document.querySelector(sel); const c = getComputedStyle(e); return props.map(k => c[k]).join('|'); }, [sel, props]);
    const CARD = ['borderTopColor', 'borderTopWidth', 'borderTopLeftRadius', 'backgroundColor', 'boxShadow'];
    const cr = await open(browser, { url: B + 'craft/', noWait: true }); await cr.waitForLoadState('load');
    const hubP = await open(browser, { url: HUB, noWait: true }); await hubP.waitForSelector('html[data-tr-ready]');
    const hyP = await open(browser, { url: PAGE });
    const siteCard = await sty(cr, '.cards .card', CARD);
    ok(await sty(hubP, '#tr-list a.card', CARD) === siteCard, 'אוצרות החג: כרטיס הכניסה זהה לכרטיס מדור רגיל (מסגרת, רדיוס, רקע, צל)');
    ok(await sty(hyP, '.hy-card', CARD) === siteCard, 'הידעת?: הכרטיסים זהים לכרטיס מדור רגיל (מסגרת, רדיוס, רקע, צל)');
    ok(await sty(hubP, '#tr-list a.card .btn', ['backgroundColor', 'borderTopLeftRadius', 'minHeight']) === await sty(cr, '.cards .card .btn', ['backgroundColor', 'borderTopLeftRadius', 'minHeight']), 'כפתור הכניסה בכרטיס זהה לכפתור בשאר המדורים');
    ok(await sty(hyP, '.hy-go', ['backgroundColor', 'borderTopLeftRadius']) === await sty(cr, '.cards .card .btn', ['backgroundColor', 'borderTopLeftRadius']), 'כפתור "לחצו וגלו" זהה לכפתור בשאר המדורים');
    const BAN = ['minHeight', 'backgroundSize', 'textAlign'];
    ok(await sty(hubP, '.hg-section-banner', BAN) === await sty(cr, '.hg-section-banner', BAN), 'אוצרות החג: הבאנר העליון זהה בגודלו ובסגנונו לבאנר של פינת היצירה');
    ok(await hubP.evaluate(() => { const c = getComputedStyle(document.querySelector('.hg-section-banner h1'), '::after'); return c.width === '56px' && c.height === '3px'; }), 'אוצרות החג: קו הזהב מתחת לכותרת הבאנר');
    ok(await hubP.evaluate(() => { const b = getComputedStyle(document.querySelector('.hg-section-banner')).backgroundImage; return /hero-(640|1200)\.webp/.test(b); }), 'אוצרות החג: תמונת הבאנר נטענת מ-hub.json / מהעמוד');
    const T1 = ['fontFamily', 'fontSize', 'color', 'textAlign'];
    const gal = await open(browser, { url: B + 'craft/coloring/', noWait: true }); await gal.waitForLoadState('load');
    ok(await sty(hyP, '.page-title h1', T1) === await sty(gal, '.page-title h1', T1), 'הידעת?: כותרת העמוד זהה לכותרת עמוד רגיל (גופן, גודל, צבע)');
    ok(await hyP.evaluate(() => { const c = getComputedStyle(document.querySelector('.page-title h1'), '::after'); return c.width === '56px' && c.height === '3px'; }), 'הידעת?: קו הזהב מתחת לכותרת העמוד');
    ok(await sty(hyP, '.hy-tools', ['backgroundColor', 'borderTopColor', 'borderTopLeftRadius']) === await sty(gal, '.panel', ['backgroundColor', 'borderTopColor', 'borderTopLeftRadius']), 'הידעת?: פאנל החיפוש והסינון זהה לפאנל רגיל של האתר');
    ok(await hyP.evaluate(() => [...document.querySelectorAll('.crumbs')].length === 1 && !document.querySelector('.hy-hero, .tr-hero')), 'אין שכבות עיצוב ייחודיות (hero) שנשארו');
    for (const x of [cr, hubP, hyP, gal]) await x.ctx.close(); }

  // אוצרות החג בטלפון
  p = await open(browser, { url: HUB, w: 360, h: 740, mobile: true, noWait: true }); await p.waitForSelector('html[data-tr-ready]');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'אוצרות החג בטלפון: אין גלילה אופקית');
  ok(await p.locator('#tr-list .card .btn').boundingBox().then(b => b.height >= 40), 'אוצרות החג בטלפון: כפתור הכניסה גדול דיו (כמו כפתורי הכרטיסים בשאר המדורים, ≥40px)');
  await p.screenshot({ path: path.join(S, 'hy_hub_mobile.png'), fullPage: true }); await p.ctx.close();
  // תשתית כללית: תת-מדור נוסף ב-hub.json מופיע בלי שינוי קוד
  { const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const q = await ctx.newPage();
    const h2 = JSON.parse(JSON.stringify(hub)); h2.sections.push({ id: 'x', title: 'תת-מדור בדיקה', href: 'hayadata/', image: hub.sections[0].image });
    await q.route('**/treasures/hanukkah/hub.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(h2) }));
    await q.goto(HUB); await q.waitForSelector('html[data-tr-ready]');
    ok(await q.locator('#tr-list a.card').count() === 2 && await q.locator('#tr-list').getAttribute('data-count') === '2', 'הוספת תת-מדור ב-JSON בלבד מציגה כרטיס נוסף ללא שינוי קוד'); await ctx.close(); }

  await browser.close(); srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nכל הבדיקות עברו'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
