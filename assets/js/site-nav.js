/* החגים שלי — תפריט ניווט צדדי נשלף, משותף לכל עמודי התוכן.
   המבנה נקבע ב-site-config.js (HG.menu), כאן רק הרכיב עצמו: בנייה, סימון העמוד הנוכחי, פתיחה/סגירה, מקלדת וקוראי מסך.
   אינו נטען במסך הצביעה במסך מלא; כפתור התפריט מוסתר בזמן משחק (body.playing) ובמסך מלא, ואינו מודפס. */
(function () {
  'use strict';
  var HG = window.HG;
  if (!HG || !HG.menu) return;                       // site-config.js חייב להיטען לפני הקובץ הזה
  var doc = document, html = doc.documentElement, I = HG.icons, C = HG.contact;

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function norm(p) { return p.replace(/index\.html$/, '').replace(/\/?$/, '/'); }
  var ROOT_PATH = norm(new URL(HG.root).pathname);
  var CUR = norm(location.pathname);
  function pathOf(href) { return norm(new URL(href, HG.root).pathname); }

  /* ---------- מציאת הפריט הנוכחי: ההתאמה העמוקה והארוכה ביותר; דף הבית רק בהתאמה מדויקת ---------- */
  var best = null, bestLen = -1, uid = 0;
  (function walk(items, parents) {
    items.forEach(function (it) {
      it._parents = parents; it._id = 'hg-n' + (++uid);
      if (it.href != null) {
        var p = pathOf(it.href), exact = p === CUR;
        if ((exact || (p !== ROOT_PATH && CUR.indexOf(p) === 0)) && p.length > bestLen) { best = it; bestLen = p.length; it._exact = exact; }
      }
      if (it.children) walk(it.children, parents.concat(it));
    });
  })(HG.menu, []);
  var open = {};                                     // קבוצות שנפתחות אוטומטית: אלה שמכילות את העמוד הנוכחי
  if (best) { best._parents.forEach(function (p) { open[p._id] = true; }); if (best.children) open[best._id] = true; }   // גם מדור שיש לו תתי-מדורים נפתח כשנמצאים בו
  if (!Object.keys(open).length) { var g = HG.menu.filter(function (m) { return m.children; })[0]; if (g) open[g._id] = true; }   // בעמוד הבית: החג הראשון פתוח

  /* ---------- בניית ה-HTML ---------- */
  function ic(name, extra) { return '<span class="hg-ic' + (extra ? ' ' + extra : '') + '" aria-hidden="true">' + (I[name] || '') + '</span>'; }
  function rowInner(it) { return ic(it.icon) + '<span class="hg-lbl">' + esc(it.label) + '</span>'; }
  function cls(it) {
    var c = 'hg-row';
    if (it === best) c += ' is-current';
    return c;
  }
  function curAttr(it) { return it === best ? ' aria-current="' + (it._exact ? 'page' : 'location') + '"' : ''; }
  function isParent(it) { return !!best && best._parents.indexOf(it) !== -1; }
  function item(it) {
    var o = !!open[it._id], li = '<li class="hg-item' + (isParent(it) ? ' is-parent' : '') + '">';
    if (!it.children) {
      return li + '<a class="' + cls(it) + '" href="' + esc(new URL(it.href, HG.root).href) + '"' + curAttr(it) + '>' + rowInner(it) + '</a></li>';
    }
    var sid = it._id + '-sub', tl = esc(it.label);
    if (it.href == null) {                           // קבוצה בלבד: כל השורה מרחיבה ומצמצמת
      li += '<button type="button" class="hg-row hg-toggle" aria-expanded="' + o + '" aria-controls="' + sid + '">' + rowInner(it) + '<span class="hg-chev" aria-hidden="true">' + I.chevron + '</span></button>';
    } else {                                         // קבוצה שהיא גם קישור: קישור וכפתור הרחבה נפרד
      li += '<div class="hg-split"><a class="' + cls(it) + '" href="' + esc(new URL(it.href, HG.root).href) + '"' + curAttr(it) + '>' + rowInner(it) + '</a>' +
        '<button type="button" class="hg-chev hg-toggle" aria-expanded="' + o + '" aria-controls="' + sid + '" aria-label="' + tl + ': הצגה או הסתרה של תתי־המדורים">' + I.chevron + '</button></div>';
    }
    return li + '<div class="hg-sub' + (o ? ' is-open' : '') + '" id="' + sid + '"><ul>' + it.children.map(item).join('') + '</ul></div></li>';
  }
  function act(href, icon, kind, label, blank) {
    return '<li><a class="hg-row" href="' + href + '"' + (blank ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + ic(icon, 'hg-ic--' + kind) +
      '<span class="hg-lbl">' + label + (blank ? '<span class="sr-only"> (נפתח בלשונית חדשה)</span>' : '') + '</span></a></li>';
  }

  var burger = doc.createElement('button');
  burger.type = 'button'; burger.className = 'hg-burger'; burger.setAttribute('aria-label', 'פתיחת תפריט הניווט');
  burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-controls', 'hg-drawer'); burger.setAttribute('aria-haspopup', 'dialog');
  burger.innerHTML = I.menu;

  var overlay = doc.createElement('div'); overlay.className = 'hg-nav-overlay'; overlay.setAttribute('aria-hidden', 'true');

  var drawer = doc.createElement('aside');
  drawer.id = 'hg-drawer'; drawer.className = 'hg-drawer'; drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-modal', 'true'); drawer.setAttribute('aria-label', 'תפריט ניווט');
  drawer.setAttribute('inert', ''); drawer.setAttribute('aria-hidden', 'true');
  drawer.innerHTML =
    '<div class="hg-d-head">' +
      '<a class="hg-d-logo" href="' + esc(HG.root) + '"><img src="' + esc(HG.root) + 'assets/img/logo-640.webp" width="640" height="220" alt="החגים שלי – לעמוד הראשי"></a>' +
      '<button type="button" class="hg-d-close" aria-label="סגירת התפריט">' + I.close + '</button>' +
    '</div>' +
    '<div class="hg-d-body">' +
      '<nav aria-label="ניווט באתר"><ul class="hg-list">' + HG.menu.map(item).join('') + '</ul></nav>' +
      '<div class="hg-d-foot"><hr>' +
        '<ul class="hg-list">' +
          act(C.group, 'whatsapp', 'wa', 'הצטרפות לקבוצת העלונים', true) +
          act(C.whatsapp, 'whatsapp', 'wa', 'משוב והצעות בוואטסאפ', true) +
          act(C.mail, 'mail', 'mail', 'משוב והצעות במייל', false) +
        '</ul>' +
      '</div>' +
    '</div>';

  function mount() {
    var head = doc.querySelector('.site-head');
    if (head) { head.classList.add('site-head--nav'); head.appendChild(burger); }
    else { burger.classList.add('hg-burger--float'); doc.body.appendChild(burger); }
    doc.body.appendChild(overlay); doc.body.appendChild(drawer);
  }
  mount();

  /* ---------- פתיחה וסגירה ---------- */
  var isOpen = false, lastFocus = null, closeBtn = drawer.querySelector('.hg-d-close');
  function lockScroll(on) {
    if (on) {
      var sbw = window.innerWidth - html.clientWidth;                 // מונע קפיצת העמוד כשפס הגלילה נעלם
      if (sbw > 0) html.style[(getComputedStyle(html).direction === 'rtl') ? 'paddingLeft' : 'paddingRight'] = sbw + 'px';
      html.classList.add('hg-nav-open');
    } else {
      html.classList.remove('hg-nav-open'); html.style.paddingLeft = ''; html.style.paddingRight = '';
    }
  }
  function openNav() {
    if (isOpen) return; isOpen = true; lastFocus = doc.activeElement;
    lockScroll(true);
    drawer.removeAttribute('inert'); drawer.removeAttribute('aria-hidden');
    drawer.classList.add('is-open'); overlay.classList.add('is-open');
    burger.setAttribute('aria-expanded', 'true');
    var cur = drawer.querySelector('[aria-current]');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
    closeBtn.focus({ preventScroll: true });
  }
  function closeNav(restore, instant) {
    if (!isOpen) return; isOpen = false;
    if (instant) { drawer.style.transition = overlay.style.transition = 'none'; }
    drawer.classList.remove('is-open'); overlay.classList.remove('is-open');
    drawer.setAttribute('inert', ''); drawer.setAttribute('aria-hidden', 'true');
    burger.setAttribute('aria-expanded', 'false');
    lockScroll(false);
    if (instant) { void drawer.offsetWidth; drawer.style.transition = overlay.style.transition = ''; }
    if (restore !== false) { var f = lastFocus && doc.contains(lastFocus) ? lastFocus : burger; try { f.focus({ preventScroll: true }); } catch (e) {} }
  }

  burger.addEventListener('click', function () { isOpen ? closeNav() : openNav(); });
  closeBtn.addEventListener('click', function () { closeNav(); });
  overlay.addEventListener('click', function () { closeNav(); });

  drawer.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('.hg-toggle') : null;
    if (t) {                                                           // הרחבה / צמצום תת-מדורים
      var sub = doc.getElementById(t.getAttribute('aria-controls')), now = t.getAttribute('aria-expanded') !== 'true';
      t.setAttribute('aria-expanded', now ? 'true' : 'false'); sub.classList.toggle('is-open', now);
      return;
    }
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (!a.target && a.href.split('#')[0] === location.href.split('#')[0] && a.protocol !== 'mailto:') { e.preventDefault(); closeNav(); return; }   // אותו עמוד: רק סוגרים
    closeNav(false);                                                   // בחירת פריט סוגרת את התפריט וממשיכה לקישור
  });

  doc.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeNav(); return; }
    if (e.key !== 'Tab') return;
    var f = [].filter.call(drawer.querySelectorAll('a[href],button:not([disabled])'), function (n) { return n.offsetParent !== null && getComputedStyle(n).visibility !== 'hidden'; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1], a = doc.activeElement;
    if (!drawer.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }, true);

  window.addEventListener('pageshow', function (e) { if (e.persisted) closeNav(false, true); });   // חזרה מההיסטוריה: לא להשאיר תפריט פתוח
  doc.addEventListener('fullscreenchange', function () { html.classList.toggle('hg-fs', !!doc.fullscreenElement); });
})();
