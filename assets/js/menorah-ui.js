/* החגים שלי – מחבר את חישוב הנרות (menorah.js) לחנוכייה שבעמוד הבית. */
(function () {
  'use strict';
  var art = document.getElementById('menorah-art'), svg = document.getElementById('menorah');
  if (!art || !svg || !window.MenorahDays) return;
  var candles = svg.querySelectorAll('.candle'), current = -1, first = true;

  // תצוגה מקדימה: ?date=2026-12-07 או ?date=2026-12-07T18:00 (שעון ישראל; חנוכה תמיד בשעון חורף)
  function preview() {
    var m = /[?&]date=(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(location.search);
    return m ? Date.parse(m[1] + 'T' + (m[2] || '12:00') + ':00+02:00') : NaN;
  }
  function now() { var p = preview(); return isNaN(p) ? Date.now() : p; }

  function apply() {
    var s = MenorahDays.compute(now());
    if (s.candles === current) return;
    current = s.candles;
    var k = 0;
    for (var i = 0; i < candles.length; i++) {
      var c = candles[i], n = +c.getAttribute('data-i'), on = n === 0 || n <= s.candles;
      // בטעינה הראשונה הנרות נדלקים בזה אחר זה; אחר כך (למשל בחצות) נדלק רק הנר החדש
      c.style.setProperty('--ig', (on && first ? (k++ * 0.16) : 0) + 's');
      c.classList.toggle('lit', on);
    }
    art.style.setProperty('--n', 1 + s.candles);
    svg.setAttribute('aria-label', MenorahDays.describe(s));
    first = false;
  }

  // הנרות נדלקים מעט אחרי שהעמוד מוצג, כדי שההדלקה תיראה
  setTimeout(apply, 350);
  // עדכון אם העמוד נשאר פתוח לאורך השקיעה
  setInterval(function () { if (!document.hidden) apply(); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) apply(); });

  // חוסכים סוללה: מעצרים את האנימציות כשהחנוכייה מחוץ למסך
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { art.classList.toggle('is-offscreen', !e[0].isIntersecting); }, { rootMargin: '80px' }).observe(art);
  }
})();
