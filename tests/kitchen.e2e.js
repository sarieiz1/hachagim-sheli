/* בדיקות "חוויות במטבח" (יוצרים במטבח ← סביבונים מתוקים): node tests/kitchen.e2e.js [תיקיית צילומי מסך]
   (BASE=https://sarieiz1.github.io/hachagim-sheli/ לבדיקת האתר החי). מרים שרת סטטי זמני תחת /hachagim-sheli/ (כמו GitHub Pages).
   בודק: קבצים ומידות, תוכן מול ה-JSON, ניווט (קדימה, אחורה, פירורי לחם, תפריט), תמונות וטקסט חלופי, סימונים ואיפוס, בטיחות לפני השלבים,
   כפתורי ה-PDF (קובץ, A4 לרוחב, עמוד אחד), RTL ופריסה בנייד ובמחשב, ושאין בקשות לשרתים חיצוניים. */
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const PORT = 8773, B = process.env.BASE || `http://127.0.0.1:${PORT}/hachagim-sheli/`, S = process.argv[2] || require('os').tmpdir();
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const HUB = 'kitchen/hanukkah/', SUB = HUB + 'creative-kitchen/', ACT = SUB + 'sweet-dreidels/';
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, ACT, 'activity-he.json'), 'utf8'));
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function webpSize(f) { // מידות WebP מהכותרת (VP8/VP8L/VP8X), בלי תלות בספריות
  const b = fs.readFileSync(path.join(ROOT, f)); const t = b.toString('ascii', 12, 16);
  if (t === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (t === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  if (t === 'VP8X') return [(b.readUIntLE(24, 3)) + 1, (b.readUIntLE(27, 3)) + 1];
  return [0, 0];
}
function pngSize(f) { const b = fs.readFileSync(path.join(ROOT, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }

(async () => {
  /* ---------- קבצים, JSON ו-PDF (בלי דפדפן) ---------- */
  const IMGS = ['assets/img/kitchen/kitchen-experiences.webp', 'assets/img/kitchen/creative-kitchen.webp', DATA.hero, ...DATA.ingredients.map(i => i.image), ...DATA.steps.map(s => s.image)];
  ok(IMGS.every(f => fs.existsSync(path.join(ROOT, f))), `כל ${IMGS.length} תמונות ה-WebP קיימות בנתיבים שבמארז`);
  ok(DATA.ingredients.length === 5 && DATA.steps.length === 5 && DATA.steps.map(s => s.number).join() === '1,2,3,4,5', '5 מצרכים וחמישה שלבים לפי הסדר');
  ok(IMGS.slice(2).every(f => !f.startsWith('/') && !/^[a-z]+:/i.test(f)) && !DATA.printPdf.startsWith('/') && !DATA.printPreview.startsWith('/'), 'כל הנתיבים ב-JSON יחסיים לשורש האתר (לא מתחילים ב-/)');
  const dimsOk = [[DATA.hero, DATA.heroWidth, DATA.heroHeight], ...DATA.ingredients.map(i => [i.image, i.width, i.height]), ...DATA.steps.map(i => [i.image, i.width, i.height])].every(([f, w, h]) => { const s = webpSize(f); return s[0] === w && s[1] === h; });
  ok(dimsOk, 'המידות ב-JSON זהות למידות בפועל של קובצי התמונות');
  const ps = pngSize(DATA.printPreview); ok(ps[0] === DATA.printPreviewWidth && ps[1] === DATA.printPreviewHeight, 'מידות תצוגת ההדפסה מקדימה ב-JSON תואמות לקובץ');
  ok([DATA.heroAlt, DATA.printPreviewAlt, ...DATA.ingredients.map(i => i.alt), ...DATA.steps.map(s => s.alt)].every(a => typeof a === 'string' && a.length > 8), 'לכל תמונה תוכן יש טקסט חלופי ב-JSON');
  const info = cp.execFileSync('pdfinfo', [path.join(ROOT, DATA.printPdf)], { encoding: 'utf8' });
  const pages = +/Pages:\s+(\d+)/.exec(info)[1], [, pw, ph] = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info).map(Number);
  ok(pages === 1, 'ה-PDF הוא עמוד אחד');
  ok(pw > ph && Math.abs(pw - 841.89) < 1 && Math.abs(ph - 595.28) < 1, `ה-PDF הוא A4 לרוחב (${pw} x ${ph} נקודות)`);
  ok(fs.readFileSync(path.join(ROOT, DATA.printPdf)).slice(0, 5).toString() === '%PDF-', 'הקובץ הוא PDF אמיתי');
  for (const f of [HUB, SUB, ACT]) {
    const h = read(f + 'index.html');
    ok(!/(href|src)=["']\/(?!\/)/.test(h), `${f}: אין נתיבים מוחלטים שמתחילים ב-/`);
    ok(/<html lang="he" dir="rtl">/.test(h) && /site-config\.js" defer/.test(h) && /site-footer\.js" defer/.test(h) && /site-nav\.js" defer/.test(h) && /id="hg-connect"/.test(h), `${f}: RTL, תפריט משותף ופוטר`);
  }
  ok(!/https?:\/\/(?!sarieiz1\.github\.io|sarieiz\.goatcounter|chat\.whatsapp|wa\.me)/.test(read(ACT + 'index.html') + read('assets/js/kitchen-activity.js') + read('assets/css/kitchen.css')), 'אין תלות בשירותים חיצוניים בעמוד הפעילות');

  /* ---------- דפדפן ---------- */
  let srv; if (!process.env.BASE) srv = await start(PORT);
  const b = await chromium.launch();
  for (const [name, vw, vh, mobile] of [['mobile', 390, 800, true], ['desktop', 1280, 900, false]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile });
    const p = await ctx.newPage(); const errs = [], bad = [], external = [];
    p.on('pageerror', e => errs.push('JS ' + e));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION/.test(m.text())) errs.push('console ' + m.text()); });
    p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
    p.on('request', r => { const u = new URL(r.url()); if (!/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && !/sarieiz1\.github\.io/.test(u.hostname) && !/goatcounter|zgo\.at/.test(u.hostname) && u.protocol.startsWith('http')) external.push(r.url()); });
    const L = m => `${name}: ${m}`;
    const noHScroll = async what => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), L(`${what}: אין גלילה אופקית`));

    /* ניווט מהבית: בית ← חוויות במטבח ← יוצרים במטבח ← סביבונים מתוקים */
    await p.goto(B + '?date=2026-12-07'); await p.waitForSelector('.cards .card');
    const homeCard = p.locator('a.card[href="kitchen/hanukkah/"]');
    ok(await homeCard.count() === 1 && await homeCard.locator('.ribbon').textContent() === 'חוויות במטבח', L('בבית: כרטיס "חוויות במטבח" אחד, כותרתו טקסט HTML'));
    const homeImg = homeCard.locator('img'); await homeImg.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    ok(await homeImg.getAttribute('alt') === '' && await homeImg.getAttribute('aria-hidden') === 'true' && await homeImg.evaluate(i => i.complete && i.naturalWidth === 1400), L('בבית: תמונת הכרטיס נטענה ואינה נושאת כיתוב (קישוט, הכותרת ב-HTML)'));
    ok(await p.locator('.cards a.card').count() === 4, L('בבית: ארבעה כרטיסים, הקיימים לא הוסרו'));
    await noHScroll('בית');
    await p.screenshot({ path: path.join(S, `kitchen_${name}_home.png`), fullPage: true });
    await homeCard.click(); await p.waitForLoadState('load');
    ok(p.url() === B + HUB, L('מהבית למדור הראשי: ' + p.url()));
    ok(await p.locator('h1').textContent() === 'חוויות במטבח' && await p.locator('.hg-section-banner').count() === 1, L('מדור ראשי: כותרת HTML ובאנר'));
    ok(await p.locator('.cards a.card').count() === 1 && await p.locator('.cards a.card .ribbon').textContent() === 'יוצרים במטבח', L('מדור ראשי: כרטיס אחד בלבד, "יוצרים במטבח" (אין מדור מתכונים ריק)'));
    ok(await p.locator('.cards .card-art img').evaluate(i => i.complete && i.naturalWidth === 1400 && i.alt === ''), L('מדור ראשי: תמונת הכרטיס נטענה'));
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.hg-section-banner')).backgroundImage.includes('kitchen-experiences.webp')), L('מדור ראשי: תמונת הבאנר נטענה מנתיב יחסי'));
    await noHScroll('מדור ראשי'); await p.screenshot({ path: path.join(S, `kitchen_${name}_hub.png`), fullPage: true });
    await p.locator('.cards a.card').click(); await p.waitForLoadState('load');
    ok(p.url() === B + SUB, L('מהמדור הראשי לתת-המדור: ' + p.url()));
    ok(await p.locator('h1').textContent() === 'יוצרים במטבח' && await p.locator('.cards a.card .ribbon').textContent() === 'סביבונים מתוקים' && await p.locator('.cards a.card').count() === 1, L('תת-מדור: כותרת, וכרטיס אחד בלבד: סביבונים מתוקים'));
    ok(await p.locator('.cards a.card .card-sub').textContent() === DATA.description, L('תת-מדור: תיאור הכרטיס זהה ל-JSON'));
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.hg-section-banner')).backgroundImage.includes('creative-kitchen.webp')), L('תת-מדור: תמונת הבאנר נטענה'));
    await noHScroll('תת-מדור'); await p.screenshot({ path: path.join(S, `kitchen_${name}_sub.png`), fullPage: true });
    // פירורי לחם בתת-מדור
    const crumbs = await p.$$eval('.crumbs a', a => a.map(x => x.getAttribute('href')));
    ok(JSON.stringify(crumbs) === JSON.stringify(['../../../', '../']), L('תת-מדור: פירורי הלחם (חנוכה, חוויות במטבח) ' + crumbs));
    await p.locator('.cards a.card').click(); await p.waitForSelector('html[data-kc-ready]');
    ok(p.url() === B + ACT, L('מתת-המדור לפעילות: ' + p.url()));

    /* ---------- עמוד הפעילות ---------- */
    const txt = sel => p.$$eval(sel, a => a.map(x => x.textContent.trim()));
    ok(await p.locator('h1').textContent() === DATA.title, L('כותרת הפעילות'));
    ok(await p.locator('[data-kc="description"]').textContent() === DATA.description, L('תיאור הפעילות זהה ל-JSON'));
    const meta = await p.$$eval('.kc-meta__item dd', a => a.map(x => x.textContent));
    ok(JSON.stringify(meta) === JSON.stringify([DATA.yield, DATA.duration, DATA.difficulty, DATA.type]), L('כמות, זמן, רמה וסוג: ' + meta.join(' | ')));
    ok(DATA.duration.includes('15–20') && DATA.duration.includes('התייצבות') && DATA.difficulty === 'קל להכנה' && DATA.type.includes('ללא אפייה'), L('זמן 15–20 דקות + התייצבות, קל, ללא אפייה'));
    ok(await p.locator('html').getAttribute('dir') === 'rtl' && await p.evaluate(() => getComputedStyle(document.body).direction === 'rtl'), L('RTL'));
    const bb = await p.locator('.hg-burger').boundingBox();
    ok(bb && bb.x + bb.width / 2 > vw / 2, L('תפריט ההמבורגר בצד ימין'));

    // מצרכים
    ok((await txt('.kc-ing__name')).join('|') === DATA.ingredients.map(i => i.name).join('|'), L('שמות המצרכים זהים ל-JSON ובאותו סדר'));
    ok((await txt('.kc-ing__amt')).join('|') === DATA.ingredients.map(i => i.amount).join('|'), L('כמויות המצרכים זהות ל-JSON'));
    ok(await p.locator('h2', { hasText: 'מצרכים ל-6 סביבונים' }).count() === 1, L('כותרת "מצרכים ל-6 סביבונים"'));
    ok(await p.locator('.kc-ing input[type=checkbox]').count() === 5, L('תיבת סימון לכל מצרך'));
    ok(await p.$$eval('.kc-ing input', a => a.every(i => i.getAttribute('aria-labelledby').split(' ').every(id => document.getElementById(id)))), L('לכל תיבת סימון של מצרך יש שם נגיש (aria-labelledby תקין)'));
    ok(await p.locator('.kc-ing input').first().evaluate(i => { const r = i.closest('label').getBoundingClientRect(); return i.getBoundingClientRect().width >= 24 && r.height >= 44; }), L('מצרך: תיבה ≥24px ושורת לחיצה ≥44px'));

    // בטיחות לפני השלבים
    const safety = await p.locator('.kc-safety__text').textContent();
    ok(safety === DATA.safety, L('נוסח הבטיחות זהה ל-JSON'));
    ok(safety === 'שימו לב: המסת השוקולד תיעשה בידי מבוגר. הפעילות אינה מתאימה לפעוטות בשל סכנת חנק.' && /בידי מבוגר/.test(safety) && /אינה מתאימה לפעוטות/.test(safety) && /חנק/.test(safety), L('בטיחות: מבוגר ממיס, לא לפעוטות (חנק)'));
    ok(!/כשרות|אלרגנ|פרווה/.test(await p.locator('#kc-safety').textContent()), L('בתיבת הבטיחות אין הערות כשרות, אלרגנים או פרווה'));
    const sb = await p.locator('#kc-safety').evaluate(e => { const c = getComputedStyle(e), t = getComputedStyle(e.querySelector('.kc-safety__text')), i = e.querySelector('.kc-safety__icon').getBoundingClientRect(); return { border: parseFloat(c.borderTopWidth), h: e.getBoundingClientRect().height, font: parseFloat(t.fontSize), weight: +t.fontWeight, icon: i.width, shadow: c.boxShadow }; });
    ok(sb.border <= 1.5 && sb.icon <= 24 && sb.font <= 17 && sb.font >= 15 && sb.weight <= 500 && sb.shadow === 'none', L(`בטיחות: תיבה קומפקטית (מסגרת ${sb.border}px, סימן ${sb.icon}px, גופן ${sb.font}px, גובה ${Math.round(sb.h)}px)`));
    ok(!/מתאים ל(אלרגי|חולי)|ללא אלרגנ|בטוח לאלרגי/.test(await p.locator('main').textContent()), L('אין הבטחת התאמה לאלרגיה'));
    ok(await p.evaluate(() => { const s = document.getElementById('kc-safety'), t = document.getElementById('kc-steps'); return !!(s.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); }), L('הנחיית הבטיחות מופיעה לפני השלבים'));
    ok(await p.locator('#kc-safety').isVisible() && await p.locator('#kc-safety').getAttribute('role') === 'note', L('בטיחות מוצגת בבירור (role=note)'));

    // שלבים
    ok((await txt('.kc-step__text')).join('|') === DATA.steps.map(s => s.text).join('|'), L('נוסח חמשת השלבים זהה ל-JSON, באותו סדר'));
    ok((await txt('.kc-num')).join() === '1,2,3,4,5', L('מספרי השלבים מוצגים כטקסט HTML: ' + (await txt('.kc-num')).join()));
    ok(await p.locator('.kc-step').count() === 5 && (await p.locator('.kc-step:visible').count()) === 5, L('חמשת השלבים גלויים'));

    // תמונות: נטענו, טקסט חלופי, גודל טבעי
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 80)); } });
    await p.waitForTimeout(1500);
    const imgs = await p.$$eval('main img', a => a.map(i => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt'), ok: i.complete && i.naturalWidth > 0, nw: i.naturalWidth, nh: i.naturalHeight, w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height, cls: i.className })));
    ok(imgs.length === 13, L(`13 תמונות בעמוד: נושא, 5 מצרכים, 5 שלבים, תצוגה מקדימה ונר קישוט (${imgs.length})`));
    ok(imgs.filter(i => i.cls !== '' && i.src).every(i => i.ok), L('כל תמונות העמוד נטענו'));
    ok(imgs.filter(i => /kc-/.test(i.cls)).every(i => i.alt && i.alt.length > 8), L('לכל תמונת תוכן (נושא, מצרכים, שלבים, תצוגה מקדימה) טקסט חלופי ממשי'));
    ok(imgs.every(i => i.alt !== null), L('לכל תמונה בעמוד יש מאפיין alt (ריק רק לקישוט)'));
    const stepImgs = imgs.filter(i => i.cls === 'kc-step__img');
    ok(stepImgs.length === 5 && stepImgs.every(i => i.w <= i.nw + 6 && Math.abs((i.w - 4) / (i.h - 4) - i.nw / i.nh) < 0.03), L('תמונות השלבים בפרופורציה הטבעית וללא הגדלה: ' + stepImgs.map(i => `${Math.round(i.w)}x${Math.round(i.h)}`).join(' ')));
    const ingImgs = imgs.filter(i => i.cls === 'kc-ing__img');
    ok(ingImgs.length === 5 && ingImgs.every(i => i.w <= i.nw + 1 && Math.abs(i.w / i.h - i.nw / i.nh) < 0.03), L('תמונות המצרכים קטנות, בפרופורציה טבעית'));
    const hero = imgs.find(i => i.cls === 'kc-hero__img'); ok(hero && hero.nw === 1400 && Math.abs((hero.w - 6) / (hero.h - 6) - 1400 / 788) < 0.02, L('תמונת הנושא נטענה בלי עיוות'));

    // טיפ
    ok(await p.locator('#kc-tip p').textContent() === DATA.tip, L('הטיפ זהה ל-JSON'));
    ok(!/מסתובב(ים)? (בפועל|באמת)|ממש מסתובב/.test(await p.locator('main').textContent()), L('אין הבטחה שהסביבונים מסתובבים'));

    // סימונים ואיפוס
    const ing = p.locator('.kc-ing input'), stp = p.locator('.kc-step input');
    ok(await p.locator('.kc-count').first().textContent() === 'סומנו 0 מתוך 5 מצרכים' && await p.locator('.kc-reset').first().isDisabled(), L('מצב התחלתי: 0 מסומנים, האיפוס כבוי'));
    await ing.nth(0).check(); await ing.nth(2).check();
    ok(await p.locator('.kc-count').first().textContent() === 'סומנו 2 מתוך 5 מצרכים' && await p.locator('.kc-ing.is-checked').count() === 2, L('סימון שני מצרכים: המונה והעיצוב מתעדכנים'));
    await p.locator('.kc-ing__row').nth(1).click();
    ok(await ing.nth(1).isChecked(), L('לחיצה על השורה כולה מסמנת את המצרך'));
    await stp.nth(0).check(); await stp.nth(3).check();
    ok(await p.locator('.kc-step.is-checked').count() === 2 && await p.locator('.kc-step:visible').count() === 5 && await p.locator('.kc-count').nth(1).textContent() === 'בוצעו 2 מתוך 5 שלבים', L('סימון שלבים: מסומנים אך לא מוסתרים'));
    ok(await stp.nth(4).isEnabled() && await stp.nth(4).check().then(() => true), L('סימון אינו תנאי להתקדמות: אפשר לסמן שלב 5 בלי הקודמים'));
    await p.locator('.kc-reset').first().click();
    ok(await p.locator('.kc-ing input:checked').count() === 0 && await p.locator('.kc-step input:checked').count() === 3, L('איפוס המצרכים לא נוגע בשלבים'));
    await p.locator('.kc-reset').nth(1).click();
    ok(await p.locator('.kc-step input:checked').count() === 0 && await p.locator('.kc-count').nth(1).textContent() === 'בוצעו 0 מתוך 5 שלבים', L('איפוס השלבים'));
    await ing.nth(0).focus(); await p.keyboard.press('Space');
    ok(await ing.nth(0).isChecked(), L('סימון במקלדת (רווח)'));
    await p.locator('.kc-reset').first().click();
    const sname = await stp.nth(0).evaluate(i => i.closest('label').textContent.trim());
    ok(/בוצע/.test(sname), L('שם תיבת השלב כולל "בוצע": ' + sname));

    // הדפסה
    const printBtn = p.locator('[data-kc-print]'), dl = p.locator('[data-kc-download]');
    ok(await printBtn.textContent() === 'הדפסת כרטיס הפעילות', L('כפתור "הדפסת כרטיס הפעילות"'));
    const pdfUrl = new URL(DATA.printPdf, B).href;
    ok(await printBtn.evaluate(a => a.href) === pdfUrl && await printBtn.getAttribute('target') === '_blank' && /noopener/.test(await printBtn.getAttribute('rel')), L('כפתור ההדפסה פותח את ה-PDF המצורף בלשונית חדשה'));
    ok(await dl.evaluate(a => a.href) === pdfUrl && /^[A-Za-z0-9._-]+\.pdf$/.test(await dl.getAttribute('download')), L('חלופת הורדה לאותו PDF, בשם קובץ לטיני'));
    const resp = await p.request.get(pdfUrl);
    ok(resp.status() === 200 && /pdf/.test(resp.headers()['content-type']) && (await resp.body()).equals(fs.readFileSync(path.join(ROOT, DATA.printPdf))), L('ה-PDF נטען ותואם לקובץ במאגר'));
    ok(await p.locator('[data-kc-preview]').evaluate(a => a.href) === pdfUrl && await p.locator('.kc-preview__img').evaluate(i => i.complete && i.naturalWidth === 1584), L('תצוגה מקדימה נטענה, ולחיצה עליה פותחת את ה-PDF'));
    ok(await printBtn.evaluate(a => a.getBoundingClientRect().height >= 44), L('כפתור ההדפסה גדול דיו ללחיצה (≥44px)'));
    const popupP = ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
    await printBtn.click(); const popup = await popupP;
    ok(!!popup, L('לחיצה על ההדפסה פותחת לשונית חדשה')); if (popup) await popup.close();

    // קישור למאפיית הסופגניות
    const bakery = p.locator('.kc-more a'); const bhref = await bakery.evaluate(a => a.href);
    ok(bhref === B + 'craft/bakery/' && (await p.request.get(bhref)).status() === 200 && fs.existsSync(path.join(ROOT, 'craft/bakery/index.html')), L('קישור למאפיית הסופגניות הקיימת: ' + bhref));
    ok(await p.locator('.kc-more a').textContent() === 'מאפיית הסופגניות', L('נוסח הקישור'));

    await noHScroll('פעילות'); await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({ path: path.join(S, `kitchen_${name}_activity.png`), fullPage: true });

    /* תפריט ההמבורגר */
    await p.locator('.hg-burger').click(); await p.waitForTimeout(450);
    const menu = await p.$$eval('#hg-drawer nav a', a => a.map(x => [x.textContent.trim(), x.getAttribute('href')]));
    const cur = await p.$$eval('#hg-drawer [aria-current]', a => a.map(x => x.innerText.trim()));
    ok(cur.length === 1 && cur[0] === 'סביבונים מתוקים', L('התפריט מסמן את העמוד הנוכחי: ' + cur));
    ok(await p.locator('#hg-drawer a', { hasText: 'חוויות במטבח' }).isVisible() && await p.locator('#hg-drawer a', { hasText: 'יוצרים במטבח' }).isVisible(), L('התפריט נפתח על הענף של הפעילות: חוויות במטבח ← יוצרים במטבח ← סביבונים מתוקים'));
    for (const [, h] of menu.filter(m => /kitchen/.test(m[1]))) { const r = await p.request.get(new URL(h, B).href); ok(r.status() === 200, L('קישור תפריט תקין: ' + h)); }
    await p.locator('#hg-drawer a', { hasText: 'יוצרים במטבח' }).click(); await p.waitForLoadState('load');
    ok(p.url() === B + SUB, L('מהתפריט ליוצרים במטבח'));
    await p.locator('.hg-burger').click(); await p.waitForTimeout(450);
    await p.locator('#hg-drawer a', { hasText: 'חוויות במטבח' }).click(); await p.waitForLoadState('load');
    ok(p.url() === B + HUB, L('מהתפריט לחוויות במטבח'));

    /* חזרה לאחור: פעילות ← תת-מדור ← מדור ← בית (כפתור הדפדפן וגם פירורי לחם) */
    await p.goto(B + ACT); await p.waitForSelector('html[data-kc-ready]');
    const ac = await p.$$eval('.crumbs a', a => a.map(x => x.href));
    ok(JSON.stringify(ac) === JSON.stringify([B, B + HUB, B + SUB]), L('פירורי לחם בפעילות: ' + ac.map(x => x.replace(B, '/')).join(' ')));
    await p.locator('.crumbs a').nth(2).click(); await p.waitForLoadState('load'); ok(p.url() === B + SUB, L('פירור "יוצרים במטבח" חוזר לתת-המדור'));
    await p.locator('.crumbs a').nth(1).click(); await p.waitForLoadState('load'); ok(p.url() === B + HUB, L('פירור "חוויות במטבח" חוזר למדור הראשי'));
    await p.locator('.crumbs a').nth(0).click(); await p.waitForLoadState('load'); ok(p.url() === B, L('פירור "חנוכה" חוזר לבית'));
    await p.goto(B + HUB); await p.locator('.cards a.card').click(); await p.waitForLoadState('load'); await p.locator('.cards a.card').click(); await p.waitForSelector('html[data-kc-ready]');
    await p.goBack(); ok(p.url() === B + SUB, L('כפתור "אחורה" של הדפדפן: פעילות ← תת-מדור'));
    await p.goBack(); ok(p.url() === B + HUB, L('כפתור "אחורה": תת-מדור ← מדור ראשי'));
    await p.goBack(); ok(p.url() === B, L('כפתור "אחורה": מדור ראשי ← הדף שקדם לו בהיסטוריה (הבית)'));
    await p.goto(B + ACT); await p.waitForSelector('html[data-kc-ready]');
    await p.locator('.site-foot a').first().click(); await p.waitForLoadState('load'); ok(p.url() === B + SUB, L('קישור הפוטר "חזרה ליוצרים במטבח"'));

    /* הדפסת העמוד עצמו: כפתורים ופקדי סימון מוסתרים */
    await p.goto(B + ACT); await p.waitForSelector('html[data-kc-ready]'); await p.emulateMedia({ media: 'print' });
    ok(!(await p.locator('.kc-actions').isVisible()) && !(await p.locator('.kc-tools').first().isVisible()), L('בהדפסת העמוד: כפתורי הפעולה והאיפוס מוסתרים'));
    await p.emulateMedia({ media: 'screen' });

    ok(bad.length === 0, L('אין תגובות 4xx/5xx ' + bad.join(' ')));
    ok(external.length === 0, L('אין בקשות לשרתים חיצוניים ' + external.join(' ')));
    ok(errs.length === 0, L('אין שגיאות JS או קונסולה ' + errs.join(' | ')));
    await ctx.close();
  }

  /* ---------- כשל בטעינת JSON: הודעה ידידותית, בלי קריסה ---------- */
  { const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = [];
    await p.route('**/activity-he.json', r => r.fulfill({ status: 404, body: 'nope' }));
    p.on('pageerror', e => errs.push(String(e)));
    await p.goto(B + ACT); await p.waitForSelector('.kc-error');
    ok(/לא הצלחנו לטעון/.test(await p.locator('.kc-error').textContent()) && errs.length === 0, 'כשל בטעינת ה-JSON: הודעת שגיאה בעברית, בלי חריגה');
    await ctx.close(); }

  await b.close(); if (srv) srv.close(); console.log(fails ? 'FAILS ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
