/* "אוצרות החג" – מרכז תתי-המדורים של חג. כללי לכל החגים: קורא את hub.json שבתיקיית החג ובונה ממנו את הכרטיסים.
   להוספת תת-מדור: מוסיפים תיקייה ורשומה אחת ב-sections של hub.json. אין "בקרוב" וכרטיסים ריקים: מוצג רק מה שמופיע ב-JSON. */
(function () {
  'use strict';
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null || v === false) return; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function boot(root) {
    var src = new URL(root.getAttribute('data-src'), location.href);
    var list = root.querySelector('#tr-list');
    fetch(src.href).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (hub) {
      if (!hub || !Array.isArray(hub.sections)) throw new Error('bad hub');
      Array.prototype.forEach.call(root.querySelectorAll('[data-tr]'), function (n) { var v = hub[n.getAttribute('data-tr')]; if (v) n.textContent = v; });
      // תמונת הבאנר מגיעה מ-hub.json (כמו בבאנרים של שאר המדורים); בעמוד עצמו מוגדרת תמונת ברירת מחדל לציור הראשוני
      var banner = root.querySelector('.hg-section-banner');
      if (banner && hub.hero && hub.hero.src) {
        var small = hub.hero.src640 && window.matchMedia && window.matchMedia('(max-width:700px)').matches;
        banner.style.backgroundImage = 'url("' + new URL(small ? hub.hero.src640 : hub.hero.src, src).href + '")';
      }
      var secs = hub.sections.filter(function (s) { return s && s.id && s.title && s.href; });
      list.setAttribute('data-count', secs.length);
      // כרטיס רגיל של האתר (אותם רכיבים כמו בעמודי "משחקים" ו"פינת היצירה")
      secs.forEach(function (s, i) {
        var art = el('span', { class: 'card-art' }, [el('img', { src: new URL(s.image, src).href, width: 640, height: 360, alt: '', 'aria-hidden': 'true', decoding: 'async', loading: i < 2 ? 'eager' : 'lazy' })]);
        var sub = [s.subtitle, s.description].filter(Boolean).join(' · ');
        list.appendChild(el('a', { class: 'card', href: new URL(s.href, src).href, 'data-section': s.id }, [
          art,
          el('span', { class: 'ribbon', text: s.title }),
          sub ? el('span', { class: 'card-sub', text: sub }) : null,
          s.meta ? el('span', { class: 'card-sub tr-meta', text: s.meta }) : null,
          el('span', { class: 'btn btn--gold', text: s.cta || 'כניסה למדור' })
        ]));
      });
      root.removeAttribute('aria-busy');
      document.documentElement.setAttribute('data-tr-ready', '');
    }).catch(function (e) {
      console.error('treasures: load failed', e);
      root.removeAttribute('aria-busy');
      list.appendChild(el('p', { class: 'panel tr-error', text: 'לא הצלחנו לטעון את המדור. נסו לרענן את הדף.' }));
    });
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-treasures]'), boot); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
