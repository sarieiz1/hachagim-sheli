// בדיקות ללוגיקת הנרות הדלוקים: node tests/menorah.test.js
const M = require('../assets/js/menorah.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const IL = s => Date.parse(s + '+02:00'); // שעון חורף בישראל
const at = (s, phase, n) => { const r = M.compute(IL(s)); ok(r.phase === phase && r.candles === n, `${s} → ${phase}/${n} (got ${r.phase}/${r.candles})`); };

// חנוכה תשפ״ז: כ״ה בכסלו = שבת 5.12.2026; הנר הראשון נדלק בערב שישי 4.12 (כ״ד בכסלו)
const ss = new Date(M.sunset(Date.UTC(2026, 11, 4, 12))).toISOString();
ok(ss >= '2026-12-04T14:25' && ss <= '2026-12-04T14:50', 'Jerusalem sunset on 4.12.2026 ≈ 16:37 local (got ' + ss + ' UTC)');
ok(new Date(M.chanukahStart(5787)).toISOString().slice(0, 10) === '2026-12-05', '25 Kislev 5787 = 2026-12-05');
at('2026-12-03T12:00', 'before', 0);
at('2026-12-04T12:00', 'before', 0);
at('2026-12-04T16:00', 'before', 0);      // לפני השקיעה
at('2026-12-04T17:00', 'during', 1);      // אחרי השקיעה: נר ראשון
at('2026-12-05T10:00', 'during', 1);
at('2026-12-05T17:30', 'during', 2);
at('2026-12-06T12:00', 'during', 2);
at('2026-12-08T20:00', 'during', 5);
at('2026-12-10T09:00', 'during', 6);
at('2026-12-11T18:00', 'during', 8);      // הערב השמיני
at('2026-12-12T10:00', 'during', 8);
at('2026-12-12T18:00', 'after', 8);       // אחרי היום השמיני
at('2027-01-20T12:00', 'after', 8);
at('2026-11-01T12:00', 'before', 0);
// שנה אחרת: חנוכה תשפ״ח – ט״ו בכסלו 5788 = 25.12.2027 לערך; הבדיקה מוודאת שהחישוב דינמי
const st = new Date(M.chanukahStart(5788)).toISOString().slice(0, 10);
ok(st === '2027-12-25', '25 Kislev 5788 = 2027-12-25 (got ' + st + ')');
const r = M.compute(IL('2027-12-26T12:00')); ok(r.phase === 'during' && r.candles === 2, 'dynamic for 5788: 26.12.2027 noon → 2 candles (got ' + r.candles + ')');
// שנה עברית חדשה (אחרי ראש השנה) חוזרת למצב "לפני חנוכה"
const rh = M.compute(Date.parse('2027-10-05T12:00:00+03:00')); ok(rh.phase === 'before', 'after Rosh Hashana 5788 → before Chanukah');
ok(M.describe({ phase: 'during', night: 3 }).includes('3 נרות'), 'describe text');
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
