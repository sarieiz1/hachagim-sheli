/* "הידעת?" – לוגיקה טהורה (ללא DOM), משותפת לכל החגים וניתנת לבדיקה ב-Node: node tests/hayadata.test.js
   כאן: נרמול וחיפוש, סדר מאוזן, אימות מבנה הנתונים, בחירת הפתעה ושמירת גילויים.
   שום דבר כאן אינו תלוי בחג מסוים: הכול מגיע מקובץ הנתונים (facts.he.json). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HayaDataCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- נרמול וחיפוש (לפי נוסח השאלה בלבד) ---------- */
  // מסירים ניקוד וטעמים, גרשיים וגרשים (כ״ה = כ"ה = כה), מקף ומקף עליון; מאחדים רווחים.
  function normalize(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[֑-ׇ]/g, '')
      .replace(/[׳״"'`‘’“”′″]/g, '')
      .replace(/[־\-‐-―]/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // כל מילות החיפוש חייבות להופיע (בכל סדר) בנוסח השאלה המנורמל.
  function matches(normQuestion, query) {
    var q = normalize(query);
    if (!q) return true;
    var terms = q.split(' ');
    for (var i = 0; i < terms.length; i++) if (normQuestion.indexOf(terms[i]) === -1) return false;
    return true;
  }

  /* ---------- סדר ברירת מחדל מאוזן ובעל יציבות ----------
     כל קטגוריה מפוזרת באופן אחיד לאורך הרצף (הפריט ה-k מתוך n מקבל מיקום (k+φ)/n), כך שאין גושים של קטגוריה אחת
     גם כשהקטגוריות שונות בגודלן. הסדר נגזר מהנתונים בלבד (ללא אקראיות), ולכן זהה בכל כניסה ובכל סינון. */
  function balancedOrder(items, categoryIds) {
    var by = {}, order = categoryIds.slice();
    items.forEach(function (it) { (by[it.categoryId] = by[it.categoryId] || []).push(it); });
    Object.keys(by).forEach(function (c) { if (order.indexOf(c) === -1) order.push(c); });
    var keyed = [];
    order.forEach(function (c, ci) {
      var list = (by[c] || []).slice().sort(function (a, b) { return a.number - b.number; });
      // היסט קבוע לכל קטגוריה (יחס הזהב) כדי שלא ייווצרו תיקו-ים וכדי שהקטגוריות יתחלפו בתחילת הרצף
      var phase = ((ci * 0.618033988749895) % 1) * 0.9 + 0.05;
      list.forEach(function (it, k) { keyed.push({ it: it, key: (k + phase) / list.length, ci: ci }); });
    });
    keyed.sort(function (a, b) { return a.key - b.key || a.ci - b.ci || a.it.number - b.it.number; });
    return keyed.map(function (x) { return x.it; });
  }

  /* ---------- אימות מבנה הנתונים ---------- */
  function validateFacts(data) {
    var errors = [];
    var err = function (m) { errors.push(m); };
    if (!data || typeof data !== 'object') return ['הנתונים אינם אובייקט'];
    if (!data.holidayId) err('חסר holidayId');
    if (!Array.isArray(data.categories) || !data.categories.length) err('חסרות קטגוריות');
    if (!Array.isArray(data.items) || !data.items.length) err('חסרים פריטי מידע');
    if (errors.length) return errors;
    var cats = {}, ids = {}, numbers = {};
    data.categories.forEach(function (c) {
      if (!c.id || !c.label || !c.icon) err('קטגוריה חסרת id/label/icon');
      if (cats[c.id]) err('קטגוריה כפולה ' + c.id);
      cats[c.id] = true;
    });
    data.items.forEach(function (it) { ids[it.id] = true; });
    data.items.forEach(function (it) {
      var at = it.id + ': ';
      if (!it.id) return err('פריט ללא id');
      if (numbers[it.number]) err(at + 'מספר כפול ' + it.number);
      numbers[it.number] = true;
      if (!cats[it.categoryId]) err(at + 'קטגוריה לא מוכרת ' + it.categoryId);
      if (!it.question) err(at + 'חסרה שאלה');
      if (!it.shortAnswer) err(at + 'חסרה תשובה קצרה');
      if (!Array.isArray(it.details) || !it.details.length) err(at + 'חסרות פסקאות הרחבה');
      if (!it.illustration || !it.illustration.asset) err(at + 'חסר איור');
      var src = {};
      (it.sources || []).forEach(function (s) {
        if (!s.id || !s.label) err(at + 'מקור חסר id/label');   // כתובות URL אינן חלק מהנתונים הציבוריים
        if (src[s.id]) err(at + 'מזהה מקור כפול ' + s.id);
        src[s.id] = true;
      });
      if (!(it.shortAnswerSourceIds || []).length) err(at + 'לתשובה הקצרה אין מקור');
      (it.shortAnswerSourceIds || []).forEach(function (s) { if (!src[s]) err(at + 'מקור לא קיים בתשובה: ' + s); });
      (it.details || []).forEach(function (p, i) {
        if (!p.text) err(at + 'פסקה ' + (i + 1) + ' ריקה');
        if (!(p.sourceIds || []).length) err(at + 'לפסקה ' + (i + 1) + ' אין מקור');
        (p.sourceIds || []).forEach(function (s) { if (!src[s]) err(at + 'מקור לא קיים בפסקה ' + (i + 1) + ': ' + s); });
      });
      (it.relatedIds || []).forEach(function (r) {
        if (!ids[r]) err(at + 'פריט קשור לא קיים ' + r);
        if (r === it.id) err(at + 'פריט קשור לעצמו');
      });
    });
    return errors;
  }

  /* ---------- הפתעה: עדיפות לפריטים שטרם התגלו ---------- */
  function pickSurprise(candidates, isDiscovered, lastId, rand) {
    if (!candidates.length) return null;
    rand = rand || Math.random;
    var fresh = candidates.filter(function (c) { return !isDiscovered(c.id); });
    var pool = fresh.length ? fresh : candidates.filter(function (c) { return c.id !== lastId; });
    if (!pool.length) pool = candidates;
    return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
  }

  /* ---------- שמירת גילויים ----------
     מזהים בלבד, בלי שום פרט אישי. מפתח נפרד לכל חג. נופל בחן לזיכרון זמני אם האחסון חסום. */
  var KEY_PREFIX = 'hachagim-sheli:hayadata:';
  function storageKey(holidayId) { return KEY_PREFIX + holidayId + ':v1'; }
  function createProgress(storage, holidayId, validIds) {
    var key = storageKey(holidayId), valid = {}, set = {}, persistent = true;
    validIds.forEach(function (id) { valid[id] = true; });
    try {
      var raw = storage && storage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : null;
      var arr = parsed && Array.isArray(parsed.ids) ? parsed.ids : [];
      arr.forEach(function (id) { if (valid[id]) set[id] = true; });
    } catch (e) { persistent = false; }
    function save() {
      try { storage.setItem(key, JSON.stringify({ v: 1, ids: Object.keys(set) })); return true; }
      catch (e) { persistent = false; return false; }
    }
    return {
      key: key,
      has: function (id) { return !!set[id]; },
      add: function (id) { if (!valid[id] || set[id]) return false; set[id] = true; save(); return true; },
      count: function () { return Object.keys(set).length; },
      list: function () { return Object.keys(set); },
      clear: function () { set = {}; try { storage.removeItem(key); } catch (e) { persistent = false; } },
      // טעינה מחדש מהאחסון (למשל כשלשונית אחרת עדכנה אותו)
      reload: function () {
        set = {};
        try {
          var p = JSON.parse(storage.getItem(key) || 'null');
          ((p && p.ids) || []).forEach(function (id) { if (valid[id]) set[id] = true; });
        } catch (e) {}
      },
      isPersistent: function () { return persistent; }
    };
  }

  /* ---------- תוויות לסוג המקור (שדה sourceType: סוג המקור, לא ציון אמינות) ---------- */
  var SOURCE_TYPE_LABELS = {
    rabbinic: 'מקורות חז״ל והלכה',
    midrash: 'מדרש',
    historical: 'תיעוד היסטורי',
    mixed: 'מקורות מעורבים'
  };
  // ההערה ההלכתית מוצגת בחלונות שאינם היסטוריים בלבד; מעוגן בנתונים, לא בחג מסוים
  function needsHalachaNotice(item) { return item.sourceType !== 'historical'; }

  return {
    normalize: normalize, matches: matches, balancedOrder: balancedOrder, validateFacts: validateFacts,
    pickSurprise: pickSurprise, createProgress: createProgress, storageKey: storageKey,
    SOURCE_TYPE_LABELS: SOURCE_TYPE_LABELS, needsHalachaNotice: needsHalachaNotice
  };
});
