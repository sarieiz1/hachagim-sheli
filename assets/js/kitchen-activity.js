/* "חוויות במטבח" – עמוד פעילות. כללי לכל חג ולכל פעילות: קורא את activity-he.json שבתיקיית הפעילות ובונה ממנו את העמוד.
   כל הנתיבים ב-JSON יחסיים לשורש האתר; השורש נקבע בעמוד עצמו ב-data-root (נתיב יחסי), כך שהכול עובד גם בנתיב משנה של GitHub Pages.
   הסימונים (מצרכים ושלבים) הם למעקב בלבד: לא נשמרים, לא נשלחים ולא מונעים התקדמות. אין הסתרה של שלבים.
   להוספת פעילות: תיקייה חדשה עם index.html (העתקה של פעילות קיימת) ו-activity-he.json, תמונות תחת assets/img/kitchen/ וכרטיס בעמוד תת-המדור. */
(function () {
  'use strict';

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function str(v) { return typeof v === 'string' && v.trim() ? v : ''; }

  function img(cls, url, alt, w, h, opts) {
    opts = opts || {};
    return el('img', { class: cls, src: url, alt: alt || '', width: w || false, height: h || false, decoding: 'async', loading: opts.eager ? 'eager' : 'lazy', fetchpriority: opts.eager ? 'high' : false });
  }

  /* תיבת סימון עם מונה ואיפוס לרשימה: onToggle מקבל (פריט, האם מסומן) */
  function wireList(list, counter, resetBtn, label, total) {
    function update() {
      var n = list.querySelectorAll('input[type=checkbox]:checked').length;
      counter.textContent = label.replace('{n}', n).replace('{total}', total);
      resetBtn.disabled = n === 0;
    }
    list.addEventListener('change', function (e) {
      var inp = e.target;
      if (!inp || inp.type !== 'checkbox') return;
      var item = inp.closest('li');
      if (item) item.classList.toggle('is-checked', inp.checked);
      update();
    });
    resetBtn.addEventListener('click', function () {
      Array.prototype.forEach.call(list.querySelectorAll('input[type=checkbox]'), function (i) {
        i.checked = false;
        var item = i.closest('li'); if (item) item.classList.remove('is-checked');
      });
      update();
    });
    update();
  }

  function section(id, title, cls) {
    var h = el('h2', { id: id + '-h', text: title });
    return { node: el('section', { id: id, class: cls, 'aria-labelledby': id + '-h' }, [h]), heading: h };
  }

  function render(root, d, site) {
    var u = function (p) { return new URL(p, site).href; };
    var out = document.createDocumentFragment();

    // כותרת ותיאור (הטקסט הקבוע בעמוד זהה לזה שב-JSON; כאן מתעדכן מהמקור)
    Array.prototype.forEach.call(root.querySelectorAll('[data-kc]'), function (n) { var v = str(d[n.getAttribute('data-kc')]); if (v) n.textContent = v; });

    // תמונת נושא
    var holder = root.querySelector('#kc-hero');
    if (holder && str(d.hero)) holder.appendChild(img('kc-hero__img', u(d.hero), d.heroAlt, d.heroWidth, d.heroHeight, { eager: true }));

    // פרטים: כמות, זמן, רמה, סוג
    var meta = root.querySelector('#kc-meta');
    if (meta) {
      [['כמות', d.yield], ['זמן הכנה', d.duration], ['רמה', d.difficulty], ['סוג', d.type]].forEach(function (m) {
        if (!str(m[1])) return;
        meta.appendChild(el('div', { class: 'kc-meta__item' }, [el('dt', { text: m[0] }), el('dd', { text: m[1] })]));
      });
    }

    // מצרכים
    var ings = (d.ingredients || []).filter(function (i) { return i && str(i.name); });
    if (ings.length) {
      var y = str(d.yield);
      var si = section('kc-ingredients', y ? 'מצרכים ' + (/^לפי(\s|$)/.test(y) ? '' : 'ל' + (/^\d/.test(y) ? '-' : '')) + y : 'מצרכים', 'kc-panel panel');   // "ל-6 סביבונים", "לחנוכייה אחת", "לפי כמות העיסה"
      var ul = el('ul', { class: 'kc-ings', role: 'list' });
      ings.forEach(function (i, idx) {
        var n = idx + 1, idN = 'kc-ing-' + n + '-n', idA = 'kc-ing-' + n + '-a';
        var cb = el('input', { type: 'checkbox', class: 'kc-check', 'aria-labelledby': idN + (str(i.amount) ? ' ' + idA : '') });
        var txt = el('span', { class: 'kc-ing__txt' }, [
          el('span', { id: idN, class: 'kc-ing__name', text: i.name }),
          str(i.amount) ? el('span', { id: idA, class: 'kc-ing__amt', text: i.amount }) : null
        ]);
        ul.appendChild(el('li', { class: 'kc-ing' }, [el('label', { class: 'kc-ing__row' }, [cb, i.image ? img('kc-ing__img', u(i.image), i.alt, i.width, i.height) : null, txt])]));
      });
      var cnt = el('p', { class: 'kc-count', text: '' });
      var rst = el('button', { type: 'button', class: 'kc-reset', text: 'איפוס סימוני המצרכים' });
      si.node.appendChild(el('p', { class: 'kc-lead', text: 'אפשר לסמן כל מצרך שהכנתם. הסימון הוא רק למעקב, ואפשר להתחיל בכל מצב.' }));
      si.node.appendChild(ul);
      si.node.appendChild(el('div', { class: 'kc-tools' }, [cnt, rst]));
      out.appendChild(si.node);
      wireList(ul, cnt, rst, 'סומנו {n} מתוך {total} מצרכים', ings.length);
    }

    // בטיחות: לפני השלבים
    if (str(d.safety)) {
      var ss = section('kc-safety', 'בטיחות', 'kc-safety');   // השדה safety ב-JSON: הנחיה ענינית ותמציתית (משפט או שניים), בלי רשימות הסתייגויות ארוכות
      ss.node.setAttribute('role', 'note');
      ss.node.insertBefore(el('span', { class: 'kc-safety__icon', 'aria-hidden': 'true', text: '!' }), ss.heading);
      ss.node.appendChild(el('p', { class: 'kc-safety__text', text: d.safety }));
      out.appendChild(ss.node);
    }

    // שלבי ההכנה
    var steps = (d.steps || []).filter(function (s) { return s && str(s.text); });
    if (steps.length) {
      var st = section('kc-steps', 'איך מכינים?', 'kc-panel panel');
      var ol = el('ol', { class: 'kc-steps', role: 'list' });
      steps.forEach(function (s, idx) {
        var num = s.number != null ? s.number : idx + 1, idT = 'kc-step-' + num + '-t';
        var done = el('label', { class: 'kc-done' }, [
          el('input', { type: 'checkbox', class: 'kc-check', 'aria-describedby': idT }),
          el('span', {}, [document.createTextNode('בוצע'), el('span', { class: 'sr-only', text: ' – שלב ' + num })])
        ]);
        ol.appendChild(el('li', { class: 'kc-step', id: 'kc-step-' + num }, [
          el('span', { class: 'kc-num', 'aria-hidden': 'true', text: String(num) }),
          s.image ? img('kc-step__img', u(s.image), s.alt, s.width, s.height) : null,
          el('div', { class: 'kc-step__body' }, [el('p', { class: 'kc-step__text', id: idT, text: s.text }), done])
        ]));
      });
      var cnt2 = el('p', { class: 'kc-count', text: '' });
      var rst2 = el('button', { type: 'button', class: 'kc-reset', text: 'איפוס סימוני השלבים' });
      st.node.appendChild(ol);
      st.node.appendChild(el('div', { class: 'kc-tools' }, [cnt2, rst2]));
      out.appendChild(st.node);
      wireList(ol, cnt2, rst2, 'בוצעו {n} מתוך {total} שלבים', steps.length);
    }

    // טיפ
    if (str(d.tip)) {
      var sp = section('kc-tip', 'טיפ לגיוון', 'kc-tip');
      sp.node.appendChild(el('p', { text: d.tip }));
      out.appendChild(sp.node);
    }

    // הדפסה: ה-PDF המצורף כמות שהוא (לא צילום מסך של העמוד)
    if (str(d.printPdf)) {
      var pdf = u(d.printPdf);
      // שם הקובץ להורדה: printDownloadName (אם הוגדר), ואחרת שם קובץ ה-PDF בפועל. לטיני בלבד (שמות בעברית נשברים בהורדה)
      var dlName = str(d.printDownloadName) || decodeURIComponent(pdf.split('?')[0].split('/').pop());
      var sr = section('kc-print', 'הדפסת כרטיס הפעילות', 'kc-panel panel kc-print');
      sr.heading.textContent = 'כרטיס להדפסה';
      sr.node.appendChild(el('p', { class: 'kc-lead', text: 'כרטיס הפעילות מוכן להדפסה על דף A4 לרוחב, בעמוד אחד.' }));
      var acts = el('div', { class: 'kc-actions' }, [
        el('a', { class: 'btn btn--gold', href: pdf, target: '_blank', rel: 'noopener', type: 'application/pdf', 'aria-label': 'הדפסת כרטיס הפעילות (נפתח בלשונית חדשה)', 'data-kc-print': '', text: 'הדפסת כרטיס הפעילות' }),
        el('a', { class: 'btn', href: pdf, download: dlName, 'data-kc-download': '', text: 'הורדת הכרטיס (PDF)' })
      ]);
      sr.node.appendChild(acts);
      sr.node.appendChild(el('p', { class: 'kc-hint', text: 'הכפתור הראשון פותח את הכרטיס בלשונית חדשה, ומשם מדפיסים. אם אי אפשר להדפיס מהמכשיר, אפשר להוריד את הקובץ ולהדפיס אותו מאוחר יותר.' }));
      if (str(d.printPreview)) {
        sr.node.appendChild(el('figure', { class: 'kc-preview' }, [
          el('a', { href: pdf, target: '_blank', rel: 'noopener', type: 'application/pdf', 'data-kc-preview': '' }, [img('kc-preview__img', u(d.printPreview), d.printPreviewAlt, d.printPreviewWidth, d.printPreviewHeight)]),
          el('figcaption', { text: 'תצוגה מקדימה. לחיצה על התמונה פותחת את ה-PDF.' })
        ]));
      }
      out.appendChild(sr.node);
    }

    var target = root.querySelector('#kc-body');
    target.appendChild(out);
    root.removeAttribute('aria-busy');
    document.documentElement.setAttribute('data-kc-ready', '');
  }

  function boot(root) {
    var src = new URL(root.getAttribute('data-src'), location.href);
    var site = new URL(root.getAttribute('data-root') || './', location.href);
    fetch(src.href).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) {
      if (!d || typeof d !== 'object' || !Array.isArray(d.steps)) throw new Error('bad activity');
      render(root, d, site);
    }).catch(function (e) {
      console.error('kitchen-activity: load failed', e);
      root.removeAttribute('aria-busy');
      root.querySelector('#kc-body').appendChild(el('p', { class: 'panel kc-error', role: 'alert', text: 'לא הצלחנו לטעון את הפעילות. נסו לרענן את הדף.' }));
    });
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-kitchen-activity]'), boot); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
