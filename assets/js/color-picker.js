/* בוחר צבע אישי משותף (משחק המאפייה ודפי הצביעה).
 * למה לא <input type="color">: בכרום לאנדרואיד בשפת מערכת מימין לשמאל (עברית) החלון המובנה מציג את ידיות
 * הגוון/רוויה/בהירות הפוכות לפסי הצבע. כאן הפסים והמחוונים תמיד משמאל (כהה/אפור) לימין (בהיר/חזק).
 * שימוש: HG.colorPicker.open({ value: '#rrggbb', title, onInput(hex), onChange(hex), onCancel() })
 *   onInput – בזמן הזזת מחוון (עדכון חי); onChange – "בחירה"; onCancel – ביטול/Esc (להחזיר את הצבע הקודם). */
(function () {
  'use strict';
  var HG = window.HG = window.HG || {};
  var dlg, el = {}, cur = null, hsl = { h: 0, s: 80, l: 50 };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12, c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return ('0' + Math.round(c * 255).toString(16)).slice(-2); };
    return '#' + f(0) + f(8) + f(4);
  }
  function hexToHsl(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return { h: 0, s: 80, l: 50 };
    var n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  /* ends: [שמאל, ימין] – תוויות קצה מתחת למחוון, במיקום קבוע (לא מתהפכות בטקסט מימין לשמאל) */
  function row(key, label, min, max, ends) {
    var wrap = document.createElement('label'); wrap.className = 'hg-cp-row';
    var t = document.createElement('span'); t.className = 'hg-cp-lbl'; t.textContent = label;
    var r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.dir = 'ltr'; r.className = 'hg-cp-range hg-cp-' + key;
    r.addEventListener('input', function () { hsl[key] = +r.value; paint(true); });
    wrap.appendChild(t); wrap.appendChild(r);
    if (ends) { var e = document.createElement('span'); e.className = 'hg-cp-ends'; e.dir = 'ltr'; e.setAttribute('aria-hidden', 'true');
      ends.forEach(function (x) { var q = document.createElement('span'); q.textContent = x; e.appendChild(q); }); wrap.appendChild(e); }
    el[key] = r; return wrap;
  }
  function build() {
    dlg = document.createElement('dialog'); dlg.className = 'hg-cp'; dlg.setAttribute('aria-labelledby', 'hg-cp-title');
    dlg.innerHTML = '<form method="dialog" class="hg-cp-in"><div class="hg-cp-top"><span class="hg-cp-prev" aria-hidden="true"></span><h2 id="hg-cp-title"></h2></div>' +
      '<div class="hg-cp-rows"></div><div class="hg-cp-btns"><button type="submit" value="ok" class="hg-cp-ok">בחירה</button><button type="submit" value="cancel" class="hg-cp-cancel">ביטול</button></div></form>';
    var rows = dlg.querySelector('.hg-cp-rows');
    rows.appendChild(row('h', 'צבע', 0, 359)); rows.appendChild(row('l', 'בהירות', 4, 96, ['כהה', 'בהיר'])); rows.appendChild(row('s', 'עוצמה', 0, 100, ['עדין', 'חזק']));
    el.prev = dlg.querySelector('.hg-cp-prev'); el.title = dlg.querySelector('h2');
    dlg.addEventListener('close', function () {
      var c = cur; cur = null; if (!c) return;
      if (dlg.returnValue === 'ok') { c.onChange && c.onChange(hex()); } else if (c.onCancel) c.onCancel();
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close('cancel'); });          // נגיעה מחוץ לחלון = ביטול
    document.body.appendChild(dlg);
  }
  function hex() { return hslToHex(hsl.h, hsl.s, hsl.l); }
  function paint(live) {
    var h = hsl.h, s = hsl.s, l = hsl.l;
    el.h.value = h; el.s.value = s; el.l.value = l;
    el.h.style.setProperty('--track', 'linear-gradient(90deg,' + [0, 60, 120, 180, 240, 300, 360].map(function (x) { return 'hsl(' + x + ',' + Math.max(s, 35) + '%,' + clamp(l, 35, 65) + '%)'; }).join(',') + ')');
    el.l.style.setProperty('--track', 'linear-gradient(90deg,hsl(' + h + ',' + s + '%,4%),hsl(' + h + ',' + s + '%,50%),hsl(' + h + ',' + s + '%,96%))');
    el.s.style.setProperty('--track', 'linear-gradient(90deg,hsl(' + h + ',0%,' + l + '%),hsl(' + h + ',100%,' + l + '%))');
    var c = hex(); el.prev.style.background = c;
    [el.h, el.s, el.l].forEach(function (r) { r.style.setProperty('--thumb', c); });
    if (live && cur && cur.onInput) cur.onInput(c);
  }
  HG.colorPicker = {
    open: function (o) {
      if (!dlg) build();
      if (dlg.open) dlg.close('cancel');
      cur = o || {}; hsl = hexToHsl(cur.value);
      el.title.textContent = cur.title || 'צבע שלי'; dlg.returnValue = '';
      paint(false);
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      el.h.focus();
    },
    hexToHsl: hexToHsl, hslToHex: hslToHex
  };
})();
