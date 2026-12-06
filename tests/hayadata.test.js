/* בדיקות למדור "הידעת?": מבנה הנתונים, הנכסים המקומיים והלוגיקה הטהורה. node tests/hayadata.test.js */
const fs = require('fs'), path = require('path');
const C = require('../assets/js/hayadata-core.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DIR = path.join(__dirname, '../treasures/hanukkah/hayadata/data');
const data = JSON.parse(fs.readFileSync(path.join(DIR, 'facts.he.json'), 'utf8'));

/* ---------- נתונים ---------- */
ok(data.holidayId === 'hanukkah', 'holidayId = hanukkah');
ok(data.items.length === 50, '50 פריטים');
ok(data.items.every((it, i) => it.id === 'hanukkah-' + String(i + 1).padStart(2, '0') && it.number === i + 1), 'המזהים hanukkah-01..50 רציפים ויציבים');
ok(data.categories.length === 7, 'שבע קטגוריות');
const nSources = data.items.reduce((n, it) => n + it.sources.length, 0);
ok(nSources === 74, '74 הפניות למקורות (נמצאו ' + nSources + ')');
const problems = C.validateFacts(data);
ok(problems.length === 0, 'validateFacts: אין בעיות מבנה' + (problems.length ? ' – ' + problems.slice(0, 5).join('; ') : ''));
const rawJson = fs.readFileSync(path.join(DIR, 'facts.he.json'), 'utf8');
ok(!/https?:|www\./i.test(rawJson) && !data.items.some(it => it.sources.some(s => 'url' in s)), 'בנתונים הציבוריים אין כתובות URL של מקורות');
ok(data.items.every(it => it.sources.every(s => typeof s.label === 'string' && s.label.length > 3)), 'לכל מקור נשמר מראה מקום (label) מלא');
ok(!/קישור|לינק/.test(data.items.map(it => [it.question, it.shortAnswer].concat(it.details.map(d => d.text)).join(' ')).join(' ')), 'אין בטקסטים הפניה לקישורים');
ok(!data.items[47].details[0].text.includes('בקישור למקור'), 'פריט 48: המשפט על הקישור הוסר');
// השוואה לעותק המקור המלא (נשמר מחוץ לאתר): ההבדלים היחידים הם הסרת ה-URL והמשפט בפריט 48
const ARCH = path.join(__dirname, '../_review/source-archive/facts.he.with-source-urls.json');
if (fs.existsSync(ARCH)) {
  const o = JSON.parse(fs.readFileSync(ARCH, 'utf8')); let diffs = [];
  o.items.forEach((a, i) => { const b = data.items[i]; Object.keys(a).forEach(k => {
    if (k === 'sources') a.sources.forEach((sa, j) => { const { url, ...rest } = sa; if (JSON.stringify(rest) !== JSON.stringify(b.sources[j])) diffs.push(a.id + ':source'); });
    else if (k !== 'publishReady' && JSON.stringify(a[k]) !== JSON.stringify(b[k])) diffs.push(a.id + ':' + k); }); });   // publishReady שונה במכוון באישור הפרסום
  ok(diffs.length === 1 && diffs[0] === 'hanukkah-48:details', 'לעומת עותק המקור: ההבדלים היחידים הם פריט 48, הסרת ה-URL ואישור הפרסום (publishReady)' + (diffs.length > 1 ? ' – ' + diffs : ''));
  const t0 = o.items[47].details[0].text, t1 = data.items[47].details[0].text;
  ok(t0 === t1 + ' בקישור למקור אפשר לראות את התצלום ואת הכיתוב.', 'פריט 48: הוסר רק המשפט המפורש');
  ok(o.items.every((a, i) => a.sources.every((sa, j) => sa.label === data.items[i].sources[j].label && sa.id === data.items[i].sources[j].id)) && a_all(o, data), 'מראי המקום ושיוכם לפסקאות זהים למקור');
}
function a_all(o, d) { return o.items.every((a, i) => JSON.stringify(a.shortAnswerSourceIds) === JSON.stringify(d.items[i].shortAnswerSourceIds) && a.details.every((p, j) => JSON.stringify(p.sourceIds) === JSON.stringify(d.items[i].details[j].sourceIds))); }
const usedSrc = data.items.every(it => { const u = new Set(it.shortAnswerSourceIds); it.details.forEach(d => d.sourceIds.forEach(x => u.add(x))); return it.sources.every(s => u.has(s.id)); });
ok(usedSrc, 'כל מקור בנתונים משויך לתשובה או לפסקה');
ok(data.items.every(it => it.publishReady === true) && data.publicationStatus === 'approved-for-publication', 'כל 50 הפריטים מאושרים לפרסום (publishReady=true)');
ok(data.halachaNotice && data.halachaNotice.indexOf('כל אחד ינהג על פי רבותיו') === 0, 'halachaNotice קיים');

/* ---------- נכסים מקומיים ---------- */
function webpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const t = buf.toString('ascii', 12, 16);
  if (t === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (t === 'VP8L') { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  if (t === 'VP8X') return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
  return null;
}
let missing = [], badSize = [], dupAsset = new Set(), dups = 0;
data.items.forEach(it => {
  const f = path.join(DIR, it.illustration.asset);
  if (!fs.existsSync(f)) return missing.push(it.id);
  const s = webpSize(fs.readFileSync(f));
  if (!s || s.w !== 640 || s.h !== 360) badSize.push(it.id + ' ' + JSON.stringify(s));
  if (dupAsset.has(it.illustration.asset)) dups++; dupAsset.add(it.illustration.asset);
  if (path.basename(it.illustration.asset, '.webp') !== it.id) badSize.push(it.id + ' שם הקובץ אינו תואם');
});
ok(!missing.length, '50 קובצי האיורים קיימים' + (missing.length ? ': חסרים ' + missing : ''));
ok(!badSize.length && !dups, 'כל האיורים WebP בגודל 640×360 (16:9), כל אחד משויך לפריט אחד' + (badSize.length ? ': ' + badSize : ''));
ok(data.categories.every(c => fs.existsSync(path.join(DIR, c.icon)) && /<svg/.test(fs.readFileSync(path.join(DIR, c.icon), 'utf8'))), 'שבעת סמלי ה-SVG של הקטגוריות קיימים');
ok(data.items.every(it => it.illustration.kind === 'symbolic-ai-illustration' && it.illustration.isHistoricalDocument === false), 'כל האיורים מסומנים כסמליים (AI) ולא כתיעוד היסטורי');

/* ---------- אימות: זיהוי נתונים פגומים ---------- */
const clone = () => JSON.parse(JSON.stringify(data));
let d = clone(); d.items[0].shortAnswerSourceIds = ['nope'];
ok(C.validateFacts(d).some(e => /מקור לא קיים בתשובה/.test(e)), 'validateFacts מזהה מקור חסר בתשובה');
d = clone(); d.items[1].details[0].sourceIds = ['nope'];
ok(C.validateFacts(d).some(e => /מקור לא קיים בפסקה/.test(e)), 'validateFacts מזהה מקור חסר בפסקה');
d = clone(); d.items[2].relatedIds = ['hanukkah-99'];
ok(C.validateFacts(d).some(e => /פריט קשור לא קיים/.test(e)), 'validateFacts מזהה פריט קשור שאינו קיים');
d = clone(); d.items[3].categoryId = 'zzz';
ok(C.validateFacts(d).some(e => /קטגוריה לא מוכרת/.test(e)), 'validateFacts מזהה קטגוריה לא מוכרת');

/* ---------- חיפוש ---------- */
const n = C.normalize;
ok(n('כ״ה בכסלו?') === 'כה בכסלו', 'נרמול: גרשיים וסימני פיסוק');
ok(n('שָׁלוֹם') === 'שלום', 'נרמול: ניקוד');
ok(C.matches(n('מה קרה בכ״ה בכסלו'), 'כ"ה כסלו'), 'חיפוש "כ"ה" (גרשיים רגילים) מוצא "כ״ה"');
ok(C.matches(n('מה הקשר בין גמל לחנוכה?'), 'גמל'), 'חיפוש: מילה בשאלה');
ok(C.matches(n('מה הקשר בין גמל לחנוכה?'), 'חנוכה גמל'), 'חיפוש: כמה מילים בכל סדר');
ok(!C.matches(n('מה הקשר בין גמל לחנוכה?'), 'פשתן'), 'חיפוש: מילה שמופיעה רק בתשובה אינה נמצאת בשאלה');
ok(C.matches(n('מה הקשר בין גמל לחנוכה?'), '   '), 'חיפוש ריק מציג הכל');
// חיפוש לפי שאלות בלבד: אף מילה ייחודית מתשובה אינה מחזירה תוצאה אם אינה בשאלה
const qs = data.items.map(i => n(i.question));
ok(!qs.some(q => C.matches(q, 'פשתן')), 'המילה "פשתן" (מופיעה בתשובה בלבד) אינה מחזירה אף כרטיס');

/* ---------- סדר מאוזן ויציב ---------- */
const ord = C.balancedOrder(data.items, data.categories.map(c => c.id));
ok(ord.length === 50 && new Set(ord.map(i => i.id)).size === 50, 'הסדר המאוזן כולל כל פריט פעם אחת');
ok(new Set(ord.slice(0, 7).map(i => i.categoryId)).size === 7, 'בשבעת הכרטיסים הראשונים מופיעות כל הקטגוריות');
let adj = 0; for (let i = 1; i < ord.length; i++) if (ord[i].categoryId === ord[i - 1].categoryId) adj++;
ok(adj === 0, 'אין שני כרטיסים סמוכים מאותה קטגוריה');
let minWin = 7; for (let s = 0; s + 8 <= ord.length; s++) minWin = Math.min(minWin, new Set(ord.slice(s, s + 8).map(i => i.categoryId)).size);
ok(minWin >= 4, 'בכל חלון של 8 כרטיסים לפחות 4 קטגוריות (מינימום ' + minWin + ')');
ok(JSON.stringify(C.balancedOrder(data.items.slice().reverse(), data.categories.map(c => c.id)).map(i => i.id)) === JSON.stringify(ord.map(i => i.id)), 'הסדר יציב ואינו תלוי בסדר הקלט ואינו אקראי');

/* ---------- הפתעה ---------- */
const cand = data.items.slice(0, 10), disc = new Set(cand.slice(0, 9).map(i => i.id));
ok([0, .3, .99].every(r => C.pickSurprise(cand, id => disc.has(id), null, () => r).id === cand[9].id), 'הפתעה מעדיפה פריט שטרם התגלה');
const all = new Set(cand.map(i => i.id));
ok(C.pickSurprise(cand, id => all.has(id), cand[3].id, () => 0.3).id !== cand[3].id, 'כשהכול התגלה: לא חוזרים על ההפתעה הקודמת');
ok(C.pickSurprise([], () => false, null) === null, 'אין מועמדים → null');
ok(C.pickSurprise([cand[0]], () => true, cand[0].id).id === cand[0].id, 'מועמד יחיד תמיד נבחר');

/* ---------- שמירת גילויים ---------- */
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, _m: m }; };
const ids = data.items.map(i => i.id);
let st = mem(), p = C.createProgress(st, 'hanukkah', ids);
ok(p.count() === 0, 'התחלה: 0 גילויים');
ok(p.add('hanukkah-05') && !p.add('hanukkah-05') && p.count() === 1, 'הוספה כפולה נספרת פעם אחת');
ok(!p.add('hanukkah-99') && p.count() === 1, 'מזהה לא מוכר נדחה');
ok(Object.keys(st._m).length === 1 && Object.keys(st._m)[0] === 'hachagim-sheli:hayadata:hanukkah:v1', 'מפתח האחסון ייחודי לחג ולמדור');
ok(!/[@]|name|email/i.test(st._m['hachagim-sheli:hayadata:hanukkah:v1']), 'באחסון מזהים בלבד, ללא פרטים אישיים');
const p2 = C.createProgress(st, 'hanukkah', ids); ok(p2.count() === 1 && p2.has('hanukkah-05'), 'טעינה מחדש משחזרת את הגילויים');
const p3 = C.createProgress(st, 'purim', ids); ok(p3.count() === 0, 'התקדמות נפרדת לכל חג');
p2.clear(); ok(p2.count() === 0 && Object.keys(st._m).length === 0, 'איפוס מנקה גם את האחסון');
st = mem(); st.setItem('hachagim-sheli:hayadata:hanukkah:v1', '{{broken');
ok(C.createProgress(st, 'hanukkah', ids).count() === 0, 'אחסון פגום לא שובר את המדור');
st.setItem('hachagim-sheli:hayadata:hanukkah:v1', JSON.stringify({ v: 1, ids: ['hanukkah-01', 'ghost'] }));
ok(C.createProgress(st, 'hanukkah', ids).count() === 1, 'מזהים שאינם קיימים בנתונים מסוננים');
const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
const pb = C.createProgress(blocked, 'hanukkah', ids); pb.add('hanukkah-02');
ok(pb.count() === 1 && !pb.isPersistent(), 'אחסון חסום: ממשיכים בזיכרון זמני');

console.log(fails ? `\n${fails} FAILED` : '\nכל הבדיקות עברו'); process.exit(fails ? 1 : 0);
