/* תפזורת האוצרות של חנוכה – ליבת המשחק: מאגרי מילים, יצירת לוח ובדיקות. עובד בדפדפן וב-Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WordSearch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- אותיות סופיות: בלוח כל האותיות בצורתן הרגילה, וההשוואה נעשית על צורה מנורמלת ----
  var FINAL = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
  function normalize(s) {
    return String(s).replace(/[\s־\-"'״׳]/g, '').replace(/[ךםןףץ]/g, function (c) { return FINAL[c]; });
  }

  // מילה + הסבר קצר (אופציונלי). מילה בלי "i" מוצגת בלי הסבר.
  function W(t, i) { return i ? { t: t, i: i } : { t: t }; }

  var POOLS = {
    1: [
      W('חנוכה', 'חג של שמונה ימים, שמתחיל בכ״ה בכסלו.'),
      W('נרות', 'בחנוכה מדליקים נרות בכל אחד משמונת הלילות.'),
      W('שמן', 'לפי הגמרא (שבת כא ע״ב), נמצא פך שמן אחד שהספיק להדלקה ליום אחד, והוא דלק שמונה ימים.'),
      W('סביבון', 'משחק מסורתי של חנוכה. על הסביבון מופיעות האותיות נ, ג, ה ו־פ (בחו״ל ש), ראשי תיבות של ״נס גדול היה פה״ (או ״שם״).'),
      W('סופגנייה', 'נהוג לאכול בחנוכה מאכלים מטוגנים בשמן, לזכר נס פך השמן.'),
      W('שמש', 'הנר המיוחד בחנוכייה, שמדליקים ממנו את שאר הנרות.'),
      W('נס', 'הנס שמזכירים בחנוכה: השמן שהספיק ליום אחד דלק שמונה ימים (שבת כא ע״ב).'),
      W('אור', '״כי נר מצוה ותורה אור״ (משלי ו, כג).'),
      W('לביבה', 'מאכל מטוגן בשמן, שנהוג לאכול בחנוכה.'),
      W('זית', 'המנורה במקדש הודלקה בשמן זית זך (שמות כז, כ).'),
      W('מנורה', 'במקדש הייתה מנורה בת שבעה קנים.'),
      W('מכבים', 'כך מכונים החשמונאים, מתתיהו ובניו, שנלחמו ביוונים.')
    ],
    2: [
      W('מתתיהו', 'בתפילת ״על הנסים״: ״בימי מתתיהו בן יוחנן כהן גדול חשמונאי ובניו״.'),
      W('יהודה', 'יהודה המכבי, אחד מבניו של מתתיהו וממנהיגי המרד.'),
      W('חשמונאים', 'משפחת מתתיהו ובניו, שהנהיגו את המרד ביוונים.'),
      W('מודיעין', 'העיר שבה התגורר מתתיהו, ומשם יצא המרד.'),
      W('אנטיוכוס', 'שם של מלך יווני שבימיו אירעו מאורעות חנוכה.'),
      W('מקדש', 'בית המקדש בירושלים, שבו הייתה המנורה.'),
      W('מזבח', 'במקדש היה מזבח שעליו הקריבו קרבנות.'),
      W('פך השמן', 'לפי הגמרא (שבת כא ע״ב): פך אחד, חתום בחותמו של כהן גדול, ובו שמן להדלקה ליום אחד.'),
      W('כהנים', 'מתתיהו ובניו היו כהנים.'),
      W('הלל', 'לפי הגמרא (שבת כא ע״ב), קבעו את ימי החנוכה ״בהלל והודאה״.'),
      W('הודאה', 'לפי הגמרא (שבת כא ע״ב): ״קבעום ועשאום ימים טובים בהלל והודאה״.'),
      W('גבורה', 'בתפילת ״על הנסים״ מודים על כך ש״מסרת גיבורים ביד חלשים, ורבים ביד מעטים״.'),
      W('טהרה', 'בתפילת ״על הנסים״: ״ופנו את היכלך, וטיהרו את מקדשך״.'),
      W('יונתן', 'אחד מבניו של מתתיהו החשמונאי.'),
      W('אלעזר', 'אחד מבניו של מתתיהו החשמונאי.'),
      W('שמעון', 'אחד מבניו של מתתיהו החשמונאי.'),
      W('יוחנן', 'אחד מבניו של מתתיהו, ואביו של מתתיהו נקרא גם הוא יוחנן (״מתתיהו בן יוחנן״).')
    ],
    3: [
      W('אלכסנדר', 'אלכסנדר מוקדון, שכבש ממלכות רבות והפיץ את התרבות היוונית במזרח.'),
      W('סלאוקוס', 'מייסד השושלת הסלאוקית, ששלטה בארץ ישראל בימי המרד.'),
      W('תלמי', 'שם מלכי השושלת היוונית ששלטה במצרים.'),
      W('יאסון', 'כהן גדול בירושלים בתקופה שקדמה למרד החשמונאים, שהיה מקורב לתרבות היוונית.'),
      W('מנלאוס', 'כהן גדול בירושלים בתקופה שקדמה למרד החשמונאים.'),
      W('יהויריב', 'אחת ממשמרות הכהונה (דברי הימים א׳ כד, ז).'),
      W('חקרא', 'המצודה שבנו היוונים בירושלים (נזכרת במגילת תענית).'),
      W('בדיל', 'לפי הגמרא (מנחות כח ע״ב), החשמונאים הכינו מנורה ממוטות ברזל וציפו אותם בבדיל.'),
      W('הלניזציה', 'ההשפעה של התרבות והשפה היוונית על העמים שנכבשו אחרי אלכסנדר מוקדון.'),
      W('חנוכת המזבח'),
      W('פרסומי ניסא', 'מטרת הדלקת נרות חנוכה היא לפרסם את הנס.'),
      W('מעוז צור', 'פיוט שנהוג לשיר אחרי הדלקת נרות חנוכה.'),
      W('בית שמאי', 'לפי בית שמאי, בלילה הראשון מדליקים שמונה נרות ובכל לילה מפחיתים נר (שבת כא ע״ב).'),
      W('בית הלל', 'לפי בית הלל, בלילה הראשון מדליקים נר אחד ובכל לילה מוסיפים נר, וכך נוהגים (שבת כא ע״ב).'),
      W('על הנסים', 'תפילה שמוסיפים בחנוכה בתפילת העמידה ובברכת המזון, ובה מודים על הניסים.'),
      W('מהדרין', 'בגמרא (שבת כא ע״ב): ״מהדרין — נר לכל אחד ואחד״.'),
      W('בית חורון', 'מקום בארץ ישראל שבו נערכו קרבות בימי המרד של החשמונאים.'),
      W('אמאוס', 'מקום בארץ ישראל שבו נערכו קרבות בימי המרד של החשמונאים.'),
      W('בית צור', 'מקום בארץ ישראל שבו נערכו קרבות בימי המרד של החשמונאים.')
    ]
  };

  // כיוונים כ-[dr, dc]. dc שלילי = שמאלה על המסך = כיוון הקריאה בעברית.
  var D_RTL = [0, -1], D_LTR = [0, 1], D_DOWN = [1, 0], D_UP = [-1, 0];
  var D_DL = [1, -1], D_DR = [1, 1], D_UL = [-1, -1], D_UR = [-1, 1];
  var LEVELS = {
    1: { id: 1, name: 'מתחילים', size: 8, count: 6, dirs: [D_RTL, D_DOWN], pool: POOLS[1] },
    2: { id: 2, name: 'מתקדמים', size: 12, count: 10, dirs: [D_RTL, D_DOWN, D_DL, D_DR], pool: POOLS[2] },
    3: { id: 3, name: 'אלופים', size: 15, count: 15, dirs: [D_RTL, D_LTR, D_DOWN, D_UP, D_DL, D_DR, D_UL, D_UR], pool: POOLS[3] }
  };
  var ALL_DIRS = [D_RTL, D_LTR, D_DOWN, D_UP, D_DL, D_DR, D_UL, D_UR];

  // אותיות מילוי (ללא סופיות), עם משקל לפי שכיחות
  var FILL = 'ו י ה ל מ ר ת א נ ש ב כ ע ד פ ח ק ס ט ז ג צ'.split(' ');
  var FILL_W = [8, 8, 8, 6, 6, 6, 6, 6, 5, 5, 5, 4, 4, 3, 3, 3, 2, 2, 1.5, 1.5, 1.5, 1.5];
  var FILL_TOTAL = FILL_W.reduce(function (a, b) { return a + b; }, 0);

  function rngFrom(seed) { // mulberry32 – לבדיקות עם זרע קבוע
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function reverse(s) { return s.split('').reverse().join(''); }
  function randomFill(rnd) {
    var r = rnd() * FILL_TOTAL;
    for (var i = 0; i < FILL.length; i++) { if ((r -= FILL_W[i]) < 0) return FILL[i]; }
    return FILL[0];
  }

  // בחירת מילים: ללא מילה שמוכלת (גם הפוך) במילה אחרת בסט, ובאורך שנכנס בלוח
  function pickWords(level, rnd) {
    var pool = level.pool.map(function (w) { return { text: w.t, norm: normalize(w.t), info: w.i || '' }; })
      .filter(function (w) { return w.norm.length <= level.size; });
    for (var tries = 0; tries < 200; tries++) {
      var pick = shuffle(pool, rnd).slice(0, level.count), bad = false;
      for (var i = 0; i < pick.length && !bad; i++) {
        for (var j = 0; j < pick.length; j++) {
          if (i === j) continue;
          if (pick[j].norm.indexOf(pick[i].norm) >= 0 || pick[j].norm.indexOf(reverse(pick[i].norm)) >= 0) { bad = true; break; }
        }
      }
      if (!bad) return pick;
    }
    throw new Error('pickWords failed');
  }

  function pathOf(r, c, dr, dc, len) {
    var p = [];
    for (var k = 0; k < len; k++) p.push([r + dr * k, c + dc * k]);
    return p;
  }

  function placeAll(words, level, rnd) {
    var n = level.size, grid = [], r, c;
    for (r = 0; r < n; r++) { grid.push([]); for (c = 0; c < n; c++) grid[r].push(null); }
    var order = words.slice().sort(function (a, b) { return b.norm.length - a.norm.length || rnd() - .5; });
    var placed = [];
    for (var wi = 0; wi < order.length; wi++) {
      var w = order[wi], len = w.norm.length, cands = [];
      for (var di = 0; di < level.dirs.length; di++) {
        var dr = level.dirs[di][0], dc = level.dirs[di][1];
        for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
          var er = r + dr * (len - 1), ec = c + dc * (len - 1);
          if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
          var ok = true, overlap = 0;
          for (var k = 0; k < len; k++) {
            var cell = grid[r + dr * k][c + dc * k];
            if (cell === null) continue;
            if (cell === w.norm[k]) overlap++; else { ok = false; break; }
          }
          if (ok && overlap < len) cands.push({ r: r, c: c, dr: dr, dc: dc, overlap: overlap });
        }
      }
      if (!cands.length) return null;
      // מעדיפים מיקומים עם חפיפה קטנה (לוח פחות "דחוס"), אך לא פוסלים חפיפה
      var low = cands.filter(function (x) { return x.overlap <= 1; });
      var use = low.length && rnd() < 0.85 ? low : cands;
      var ch = use[Math.floor(rnd() * use.length)];
      for (var q = 0; q < len; q++) grid[ch.r + ch.dr * q][ch.c + ch.dc * q] = w.norm[q];
      placed.push({ text: w.text, norm: w.norm, info: w.info, r: ch.r, c: ch.c, dr: ch.dr, dc: ch.dc,
                    cells: pathOf(ch.r, ch.c, ch.dr, ch.dc, len) });
    }
    return { grid: grid, placed: placed };
  }

  // כל המופעים של מילה בלוח (בכל 8 הכיוונים)
  function findAll(grid, norm) {
    var n = grid.length, out = [], len = norm.length;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      for (var d = 0; d < ALL_DIRS.length; d++) {
        var dr = ALL_DIRS[d][0], dc = ALL_DIRS[d][1];
        var er = r + dr * (len - 1), ec = c + dc * (len - 1);
        if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
        var ok = true;
        for (var k = 0; k < len; k++) if (grid[r + dr * k][c + dc * k] !== norm[k]) { ok = false; break; }
        if (ok) out.push({ r: r, c: c, dr: dr, dc: dc });
      }
    }
    return out;
  }

  function samePath(a, b, len) { // אותו מסלול (גם אם נקרא בכיוון ההפוך)
    var ea = [a.r + a.dr * (len - 1), a.c + a.dc * (len - 1)], eb = [b.r + b.dr * (len - 1), b.c + b.dc * (len - 1)];
    return (a.r === b.r && a.c === b.c && ea[0] === eb[0] && ea[1] === eb[1]) ||
           (a.r === eb[0] && a.c === eb[1] && ea[0] === b.r && ea[1] === b.c);
  }

  function generate(levelId, rnd) {
    rnd = rnd || Math.random;
    var level = LEVELS[levelId];
    if (!level) throw new Error('unknown level ' + levelId);
    var best = null, bestExtras = 0;
    for (var attempt = 0; attempt < 300; attempt++) {
      var words = pickWords(level, rnd), res = null;
      for (var t = 0; t < 30 && !res; t++) res = placeAll(words, level, rnd);
      if (!res) continue;
      var grid = res.grid, n = level.size, r, c;
      var locked = {};
      res.placed.forEach(function (w) { w.cells.forEach(function (p) { locked[p[0] + ',' + p[1]] = true; }); });
      for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (grid[r][c] === null) grid[r][c] = randomFill(rnd);
      // מנסים להימנע ממופעים מקריים נוספים של המילים (לוח ברור יותר)
      for (var fix = 0; fix < 120; fix++) {
        var dirty = false;
        res.placed.forEach(function (w) {
          findAll(grid, w.norm).forEach(function (o) {
            if (samePath(o, w, w.norm.length)) return;
            var cells = pathOf(o.r, o.c, o.dr, o.dc, w.norm.length).filter(function (p) { return !locked[p[0] + ',' + p[1]]; });
            if (!cells.length) return;
            var p = cells[Math.floor(rnd() * cells.length)];
            grid[p[0]][p[1]] = randomFill(rnd); dirty = true;
          });
        });
        if (!dirty) break;
      }
      var extras = 0;
      res.placed.forEach(function (w) { extras += findAll(grid, w.norm).length - 1; });
      var cand = { level: level.id, size: n, grid: grid, words: res.placed.sort(function (a, b) { return a.text < b.text ? -1 : 1; }), dirs: level.dirs };
      if (extras === 0) return cand;
      if (!best || extras < bestExtras) { best = cand; bestExtras = extras; }
      if (attempt >= 60) return best;
    }
    if (best) return best;
    throw new Error('generate failed for level ' + levelId);
  }

  // האותיות לאורך קו בין שני תאים (או null אם אינם על קו ישר)
  function linePath(puz, r0, c0, r1, c1) {
    var dr = r1 - r0, dc = c1 - c0, adr = Math.abs(dr), adc = Math.abs(dc);
    if (!(adr === 0 || adc === 0 || adr === adc) || (adr === 0 && adc === 0)) return null;
    var len = Math.max(adr, adc) + 1, sr = Math.sign(dr), sc = Math.sign(dc);
    return pathOf(r0, c0, sr, sc, len);
  }
  // בדיקת סימון: מחזיר אינדקס מילה שטרם נמצאה שהסימון תואם לה (בכל כיוון קריאה), או -1
  function matchSelection(puz, path, foundIdx) {
    if (!path || path.length < 2) return -1;
    var s = path.map(function (p) { return puz.grid[p[0]][p[1]]; }).join(''), rs = reverse(s);
    for (var i = 0; i < puz.words.length; i++) {
      if (foundIdx && foundIdx[i]) continue;
      if (puz.words[i].norm === s || puz.words[i].norm === rs) return i;
    }
    return -1;
  }

  // בדיקת תקינות מלאה ללוח שנוצר. מחזיר רשימת שגיאות (ריקה = תקין).
  function verify(puz) {
    var errs = [], level = LEVELS[puz.level], n = level.size;
    if (puz.size !== n || puz.grid.length !== n) errs.push('bad size');
    puz.grid.forEach(function (row, r) {
      if (row.length !== n) errs.push('bad row ' + r);
      row.forEach(function (ch, c) { if (!/^[א-ת]$/.test(ch) || FINAL[ch]) errs.push('bad letter at ' + r + ',' + c + ': ' + ch); });
    });
    if (puz.words.length !== level.count) errs.push('word count ' + puz.words.length);
    var texts = {};
    puz.words.forEach(function (w, i) {
      if (texts[w.text]) errs.push('duplicate word ' + w.text); texts[w.text] = 1;
      if (!level.pool.some(function (p) { return p.t === w.text; })) errs.push('word not in pool: ' + w.text);
      if (w.norm !== normalize(w.text)) errs.push('norm mismatch ' + w.text);
      if (!level.dirs.some(function (d) { return d[0] === w.dr && d[1] === w.dc; })) errs.push('direction not allowed for ' + w.text);
      var path = pathOf(w.r, w.c, w.dr, w.dc, w.norm.length);
      path.forEach(function (p, k) {
        if (p[0] < 0 || p[0] >= n || p[1] < 0 || p[1] >= n) { errs.push('out of bounds ' + w.text); return; }
        if (puz.grid[p[0]][p[1]] !== w.norm[k]) errs.push('letter mismatch in ' + w.text + ' at ' + k);
      });
      // חיפוש בלתי תלוי: המילה חייבת להימצא בלוח, והמיקום שנשמר הוא אחד מהמופעים
      var occ = findAll(puz.grid, w.norm);
      if (!occ.length) errs.push('word not findable: ' + w.text);
      else if (!occ.some(function (o) { return samePath(o, w, w.norm.length); })) errs.push('placed path not found: ' + w.text);
      // בדיקה שדרך ה-API של המשחק (סימון קצה לקצה) המילה מזוהה
      var line = linePath(puz, w.r, w.c, w.r + w.dr * (w.norm.length - 1), w.c + w.dc * (w.norm.length - 1));
      if (w.norm.length > 1 && matchSelection(puz, line, null) < 0) errs.push('selection not matched: ' + w.text);
      puz.words.forEach(function (o, j) {
        if (i !== j && (o.norm.indexOf(w.norm) >= 0 || o.norm.indexOf(reverse(w.norm)) >= 0)) errs.push('substring clash ' + w.text + ' / ' + o.text);
      });
    });
    // חפיפה: כל תא משותף חייב להיות באותה אות (מובטח ע"י התאמת האות לעיל), ללא כפילות מילים
    return errs;
  }

  return { LEVELS: LEVELS, normalize: normalize, generate: generate, verify: verify, findAll: findAll,
           linePath: linePath, matchSelection: matchSelection, rngFrom: rngFrom, reverse: reverse };
});
