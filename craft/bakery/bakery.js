/* מאפיית הסופגניות – מודול ההדפסה: טוען את assets/bakery/manifest.json ובונה את כרטיסי הדפים הבודדים.
   בורר גרסה משותף (צבעונית / לצביעה עצמית) מחליף את התצוגה המקדימה ואת קישורי ההדפסה וההורדה בכל הכרטיסים.
   הכול בצד הלקוח בלבד, בלי שירותים חיצוניים. נתיבים נגזרים ממיקום הסקריפט, ולכן עובדים גם תחת /hachagim-sheli/. */
(function () {
  'use strict';
  var here = document.currentScript && document.currentScript.src ? document.currentScript.src : location.href;
  var MANIFEST_URL = new URL('../../assets/bakery/manifest.json', here).href;
  var VARIANTS = { color: 'צבעונית', coloring: 'לצביעה עצמית' };
  var ORIENT = { portrait: 'A4 לאורך', landscape: 'A4 לרוחב' };
  var grid = document.getElementById('bakery-pages'), picker = document.getElementById('variant-picker'), live = document.getElementById('variant-live');
  var cards = [], current = 'color';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(id) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + id); s.appendChild(u); return s;
  }
  function btn(cls, iconId, label) { var b = el('a', cls); b.appendChild(icon(iconId)); b.appendChild(document.createTextNode(label)); return b; }
  function abs(rel) { return new URL(rel, MANIFEST_URL).href; }

  function build(p) {
    var land = p.orientation === 'landscape';
    var c = el('article', 'cr-card bk-card' + (land ? ' bk-card--land' : '')); c.dataset.id = p.id;
    var art = el('a', 'cr-art'); art.target = '_blank'; art.rel = 'noopener'; art.tabIndex = -1; art.setAttribute('aria-hidden', 'true');
    var img = new Image(); img.alt = ''; img.width = land ? 520 : 368; img.height = land ? 368 : 520; img.loading = 'lazy'; img.decoding = 'async';
    art.appendChild(img); c.appendChild(art);
    c.appendChild(el('p', 'bk-num', 'דף ' + p.number));
    c.appendChild(el('h3', 'cr-title', p.title));
    var meta = el('p', 'cr-level'); c.appendChild(meta);
    var acts = el('div', 'cr-acts');
    var pr = btn('btn cr-sm', 'print', 'הדפסה'); pr.target = '_blank'; pr.rel = 'noopener';
    var dl = btn('btn cr-sm', 'download', 'הורדה');
    acts.appendChild(pr); acts.appendChild(dl); c.appendChild(acts);
    return { page: p, root: c, art: art, img: img, meta: meta, pr: pr, dl: dl };
  }

  function apply(v) {
    current = v;
    cards.forEach(function (k) {
      var p = k.page, d = p.variants[v], url = abs(d.pdf), vl = VARIANTS[v];
      k.img.src = abs(d.preview);
      k.art.href = url; k.pr.href = url; k.dl.href = url;
      k.dl.download = 'hachagim-sheli-bakery-' + p.id + '-' + v + '.pdf';
      k.meta.textContent = ORIENT[p.orientation] + ' · גרסה ' + vl;
      k.pr.setAttribute('aria-label', 'פתיחה והדפסה: ' + p.title + ', גרסה ' + vl + ' (נפתח בלשונית חדשה)');
      k.dl.setAttribute('aria-label', 'הורדה: ' + p.title + ', גרסה ' + vl);
    });
  }

  function fail(msg) {
    grid.setAttribute('aria-busy', 'false'); grid.textContent = '';
    grid.appendChild(el('p', 'cr-status cr-status--err', msg));
  }

  picker.addEventListener('change', function (e) {
    if (!e.target || e.target.name !== 'variant' || !VARIANTS[e.target.value]) return;
    apply(e.target.value);
    live.textContent = 'מוצגת הגרסה ה' + VARIANTS[e.target.value];
  });

  fetch(MANIFEST_URL, { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) throw new Error('manifest ' + r.status);
    return r.json();
  }).then(function (m) {
    var pages = (m && m.pages || []).filter(function (p) { return p && p.id && p.variants && p.variants.color && p.variants.coloring; });
    if (!pages.length) return fail('עדיין אין דפים להצגה. כדאי לחזור בקרוב!');
    grid.textContent = '';
    cards = pages.map(build);
    cards.forEach(function (k) { grid.appendChild(k.root); });
    var checked = picker.querySelector('input[name=variant]:checked');
    apply(checked && VARIANTS[checked.value] ? checked.value : 'color');
    grid.setAttribute('aria-busy', 'false');
  }).catch(function () { fail('לא הצלחנו לטעון את הדפים. אפשר להוריד את החבילות המלאות למעלה, או לנסות לרענן את הדף.'); });
})();
