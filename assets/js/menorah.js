/* החגים שלי – חנוכיית עמוד הבית: כמה נרות דלוקים עכשיו (לפי זמן ישראל והתאריך העברי).
   לפני חנוכה: רק השמש. בכל יום מימי החנוכה: מספר הנרות כמספר היום, ועוד השמש. אחרי חנוכה: כל הנרות.
   "יום" בחנוכה מתחלף בשקיעה (היום העברי מתחיל בלילה), לכן הנר הראשון נדלק כבר בשקיעה של כ״ד בכסלו.
   התאריך העברי מחושב ב-Intl של הדפדפן, בלי טבלאות קבועות, ולכן עובד נכון בכל שנה.
   לתצוגה מקדימה: ?date=2026-12-07 או ?date=2026-12-07T18:00 (שעון ישראל) בכתובת העמוד. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MenorahDays = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TZ = 'Asia/Jerusalem', LAT = 31.7683, LON = 35.2137, DAY = 864e5;
  var fmtCivil = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  var fmtHeb = new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

  function parts(fmt, t) {
    var o = {}; fmt.formatToParts(new Date(t)).forEach(function (p) { o[p.type] = p.value; }); return o;
  }
  // התאריך הלועזי בישראל ברגע נתון, כחצות היום ב-UTC (מספר שלם של ימים)
  function civilNoon(now) {
    var p = parts(fmtCivil, now);
    return Date.UTC(+p.year, +p.month - 1, +p.day, 12);
  }
  function hebrew(noonUtc) {
    var p = parts(fmtHeb, noonUtc);
    return { year: +p.year, month: p.month, day: +p.day };
  }

  // שעת השקיעה בירושלים (הנוסחה הפשוטה של NOAA, דיוק של דקות ספורות), כרגע מוחלט במילישניות
  function sunset(noonUtc) {
    var d = new Date(noonUtc), yearStart = Date.UTC(d.getUTCFullYear(), 0, 0);
    var n = Math.round((noonUtc - yearStart) / DAY), g = 2 * Math.PI / 365 * (n - 1), rad = Math.PI / 180;
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(LAT * rad) * Math.cos(decl)) - Math.tan(LAT * rad) * Math.tan(decl)) / rad;
    var minutes = 720 - 4 * (LON - ha) - eq; // דקות מחצות UTC
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + minutes * 60000;
  }

  // כ״ה בכסלו של שנה עברית נתונה, כתאריך לועזי (חצות היום ב-UTC). הכסלו תמיד בין סוף נובמבר לסוף דצמבר.
  function chanukahStart(hebYear) {
    var gy = hebYear - 3761;
    for (var t = Date.UTC(gy, 10, 20, 12); t <= Date.UTC(gy, 11, 31, 12); t += DAY) {
      var h = hebrew(t);
      if (h.year === hebYear && h.month === 'Kislev' && h.day === 25) return t;
    }
    return NaN;
  }

  /* מחזיר {phase:'before'|'during'|'after', night:0..8, candles:0..8}
     night = מספר הנרות שדולקים (בלי השמש). phase 'after' = כל שמונת הנרות. */
  function compute(now) {
    now = now === undefined ? Date.now() : +now;
    var today = civilNoon(now);
    var jewish = now >= sunset(today) ? today + DAY : today; // אחרי השקיעה כבר מתחיל היום העברי הבא
    var h = hebrew(jewish), start = chanukahStart(h.year);
    if (isNaN(start)) start = Date.UTC(2026, 11, 5, 12); // גיבוי לדפדפן ישן בלי לוח עברי: חנוכה תשפ״ז
    var day = Math.round((jewish - start) / DAY) + 1;
    if (day < 1) return { phase: 'before', night: 0, candles: 0 };
    if (day > 8) return { phase: 'after', night: 8, candles: 8 };
    return { phase: 'during', night: day, candles: day };
  }

  // מתאר בעברית לקוראי מסך
  function describe(s) {
    if (s.phase === 'before') return 'חנוכייה: רק נר השמש דלוק. חנוכה עוד לפנינו.';
    if (s.phase === 'after') return 'חנוכייה: כל שמונת הנרות דולקים, ועוד נר השמש.';
    return 'חנוכייה: היום ה-' + s.night + ' בחנוכה. ' + (s.night === 1 ? 'נר אחד דלוק' : s.night + ' נרות דולקים') + ', ועוד נר השמש.';
  }

  return { compute: compute, describe: describe, sunset: sunset, chanukahStart: chanukahStart };
});
