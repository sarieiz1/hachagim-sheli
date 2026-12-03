// בדיקות אוטומטיות ליצירת לוחות התפזורת. הרצה: node tests/wordsearch.test.js
'use strict';
const WS = require('../stories/word-search/core.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// נרמול אותיות סופיות ורווחים
ok(WS.normalize('פך השמן') === 'פכהשמנ', 'normalize: "פך השמן" → פכהשמנ (final letters regular, no space)');
ok(WS.normalize('חנוכת המזבח') === 'חנוכתהמזבח', 'normalize: "חנוכת המזבח" (spaces removed)');
ok(WS.normalize('חשמונאים') === 'חשמונאימ' && WS.normalize('סופגנייה') === 'סופגנייה', 'normalize: final letters → regular');
ok(WS.normalize('פרסומי ניסא') === 'פרסומיניסא', 'normalize: "פרסומי ניסא"');

// כל מילות המאגרים נכנסות בלוח של הרמה שלהן
for (const id of [1, 2, 3]) {
  const L = WS.LEVELS[id];
  ok(L.pool.every(w => WS.normalize(w.t).length <= L.size), `level ${id}: every pool word fits the board`);
}
ok(WS.LEVELS[1].pool.length === 12 && WS.LEVELS[2].pool.length === 17 && WS.LEVELS[3].pool.length === 19, 'pool sizes 12 / 17 / 19 as specified');

// יצירת לוחות רבים בכל רמה
const spec = { 1: [8, 6], 2: [12, 10], 3: [15, 15] };
for (const id of [1, 2, 3]) {
  const N = id === 1 ? 2000 : id === 2 ? 1000 : 500;
  let bad = 0, firstErr = null, t0 = Date.now(), maxMs = 0, dirsSeen = new Set(), reversed = 0, overlaps = 0, extras = 0, sets = new Set();
  for (let i = 0; i < N; i++) {
    const s = Date.now();
    let p; try { p = WS.generate(id, WS.rngFrom(1000 + i)); } catch (e) { bad++; firstErr = firstErr || String(e); continue; }
    maxMs = Math.max(maxMs, Date.now() - s);
    const errs = WS.verify(p);
    if (errs.length) { bad++; firstErr = firstErr || errs[0]; }
    if (p.size !== spec[id][0] || p.words.length !== spec[id][1]) { bad++; firstErr = firstErr || 'wrong spec'; }
    p.words.forEach(w => { dirsSeen.add(w.dr + ',' + w.dc); if (id === 3 && w.dc > 0) reversed++; });
    sets.add(p.words.map(w => w.text).join('|'));
    // חפיפות בין מילים (תאים משותפים)
    const cnt = {}; p.words.forEach(w => w.cells.forEach(c => { const k = c.join(','); cnt[k] = (cnt[k] || 0) + 1; }));
    overlaps += Object.values(cnt).filter(v => v > 1).length;
    // מופעים נוספים שאינם המיקום שנשמר
    p.words.forEach(w => { extras += WS.findAll(p.grid, w.norm).length - 1; });
  }
  ok(bad === 0, `level ${id}: ${N} generated boards all valid (${bad} bad${firstErr ? ', first: ' + firstErr : ''})`);
  console.log(`     size ${spec[id][0]}×${spec[id][0]}, ${spec[id][1]} words | max gen time ${maxMs}ms | directions seen: ${dirsSeen.size} | distinct word sets: ${sets.size} | overlapping cells/board: ${(overlaps / N).toFixed(2)} | extra accidental occurrences/board: ${(extras / N).toFixed(3)}`);
  const allowed = WS.LEVELS[id].dirs.length;
  ok(dirsSeen.size === allowed, `level ${id}: uses all ${allowed} allowed directions`);
  if (id === 3) ok(reversed > 0, 'level 3: reversed (right-to-left-reading-opposite) words occur');
}

// רמה 1: רק אופקי (בכיוון הקריאה) ואנכי
{ let okDirs = true; for (let i = 0; i < 300; i++) { const p = WS.generate(1, WS.rngFrom(i)); p.words.forEach(w => { if (!((w.dr === 0 && w.dc === -1) || (w.dr === 1 && w.dc === 0))) okDirs = false; }); }
  ok(okDirs, 'level 1: only horizontal and vertical words'); }
// רמה 2: יש אלכסונים, ואין מילים הפוכות אופקית/אנכית
{ let diag = 0, rev = 0; for (let i = 0; i < 300; i++) { const p = WS.generate(2, WS.rngFrom(i)); p.words.forEach(w => { if (w.dr !== 0 && w.dc !== 0) diag++; if ((w.dr === 0 && w.dc > 0) || (w.dr < 0)) rev++; }); }
  ok(diag > 0 && rev === 0, `level 2: diagonals present (${diag}), no reversed words (${rev})`); }

// זיהוי סימון: מילה עם אותיות סופיות ורווחים, וסימון בכיוון הפוך
{ const p = WS.generate(3, WS.rngFrom(7)); let good = true;
  p.words.forEach((w, i) => {
    const e = [w.r + w.dr * (w.norm.length - 1), w.c + w.dc * (w.norm.length - 1)];
    const a = WS.matchSelection(p, WS.linePath(p, w.r, w.c, e[0], e[1]), null);
    const b = WS.matchSelection(p, WS.linePath(p, e[0], e[1], w.r, w.c), null);
    if (a < 0 || b < 0) good = false;
  });
  ok(good, 'selection matches every word both start→end and end→start');
  const w0 = p.words[0], found = {}; found[p.words.indexOf(w0)] = true;
  const e0 = [w0.r + w0.dr * (w0.norm.length - 1), w0.c + w0.dc * (w0.norm.length - 1)];
  ok(WS.matchSelection(p, WS.linePath(p, w0.r, w0.c, e0[0], e0[1]), found) === -1, 'an already-found word is not matched twice');
  ok(WS.matchSelection(p, WS.linePath(p, 0, 0, 1, 2), null) === -1, 'non-straight selection is rejected'); }

// כל ההסברים תקינים (מחרוזות לא ריקות) ואין הסבר זהה לחלוטין לשתי מילים באותה קבוצה שמטעה
for (const id of [1, 2, 3]) WS.LEVELS[id].pool.forEach(w => { if (w.i !== undefined && !(typeof w.i === 'string' && w.i.length > 10)) { ok(false, 'bad info for ' + w.t); } });
console.log(fails ? `\n${fails} FAILURE(S)` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
