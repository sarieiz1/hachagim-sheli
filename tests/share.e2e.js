// בדיקת דפדפן לשיתוף האתר (מטא-דאטה, כפתור, חלונית): node tests/share.e2e.js [תיקיית צילומי מסך]
// כל ההתנהגות של Web Share ו-Clipboard נבדקת במוקים; בדיקה על טלפון פיזי נפרדת (ראו README).
const { chromium } = require('playwright');
const start = require('./static-server.js');
const fs = require('fs'), path = require('path');
const SHOTS = process.argv[2] || '/tmp';
const CANON = 'https://sarieiz1.github.io/hachagim-sheli/';
const IMG = CANON + 'assets/img/share-hanukkah.jpg';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let srv, BASE = process.env.BASE;
  if (!BASE) { srv = await start(8768); BASE = 'http://127.0.0.1:8768/hachagim-sheli/'; }
  const b = await chromium.launch();

  // ---- מטא-דאטה ב-HTML הסטטי (בלי הרצת JS) ----
  const html = await (await fetch(BASE)).text();
  const metas = [...html.matchAll(/<meta\s+(?:property|name)="((?:og|twitter):[^"]+)"\s+content="([^"]*)"/g)].map(m => [m[1], m[2]]);
  const count = k => metas.filter(m => m[0] === k).length, val = k => (metas.find(m => m[0] === k) || [])[1];
  const TITLE = 'החגים שלי – חנוכה לכל המשפחה', DESC = 'תוכן, משחקים ופעילויות לחנוכה לכל המשפחה. פתוח לכולם, ללא הרשמה וללא פרסומות.', ALT = 'החגים שלי – חנוכה לכל המשפחה, תוכן, משחקים ופעילויות';
  const want = { 'og:title': TITLE, 'og:description': DESC, 'og:type': 'website', 'og:url': CANON, 'og:image': IMG, 'og:image:secure_url': IMG, 'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': ALT, 'og:locale': 'he_IL', 'og:site_name': 'החגים שלי',
    'twitter:card': 'summary_large_image', 'twitter:title': TITLE, 'twitter:description': DESC, 'twitter:image': IMG, 'twitter:image:alt': ALT };
  for (const k in want) ok(count(k) === 1 && val(k) === want[k], `static HTML: ${k} appears once with the right value`);
  ok(metas.length === Object.keys(want).length, `static HTML: no extra/duplicate og/twitter tags (${metas.length})`);
  ok(/<title>החגים שלי – חנוכה<\/title>/.test(html) && /<meta name="description" content="חנוכה: /.test(html), 'static HTML: <title> and meta description untouched');
  const jpg = fs.readFileSync(path.join(__dirname, '..', 'assets/img/share-hanukkah.jpg'));
  let w = 0, h = 0; for (let i = 2; i < jpg.length;) { if (jpg[i] !== 0xFF) { i++; continue; } const mk = jpg[i + 1]; if (mk >= 0xC0 && mk <= 0xC3) { h = jpg.readUInt16BE(i + 5); w = jpg.readUInt16BE(i + 7); break; } i += 2 + jpg.readUInt16BE(i + 2); }
  ok(jpg[0] === 0xFF && jpg[1] === 0xD8 && w === 1200 && h === 630, `share image is a real JPEG, ${w}x${h}`);
  const ir = await fetch(BASE + 'assets/img/share-hanukkah.jpg');
  ok(ir.status === 200 && /image\/jpeg/.test(ir.headers.get('content-type')), 'share image is served at the path the absolute URL maps to');
  // דפים אחרים לא נדרסו
  for (const pg of ['stories/', 'craft/', 'booklets/chanukah-5787/']) { const t = await (await fetch(BASE + pg)).text(); ok(!/share-hanukkah/.test(t) && !/twitter:/.test(t), `${pg}: own meta not overridden`); }

  // ---- נתונים משותפים תואמים ל-HTML הסטטי ----
  const ctx0 = await b.newContext({ viewport: { width: 390, height: 800 } });
  const p0 = await ctx0.newPage(); await p0.goto(BASE);
  const sh = await p0.evaluate(() => window.HG.share);
  ok(sh.title === val('og:title') && sh.text === val('og:description') && sh.url === val('og:url'), 'HG.share matches the static og tags');
  ok(!/[?#]/.test(sh.url) && sh.url === CANON, 'share url is the clean canonical landing page (no query/hash)');
  await ctx0.close();

  // ---- כל עמודי התוכן: כפתור אחד לכל היותר, בלי כפילות ----
  const ctx1 = await b.newContext({ viewport: { width: 390, height: 800 } }); const p1 = await ctx1.newPage();
  for (const pg of ['', 'booklets/chanukah-5787/', 'stories/', 'stories/story-order/', 'stories/guardians-of-light/', 'stories/word-search/', 'stories/tic-tac-toe/', 'craft/', 'craft/coloring/', 'craft/bakery/']) {
    await p1.goto(BASE + pg); const n = await p1.locator('.hg-share-btn').count();
    ok(n === 1, `${pg || 'home'}: exactly one share button (${n})`);
    const order = await p1.evaluate(() => { const c = document.querySelector('.hg-connect'); const k = [...c.querySelectorAll('.hg-strip,.hg-share,.hg-credit')].map(x => x.className.split(' ')[0]); return k.join(','); });
    ok(order === 'hg-strip,hg-share,hg-credit', `${pg || 'home'}: share sits under the contact card and above the credit`);
  }
  await ctx1.close();

  // ---- תצוגה: 320 / 390 / דסקטופ ----
  for (const [name, vw, vh, mobile] of [['320', 320, 640, true], ['390', 390, 800, true], ['desktop', 1280, 800, false]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE); await p.evaluate(() => document.fonts.ready);
    const btn = p.locator('#hg-share-btn'); await btn.scrollIntoViewIfNeeded();
    const bb = await btn.boundingBox();
    ok(await btn.isVisible() && bb.height >= 44 && bb.width >= 44, `${name}: button visible, ${Math.round(bb.width)}x${Math.round(bb.height)}px (>=44)`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no horizontal scroll`);
    ok(await p.evaluate(() => document.documentElement.dir === 'rtl' && getComputedStyle(document.getElementById('hg-share-btn')).direction === 'rtl'), `${name}: RTL`);
    const txt = (await p.locator('.hg-share').innerText()).replace(/\s+/g, ' ').trim();
    ok(txt === 'נהניתם? שתפו גם חברים! שתפו את האתר', `${name}: heading + single button text ("${txt}")`);
    ok(await p.locator('.hg-share svg').count() === 1, `${name}: share icon from the site icon set`);
    // סגנון משני: רקע שמנת, מסגרת זהב (--gold) וטקסט טורקיז עמוק (--teal) לפי משתני האתר
    const cs = await btn.evaluate(e => { const c = getComputedStyle(e), r = getComputedStyle(document.documentElement); const probe = v => { const d = document.createElement('i'); d.style.color = r.getPropertyValue(v); document.body.appendChild(d); const x = getComputedStyle(d).color; d.remove(); return x; }; return { bg: c.backgroundColor, bd: c.borderTopColor, fg: c.color, bw: c.borderTopWidth, gold: probe('--gold'), teal: probe('--teal') }; });
    ok(cs.bg === 'rgb(255, 250, 240)' && cs.bd === cs.gold && cs.fg === cs.teal && parseFloat(cs.bw) >= 1, `${name}: secondary style cream / gold border / deep teal text (${cs.bg} ${cs.bd} ${cs.fg})`);
    await p.locator('.hg-connect').screenshot({ path: `${SHOTS}/share-area-${name}.png` });
    // מקלדת: Tab מגיע לכפתור, focus נראה, Enter פותח את החלונית החלופית (אין share מובנה בדפדפן הבדיקה)
    await p.evaluate(() => { delete navigator.share; delete navigator.canShare; });
    await btn.focus(); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
    const fo = await btn.evaluate(e => ({ fv: e.matches(':focus-visible'), ow: parseFloat(getComputedStyle(e).outlineWidth), os: getComputedStyle(e).outlineStyle }));
    ok(fo.fv && fo.ow >= 2 && fo.os !== 'none', `${name}: keyboard focus shows a visible outline (${fo.ow}px ${fo.os})`);
    await p.keyboard.press('Enter');
    await p.waitForSelector('dialog.hg-dlg[open]');
    ok(await p.evaluate(() => document.activeElement.closest('dialog') !== null), `${name}: keyboard Enter opens dialog, focus moves inside`);
    const dlgBox = await p.locator('dialog.hg-dlg').boundingBox();
    ok(dlgBox.x >= 0 && dlgBox.x + dlgBox.width <= vw && dlgBox.y >= 0 && dlgBox.y + dlgBox.height <= vh, `${name}: dialog fits the viewport (${Math.round(dlgBox.width)}x${Math.round(dlgBox.height)})`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no horizontal scroll with dialog open`);
    const opts = await p.locator('.hg-dlg-opt').evaluateAll(a => a.map(x => x.getBoundingClientRect().height));
    ok(opts.length === 3 && opts.every(x => x >= 44), `${name}: three options, each >=44px tall`);
    const xb = await p.locator('.hg-dlg-x').boundingBox(); ok(xb.width >= 44 && xb.height >= 44, `${name}: close button >=44px`);
    await p.screenshot({ path: `${SHOTS}/share-dialog-${name}.png` });
    ok(errs.length === 0, `${name}: no JS errors ${errs.join('|')}`);
    await ctx.close();
  }

  // ---- התנהגות (מוקים), בדסקטופ ----
  const mk = async (init) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage(); await p.addInitScript(init); await p.goto(BASE); await p.evaluate(() => document.fonts.ready); return [ctx, p]; };
  const dialogOpen = p => p.evaluate(() => !!document.querySelector('dialog.hg-dlg[open]'));
  const btnOf = p => p.locator('#hg-share-btn');

  // 1. Web Share זמין ומאשר: נקרא ישירות עם הנתונים המדויקים, בלי חלונית
  let [c, p] = await mk(() => { window.__calls = []; navigator.canShare = d => true; navigator.share = d => { window.__calls.push(JSON.parse(JSON.stringify(d))); return Promise.resolve(); }; });
  await btnOf(p).click(); await p.waitForTimeout(200);
  let calls = await p.evaluate(() => window.__calls);
  ok(calls.length === 1 && calls[0].title === TITLE && calls[0].text === DESC && calls[0].url === CANON && Object.keys(calls[0]).length === 3, 'native share: called once with exact {title,text,url}');
  ok(!(await dialogOpen(p)), 'native share: fallback dialog not opened');
  await c.close();

  // 2. ביטול (AbortError): בלי חלונית, בלי הודעה, בלי העתקה
  [c, p] = await mk(() => { window.__w = []; navigator.canShare = () => true; navigator.share = () => Promise.reject(new DOMException('cancel', 'AbortError')); Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__w.push(t); return Promise.resolve(); } }, configurable: true }); });
  await btnOf(p).click(); await p.waitForTimeout(300);
  ok(!(await dialogOpen(p)) && (await p.evaluate(() => window.__w.length)) === 0 && await p.locator('.hg-dlg-status').count() === 0, 'AbortError: no dialog, no error message, nothing copied');
  await c.close();

  // 3. שגיאה אחרת: נפתחת החלונית החלופית
  [c, p] = await mk(() => { navigator.canShare = () => true; navigator.share = () => Promise.reject(new DOMException('nope', 'NotAllowedError')); });
  await btnOf(p).click(); await p.waitForSelector('dialog.hg-dlg[open]'); ok(true, 'other share error: fallback dialog opens'); await c.close();

  // 4. canShare מחזיר false / share לא קיים: חלונית ישירות, ו-share לא נקרא
  [c, p] = await mk(() => { window.__n = 0; navigator.canShare = () => false; navigator.share = () => { window.__n++; return Promise.resolve(); }; });
  await btnOf(p).click(); await p.waitForSelector('dialog.hg-dlg[open]');
  ok((await p.evaluate(() => window.__n)) === 0, 'canShare=false: share not called, dialog opens'); await c.close();
  [c, p] = await mk(() => { delete navigator.share; delete navigator.canShare; });
  await btnOf(p).click(); await p.waitForSelector('dialog.hg-dlg[open]'); ok(true, 'no navigator.share: dialog opens');

  // תוכן החלונית
  ok(await p.evaluate(() => { const d = document.querySelector('dialog.hg-dlg'); return d.getAttribute('aria-labelledby') === 'hg-dlg-h' && document.getElementById('hg-dlg-h').textContent === 'שיתוף האתר' && d.matches(':modal'); }), 'dialog: modal, labelled by its title');
  const opts = await p.locator('.hg-dlg-opt').evaluateAll(a => a.map(x => ({ t: x.innerText.replace(/\s*\(נפתח.*\)/, '').trim(), tag: x.tagName, href: x.getAttribute('href'), target: x.target, rel: x.rel })));
  ok(opts.map(o => o.t).join('|') === 'שיתוף בוואטסאפ|שליחה במייל|העתקת קישור', 'dialog: the three options, in order (' + opts.map(o => o.t).join('|') + ')');
  const msg = TITLE + '\n' + DESC + '\n' + CANON;
  ok(opts[0].href === 'https://wa.me/?text=' + encodeURIComponent(msg), 'WhatsApp link: wa.me/?text= with encodeURIComponent(text+url)');
  ok(decodeURIComponent(opts[0].href.split('text=')[1]).includes(CANON) && opts[0].target === '_blank' && /noopener/.test(opts[0].rel) && /noreferrer/.test(opts[0].rel), 'WhatsApp link: new tab with noopener noreferrer');
  const mh = opts[1].href; const q = new URLSearchParams(mh.slice('mailto:?'.length));
  ok(mh.startsWith('mailto:?subject=') && q.get('subject') === TITLE && q.get('body') === DESC + '\r\n\r\n' + CANON, 'mailto link: properly encoded subject and body, no recipient');
  ok(opts[2].tag === 'BUTTON', 'copy option is a button');
  ok(await p.locator('dialog.hg-dlg a').count() === 2, 'dialog: only two links (WhatsApp, mail), opened only when the user picks them');

  // סגירה: כפתור, Escape, לחיצה על הרקע; focus חוזר לכפתור
  const reopen = async () => { await btnOf(p).click(); await p.waitForSelector('dialog.hg-dlg[open]'); };
  await p.click('.hg-dlg-x'); await p.waitForTimeout(100);
  ok(!(await dialogOpen(p)) && await p.evaluate(() => document.activeElement.id === 'hg-share-btn'), 'close button: closes and returns focus to the share button');
  await reopen(); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok(!(await dialogOpen(p)) && await p.evaluate(() => document.activeElement.id === 'hg-share-btn'), 'Escape: closes and returns focus to the share button');
  await reopen(); await p.mouse.click(5, 5); await p.waitForTimeout(100);
  ok(!(await dialogOpen(p)) && await p.evaluate(() => document.activeElement.id === 'hg-share-btn'), 'backdrop click: closes and returns focus');
  // מלכודת focus: Tab מסביב נשאר בתוך החלונית
  await reopen(); for (let i = 0; i < 8; i++) await p.keyboard.press('Tab');
  ok(await p.evaluate(() => !!document.activeElement.closest('dialog') || document.activeElement === document.body), 'focus stays inside the dialog while open (modal)');
  await p.keyboard.press('Escape'); await c.close();

  // 5. העתקה מוצלחת
  [c, p] = await mk(() => { window.__w = []; delete navigator.share; delete navigator.canShare; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__w.push(t); return Promise.resolve(); } }, configurable: true }); });
  await btnOf(p).click(); await p.waitForSelector('dialog.hg-dlg[open]');
  ok(await p.locator('.hg-dlg-status').innerText() === '', 'copy: no message before copying');
  await p.click('.hg-dlg-opt >> text=העתקת קישור'); await p.waitForTimeout(150);
  ok((await p.evaluate(() => window.__w)).join() === CANON, 'copy success: writeText called with the canonical URL only');
  ok(await p.locator('.hg-dlg-status').innerText() === 'הקישור הועתק – אפשר להדביק ולשתף' && await p.locator('.hg-dlg-status').getAttribute('role') === 'status', 'copy success: accessible confirmation (role=status)');
  ok(!(await p.locator('.hg-dlg-manual').isVisible()), 'copy success: manual field stays hidden');
  await p.screenshot({ path: `${SHOTS}/share-dialog-copied-desktop.png` });
  await c.close();

  // 6. כשל Clipboard (דחייה) וגם clipboard חסר: שדה ידני, בלי הודעת הצלחה
  for (const [label, init] of [['rejected', () => { delete navigator.share; Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }); }],
                               ['missing', () => { delete navigator.share; Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); }]]) {
    [c, p] = await mk(init);
    await btnOf(p).click(); await p.waitForSelector('dialog.hg-dlg[open]');
    await p.click('.hg-dlg-opt >> text=העתקת קישור'); await p.waitForTimeout(150);
    const st = await p.locator('.hg-dlg-status').innerText();
    ok(!/הועתק/.test(st) && await p.locator('.hg-dlg-manual').isVisible(), `clipboard ${label}: no success claim, manual field shown ("${st}")`);
    const v = await p.locator('#hg-dlg-url').evaluate(e => ({ v: e.value, ro: e.readOnly, sel: e.selectionStart === 0 && e.selectionEnd === e.value.length, focus: document.activeElement === e }));
    ok(v.v === CANON && v.ro && v.sel && v.focus, `clipboard ${label}: readonly field holds the URL, selected and focused`);
    if (label === 'rejected') await p.screenshot({ path: `${SHOTS}/share-dialog-manual-desktop.png` });
    await c.close();
  }

  // 7. סריקה: אין בקשות רשת חדשות מהכפתור/חלונית
  [c, p] = await mk(() => { delete navigator.share; });
  const reqs = []; p.on('request', r => reqs.push(r.url()));
  await btnOf(p).click(); await p.waitForSelector('dialog.hg-dlg[open]'); await p.click('.hg-dlg-x'); await p.waitForTimeout(200);
  ok(reqs.length === 0, 'opening/closing the dialog makes no network requests (' + reqs.length + ')');
  await c.close();

  await b.close(); if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
