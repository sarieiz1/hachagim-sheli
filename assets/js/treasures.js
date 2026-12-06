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
      var hi = root.querySelector('#tr-hero-img');
      if (hi && hub.hero && hub.hero.src) {
        hi.src = new URL(hub.hero.src, src).href;
        if (hub.hero.src640) hi.srcset = new URL(hub.hero.src640, src).href + ' 640w, ' + new URL(hub.hero.src, src).href + ' ' + hub.hero.width + 'w';
        if (hub.hero.alt) hi.alt = hub.hero.alt;
      }
      var secs = hub.sections.filter(function (s) { return s && s.id && s.title && s.href; });
      list.setAttribute('data-count', secs.length);
      secs.forEach(function (s, i) {
        var art = el('span', { class: 'tr-card__art' }, [el('img', { src: new URL(s.image, src).href, width: 640, height: 360, alt: '', decoding: 'async', loading: i < 2 ? 'eager' : 'lazy' })]);
        var body = el('span', { class: 'tr-card__body' }, [
          el('span', { class: 'ribbon tr-card__title', text: s.title }),
          s.subtitle ? el('span', { class: 'tr-card__sub', text: s.subtitle }) : null,
          s.description ? el('span', { class: 'tr-card__desc', text: s.description }) : null,
          s.meta ? el('span', { class: 'tr-card__meta', text: s.meta }) : null,
          el('span', { class: 'btn btn--gold', text: s.cta || 'כניסה למדור' })
        ]);
        var a = el('a', { class: 'tr-card', href: new URL(s.href, src).href, 'data-section': s.id }, [art, body]);
        list.appendChild(el('li', null, [a]));
      });
      root.removeAttribute('aria-busy');
      document.documentElement.setAttribute('data-tr-ready', '');
    }).catch(function (e) {
      console.error('treasures: load failed', e);
      root.removeAttribute('aria-busy');
      list.appendChild(el('li', { class: 'panel tr-error', text: 'לא הצלחנו לטעון את המדור. נסו לרענן את הדף.' }));
    });
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-treasures]'), boot); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
