/* מאפיית הסופגניות – משחק היצירה החופשית: ליבה טהורה (ללא DOM).
   נטען גם בדפדפן (window.BakeryCore) וגם ב-Node (require) לבדיקות: tests/bakery-game.test.js.

   כאן: קטלוג הנכסים (מתוך assets/bakery/game/art/assets.json), הסכמה של סופגנייה ושל מגש, פקודות עריכה,
   ביטול/שחזור, מיקום ופיזור קישוטים, פריסת כלי ההגשה, פריסת דף הגזירה בקנה מידה פיזי, ומתמטיקת הצביעה (על מערך פיקסלים).
   אין כאן טעינת תמונות או ציור; אלה ב-render.js. הממשק ב-game.js.

   ===== סכמת סופגנייה (DonutState, גרסה 1) =====
   {
     v: 1,
     id: 'd3',                                   // מזהה ייחודי בתוך הסשן
     shape: 'round' | 'heart' | 'mini' | 'ring', // מפתח ב-assets.json → bases
     dough:   { id: 'classic' | <doughColors.id> | 'custom', color: null | '#rrggbb' },   // classic = האיור המקורי (color: null)
     coating: { mode: 'none' | 'plain' | 'special',
                id:  <COATING_COLORS.id> | 'custom' | null,    // mode=plain: מזהה צבע קבוע (או custom)
                color: '#rrggbb' | null,                      // mode=plain: הצבע בפועל
                assetId: <coatings[shape].id> | null },       // mode=special: ציפוי מוכן עם קישוטים מוטמעים (predecorated)
     decorations: [ { id: 'k7', assetId: <decorations.id>, x: 0..1, y: 0..1, rotation: מעלות, scale: מכפיל, color: null | '#rrggbb' } ]
   }
   קואורדינטות: x,y הם מרכז הקישוט, מנורמלים לקנבס האיור 600×600 (אותו origin של הבסיס והציפוי). מותר מעט מחוץ לטווח
   (קישוט גדול שבולט מהבצק לא נחתך). גודל הקישוט = suggestedWidthOn600Canvas × scale. rotation בכיוון השעון.
   סדר השכבות: בסיס (בצק) ← ציפוי ← קישוטים לפי סדר המערך (האחרון למעלה). אותו assetId יכול להופיע כמה פעמים.
   ציפוי special הוא איור אחד שהקישוטים מצוירים בתוכו; הוא אינו נספר כקישוטים ואינו נצבע (רק פס הבצק בדונאטס, ראו render.js).

   ===== סכמת מגש (TrayState) =====
   { v: 1, serving: 'tray' | 'stand' | 'box', items: [DonutState, ...] }   // עד MAX_TRAY פריטים, הסדר = סדר המקומות ב-serving.json

   ===== הרחבה עתידית (מצב "הזמנות מהלקוחות") =====
   המצב העתידי ישתמש באותו עורך ובאותם מזהים. summarize(state) מחזיר תיאור יציב (צורה, מזהה בצק, מצב/מזהה ציפוי,
   ספירת קישוטים לפי assetId ולפי קטגוריה) שעליו אפשר יהיה לבנות בדיקת הזמנה. אין כאן בדיקת הזמנות, מאגר הזמנות או ניקוד. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BakeryCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SCHEMA = 1;
  var MAX_TRAY = 6;
  var HISTORY_LIMIT = 60;
  var MAX_DECOS = 80;                    // תקרה סבירה לסופגנייה אחת (ביצועים ונוחות)
  var ART = 600;                         // קנבס האיור
  var FULL_DOUGH = 512;                  // רוחב הבצק של סופגנייה גדולה בקנבס (round/heart/ring), בסיס לקנה המידה במגש

  /* גאומטריה לכל צורה, בקואורדינטות הקנבס 600×600. top = אליפסת המשטח העליון (שם מניחים קישוטים),
     hole = החור בדונאטס, mm = רוחב הבצק בהדפסה (נמדד בדף 01-bases.pdf ב-300DPI: עגולה 53.3, לב 46.4, מיני 31.1, דונאטס 53). */
  /* צלחת העבודה בעורך: החלק העליון של איור המעמד (serving/stand). הסופגנייה נחה עליה בנקודת המקום היחיד של המעמד
     (serving.json → stand.slots["1"]), ולכן היחס בין הצלחת לסופגנייה זהה לזה שבמעמד. widthUnits = רוחב הצלחת ביחידות הקנבס
     (גודל קבוע לכל הצורות, כך שמיני נראית קטנה יותר באופן טבעי); cropBottom = היכן מסתיימת הצלחת ומתחילה רגל המעמד. */
  var PLATE = { serving: 'stand', widthUnits: 625, cropBottom: 0.735, fadeFrom: 0.70 };
  /* התחום האנכי שהעורך מתאים למשטח (ביחידות הקנבס): מעט מעל ראש הבצק ועד תחתית הבצק / תחתית הצלחת. */
  var STAGE_FIT = { top: 70, doughBottom: 565, plateBottom: 645, width: 560 };
  var GEOM = {
    round: { top: { cx: 300, cy: 238, rx: 200, ry: 92 }, mm: 53.3 },
    heart: { top: { cx: 300, cy: 262, rx: 178, ry: 96 }, mm: 46.4 },
    mini:  { top: { cx: 299, cy: 330, rx: 118, ry: 46 }, mm: 31.1 },
    ring:  { top: { cx: 300, cy: 290, rx: 222, ry: 186 }, hole: { cx: 300, cy: 299, rx: 84, ry: 62 }, mm: 53 }
  };

  /* פלטת הציפוי: מזהים קבועים. asset = ציפוי חלק מקורי עם אותו גוון (משמש ישירות כשהוא קיים בצורה). */
  var COATING_COLORS = [
    { id: 'chocolate',  label: 'שוקולד', color: '#86401f', asset: 'chocolate' },
    { id: 'strawberry', label: 'תות',    color: '#f478a6', asset: 'strawberry' },
    { id: 'vanilla',    label: 'וניל',   color: '#f3e1b9', asset: 'vanilla' },
    { id: 'caramel',    label: 'קרמל',   color: '#d89330', asset: 'caramel' },
    { id: 'pistachio',  label: 'פיסטוק', color: '#a9be42', asset: 'pistachio' },
    { id: 'purple',     label: 'סגול',   color: '#ae83d2', asset: 'purple' },
    { id: 'blue',       label: 'תכלת',   color: '#69bddc', asset: null },
    { id: 'red',        label: 'אדום',   color: '#db4054', asset: null },
    { id: 'yellow',     label: 'צהוב',   color: '#efc64e', asset: null },
    { id: 'turquoise',  label: 'טורקיז', color: '#56c7b7', asset: null },
    { id: 'white',      label: 'לבן',    color: '#f5f2ef', asset: null },
    { id: 'dark',       label: 'שוקולד מריר', color: '#573d42', asset: null }
  ];
  /* צבע הבצק בממשק: מהמניפסט (doughColors). classic מוצג כאיור המקורי, ללא עיבוד. */

  /* קטגוריות הקישוטים: הסדר והשמות בממשק. המזהים הם category במניפסט. */
  var CATEGORIES = [
    { id: 'fruit', label: 'פירות' },
    { id: 'sweets', label: 'ממתקים' },
    { id: 'chocolate_cookies', label: 'שוקולד ועוגיות' },
    { id: 'nuts', label: 'אגוזים' },
    { id: 'sprinkles', label: 'סוכריות' },
    { id: 'creams', label: 'קצפות ומילויים' },
    { id: 'drizzles', label: 'זילופים' }
  ];
  /* קישוטים שאפשר לצבוע (קצפות בהירות, זילופים, לבבות, כוכבים, סוכריות, מרשמלו). פירות, אגוזים, עוגיות ושוקולד נשארים טבעיים. */
  var TINTABLE = /^(cream_vanilla|cream_pink|custard|drizzle_vanilla|drizzle_pink|heart_white|heart_light_pink|heart_pink|star_|candy_|marshmallow_|sugar_heart_|sprinkle_)/;
  /* קישוטים "שטוחים וגדולים" שמונחים במרכז המשטח העליון (ולא בפיזור). */
  var CENTERED = { creams: 1, drizzles: 1 };

  /* ---------- כלים ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function round4(v) { return Math.round(v * 10000) / 10000; }
  function isHex(c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c); }
  function normHex(c) { return isHex(c) ? c.toLowerCase() : null; }
  function hexToRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function luma(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  /* מחולל אקראי דטרמיניסטי (לבדיקות ולשחזור) */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  var uidN = 0;
  function uid(p) { uidN += 1; return (p || 'k') + uidN.toString(36) + Math.floor(Math.random() * 1296).toString(36); }

  /* ---------- קטלוג ---------- */
  function buildCatalog(m) {
    if (!m || !m.bases || !m.coatings || !m.decorations) throw new Error('assets.json לא תקין');
    var cat = { canvas: m.canvas || [ART, ART], shapes: [], bases: m.bases, coatings: {}, coatingList: m.coatings, decorations: {}, decoList: m.decorations,
      byCategory: {}, dough: [], categories: [] };
    ['round', 'heart', 'mini', 'ring'].forEach(function (s) { if (m.bases[s]) cat.shapes.push(s); });
    cat.shapes.forEach(function (s) {
      cat.coatings[s] = {};
      (m.coatings[s] || []).forEach(function (c) { cat.coatings[s][c.id] = c; });
    });
    m.decorations.forEach(function (d) {
      cat.decorations[d.id] = d;
      (cat.byCategory[d.category] = cat.byCategory[d.category] || []).push(d);
    });
    cat.categories = CATEGORIES.filter(function (c) { return cat.byCategory[c.id]; });
    cat.dough = (m.doughColors || []).map(function (d) { return { id: d.id, label: d.label, color: d.id === 'classic' ? null : normHex(d.targetColor) }; });
    if (!cat.dough.length || cat.dough[0].id !== 'classic') cat.dough.unshift({ id: 'classic', label: 'קלאסי', color: null });
    return cat;
  }
  function doughBounds(cat, shape) { var b = cat.bases[shape].bounds; return { x0: b[0], y0: b[1], x1: b[2], y1: b[3], w: b[2] - b[0], h: b[3] - b[1], cx: (b[0] + b[2]) / 2 }; }
  function specialCoatings(cat, shape) { return (cat.coatingList[shape] || []).filter(function (c) { return c.predecorated; }); }
  function plainCoatings(cat, shape) { return (cat.coatingList[shape] || []).filter(function (c) { return !c.predecorated; }); }
  function coatingColor(id) { for (var i = 0; i < COATING_COLORS.length; i++) if (COATING_COLORS[i].id === id) return COATING_COLORS[i]; return null; }
  function doughColor(cat, id) { for (var i = 0; i < cat.dough.length; i++) if (cat.dough[i].id === id) return cat.dough[i]; return null; }
  function isTintable(assetId) { return TINTABLE.test(assetId); }
  function decoWidth(cat, d) { var a = cat.decorations[d.assetId]; return (a ? a.suggestedWidthOn600Canvas : 80) * d.scale; }
  function decoSize(cat, d) {
    var a = cat.decorations[d.assetId], w = decoWidth(cat, d), ns = a ? a.nativeSize : [1, 1];
    return { w: w, h: w * ns[1] / ns[0] };
  }

  /* ---------- סופגנייה ---------- */
  function newDonut(cat, opts) {
    opts = opts || {};
    return {
      v: SCHEMA, id: opts.id || uid('d'),
      shape: opts.shape && cat.bases[opts.shape] ? opts.shape : 'round',
      dough: { id: 'classic', color: null },
      coating: { mode: 'none', id: 'strawberry', color: coatingColor('strawberry').color, assetId: null },   // מתחילים בלי ציפוי; "חלק" ייתן תות
      decorations: []
    };
  }

  /* ציפוי מוכן → הגוון החלק הקרוב (לשינוי צורה כשאין את הציפוי המוכן בצורה החדשה) */
  function plainFromSpecial(assetId) {
    if (/^chocolate/.test(assetId)) return 'chocolate';
    if (/^pistachio/.test(assetId)) return 'pistachio';
    if (/^pink/.test(assetId)) return 'strawberry';
    if (/^strawberry/.test(assetId)) return 'strawberry';
    return 'vanilla';
  }

  /* איך מציירים את הציפוי בפועל: none / asset (קובץ מקורי ללא צביעה) / recolor (צביעת ציפוי חלק תואם) */
  function resolveCoating(cat, shape, coating) {
    var have = cat.coatings[shape] || {};
    if (!coating || coating.mode === 'none') return { kind: 'none' };
    if (coating.mode === 'special') {
      if (coating.assetId && have[coating.assetId]) return { kind: 'asset', assetId: coating.assetId };
      return resolveCoating(cat, shape, { mode: 'plain', id: plainFromSpecial(coating.assetId || ''), color: coatingColor(plainFromSpecial(coating.assetId || '')).color });
    }
    var preset = coatingColor(coating.id), color = normHex(coating.color) || (preset && preset.color) || '#f478a6';
    if (preset && coating.id !== 'custom' && preset.asset && have[preset.asset] && !have[preset.asset].predecorated && (!coating.color || normHex(coating.color) === preset.color))
      return { kind: 'asset', assetId: preset.asset };
    /* מקור לצביעה: ציפוי תות (טווח בהירות רחב) לרוב הגוונים, ציפוי וניל לגוונים בהירים מאוד (צללים רכים יותר) */
    var rgb = hexToRgb(color), light = luma(rgb[0], rgb[1], rgb[2]) > 200;
    var src = light && have.vanilla ? 'vanilla' : have.strawberry ? 'strawberry' : plainCoatings(cat, shape)[0].id;
    return { kind: 'recolor', assetId: src, color: color };
  }

  /* מיפוי נקודה בין צורות: יחסית לאליפסת המשטח העליון. בדונאטס – דחיפה החוצה מהחור. */
  function mapPoint(from, to, x, y) {
    var a = GEOM[from].top, b = GEOM[to].top;
    var u = (x * ART - a.cx) / a.rx, v = (y * ART - a.cy) / a.ry;
    var p = { x: (b.cx + u * b.rx) / ART, y: (b.cy + v * b.ry) / ART };
    return to === 'ring' ? avoidHole(p.x, p.y, 0) : p;
  }
  function inHole(shape, x, y, pad) {
    var h = GEOM[shape].hole; if (!h) return false;
    var dx = (x * ART - h.cx) / (h.rx + (pad || 0)), dy = (y * ART - h.cy) / (h.ry + (pad || 0));
    return dx * dx + dy * dy < 1;
  }
  function avoidHole(x, y, pad) {
    var h = GEOM.ring.hole, px = x * ART - h.cx, py = y * ART - h.cy;
    var rx = h.rx + (pad || 0) + 10, ry = h.ry + (pad || 0) + 10, d = Math.sqrt((px * px) / (rx * rx) + (py * py) / (ry * ry));
    if (d >= 1) return { x: x, y: y };
    if (d < 1e-3) { px = 0; py = -1; d = 1 / ry; }
    return { x: (h.cx + px / d) / ART, y: (h.cy + py / d) / ART };
  }
  function inTop(shape, x, y, margin) {
    var t = GEOM[shape].top, m = margin || 0;
    var dx = (x * ART - t.cx) / Math.max(10, t.rx - m), dy = (y * ART - t.cy) / Math.max(10, t.ry - m * 0.45);
    return dx * dx + dy * dy <= 1;
  }

  /* דגימת נקודה פנויה על המשטח העליון: הנקודה הרחוקה ביותר מהקישוטים הקיימים (מתוך מועמדים אקראיים). */
  function freeSpot(cat, st, size, rand, tries) {
    var g = GEOM[st.shape], t = g.top, best = null, bestD = -1, n = tries || 36, margin = Math.min(size * 0.5, t.rx * 0.45);
    for (var i = 0; i < n * 4 && i < 400; i++) {
      var ang = rand() * Math.PI * 2, r = Math.sqrt(rand());
      var x = (t.cx + Math.cos(ang) * r * (t.rx - margin)) / ART, y = (t.cy + Math.sin(ang) * r * Math.max(8, t.ry - margin * 0.45)) / ART;
      if (inHole(st.shape, x, y, size * 0.45)) continue;
      var dmin = 1e9;
      st.decorations.forEach(function (d) { var dx = (d.x - x) * ART, dy = (d.y - y) * ART; dmin = Math.min(dmin, Math.sqrt(dx * dx + dy * dy)); });
      if (dmin > bestD) { bestD = dmin; best = { x: x, y: y }; }
      if (best && i >= n && bestD > size) break;
    }
    return best || { x: t.cx / ART, y: t.cy / ART };
  }

  function shapeFactor(shape) { return GEOM[shape].top.rx / GEOM.round.top.rx; }

  /* ---------- פקודות (משנות את האובייקט שהועבר; ה-Editor מעביר עותק ושומר היסטוריה) ---------- */
  var ops = {
    setShape: function (cat, st, shape) {
      if (!cat.bases[shape] || st.shape === shape) return { changed: false };
      var from = st.shape, notice = null, k = shapeFactor(shape) / shapeFactor(from);
      if (st.coating.mode === 'special' && !(cat.coatings[shape] || {})[st.coating.assetId]) {
        var pid = plainFromSpecial(st.coating.assetId);
        st.coating = { mode: 'plain', id: pid, color: coatingColor(pid).color, assetId: null };
        notice = 'special-fallback';
      }
      st.decorations.forEach(function (d) {
        var p = mapPoint(from, shape, d.x, d.y);
        d.x = round4(p.x); d.y = round4(p.y); d.scale = round4(clamp(d.scale * k, 0.3, 2.6));
      });
      st.shape = shape;
      return { changed: true, notice: notice };
    },
    setDough: function (cat, st, id, color) {
      var preset = doughColor(cat, id), c = id === 'custom' ? normHex(color) : preset ? preset.color : null;
      if (id === 'custom' && !c) return { changed: false };
      if (!preset && id !== 'custom') return { changed: false };
      if (st.dough.id === id && st.dough.color === c) return { changed: false };
      st.dough = { id: id, color: c };
      return { changed: true };
    },
    setCoatingNone: function (cat, st) {
      if (st.coating.mode === 'none') return { changed: false };
      st.coating = { mode: 'none', id: st.coating.id || null, color: st.coating.color || null, assetId: null };   // הגוון נשמר לחזרה לציפוי חלק
      return { changed: true };
    },
    setCoatingPlain: function (cat, st, id, color) {
      var preset = coatingColor(id), c = id === 'custom' ? normHex(color) : preset ? preset.color : null;
      if (!id && st.coating.color) { id = st.coating.id || 'custom'; c = st.coating.color; }       // "חלק" בלי צבע = הגוון האחרון
      if (!c) { id = 'strawberry'; c = coatingColor('strawberry').color; }
      if (st.coating.mode === 'plain' && st.coating.id === id && st.coating.color === c) return { changed: false };
      st.coating = { mode: 'plain', id: id, color: c, assetId: null };
      return { changed: true };
    },
    setCoatingSpecial: function (cat, st, assetId) {
      var c = (cat.coatings[st.shape] || {})[assetId];
      if (!c || !c.predecorated) return { changed: false };
      if (st.coating.mode === 'special' && st.coating.assetId === assetId) return { changed: false };
      st.coating = { mode: 'special', id: st.coating.id || null, color: st.coating.color || null, assetId: assetId };
      return { changed: true };
    },
    addDecoration: function (cat, st, assetId, at, rand) {
      var a = cat.decorations[assetId]; if (!a) return { changed: false };
      if (st.decorations.length >= MAX_DECOS) return { changed: false, reason: 'full' };
      var d = { id: uid('k'), assetId: assetId, x: 0.5, y: 0.4, rotation: 0, scale: round4(clamp(shapeFactor(st.shape), 0.45, 1)), color: null };
      var size = decoWidth(cat, d);
      if (at) { d.x = round4(clamp(at.x, -0.1, 1.1)); d.y = round4(clamp(at.y, -0.1, 1.1)); }
      else if (CENTERED[a.category]) {
        var t = GEOM[st.shape].top, same = st.decorations.filter(function (o) { var oa = cat.decorations[o.assetId]; return oa && CENTERED[oa.category]; }).length;
        var p = { x: (t.cx + [0, -0.35, 0.35, 0, -0.2, 0.2][same % 6] * t.rx) / ART, y: (t.cy - t.ry * (st.shape === 'ring' ? 0.62 : 0.25) + [0, 0.2, 0.2, 0.45, 0.5, 0.5][same % 6] * t.ry) / ART };
        d.x = round4(p.x); d.y = round4(p.y);
      } else {
        var s = freeSpot(cat, st, size, rand || Math.random);
        d.x = round4(s.x); d.y = round4(s.y);
        d.rotation = Math.round(((rand || Math.random)() - 0.5) * 30);
      }
      st.decorations.push(d);
      return { changed: true, id: d.id };
    },
    moveDecoration: function (cat, st, id, x, y) {
      var d = find(st, id); if (!d) return { changed: false };
      x = round4(clamp(x, -0.1, 1.1)); y = round4(clamp(y, -0.1, 1.1));
      if (d.x === x && d.y === y) return { changed: false };
      d.x = x; d.y = y; return { changed: true };
    },
    transformDecoration: function (cat, st, id, t) {
      var d = find(st, id); if (!d) return { changed: false };
      var r = d.rotation, s = d.scale;
      if (t.rotation != null) r = t.rotation;
      if (t.rotate) r = r + t.rotate;
      r = ((Math.round(r) % 360) + 540) % 360 - 180;
      if (t.scale != null) s = t.scale;
      if (t.scaleBy) s = s * t.scaleBy;
      s = round4(clamp(s, 0.3, 2.6));
      if (r === d.rotation && s === d.scale) return { changed: false };
      d.rotation = r; d.scale = s; return { changed: true };
    },
    setDecorationColor: function (cat, st, id, color) {
      var d = find(st, id); if (!d || !isTintable(d.assetId)) return { changed: false };
      var c = color ? normHex(color) : null; if (color && !c) return { changed: false };
      if (d.color === c) return { changed: false };
      d.color = c; return { changed: true };
    },
    removeDecoration: function (cat, st, id) {
      var i = indexOf(st, id); if (i < 0) return { changed: false };
      st.decorations.splice(i, 1); return { changed: true };
    },
    duplicateDecoration: function (cat, st, id) {
      var d = find(st, id); if (!d || st.decorations.length >= MAX_DECOS) return { changed: false };
      var c = clone(d); c.id = uid('k'); c.x = round4(clamp(d.x + 0.05, -0.1, 1.1)); c.y = round4(clamp(d.y + 0.03, -0.1, 1.1));
      st.decorations.push(c); return { changed: true, id: c.id };
    },
    bringToFront: function (cat, st, id) {
      var i = indexOf(st, id); if (i < 0 || i === st.decorations.length - 1) return { changed: false };
      st.decorations.push(st.decorations.splice(i, 1)[0]); return { changed: true };
    },
    clearDecorations: function (cat, st) {
      if (!st.decorations.length) return { changed: false };
      st.decorations = []; return { changed: true };
    },
    /* פיזור: count פריטים נפרדים מתוך pool, על המשטח העליון בלבד (לא בחור), בסיבוב אקראי ובמרווח מינימלי. */
    scatter: function (cat, st, pool, count, rand) {
      rand = rand || Math.random;
      pool = (pool || []).filter(function (id) { return cat.decorations[id]; });
      if (!pool.length) return { changed: false };
      var base = shapeFactor(st.shape), added = [], minD = 30 * base + 8;
      for (var i = 0; i < count; i++) {
        var assetId = pool[Math.floor(rand() * pool.length)];
        var d = { id: uid('k'), assetId: assetId, x: 0, y: 0, rotation: Math.round(rand() * 360) - 180, scale: round4(clamp(base * (0.9 + rand() * 0.25), 0.4, 1.3)), color: null };
        var ok = false, t = GEOM[st.shape].top;
        for (var tries = 0; tries < 60 && !ok; tries++) {
          var ang = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.9;
          var x = (t.cx + Math.cos(ang) * r * (t.rx - 14)) / ART, y = (t.cy + Math.sin(ang) * r * (t.ry - 8)) / ART;
          if (inHole(st.shape, x, y, 16)) continue;
          ok = st.decorations.concat(added).every(function (o) { var dx = (o.x - x) * ART, dy = (o.y - y) * ART; return dx * dx + dy * dy >= minD * minD; });
          if (ok) { d.x = round4(x); d.y = round4(y); }
        }
        if (ok && st.decorations.length + added.length < MAX_DECOS) added.push(d);
      }
      if (!added.length) return { changed: false };
      Array.prototype.push.apply(st.decorations, added);
      return { changed: true, ids: added.map(function (d) { return d.id; }) };
    }
  };
  function find(st, id) { for (var i = 0; i < st.decorations.length; i++) if (st.decorations[i].id === id) return st.decorations[i]; return null; }
  function indexOf(st, id) { for (var i = 0; i < st.decorations.length; i++) if (st.decorations[i].id === id) return i; return -1; }

  /* ---------- עורך עם ביטול/שחזור ----------
     כל פקודה משמעותית = צעד אחד. גרירה/צביטה: begin() → preview(...) כמה שרוצים → end() = צעד אחד (או אפס אם לא השתנה דבר). */
  function Editor(cat, state, opts) {
    this.cat = cat; this.state = state || newDonut(cat); this.undoStack = []; this.redoStack = [];
    this.limit = (opts && opts.limit) || HISTORY_LIMIT; this.gesture = null; this.rev = 0; this.savedJSON = null;
    this.listeners = [];
  }
  Editor.prototype = {
    _push: function (prevJSON) {
      this.undoStack.push(prevJSON); if (this.undoStack.length > this.limit) this.undoStack.shift();
      this.redoStack.length = 0;
    },
    _emit: function (label) { this.rev += 1; var s = this; this.listeners.forEach(function (f) { f(s, label); }); },
    onChange: function (f) { this.listeners.push(f); },
    run: function (name) {
      var args = Array.prototype.slice.call(arguments, 1), prev = JSON.stringify(this.state), next = JSON.parse(prev);
      var res = ops[name].apply(null, [this.cat, next].concat(args)) || {};
      if (!res.changed) return res;
      if (this.gesture) { this.state = next; this._emit(name); return res; }
      this._push(prev); this.state = next; this._emit(name); return res;
    },
    begin: function () { if (!this.gesture) this.gesture = JSON.stringify(this.state); },
    preview: function (name) { if (!this.gesture) this.begin(); return this.run.apply(this, arguments); },
    end: function () {
      if (!this.gesture) return false;
      var prev = this.gesture; this.gesture = null;
      if (prev === JSON.stringify(this.state)) return false;
      this._push(prev); this._emit('gesture'); return true;
    },
    cancel: function () { if (!this.gesture) return; this.state = JSON.parse(this.gesture); this.gesture = null; this._emit('cancel'); },
    undo: function () {
      if (this.gesture) this.end();
      if (!this.undoStack.length) return false;
      this.redoStack.push(JSON.stringify(this.state)); this.state = JSON.parse(this.undoStack.pop()); this._emit('undo'); return true;
    },
    redo: function () {
      if (!this.redoStack.length) return false;
      this.undoStack.push(JSON.stringify(this.state)); this.state = JSON.parse(this.redoStack.pop()); this._emit('redo'); return true;
    },
    canUndo: function () { return this.undoStack.length > 0; },
    canRedo: function () { return this.redoStack.length > 0; },
    /* החלפת הסופגנייה כולה (סופגנייה חדשה / עריכת פריט מהמגש). keepHistory=true שומר את הצעד כדי שאפשר יהיה לבטל. */
    load: function (state, keepHistory) {
      if (keepHistory) this._push(JSON.stringify(this.state)); else { this.undoStack.length = 0; this.redoStack.length = 0; }
      this.state = clone(state); this.gesture = null; this._emit('load');
    },
    markSaved: function () { this.savedJSON = JSON.stringify(this.state); },
    isDirty: function () { return this.savedJSON !== JSON.stringify(this.state); },
    isPristine: function () { var d = newDonut(this.cat, { id: this.state.id, shape: 'round' }); return JSON.stringify(d) === JSON.stringify(this.state); }
  };

  /* ---------- מגש ---------- */
  function newTray() { return { v: SCHEMA, serving: 'tray', items: [] }; }
  var tray = {
    add: function (t, donut) {
      if (t.items.length >= MAX_TRAY) return { ok: false, reason: 'full' };
      var d = clone(donut); d.id = uid('d'); t.items.push(d); return { ok: true, id: d.id };
    },
    replace: function (t, id, donut) {
      for (var i = 0; i < t.items.length; i++) if (t.items[i].id === id) { var d = clone(donut); d.id = id; t.items[i] = d; return { ok: true, id: id }; }
      return { ok: false, reason: 'missing' };
    },
    remove: function (t, id) {
      for (var i = 0; i < t.items.length; i++) if (t.items[i].id === id) return { ok: true, item: t.items.splice(i, 1)[0], index: i };
      return { ok: false };
    },
    insert: function (t, item, index) {
      if (t.items.length >= MAX_TRAY) return { ok: false, reason: 'full' };
      t.items.splice(clamp(index, 0, t.items.length), 0, item); return { ok: true };
    },
    duplicate: function (t, id) {
      if (t.items.length >= MAX_TRAY) return { ok: false, reason: 'full' };
      for (var i = 0; i < t.items.length; i++) if (t.items[i].id === id) { var d = clone(t.items[i]); d.id = uid('d'); t.items.splice(i + 1, 0, d); return { ok: true, id: d.id }; }
      return { ok: false };
    },
    move: function (t, id, delta) {
      for (var i = 0; i < t.items.length; i++) if (t.items[i].id === id) {
        var j = clamp(i + delta, 0, t.items.length - 1); if (j === i) return { ok: false };
        t.items.splice(j, 0, t.items.splice(i, 1)[0]); return { ok: true };
      }
      return { ok: false };
    },
    setServing: function (t, serving, servingDefs) { if (!servingDefs[serving]) return { ok: false }; t.serving = serving; return { ok: true }; }
  };

  /* מיקום סופגנייה בכלי ההגשה. serving.json: x,y = אמצע-תחתית התחום הנראה של המאפה (יחסית לתמונת הכלי), width = רוחב יחסי.
     width מייצג רוחב בצק מלא (512 בקנבס) – כך מיני נשארת קטנה יותר באופן טבעי. vis = תחום נראה של הסופגנייה כולל קישוטים
     (בקואורדינטות הקנבס); אם קישוט גבוה/רחב חורג הרבה מהמקום, הסופגנייה כולה מוקטנת מעט (עד כ-13%) כדי לא לגלוש. */
  function slotPlacement(cat, donut, slot, servW, servH, vis) {
    var b = doughBounds(cat, donut.shape), s = slot.width * servW / FULL_DOUGH;
    var slotW = slot.width * servW;
    if (vis) {
      var over = Math.max((vis.x1 - vis.x0) * s / (slotW * 1.3), (b.y1 - vis.y0) * s / (slotW * 1.25));
      if (over > 1) s = s / Math.min(over, 1.15);            // הקטנה מתונה בלבד, כדי לשמור על היחס בין סוגי הסופגניות
    }
    return { scale: s, dx: slot.x * servW - b.cx * s, dy: slot.y * servH - b.y1 * s };
  }
  function slotsFor(servingDef, n) {
    var k = clamp(n, 1, MAX_TRAY), list = (servingDef.slots[String(k)] || []).map(function (s, i) { return { x: s.x, y: s.y, width: s.width, index: i }; });
    return list;
  }
  /* הרמה לפי הסתרה: סופגנייה שחלק גדול ממנה מוסתר (על ידי דופן הקופסה או סופגנייה שלפניה) מורמת מעט – רק כל עוד
     התחתית שלה נשארת מוסתרת, כך שאין "ריחוף" גלוי. rects: [{ x0, x1, top, bottom, slotY }] של הבצק בפיקסלי כלי ההגשה.
     wallTop(x): ראש הדופן הקדמית בעמודה x (או null). מחזיר מערך הרמות (פיקסלים, חיובי = למעלה) באותו סדר. */
  var OCCLUSION = { wall: 0.25, donut: 0.45, maxLift: 0.6, overlap: 0.3, edge: 0.15 };
  function occlusionLift(rects, wallTop) {
    var lift = rects.map(function () { return 0; }), done = [];
    var order = rects.map(function (r, i) { return i; }).sort(function (a, b) { return rects[b].slotY - rects[a].slotY; });   // מלפנים לאחור
    order.forEach(function (i) {
      var r = rects[i], h = r.bottom - r.top, w = r.x1 - r.x0, need = 0;
      if (h <= 0 || w <= 0) { done.push(i); return; }
      if (wallTop) {
        var cx = (r.x0 + r.x1) / 2, wt = wallTop(cx);
        if (wt != null && r.bottom > wt) need = Math.max(need, r.bottom - (wt + OCCLUSION.wall * h));
      }
      done.forEach(function (j) {
        var o = rects[j]; if (o.slotY <= r.slotY) return;
        var ov = Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0); if (ov < OCCLUSION.overlap * w) return;
        var oTop = o.top - lift[j] + OCCLUSION.edge * (o.bottom - o.top);       // ראש הבצק המעוגל: בשוליים הוא נמוך יותר
        if (r.bottom > oTop) need = Math.max(need, r.bottom - (oTop + OCCLUSION.donut * h));
      });
      lift[i] = Math.max(0, Math.min(need, OCCLUSION.maxLift * h));
      done.push(i);
    });
    return lift;
  }
  /* סדר ציור: מאחור (y קטן) לפנים */
  function drawOrder(slots) { return slots.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }); }

  /* ---------- כותרת התוצר ---------- */
  function cleanName(name) {
    return String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f<>{}\[\]\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  }
  function titleFor(layout, name) {
    var n = cleanName(name), t = layout && layout.title ? layout.title : { default: 'הסופגניות שלי', namedPrefix: 'הסופגניות של ' };
    return n ? t.namedPrefix + n : t.default;
  }
  /* הקטנת גופן עד שהטקסט נכנס בתיבה. measure(text, size) מחזיר רוחב בפיקסלים. */
  function fitFont(measure, text, maxW, size, min) {
    var s = size;
    while (s > min && measure(text, s) > maxW) s -= 2;
    return Math.max(s, min);
  }

  /* ---------- דף גזירה בקנה מידה פיזי ----------
     mmPerUnit: כמה מ"מ שווה יחידת קנבס אחת לצורה (לפי רוחב הבצק המודפס בדפי ההדפסה הקיימים).
     items: [{ w, h }] במ"מ (כולל קישוטים ושוליים לקו הגזירה). מסדרים במדפים לפי גובה; כשאין מקום עוברים לדף חדש. */
  function mmPerUnit(cat, shape) { return GEOM[shape].mm / doughBounds(cat, shape).w; }
  function packPages(items, page) {
    page = page || {};
    var W = page.w || 210, H = page.h || 297, m = page.margin || 12, top = page.top || 30, gap = page.gap || 5;
    var order = items.map(function (it, i) { return { i: i, w: it.w, h: it.h }; }).sort(function (a, b) { return b.h - a.h || a.i - b.i; });
    var pages = [], cur = null, x = 0, y = 0, rowH = 0;
    function newPage() { cur = []; pages.push(cur); x = m; y = top; rowH = 0; }
    newPage();
    order.forEach(function (it) {
      if (it.w > W - 2 * m || it.h > H - top - m) throw new Error('פריט גדול מהדף');
      if (x + it.w > W - m) { x = m; y += rowH + gap; rowH = 0; }
      if (y + it.h > H - m) { newPage(); }
      cur.push({ i: it.i, x: x, y: y, w: it.w, h: it.h });
      x += it.w + gap; rowH = Math.max(rowH, it.h);
    });
    /* מרכוז כל שורה לרוחב הדף */
    pages.forEach(function (p) {
      var rows = {};
      p.forEach(function (r) { (rows[r.y] = rows[r.y] || []).push(r); });
      Object.keys(rows).forEach(function (k) {
        var row = rows[k], right = Math.max.apply(null, row.map(function (r) { return r.x + r.w; })), shift = (W - m - right) / 2;
        row.forEach(function (r) { r.x += shift; });
      });
    });
    return pages;
  }

  /* ---------- צביעה: מיפוי בהירות (על Uint8ClampedArray של RGBA) ----------
     anchor = חציון הבהירות של הפיקסלים האטומים בשכבה. בהירות מתחת לעוגן → מהשחור אל הצבע; מעליו → מהצבע אל הלבן.
     כך נשמרים המרקם, הצללים וההיילייטים, וה-alpha לא משתנה. שיפור לעומת האב-טיפוס: צללים שומרים על רוויה (לא אפרפרים),
     ובגוונים כמעט ללא רוויה (לבן) הצל מקבל גוון חם עדין. mask (אופציונלי, ערוץ יחיד 0..255) מגדיר איפה להחליף את הצבע,
     ו-maskTarget/maskAnchor צובעים את אזור המסכה בצבע אחר (פס הבצק בציפויי הדונאטס). */
  function lumaAnchor(data) {
    var hist = new Uint32Array(256), n = 0;
    for (var i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 32) continue;
      hist[Math.round(luma(data[i], data[i + 1], data[i + 2]))]++; n++;
    }
    if (!n) return 160;
    var half = n / 2, acc = 0;
    for (var k = 0; k < 256; k++) { acc += hist[k]; if (acc >= half) return clamp(k, 40, 230); }
    return 160;
  }
  function makeMapper(rgb, anchor) {
    var lut = new Uint8ClampedArray(256 * 3), r = rgb[0], g = rgb[1], b = rgb[2];
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, ly = luma(r, g, b);
    var warm = sat < 0.12 ? 1 : 0;
    var soft = 1 - clamp((ly - 150) / 95, 0, 1) * 0.5;                       // גוונים בהירים מאוד: צללים רכים יותר (לא קווי מתאר אפורים)
    for (var l = 0; l < 256; l++) {
      var o0, o1, o2;
      if (l <= anchor) {
        var t = 1 - (1 - l / anchor) * soft;
        o0 = r * t; o1 = g * t; o2 = b * t;
        var gy = luma(o0, o1, o2), boost = 1 + 0.4 * (1 - t);              // צללים רוויים יותר במקום אפור
        o0 = gy + (o0 - gy) * boost; o1 = gy + (o1 - gy) * boost; o2 = gy + (o2 - gy) * boost;
        if (warm) { var w = (1 - t) * (ly / 255); o0 += 10 * w; o1 += 2 * w; o2 -= 22 * w; }
      } else {
        var u = (l - anchor) / (255 - anchor);
        o0 = r + u * (255 - r); o1 = g + u * (255 - g); o2 = b + u * (255 - b);
      }
      lut[l * 3] = o0; lut[l * 3 + 1] = o1; lut[l * 3 + 2] = o2;
    }
    return lut;
  }
  function recolorPixels(data, hex, anchor, mask, maskHex, maskAnchor) {
    var lut = hex ? makeMapper(hexToRgb(hex), anchor) : null;
    var mlut = mask && maskHex ? makeMapper(hexToRgb(maskHex), maskAnchor || anchor) : null;
    for (var i = 0, p = 0; i < data.length; i += 4, p++) {
      if (!data[i + 3]) continue;
      var l = Math.round(luma(data[i], data[i + 1], data[i + 2])) * 3;
      var m = mask ? mask[p] / 255 : 0;
      var r0 = data[i], g0 = data[i + 1], b0 = data[i + 2];
      var r = lut ? lut[l] : r0, g = lut ? lut[l + 1] : g0, b = lut ? lut[l + 2] : b0;
      if (m > 0) {                                                           // אזור המסכה: צבע הבצק (או המקור כשהבצק קלאסי)
        var mr = mlut ? mlut[l] : r0, mg = mlut ? mlut[l + 1] : g0, mb = mlut ? mlut[l + 2] : b0;
        r = r + (mr - r) * m; g = g + (mg - g) * m; b = b + (mb - b) * m;
      }
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
    }
    return data;
  }

  /* ---------- סריאליזציה ותיאור ---------- */
  function validateDonut(cat, d) {
    var errs = [];
    if (!d || d.v !== SCHEMA) errs.push('version');
    if (!d || !cat.bases[d.shape]) errs.push('shape');
    if (d && d.dough && d.dough.color !== null && !isHex(d.dough.color)) errs.push('dough');
    if (d && d.coating) {
      if (['none', 'plain', 'special'].indexOf(d.coating.mode) < 0) errs.push('coating.mode');
      if (d.coating.mode === 'plain' && !isHex(d.coating.color)) errs.push('coating.color');
      if (d.coating.mode === 'special' && !(cat.coatings[d.shape] || {})[d.coating.assetId]) errs.push('coating.asset');
    } else errs.push('coating');
    ((d && d.decorations) || []).forEach(function (k, i) {
      if (!cat.decorations[k.assetId]) errs.push('decorations[' + i + '].assetId');
      if (![k.x, k.y, k.rotation, k.scale].every(function (n) { return typeof n === 'number' && isFinite(n); })) errs.push('decorations[' + i + '].numbers');
    });
    return errs;
  }
  function summarize(cat, d) {
    var byAsset = {}, byCategory = {};
    d.decorations.forEach(function (k) {
      byAsset[k.assetId] = (byAsset[k.assetId] || 0) + 1;
      var c = cat.decorations[k.assetId] ? cat.decorations[k.assetId].category : 'unknown';
      byCategory[c] = (byCategory[c] || 0) + 1;
    });
    return { shape: d.shape, dough: d.dough.id, coating: d.coating.mode === 'none' ? 'none' : d.coating.mode === 'special' ? 'special:' + d.coating.assetId : 'plain:' + d.coating.id,
      decorations: d.decorations.length, byAsset: byAsset, byCategory: byCategory };
  }

  return {
    SCHEMA: SCHEMA, MAX_TRAY: MAX_TRAY, MAX_DECOS: MAX_DECOS, HISTORY_LIMIT: HISTORY_LIMIT, ART: ART, FULL_DOUGH: FULL_DOUGH,
    GEOM: GEOM, PLATE: PLATE, STAGE_FIT: STAGE_FIT, COATING_COLORS: COATING_COLORS, CATEGORIES: CATEGORIES,
    buildCatalog: buildCatalog, doughBounds: doughBounds, specialCoatings: specialCoatings, plainCoatings: plainCoatings,
    coatingColor: coatingColor, doughColor: doughColor, isTintable: isTintable, decoSize: decoSize,
    newDonut: newDonut, resolveCoating: resolveCoating, plainFromSpecial: plainFromSpecial,
    mapPoint: mapPoint, inHole: inHole, inTop: inTop, ops: ops, Editor: Editor,
    newTray: newTray, tray: tray, slotPlacement: slotPlacement, slotsFor: slotsFor, drawOrder: drawOrder, occlusionLift: occlusionLift,
    cleanName: cleanName, titleFor: titleFor, fitFont: fitFont, mmPerUnit: mmPerUnit, packPages: packPages,
    lumaAnchor: lumaAnchor, makeMapper: makeMapper, recolorPixels: recolorPixels, hexToRgb: hexToRgb, luma: luma,
    validateDonut: validateDonut, summarize: summarize, rng: rng, clone: clone
  };
});
