/* "הידעת?" – ממשק המדור. כללי ומשותף לכל החגים: מקבל מהעמוד רק כתובת של קובץ נתונים (data-src על [data-hayadata]).
   כל התוכן (שאלות, תשובות, הרחבות, מקורות, קטגוריות, איורים) בא מקובץ ה-JSON; כל הטקסטים הקבועים של הממשק כאן אינם תלויים בחג.
   שלושה שלבים: סקרנות (כרטיס עם שאלה) ← גילוי (תשובה קצרה + מקורות) ← העמקה (חלון הרחבה). אין חידון, ניקוד או טיימר.
   הלוגיקה הטהורה (חיפוש, סדר, אימות, שמירה) נמצאת ב-hayadata-core.js. */
(function () {
  'use strict';
  var Core = window.HayaDataCore;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- טקסטים קבועים של הממשק ---------- */
  var STR = {
    all: 'הכל',
    go: 'לחצו וגלו!',
    more: 'מעניין אותי לדעת עוד',
    back: 'חזרה לשאלה',
    answer: 'התשובה',
    sources: 'מראי מקום:',
    seen: 'התגלה',
    close: 'סגירה',
    closeAria: 'סגירת החלון',
    related: 'אולי יעניין אותך גם',
    srcType: 'סוג המקורות: ',
    paraSources: 'מראי מקום לפסקה',
    illusShort: 'איור להמחשה בלבד, נוצר בבינה מלאכותית.',
    illusHistorical: 'איור סמלי שנוצר בבינה מלאכותית, להמחשה בלבד. הוא אינו תצלום ואינו מציג את הפריט ההיסטורי המקורי; התיעוד האמיתי נמצא במקורות המקושרים.',
    illusAlt: 'איור סמלי להמחשה',
    resultsAll: function (n) { return 'מוצגות כל ' + n + ' השאלות'; },
    results: function (n) { return n === 1 ? 'מוצגת שאלה אחת' : 'מוצגות ' + n + ' שאלות'; },
    counter: function (n, t) { return 'גילית ' + n + ' מתוך ' + t; },
    counterDone: function (t) { return 'גילית את כל ' + t + ' הפריטים. כל הכבוד!'; },
    revealed: 'התשובה נחשפה',
    surprise: function (q) { return 'הגענו לשאלה: ' + q; },
    noSurprise: 'אין שאלות להפתעה. נסו לנקות את החיפוש או את הסינון.',
    filterCleared: 'הסינון והחיפוש נוקו כדי להציג את הכרטיס.',
    resetDone: 'הגילויים אופסו',
    loadFail: 'לא הצלחנו לטעון את התכנים. בדקו את החיבור ונסו שוב.',
    dataFail: 'יש בעיה במבנה התכנים, ולכן המדור לא מוצג.',
    noStore: 'הדפדפן אינו מאפשר שמירה, ולכן הגילויים יישמרו רק עד סגירת הדף.'
  };

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function icon(id, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'hy-ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#' + id); s.appendChild(u);
    return s;
  }
  var reduced = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function init(root) {
    var dataURL = new URL(root.getAttribute('data-src'), location.href);
    var ui = {
      grid: $('#hy-grid', root), status: $('#hy-status', root), empty: $('#hy-empty', root), search: $('#hy-q', root),
      clear: $('#hy-clear', root), surprise: $('#hy-surprise', root), filters: $('#hy-filters', root),
      fwrap: $('#hy-filters-wrap', root), fadeStart: $('#hy-fade-start', root), fadeEnd: $('#hy-fade-end', root),
      count: $('#hy-count', root), bar: $('#hy-bar', root), reset: $('#hy-reset', root), error: $('#hy-error', root),
      dlg: $('#hy-dialog'), dlgTitle: $('#hy-dlg-title'), dlgKicker: $('#hy-dlg-kicker'), dlgContent: $('#hy-dlg-content'),
      dlgScroll: $('#hy-dlg-scroll'), confirm: $('#hy-confirm'), toast: $('#hy-toast'), tools: $('#hy-tools', root)
    };

    fetch(dataURL.href).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      var problems = Core.validateFacts(data);
      if (problems.length) { console.error('hayadata: invalid data', problems); return fail(STR.dataFail); }
      start(data);
    }).catch(function (e) { console.error('hayadata: load failed', e); fail(STR.loadFail, true); });

    function fail(msg, retry) {
      ui.error.hidden = false; ui.error.textContent = '';
      ui.error.appendChild(el('p', { text: msg }));
      if (retry) ui.error.appendChild(el('button', { type: 'button', class: 'btn', text: 'ניסיון נוסף', onclick: '' }));
      var b = $('button', ui.error); if (b) b.addEventListener('click', function () { location.reload(); });
      ui.tools.hidden = true;
      root.removeAttribute('aria-busy');
    }

    function start(data) {
      var catById = {}; data.categories.forEach(function (c) { catById[c.id] = c; });
      var itemById = {}; data.items.forEach(function (i) { itemById[i.id] = i; });
      var total = data.items.length;
      var ordered = Core.balancedOrder(data.items, data.categories.map(function (c) { return c.id; }));
      var url = function (rel) { return new URL(rel, dataURL).href; };
      var store = null; try { store = window.localStorage; } catch (e) { store = null; }   // בדפדפנים מסוימים עצם הגישה נכשלת כשהאחסון חסום
      var progress = Core.createProgress(store, data.holidayId, data.items.map(function (i) { return i.id; }));
      var qNorm = {}; data.items.forEach(function (i) { qNorm[i.id] = Core.normalize(i.question); });
      var cards = {};                // id -> {li, art, state, ...}
      var activeCat = 'all', lastSurprise = null, toastT = 0, answerTimers = {}, warnedNoStore = false;
      var dlgState = { trigger: null, scrollY: 0, restore: true };

      // טקסטים מהנתונים (שלא תלויים בחג מסוים)
      $$('[data-hy-halacha]').forEach(function (n) { n.textContent = data.halachaNotice || ''; });
      if (!data.halachaNotice) $$('[data-hy-halacha-wrap]').forEach(function (n) { n.hidden = true; });
      $$('[data-hy-total]').forEach(function (n) { n.textContent = total; });
      ui.bar.setAttribute('aria-valuemax', total);

      /* ---------- אינדיקציה לגלילת המסננים (בטלפון): דהייה וחץ בצד שבו יש עוד קטגוריות ----------
         ב-RTL ההתחלה בימין והסוף בשמאל; scrollLeft שלילי בדפדפנים, ולכן עובדים עם הערך המוחלט. */
      function updateFades() {
        var f = ui.filters, max = f.scrollWidth - f.clientWidth, pos = Math.abs(f.scrollLeft);
        ui.fwrap.classList.toggle('can-start', max > 2 && pos > 2);
        ui.fwrap.classList.toggle('can-end', max > 2 && pos < max - 2);
      }
      function nudge(towardEnd) {
        var f = ui.filters, rtl = getComputedStyle(f).direction === 'rtl', step = Math.max(120, f.clientWidth * 0.6);
        f.scrollBy({ left: (towardEnd ? 1 : -1) * (rtl ? -1 : 1) * step, behavior: reduced() ? 'auto' : 'smooth' });
      }

      /* ---------- סינון וחיפוש ---------- */
      function buildFilters() {
        var mk = function (id, label, iconUrl) {
          var b = el('button', { type: 'button', class: 'hy-chip', 'data-cat': id, 'aria-pressed': id === 'all' ? 'true' : 'false' },
            [iconUrl ? el('img', { src: iconUrl, alt: '', width: 28, height: 28 }) : null, el('span', { text: label })]);
          ui.filters.appendChild(b);
        };
        mk('all', STR.all);
        data.categories.forEach(function (c) { mk(c.id, c.label, url(c.icon)); });
      }
      function visibleIds() {
        var q = ui.search.value;
        return ordered.filter(function (i) {
          return (activeCat === 'all' || i.categoryId === activeCat) && Core.matches(qNorm[i.id], q);
        }).map(function (i) { return i.id; });
      }
      function applyFilter(announce) {
        var vis = {}, ids = visibleIds(), n = ids.length;
        ids.forEach(function (id) { vis[id] = true; });
        ordered.forEach(function (i) { cards[i.id].li.hidden = !vis[i.id]; });
        ui.empty.hidden = n > 0;
        ui.clear.hidden = !ui.search.value;
        $$('.hy-chip', ui.filters).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-cat') === activeCat ? 'true' : 'false'); });
        if (announce !== false) ui.status.textContent = (activeCat === 'all' && !ui.search.value.trim()) ? STR.resultsAll(total) : STR.results(n);
        return ids;
      }

      /* ---------- מונה, סימון גילויים ---------- */
      function refreshProgress() {
        var n = progress.count();
        ui.count.textContent = n >= total ? STR.counterDone(total) : STR.counter(n, total);
        ui.bar.setAttribute('aria-valuenow', n);
        ui.bar.firstElementChild.style.width = (n / total * 100) + '%';
        ui.reset.disabled = n === 0;
        ordered.forEach(function (i) { markSeen(i.id); });
      }
      function markSeen(id) {
        var c = cards[id], seen = progress.has(id);
        c.article.setAttribute('data-seen', seen ? 'true' : 'false');
        c.seen.hidden = !seen;
      }

      /* ---------- כרטיס ---------- */
      function buildCard(item, idx) {
        var cat = catById[item.categoryId], qid = 'hy-q-' + item.id, aid = 'hy-a-' + item.id;
        var eager = idx < 4;
        var img = el('img', {
          src: url(item.illustration.asset), width: 640, height: 360, alt: '', decoding: 'async',
          loading: eager ? 'eager' : 'lazy', fetchpriority: idx < 2 ? 'high' : false
        });
        var catBadge = el('span', { class: 'hy-cat', role: 'img', 'aria-label': 'קטגוריה: ' + cat.label, title: cat.label },
          [el('img', { src: url(cat.icon), alt: '', width: 44, height: 44 })]);
        var seen = el('span', { class: 'hy-seen', hidden: true }, [icon('i-check'), STR.seen]);
        var go = el('button', { type: 'button', class: 'btn btn--gold hy-go', 'aria-expanded': 'false', 'aria-controls': aid, text: STR.go });
        var reveal = el('div', { class: 'hy-reveal', id: aid }, [el('div', { class: 'hy-reveal__in' })]);
        var article = el('article', { class: 'hy-card', 'data-state': 'closed', 'data-id': item.id, 'data-cat': item.categoryId, 'aria-labelledby': qid }, [
          el('div', { class: 'hy-card__art' }, [img, catBadge, seen]),
          el('div', { class: 'hy-card__body' }, [
            el('h3', { class: 'hy-q', id: qid, text: item.question }),
            el('div', { class: 'hy-cta' }, [el('div', { class: 'hy-cta__in' }, [go])]),
            reveal
          ])
        ]);
        var li = el('li', { class: 'hy-item', 'data-id': item.id }, [article]);
        cards[item.id] = { li: li, article: article, img: img, seen: seen, go: go, reveal: reveal, inner: reveal.firstChild, item: item };
        return li;
      }
      function altFor(item) { return item.illustration.alt || STR.illusAlt; }

      function sourceLinks(item, ids) {
        var ul = el('ul', { class: 'hy-src__list' });
        ids.forEach(function (sid) {
          var s = item.sources.filter(function (x) { return x.id === sid; })[0];
          if (!s) return;
          // מראה המקום מוצג כטקסט בלבד. כתובת ה-URL נשארת בקובץ הנתונים לצורכי אימות ותחזוקה, ואינה מוצגת ואינה קישור.
          ul.appendChild(el('li', { class: 'hy-cite', 'data-source-id': s.id, text: s.label }));
        });
        return el('div', { class: 'hy-src', role: 'group', 'aria-label': STR.paraSources }, [el('span', { class: 'hy-src__label', text: STR.sources }), ul]);
      }

      function reveal(id, opts) {
        opts = opts || {};
        var c = cards[id], item = c.item;
        if (c.article.getAttribute('data-state') === 'open') return;
        clearTimeout(answerTimers[id]);
        if (!c.inner.firstChild) {
          var answer = el('div', { class: 'hy-answer', tabindex: '-1', role: 'group', 'aria-label': STR.answer }, [
            el('p', { class: 'hy-answer__label', text: STR.answer }),
            el('p', { class: 'hy-answer__text', text: item.shortAnswer }),
            sourceLinks(item, item.shortAnswerSourceIds)
          ]);
          var actions = el('div', { class: 'hy-actions' }, [
            el('button', { type: 'button', class: 'btn hy-more', text: STR.more }),
            el('button', { type: 'button', class: 'hy-back' }, [icon('i-undo'), STR.back])
          ]);
          c.inner.appendChild(answer); c.inner.appendChild(actions);
        }
        c.img.alt = altFor(item);
        c.article.setAttribute('data-state', 'open');
        c.go.setAttribute('aria-expanded', 'true');
        var isNew = progress.add(id);
        if (isNew) { refreshProgress(); if (!progress.isPersistent() && !warnedNoStore) { warnedNoStore = true; showToast(STR.noStore); } }
        if (!opts.silent) ui.status.textContent = STR.revealed;
        if (!opts.noFocus) {
          // ממקדים את התשובה (הכפתור הראשי הוסתר) כדי שקורא מסך ומשתמש מקלדת ימשיכו משם
          requestAnimationFrame(function () { try { $('.hy-answer', c.inner).focus({ preventScroll: true }); } catch (e) {} keepInView(c.article); });
        }
      }
      function keepInView(node) {
        var done = function () {
          var r = node.getBoundingClientRect();
          if (r.bottom > window.innerHeight - 8 || r.top < 0) node.scrollIntoView({ block: r.height > window.innerHeight ? 'start' : 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
        };
        if (reduced()) done(); else setTimeout(done, 460);
      }
      function collapse(id, opts) {
        opts = opts || {};
        var c = cards[id];
        if (c.article.getAttribute('data-state') !== 'open') return;
        c.article.setAttribute('data-state', 'closed');
        c.go.setAttribute('aria-expanded', 'false');
        c.img.alt = '';
        // התשובה מוסרת מה-DOM אחרי שהאנימציה הסתיימה: במצב שאלה אין בדף שום רמז לתשובה
        clearTimeout(answerTimers[id]);
        var wipe = function () { if (c.article.getAttribute('data-state') === 'closed') c.inner.textContent = ''; };
        if (reduced()) wipe(); else answerTimers[id] = setTimeout(wipe, 520);
        if (!opts.noFocus) requestAnimationFrame(function () { c.go.focus({ preventScroll: true }); });
      }
      function collapseAll() { ordered.forEach(function (i) { collapse(i.id, { noFocus: true }); }); }

      /* ---------- ניווט לכרטיס (הפתעה / פריט קשור): תמיד במצב שאלה ---------- */
      function goToCard(id, opts) {
        opts = opts || {};
        var c = cards[id];
        if (c.li.hidden) {
          activeCat = 'all'; ui.search.value = ''; applyFilter(false);
          showToast(STR.filterCleared);
        }
        collapse(id, { noFocus: true });
        c.go.focus({ preventScroll: true });
        c.article.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
        c.article.classList.remove('is-target'); void c.article.offsetWidth; c.article.classList.add('is-target');
        setTimeout(function () { c.article.classList.remove('is-target'); }, 2200);
        if (opts.announce) ui.status.textContent = opts.announce;
      }
      function doSurprise() {
        var ids = visibleIds();
        if (!ids.length) { showToast(STR.noSurprise); return; }
        var pick = Core.pickSurprise(ids.map(function (i) { return itemById[i]; }), progress.has, lastSurprise);
        lastSurprise = pick.id;
        goToCard(pick.id, { announce: STR.surprise(pick.question) });
      }

      /* ---------- חלון הרחבה ---------- */
      var lockClass = 'hy-lock';
      function openDialog(id, trigger) {
        var item = itemById[id], cat = catById[item.categoryId];
        dlgState.trigger = trigger; dlgState.scrollY = window.scrollY; dlgState.restore = true;
        ui.dlgTitle.textContent = item.question;
        ui.dlgKicker.textContent = '';
        ui.dlgKicker.appendChild(el('img', { src: url(cat.icon), alt: '', width: 32, height: 32 }));
        ui.dlgKicker.appendChild(el('span', { text: cat.label }));
        var c = ui.dlgContent; c.textContent = '';
        var historical = item.sourceType === 'historical';
        // איור + הבהרה שהוא סמלי
        c.appendChild(el('figure', { class: 'hy-fig' }, [
          el('img', { src: url(item.illustration.asset), width: 640, height: 360, alt: altFor(item), decoding: 'async' }),
          el('figcaption', { class: historical ? 'is-strong' : '', text: historical ? STR.illusHistorical : STR.illusShort })
        ]));
        // פסקאות ההרחבה, ולצד כל אחת המקורות שלה
        var body = el('div', { class: 'hy-paras' });
        item.details.forEach(function (p) {
          body.appendChild(el('section', { class: 'hy-para' }, [el('p', { class: 'hy-para__text', text: p.text }), sourceLinks(item, p.sourceIds)]));
        });
        c.appendChild(body);
        if (Core.SOURCE_TYPE_LABELS[item.sourceType]) c.appendChild(el('p', { class: 'hy-meta', text: STR.srcType + Core.SOURCE_TYPE_LABELS[item.sourceType] }));
        // פריטים קשורים
        var rel = (item.relatedIds || []).filter(function (r) { return itemById[r]; });
        if (rel.length) {
          var ul = el('ul', { class: 'hy-rel__list' });
          rel.forEach(function (rid) {
            var ri = itemById[rid];
            ul.appendChild(el('li', null, [el('button', { type: 'button', class: 'hy-rel__btn', 'data-id': rid }, [
              el('img', { src: url(catById[ri.categoryId].icon), alt: '', width: 32, height: 32 }), el('span', { text: ri.question })
            ])]));
          });
          c.appendChild(el('nav', { class: 'hy-rel', 'aria-label': STR.related }, [el('h3', { text: STR.related }), ul]));
        }
        // הערות: הלכתית (בחלונות שאינם היסטוריים) ואיורים
        var notes = el('div', { class: 'hy-notes-in' });
        if (data.halachaNotice && Core.needsHalachaNotice(item)) notes.appendChild(el('p', { class: 'hy-halacha', text: data.halachaNotice }));
        c.appendChild(notes);
        c.appendChild(el('div', { class: 'hy-dlg__foot' }, [el('button', { type: 'button', class: 'btn hy-dlg-close', text: STR.close })]));

        document.documentElement.classList.add(lockClass);
        if (typeof ui.dlg.showModal === 'function') ui.dlg.showModal(); else ui.dlg.setAttribute('open', '');
        ui.dlgScroll.scrollTop = 0;
      }
      function closeDialog(restoreFocus) {
        dlgState.restore = restoreFocus !== false;
        if (typeof ui.dlg.close === 'function' && ui.dlg.open) ui.dlg.close(); else { ui.dlg.removeAttribute('open'); onDialogClosed(); }
      }
      function onDialogClosed() {
        document.documentElement.classList.remove(lockClass);
        if (!ui.dlg.open) ui.dlgContent.textContent = '';      // (אירוע close מגיע באיחור קל; לא מוחקים תוכן של חלון שנפתח מחדש)
        // חוזרים בדיוק למקום שבו היינו: אותו מיקום גלילה ואותו כפתור
        if (Math.abs(window.scrollY - dlgState.scrollY) > 1) window.scrollTo({ top: dlgState.scrollY, behavior: 'instant' });
        var t = dlgState.trigger; dlgState.trigger = null;
        if (dlgState.restore && t && document.contains(t)) t.focus({ preventScroll: true });
      }

      /* ---------- הודעה קצרה ---------- */
      function showToast(msg) {
        ui.toast.textContent = msg; ui.toast.classList.add('show');
        clearTimeout(toastT); toastT = setTimeout(function () { ui.toast.classList.remove('show'); }, 3600);
      }

      /* ---------- בניית הדף ---------- */
      buildFilters();
      updateFades();
      var frag = document.createDocumentFragment();
      ordered.forEach(function (it, idx) { frag.appendChild(buildCard(it, idx)); });
      ui.grid.appendChild(frag);
      refreshProgress();
      applyFilter(false);
      root.removeAttribute('aria-busy');
      document.documentElement.setAttribute('data-hy-ready', '');

      /* ---------- אירועים ---------- */
      ui.grid.addEventListener('click', function (e) {
        var article = e.target.closest('.hy-card'); if (!article) return;
        var id = article.getAttribute('data-id');
        if (e.target.closest('.hy-more')) return openDialog(id, e.target.closest('.hy-more'));
        if (e.target.closest('.hy-back')) return collapse(id);
        if (article.getAttribute('data-state') === 'closed') reveal(id);   // כל הכרטיס (או הכפתור) חושף
      });
      ui.filters.addEventListener('click', function (e) {
        var b = e.target.closest('.hy-chip'); if (!b) return;
        activeCat = b.getAttribute('data-cat'); applyFilter();
        if (b.scrollIntoView && ui.filters.scrollWidth > ui.filters.clientWidth) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduced() ? 'auto' : 'smooth' });
      });
      ui.filters.addEventListener('scroll', updateFades, { passive: true });
      window.addEventListener('resize', updateFades);
      ui.fadeEnd.addEventListener('click', function () { nudge(true); });
      ui.fadeStart.addEventListener('click', function () { nudge(false); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateFades);
      ui.search.addEventListener('input', function () { applyFilter(); });
      ui.search.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ui.search.value) { ui.search.value = ''; applyFilter(); } });
      ui.clear.addEventListener('click', function () { ui.search.value = ''; applyFilter(); ui.search.focus(); });
      $('#hy-show-all', root).addEventListener('click', function () { activeCat = 'all'; ui.search.value = ''; applyFilter(); ui.search.focus(); });
      ui.surprise.addEventListener('click', doSurprise);

      ui.dlg.addEventListener('click', function (e) {
        if (e.target === ui.dlg) return closeDialog();             // לחיצה על הרקע
        if (e.target.closest('#hy-dlg-x, .hy-dlg-close')) return closeDialog();
        var rb = e.target.closest('.hy-rel__btn');
        if (rb) { var rid = rb.getAttribute('data-id'); closeDialog(false); setTimeout(function () { goToCard(rid, { announce: STR.surprise(itemById[rid].question) }); }, 0); }
      });
      ui.dlg.addEventListener('close', onDialogClosed);

      // איפוס הגילויים, באישור המשתמש בלבד
      ui.reset.addEventListener('click', function () {
        if (typeof ui.confirm.showModal === 'function') ui.confirm.showModal(); else ui.confirm.setAttribute('open', '');
      });
      ui.confirm.addEventListener('click', function (e) {
        if (e.target === ui.confirm) return ui.confirm.close();
        if (e.target.closest('#hy-confirm-no')) return ui.confirm.close();
        if (e.target.closest('#hy-confirm-yes')) {
          progress.clear(); collapseAll(); refreshProgress(); ui.confirm.close(); showToast(STR.resetDone);
          ui.status.textContent = STR.resetDone;
        }
      });
      ui.confirm.addEventListener('close', function () { try { ui.reset.focus({ preventScroll: true }); } catch (e) {} });

      // סנכרון בין לשוניות
      window.addEventListener('storage', function (e) {
        if (e.key !== progress.key) return;
        progress.reload(); refreshProgress();
      });

      // לבדיקות אוטומטיות בלבד: אין בכך שימוש באתר עצמו
      window.__hayadata = { items: ordered, state: function () { return { discovered: progress.list(), active: activeCat, query: ui.search.value }; } };
    }
  }

  function boot() { $$('[data-hayadata]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
