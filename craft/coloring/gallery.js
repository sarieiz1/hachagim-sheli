/* גלריית דפי הצביעה: נטענת מ-assets/coloring/pages.json */
(function () {
  'use strict';
  var grid = document.getElementById('gallery');

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(id) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + id); s.appendChild(u); return s;
  }
  function btn(tag, cls, iconId, label) { var b = el(tag, cls); b.appendChild(icon(iconId)); b.appendChild(document.createTextNode(label)); return b; }
  function fileName(p) { return 'hachagim-sheli-' + p.id + '-blank.png'; }

  function card(p, saved) {
    var lvl = Craft.levelOf(p.difficulty), colorUrl = 'color/?page=' + encodeURIComponent(p.id);
    var c = el('article', 'cr-card'); c.dataset.id = p.id;
    var art = el('a', 'cr-art'); art.href = colorUrl; art.tabIndex = -1; art.setAttribute('aria-hidden', 'true');
    var img = new Image(); img.alt = ''; img.width = 520; img.height = 735; img.loading = 'lazy'; img.decoding = 'async'; img.src = p.thumb;
    art.appendChild(img);
    if (saved) { art.classList.add('has-save'); img.src = saved.thumbUrl; img.dataset.fallback = p.thumb; }
    if (saved) c.appendChild(el('span', 'badge', 'הציור שלכם שמור'));
    else if (p.bonus) c.appendChild(el('span', 'badge', 'בונוס'));
    c.appendChild(art);
    c.appendChild(el('h3', 'cr-title', p.title));
    var lv = el('p', 'cr-level'); lv.appendChild(el('span', 'cr-lv-l', 'רמת קושי: '));
    if (lvl) { var dots = el('span', 'cr-dots'); dots.setAttribute('aria-hidden', 'true'); for (var i = 1; i <= 5; i++) dots.appendChild(el('i', i <= lvl ? 'on' : '')); lv.appendChild(dots); }
    lv.appendChild(el('b', null, p.difficulty || ''));
    c.appendChild(lv);

    var acts = el('div', 'cr-acts');
    var go = btn('a', 'btn btn--gold cr-go', 'brush', saved ? 'המשיכו לצבוע' : 'צביעה באתר'); go.href = colorUrl;
    go.setAttribute('aria-label', (saved ? 'המשיכו לצבוע: ' : 'צביעה באתר: ') + p.title);
    var dl = btn('a', 'btn cr-sm', 'download', 'הורדה'); dl.href = p.url; dl.download = fileName(p);
    dl.setAttribute('aria-label', 'הורדת הדף הריק: ' + p.title);
    var pr = btn('button', 'btn cr-sm', 'print', 'הדפסה'); pr.type = 'button';
    pr.setAttribute('aria-label', 'הדפסת הדף הריק: ' + p.title);
    pr.addEventListener('click', function () { Craft.printImage(p.url).catch(function () { Craft.toast('לא הצלחנו להכין את ההדפסה'); }); });
    acts.appendChild(go); acts.appendChild(dl); acts.appendChild(pr);
    c.appendChild(acts);
    return c;
  }

  function render(pages, savedMap) {
    grid.textContent = '';
    pages.forEach(function (p) { grid.appendChild(card(p, savedMap[p.id])); });
    grid.setAttribute('aria-busy', 'false');
    // אם תמונת הציור השמור נכשלה בטעינה, חוזרים לתמונה המקדימה הרגילה
    grid.querySelectorAll('img[data-fallback]').forEach(function (im) { im.addEventListener('error', function () { im.src = im.dataset.fallback; }, { once: true }); });
  }

  function fail(msg) {
    grid.setAttribute('aria-busy', 'false'); grid.textContent = '';
    var p = document.createElement('p'); p.className = 'cr-status cr-status--err'; p.textContent = msg; grid.appendChild(p);
  }

  Craft.loadPages().then(function (pages) {
    if (!pages.length) return fail('עדיין אין ציורים להצגה. כדאי לחזור בקרוב!');
    return Craft.Store.all().then(function (rows) {
      var m = {};
      (rows || []).forEach(function (r) { if (r && r.thumb && r.painted !== false) m[r.id] = { thumbUrl: URL.createObjectURL(r.thumb) }; });
      render(pages, m);
    });
  }).catch(function () { fail('לא הצלחנו לטעון את הציורים. נסו לרענן את הדף.'); });
})();
