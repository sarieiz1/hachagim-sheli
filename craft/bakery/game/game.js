/* מאפיית הסופגניות – משחק היצירה החופשית: הממשק.
   הלוגיקה ב-core.js (BakeryCore), הצביעה וההרכבה ב-render.js (BakeryRender). כאן: DOM, אירועי מצביע/מקלדת, צלילים,
   מסך העורך ומסך "המגש שלי", שמירה והדפסה. אין שמירה בין ביקורים, אין שליחה החוצה; השם בזיכרון בלבד.
   הרחבה עתידית: מסך נוסף (למשל "הזמנות") יתווסף כ-view נוסף (data-view) שמשתמש באותו editor ובאותו renderer. */
(function () {
  'use strict';
  var C = window.BakeryCore, R = window.BakeryRender;
  var here = document.currentScript && document.currentScript.src ? document.currentScript.src : location.href;
  var BASE = new URL('../../../assets/bakery/game/', here).href;
  var $ = function (id) { return document.getElementById(id); };
  var app = $('bakery-game'), stage = $('stage'), cv = $('stage-canvas'), ctx = cv.getContext('2d');
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var rd, cat, editor, trayState = C.newTray(), view = 'editor', started = false, editingId = null, selId = null, pendingFull = null;
  var DOUGH_ICON = { round: 'עגולה', heart: 'לב', mini: 'מיני', ring: 'דונאטס' };
  var CAT_POOL = { sprinkles: /^sprinkle_/, sweets: /^candy_/ };
  var curCat = 'fruit', curTab = 'shape';

  /* ================= צלילים (Web Audio, נוצר אחרי אינטראקציה ראשונה) ================= */
  var Sound = (function () {
    var ac = null, on = true;
    function ensure() { if (!ac) { var A = window.AudioContext || window.webkitAudioContext; if (A) try { ac = new A(); } catch (e) {} } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
    function tone(f1, f2, dur, type, vol, delay) {
      if (!on || !ensure()) return;
      var t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    return {
      pop: function () { tone(520, 880, 0.12, 'sine', 0.12); },
      tick: function () { tone(900, 760, 0.06, 'triangle', 0.06); },
      swish: function () { tone(300, 620, 0.18, 'sine', 0.08); },
      cheer: function () { [0, 0.09, 0.18].forEach(function (d, i) { tone([660, 830, 990][i], [700, 880, 1320][i], 0.18, 'triangle', 0.09, d); }); },
      soft: function () { tone(440, 330, 0.16, 'sine', 0.07); },
      set: function (v) { on = v; if (v) ensure(); }, get on() { return on; }, unlock: ensure
    };
  })();

  /* ================= כלים ================= */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function svgIc(id) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }
  var toastT = 0;
  function toast(msg, action) {
    var t = $('toast'); t.textContent = ''; t.appendChild(el('span', null, msg));
    if (action) { var b = el('button', 'bg-toast-btn', action.label); b.type = 'button'; b.onclick = function () { t.hidden = true; action.run(); }; t.appendChild(b); }
    t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, action ? 6000 : 2600);
  }
  function confirmDlg(title, text, buttons) {
    var d = $('dlg-confirm'), acts = $('confirm-acts');
    $('confirm-h').textContent = title; $('confirm-text').textContent = text; acts.textContent = '';
    return new Promise(function (res) {
      buttons.forEach(function (b, i) {
        var x = el('button', 'btn' + (b.primary ? ' btn--gold' : b.quiet ? ' bg-quiet' : ''), b.label); x.type = 'button'; x.value = b.value;
        x.onclick = function () { d.close(b.value); }; acts.appendChild(x);
      });
      d.onclose = function () { res(d.returnValue || 'cancel'); d.returnValue = ''; };
      d.showModal();
    });
  }
  function confetti() {
    if (reduceMotion) return;
    var fx = $('fx'), colors = ['#f478a6', '#ffd36b', '#69bddc', '#a9be42', '#ae83d2', '#ff8f5a'];
    for (var i = 0; i < 26; i++) {
      var s = el('i'); s.style.setProperty('--x', (Math.random() * 2 - 1) * 46 + 'vmin'); s.style.setProperty('--y', -(18 + Math.random() * 30) + 'vmin');
      s.style.setProperty('--r', Math.round(Math.random() * 720 - 360) + 'deg'); s.style.background = colors[i % colors.length]; s.style.animationDelay = Math.random() * 0.12 + 's';
      fx.appendChild(s);
    }
    setTimeout(function () { fx.textContent = ''; }, 1400);
  }

  /* ================= משטח העבודה: ציור ופריסה ================= */
  var view2 = { s: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };
  var res = null, resKey = '', drawPending = false, anim = { wobble: 0, popId: null, pop: 0 }, busyT = 0;
  function layout() {
    var r = stage.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);   // האיורים 600px: מעבר ל-2 אין פרט נוסף, רק עוד עבודת ציור
    view2.w = r.width; view2.h = r.height; view2.dpr = dpr;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    var wide = r.width / Math.max(1, r.height) > 1.05; stage.classList.toggle('is-wide', wide); stage.classList.toggle('is-tall', !wide);
    /* משטח רחב (מחשב): כפתורי הפעולה בפינות התחתונות, כך שכל הגובה משמש לסופגנייה ולצלחת */
    var corners = r.width / Math.max(1, r.height) >= 1.3 && r.width >= 640;
    stage.classList.toggle('is-corners', corners);
    if (view === 'editor') {
      /* מתאימים את התחום האנכי של הבצק (וגם הצלחת) לשטח שבין סרגל הכלים לכפתורי הפעולה. ראש הקנבס הריק (מעל הבצק)
         יכול לשבת מתחת לסרגל הכלים (במשטח רחב הסרגל בצדדים, ולכן כמעט כל הגובה זמין); במסך צר הצלחת יכולה לעבור
         מאחורי כפתורי הפעולה, אבל לא הבצק. */
      var F = C.STAGE_FIT, top = corners ? 18 : 56, actH = corners ? 0 : $('editor-actions').offsetHeight + 14, bottom = corners ? 10 : actH;
      var s = Math.min((r.width - 16) / F.width, 640 / C.ART,
        (r.height - top - bottom) / (F.doughBottom - F.top), (r.height - top - 6) / (F.plateBottom - F.top));
      if (corners) s = Math.min(s, (r.height - top - bottom) / (F.plateBottom - F.top));
      var used = ((corners ? F.plateBottom : F.doughBottom) - F.top) * s, slack = Math.max(0, r.height - top - bottom - used);
      view2.s = s; view2.ox = (r.width - C.ART * s) / 2; view2.oy = top + slack * 0.45 - F.top * s;
      if (view2.oy + F.plateBottom * s > r.height - 4) view2.oy = r.height - 4 - F.plateBottom * s;     // הצלחת לא נחתכת בתחתית
    }
    requestDraw();
  }
  function a2s(x, y) { return { x: view2.ox + x * C.ART * view2.s, y: view2.oy + y * C.ART * view2.s }; }
  function s2a(x, y) { return { x: (x - view2.ox) / (C.ART * view2.s), y: (y - view2.oy) / (C.ART * view2.s) }; }
  function requestDraw() { if (!drawPending) { drawPending = true; requestAnimationFrame(frame); } }
  function frame(now) {
    drawPending = false;
    if (view === 'tray') return drawTray();
    var st = editor.state, key = layerKey(st);
    if (!started) { paint(null, now); return; }
    if (res && key === resKey) { paint(res, now); return; }
    var snap = st; clearTimeout(busyT); busyT = setTimeout(function () { $('busy').hidden = false; }, 160);
    rd.prepare(snap).then(function (r) {
      clearTimeout(busyT); $('busy').hidden = true;
      if (layerKey(editor.state) !== layerKey(snap)) { requestDraw(); return; }    // בחירה מאוחרת יותר כבר בדרך: האחרונה מנצחת
      res = r; resKey = key; paint(res, performance.now());
    }).catch(function (e) { clearTimeout(busyT); $('busy').hidden = true; console.error(e); toast('לא הצלחנו לטעון חלק מהאיורים. נסו לרענן את הדף.'); });
  }
  function layerKey(st) { return st.shape + '|' + st.dough.color + '|' + JSON.stringify(st.coating) + '|' + st.decorations.map(function (d) { return d.id + ':' + d.assetId + ':' + d.color; }).join(','); }
  function paint(r, now) {
    var d = view2.dpr; ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, view2.w, view2.h);
    if (!r) { if (!started && cat) drawPlate(C.doughBounds(cat, 'round')); placeSelbar(); return; }      // לפני ההתחלה: הצלחת הריקה מחכה
    var st = editor.state, b = C.doughBounds(cat, st.shape), more = false;
    /* בזמן גרירה/סיבוב של קישוט: כל מה שלא זז (צלחת, בצק, ציפוי ושאר הקישוטים) מצויר פעם אחת לשכבות מוכנות,
       ובכל פריים מעתיקים אותן ומציירים רק את הקישוט שזז */
    if (editor.gesture && selId && !anim.wobble && !anim.popId && paintDrag(r, st, b)) { drawSelection(); return; }
    dragLayers = null;
    drawPlate(b);
    drawDonutShadow(b);
    /* אנימציית "נענוע" עדינה בעת החלפת ציפוי/בצק/צורה */
    var s = view2.s, ox = view2.ox, oy = view2.oy;
    if (anim.wobble) {
      var t = (now - anim.wobble) / 320;
      if (t < 1) { var k = 1 + Math.sin(t * Math.PI) * 0.035 * (1 - t); var cx = ox + b.cx * s, by = oy + b.y1 * s; s = s * k; ox = cx - b.cx * s; oy = by - b.y1 * s - Math.sin(t * Math.PI) * 6 * (1 - t); more = true; }
      else anim.wobble = 0;
    }
    var popScale = 1;
    if (anim.popId) { var tp = (now - anim.pop) / 260; if (tp < 1) { popScale = tp < 0.6 ? 0.6 + tp / 0.6 * 0.55 : 1.15 - (tp - 0.6) / 0.4 * 0.15; more = true; } else anim.popId = null; }
    if (popScale !== 1) {
      var d2 = JSON.parse(JSON.stringify(st)); d2.decorations.forEach(function (k) { if (k.id === anim.popId) k.scale *= popScale; });
      rd.drawDonut(ctx, d2, r, s, ox, oy);
    } else rd.drawDonut(ctx, st, r, s, ox, oy);
    drawSelection();
    if (!editor.gesture) placeSelbar();                                          // בזמן גרירה הסרגל נשאר במקומו (לא "קופץ")
    if (more) requestDraw();
  }
  /* צלחת העבודה (מתוך איור המעמד): הסופגנייה נחה עליה בנקודת העיגון של המעמד; הצלחת לא "מתנדנדת" עם הסופגנייה */
  /* צל רך מתחת לסופגנייה (על הצלחת) */
  function drawDonutShadow(b, x) {
    x = x || ctx;
    var c0 = a2s(b.cx / C.ART, (b.y1 - 6) / C.ART), rx = b.w * view2.s * 0.5, g = x.createRadialGradient(c0.x, c0.y, 1, c0.x, c0.y, rx);
    g.addColorStop(0, 'rgba(110,50,20,.34)'); g.addColorStop(1, 'rgba(110,50,20,0)');
    x.save(); x.translate(c0.x, c0.y); x.scale(1, 0.2); x.translate(-c0.x, -c0.y); x.fillStyle = g; x.beginPath(); x.arc(c0.x, c0.y, rx, 0, Math.PI * 2); x.fill(); x.restore();
  }
  /* שכבות מוכנות לגרירה: below = צלחת + בצק + ציפוי + הקישוטים שמתחת לקישוט שזז; above = הקישוטים שמעליו */
  var dragLayers = null;
  function layerCanvas() { var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; var x = c.getContext('2d'); x.setTransform(view2.dpr, 0, 0, view2.dpr, 0, 0); return { c: c, x: x }; }
  function paintDrag(r, st, b) {
    var idx = -1; for (var i = 0; i < st.decorations.length; i++) if (st.decorations[i].id === selId) { idx = i; break; }
    if (idx < 0) return false;
    var key = [selId, resKey, cv.width, cv.height, view2.s, view2.ox, view2.oy, !!plateImg].join('|');
    if (!dragLayers || dragLayers.key !== key || dragLayers.g !== editor.gesture) {
      var lo = layerCanvas(); var keep = ctx; ctx = lo.x; drawPlate(b); ctx = keep;
      drawDonutShadow(b, lo.x); rd.drawDonut(lo.x, st, r, view2.s, view2.ox, view2.oy, { from: 0, to: idx });
      var hi = null;
      if (idx < st.decorations.length - 1) { hi = layerCanvas(); rd.drawDonut(hi.x, st, r, view2.s, view2.ox, view2.oy, { base: false, from: idx + 1 }); }
      dragLayers = { key: key, g: editor.gesture, lo: lo.c, hi: hi && hi.c };
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dragLayers.lo, 0, 0); ctx.setTransform(view2.dpr, 0, 0, view2.dpr, 0, 0);
    rd.drawDonut(ctx, st, r, view2.s, view2.ox, view2.oy, { base: false, from: idx, to: idx + 1 });
    if (dragLayers.hi) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dragLayers.hi, 0, 0); ctx.setTransform(view2.dpr, 0, 0, view2.dpr, 0, 0); }
    return true;
  }
  var plateImg = null, plateCache = null;
  /* הצלחת מוכנה מראש בגודל התצוגה המדויק (כולל הצל), כך שבכל פריים יש רק העתקה אחת בלי הקטנה */
  function drawPlate(b) {
    if (!plateImg) return;
    var s = view2.s, dpr = view2.dpr, units = Math.min(plateImg.units, (view2.w - 6) / s), k = units * s / plateImg.pxW;
    var w = plateImg.canvas.width * k, h = plateImg.canvas.height * k, pad = Math.ceil(h * 0.08), key = [w, h, dpr].join('|');
    if (!plateCache || plateCache.key !== key) {
      var c = document.createElement('canvas'); c.width = Math.ceil(w * dpr); c.height = Math.ceil((h + pad) * dpr);
      var x = c.getContext('2d'); x.scale(dpr, dpr); x.imageSmoothingQuality = 'high';
      rd.contactShadow(x, w / 2, h * 0.93, w * 0.78, 0.22);                              // צל הצלחת על השולחן
      x.drawImage(plateImg.canvas, 0, 0, w, h);
      plateCache = { key: key, canvas: c };
    }
    var a = a2s(b.cx / C.ART, b.y1 / C.ART), x0 = a.x - plateImg.ax * k, y0 = a.y - plateImg.ay * k;
    ctx.drawImage(plateCache.canvas, x0, y0, plateCache.canvas.width / dpr, plateCache.canvas.height / dpr);
  }
  /* סרגל הקישוט שנבחר: בתחתית המשטח כברירת מחדל (מעל צד הבצק / שפת הצלחת – לא מעל משטח הקישוט); אם הוא מסתיר את
     הקישוט שנבחר – עובר לראש המשטח, כדי שהילדים יראו מה הם משנים */
  var selbarTop = -1;
  function placeSelbar() {
    var bar = $('selbar'), k = selected();
    if (!k || bar.hidden) return;
    var corners = stage.classList.contains('is-corners'), h = bar.offsetHeight, bw = bar.offsetWidth;
    var low = corners ? view2.h - h - 14 : $('editor-actions').offsetTop - h - 8, high = 62;
    var f = decoFrame(k), ext = Math.max(f.w, f.h) * 0.6 + 16, bx0 = (view2.w - bw) / 2, bx1 = bx0 + bw;
    var hits = function (top) { return f.cx + ext > bx0 && f.cx - ext < bx1 && f.cy + ext > top && f.cy - ext < top + h; };
    var top = Math.max(high, low);
    if (hits(top) && !hits(high)) top = high;
    top = Math.round(top);
    if (top !== selbarTop) {
      selbarTop = top; bar.style.top = top + 'px';
      var dc = $('deco-colors'); dc.style.top = top > view2.h / 2 ? 'auto' : (top + h + 6) + 'px'; dc.style.bottom = top > view2.h / 2 ? (view2.h - top + 6) + 'px' : 'auto';
    }
  }
  function decoFrame(k) {
    var sz = C.decoSize(cat, k), c = a2s(k.x, k.y);
    return { cx: c.x, cy: c.y, w: sz.w * view2.s, h: sz.h * view2.s, a: k.rotation * Math.PI / 180 };
  }
  function handlePos(f) {
    var hx = f.w / 2 + 12, hy = -f.h / 2 - 12, ca = Math.cos(f.a), sa = Math.sin(f.a);
    return { x: f.cx + hx * ca - hy * sa, y: f.cy + hx * sa + hy * ca };
  }
  function drawSelection() {
    var k = selected(); if (!k) return;
    var f = decoFrame(k), pad = 8;
    ctx.save(); ctx.translate(f.cx, f.cy); ctx.rotate(f.a);
    ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]); ctx.strokeStyle = '#fff'; ctx.strokeRect(-f.w / 2 - pad, -f.h / 2 - pad, f.w + pad * 2, f.h + pad * 2);
    ctx.lineDashOffset = 6; ctx.strokeStyle = '#891838'; ctx.strokeRect(-f.w / 2 - pad, -f.h / 2 - pad, f.w + pad * 2, f.h + pad * 2);
    ctx.restore();
    var h = handlePos(f); ctx.save(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(h.x, h.y, 18, 0, Math.PI * 2); ctx.fillStyle = '#891838'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(h.x, h.y, 7, -2.6, 1.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(h.x + 1, h.y + 7.8); ctx.lineTo(h.x + 5.5, h.y + 4.2); ctx.lineTo(h.x + 1.4, h.y + 2.6); ctx.stroke();
    ctx.restore();
  }

  /* ================= בחירה ופגיעה ================= */
  var alphaCache = new WeakMap();
  function alphaAt(img, u, v) {
    var a = alphaCache.get(img);
    if (!a) { var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); a = { w: w, h: h, d: x.getImageData(0, 0, w, h).data }; alphaCache.set(img, a); }
    var px = Math.floor(u * a.w), py = Math.floor(v * a.h); if (px < 0 || py < 0 || px >= a.w || py >= a.h) return 0;
    return a.d[(py * a.w + px) * 4 + 3];
  }
  function hitDeco(x, y) {
    var ds = editor.state.decorations;
    for (var i = ds.length - 1; i >= 0; i--) {
      var k = ds[i], f = decoFrame(k), dx = x - f.cx, dy = y - f.cy, ca = Math.cos(-f.a), sa = Math.sin(-f.a);
      var lx = dx * ca - dy * sa, ly = dx * sa + dy * ca, padX = Math.max(0, 24 - f.w / 2), padY = Math.max(0, 24 - f.h / 2);
      if (Math.abs(lx) > f.w / 2 + padX || Math.abs(ly) > f.h / 2 + padY) continue;
      if (f.w < 70 || f.h < 70 || k.id === selId) return k;                       // קישוט קטן: כל המלבן המורחב (נוח לאצבע)
      var img = res && res.decos[k.id];
      if (!img || alphaAt(img, lx / f.w + 0.5, ly / f.h + 0.5) > 30) return k;
    }
    return null;
  }
  function selected() { if (!selId) return null; for (var i = 0; i < editor.state.decorations.length; i++) if (editor.state.decorations[i].id === selId) return editor.state.decorations[i]; selId = null; return null; }
  function select(id, quiet) {
    selId = id; if (id && !quiet) Sound.tick();
    var k = selected(), bar = $('selbar');
    bar.hidden = !k; $('deco-colors').hidden = true;
    if (k) {
      var tint = C.isTintable(k.assetId), cb = bar.querySelector('[data-act=color]');
      cb.hidden = !tint; cb.setAttribute('aria-expanded', 'false');
      var a = cat.decorations[k.assetId]; cv.setAttribute('aria-label', 'משטח העבודה. נבחר: ' + a.label + '. חיצים להזזה, פלוס ומינוס לגודל, R לסיבוב, Delete למחיקה.');
    } else cv.setAttribute('aria-label', 'משטח העבודה: הסופגנייה שלכם' + (editor.state.decorations.length ? '. Tab או PageDown לבחירת קישוט.' : ''));
    requestDraw();
  }

  /* ================= אירועי מצביע על המשטח ================= */
  var ptrs = new Map(), drag = null;
  cv.addEventListener('pointerdown', function (e) {
    if (view !== 'editor' || !started) return;
    Sound.unlock(); cv.setPointerCapture(e.pointerId);
    var r = cv.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 2 && drag && drag.id) { startPinch(); return; }
    var k = selected();
    if (k) {                                                                     // ידית סיבוב/הגדלה
      var h = handlePos(decoFrame(k)), dx = p.x - h.x, dy = p.y - h.y;
      if (dx * dx + dy * dy < 30 * 30) {
        var f = decoFrame(k);
        drag = { mode: 'handle', id: k.id, a0: Math.atan2(p.y - f.cy, p.x - f.cx), d0: Math.hypot(p.x - f.cx, p.y - f.cy), rot0: k.rotation, sc0: k.scale };
        editor.begin(); e.preventDefault(); return;
      }
    }
    var hit = hitDeco(p.x, p.y);
    if (hit) {
      if (hit.id !== selId) select(hit.id);
      var a = s2a(p.x, p.y);
      drag = { mode: 'move', id: hit.id, dx: hit.x - a.x, dy: hit.y - a.y, moved: false, sx: p.x, sy: p.y };
      editor.begin(); e.preventDefault();
    } else { drag = null; if (selId) select(null); }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!ptrs.has(e.pointerId)) return;
    var r = cv.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top }; ptrs.set(e.pointerId, p);
    if (!drag) return;
    if (drag.mode === 'pinch') { doPinch(); return; }
    if (drag.mode === 'move') {
      if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 4) return;
      drag.moved = true; var a = s2a(p.x, p.y);
      editor.preview('moveDecoration', drag.id, a.x + drag.dx, a.y + drag.dy);
    } else if (drag.mode === 'handle') {
      var k = selected(); if (!k) return; var f = decoFrame(k);
      var ang = Math.atan2(p.y - f.cy, p.x - f.cx), dist = Math.hypot(p.x - f.cx, p.y - f.cy);
      editor.preview('transformDecoration', drag.id, { rotation: drag.rot0 + (ang - drag.a0) * 180 / Math.PI, scale: drag.sc0 * dist / Math.max(10, drag.d0) });
    }
  });
  function endPtr(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (drag && drag.mode === 'pinch') { if (ptrs.size === 0) { editor.end(); drag = null; } return; }
    if (drag) { if (editor.end()) Sound.tick(); drag = null; }
  }
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr); cv.addEventListener('lostpointercapture', endPtr);
  function startPinch() {
    var k = selected(); if (!k) return; var v = Array.from(ptrs.values());
    drag = { mode: 'pinch', id: k.id, d0: Math.hypot(v[1].x - v[0].x, v[1].y - v[0].y), a0: Math.atan2(v[1].y - v[0].y, v[1].x - v[0].x), rot0: k.rotation, sc0: k.scale };
    editor.begin();
  }
  function doPinch() {
    var v = Array.from(ptrs.values()); if (v.length < 2) return;
    var d = Math.hypot(v[1].x - v[0].x, v[1].y - v[0].y), a = Math.atan2(v[1].y - v[0].y, v[1].x - v[0].x);
    editor.preview('transformDecoration', drag.id, { rotation: drag.rot0 + (a - drag.a0) * 180 / Math.PI, scale: drag.sc0 * d / Math.max(10, drag.d0) });
  }
  var wheelT = 0;
  cv.addEventListener('wheel', function (e) {
    var k = selected(); if (!k || view !== 'editor') return;
    e.preventDefault(); editor.begin(); editor.preview('transformDecoration', k.id, { scaleBy: e.deltaY < 0 ? 1.06 : 1 / 1.06 });
    clearTimeout(wheelT); wheelT = setTimeout(function () { editor.end(); }, 350);
  }, { passive: false });
  cv.addEventListener('keydown', function (e) {
    if (view !== 'editor' || !started) return;
    var ds = editor.state.decorations, k = selected(), step = e.shiftKey ? 0.04 : 0.01, map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if ((e.key === 'Tab' && !e.shiftKey && ds.length && (!k || ds.indexOf(k) < ds.length - 1)) || e.key === 'PageDown') {
      var i = k ? ds.indexOf(k) + 1 : 0; if (i < ds.length) { e.preventDefault(); select(ds[i].id); } return;
    }
    if ((e.key === 'Tab' && e.shiftKey && k && ds.indexOf(k) > 0) || e.key === 'PageUp') { var j = k ? ds.indexOf(k) - 1 : ds.length - 1; if (j >= 0) { e.preventDefault(); select(ds[j].id); } return; }
    if (!k) return;
    if (map[e.key]) { e.preventDefault(); editor.run('moveDecoration', k.id, k.x + map[e.key][0], k.y + map[e.key][1]); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); selAct('bigger'); }
    else if (e.key === '-') { e.preventDefault(); selAct('smaller'); }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); selAct(e.shiftKey ? 'rot-l' : 'rot-r'); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); selAct('del'); }
    else if (e.key === 'Escape') { select(null); }
  });
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (document.querySelector('dialog[open]')) return;
    var key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
    else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
  });

  /* ================= סרגל הקישוט שנבחר ================= */
  function selAct(act) {
    var k = selected(); if (!k) return;
    if (act === 'rot-l') editor.run('transformDecoration', k.id, { rotate: -15 });
    else if (act === 'rot-r') editor.run('transformDecoration', k.id, { rotate: 15 });
    else if (act === 'bigger') editor.run('transformDecoration', k.id, { scaleBy: 1.15 });
    else if (act === 'smaller') editor.run('transformDecoration', k.id, { scaleBy: 1 / 1.15 });
    else if (act === 'front') { if (editor.run('bringToFront', k.id).changed) Sound.tick(); }
    else if (act === 'dup') { var r = editor.run('duplicateDecoration', k.id); if (r.changed) { popDeco(r.id); select(r.id, true); } }
    else if (act === 'del') { editor.run('removeDecoration', k.id); Sound.soft(); select(null); toast('הקישוט נמחק', { label: 'ביטול', run: doUndo }); }
    else if (act === 'color') { var box = $('deco-colors'), b = $('selbar').querySelector('[data-act=color]'); box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); if (!box.hidden) buildDecoColors(k); }
  }
  $('selbar').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) selAct(b.dataset.act); });
  function buildDecoColors(k) {
    var box = $('deco-colors'); box.textContent = '';
    var orig = el('button', 'bg-sw bg-sw--orig'); orig.type = 'button'; orig.setAttribute('aria-label', 'הצבע המקורי'); orig.setAttribute('aria-pressed', String(!k.color));
    orig.style.backgroundImage = 'url("' + rd.artUrl(cat.decorations[k.assetId].file) + '")';
    orig.onclick = function () { editor.run('setDecorationColor', k.id, null); buildDecoColors(selected()); };
    box.appendChild(orig);
    C.COATING_COLORS.forEach(function (c) {
      var b = el('button', 'bg-sw'); b.type = 'button'; b.style.setProperty('--c', c.color); b.setAttribute('aria-label', c.label); b.setAttribute('aria-pressed', String(k.color === c.color));
      b.onclick = function () { editor.run('setDecorationColor', k.id, c.color); Sound.tick(); buildDecoColors(selected()); };
      box.appendChild(b);
    });
  }

  /* ================= הוספת קישוטים: לחיצה או גרירה מהבורר ================= */
  function popDeco(id) { if (!reduceMotion) { anim.popId = id; anim.pop = performance.now(); } Sound.pop(); requestDraw(); }
  function addDeco(assetId, at) {
    if (!started) startWith('round');
    var r = editor.run('addDecoration', assetId, at || null);
    if (r.changed) { popDeco(r.id); select(r.id, true); }
    else if (r.reason === 'full') toast('יש כבר הרבה קישוטים על הסופגנייה הזאת. אפשר למחוק כמה ולהוסיף אחרים.');
  }
  var pick = null;
  function onPickDown(e) {
    var b = e.target.closest('.bg-deco'); if (!b || e.button > 0) return;
    pick = { id: b.dataset.id, x: e.clientX, y: e.clientY, type: e.pointerType, btn: b, ghost: null, pid: e.pointerId };
  }
  function onPickMove(e) {
    if (!pick || e.pointerId !== pick.pid) return;
    var dx = e.clientX - pick.x, dy = e.clientY - pick.y;
    if (!pick.ghost) {
      var touchy = pick.type !== 'mouse', go = touchy ? (dy < -14 && Math.abs(dy) > Math.abs(dx) * 1.2) : Math.hypot(dx, dy) > 6;
      if (!go) { if (touchy && Math.hypot(dx, dy) > 14) pick = null; return; }
      var a = cat.decorations[pick.id], g = el('img', 'bg-ghost'); g.src = rd.artUrl(a.file); g.alt = '';
      var w = Math.max(36, a.suggestedWidthOn600Canvas * view2.s * C.ART / 600 * 1); g.style.width = w + 'px';
      document.body.appendChild(g); pick.ghost = g; pick.btn.releasePointerCapture && pick.btn.releasePointerCapture(e.pointerId);
    }
    e.preventDefault();
    pick.ghost.style.transform = 'translate(' + (e.clientX - pick.ghost.offsetWidth / 2) + 'px,' + (e.clientY - pick.ghost.offsetHeight / 2) + 'px)';
    var r = stage.getBoundingClientRect(); stage.classList.toggle('is-drop', e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom);
  }
  function onPickUp(e) {
    if (!pick || e.pointerId !== pick.pid) return;
    var p = pick; pick = null; stage.classList.remove('is-drop');
    if (!p.ghost) return;                                                        // לחיצה רגילה – מטופלת ב-click
    p.ghost.remove(); p.btn.dataset.dragged = '1'; setTimeout(function () { delete p.btn.dataset.dragged; }, 50);
    var r = cv.getBoundingClientRect();
    if (e.type === 'pointerup' && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) {
      var a = s2a(e.clientX - r.left, e.clientY - r.top); addDeco(p.id, a);
    }
  }

  /* ================= בניית הבוררים ================= */
  function btnImg(cls, src, label) {
    var b = el('button', cls); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
    var i = el('img'); i.src = src; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.width = 96; i.height = 96; b.appendChild(i);
    b.appendChild(el('span', null, label)); return b;
  }
  function buildShapes() {
    var box = $('shapes'); box.textContent = '';
    cat.shapes.forEach(function (s) {
      var b = btnImg('bg-choice', BASE + 'art/thumbs/base-' + s + '.webp', cat.bases[s].label || DOUGH_ICON[s]); b.dataset.shape = s;
      b.onclick = function () { Sound.unlock(); if (!started) { startWith(s); setTab('dough'); return; } var r = editor.run('setShape', s); if (r.changed) { wobble(); if (r.notice) toast('הציפוי המיוחד לא קיים בצורה הזאת, אז בחרנו ציפוי חלק בגוון דומה'); } };
      box.appendChild(b);
    });
  }
  function colorButton(c, onPick, labelPrefix) {
    var b = el('button', 'bg-sw' + (c.color ? '' : ' bg-sw--classic')); b.type = 'button';
    if (c.color) b.style.setProperty('--c', c.color);
    b.setAttribute('aria-label', (labelPrefix || '') + c.label); b.title = c.label; b.dataset.id = c.id; b.setAttribute('aria-pressed', 'false');
    b.appendChild(el('span', 'bg-sw-lbl', c.label));
    b.onclick = function () { onPick(c); };
    return b;
  }
  /* בוחר צבע אישי (HG.colorPicker, משותף לאתר): עדכון חי עם throttle; כל הבחירה = פעולה אחת בהיסטוריה, וביטול מחזיר את הצבע הקודם */
  function customButton(onLive, onCommit, label, getValue) {
    var wrap = el('button', 'bg-sw bg-sw--custom'); wrap.type = 'button'; wrap.title = label; wrap.setAttribute('aria-label', label); wrap.setAttribute('aria-haspopup', 'dialog');
    wrap.appendChild(el('span', 'bg-rainbow', '🌈')); wrap.appendChild(el('span', 'bg-sw-lbl', 'צבע שלי'));
    var t = 0, last = null, lastPicked = '#7fc8e8';
    wrap.onclick = function () {
      HG.colorPicker.open({
        value: getValue() || lastPicked, title: label,
        onInput: function (v) { last = v; if (!t) t = setTimeout(function () { t = 0; onLive(last); }, 90); },
        onChange: function (v) { clearTimeout(t); t = 0; lastPicked = v; onCommit(v); },
        onCancel: function () { clearTimeout(t); t = 0; editor.cancel(); requestDraw(); }
      });
    };
    return { el: wrap };
  }
  var doughCustom, coatCustom;
  function buildDough() {
    var box = $('dough-colors'); box.textContent = '';
    cat.dough.forEach(function (c) {
      box.appendChild(colorButton(c, function () { ensureStarted(); if (editor.run('setDough', c.id).changed) { wobble(); Sound.swish(); } }, 'בצק '));
    });
    doughCustom = customButton(function (v) { ensureStarted(); editor.preview('setDough', 'custom', v); }, function (v) { ensureStarted(); editor.preview('setDough', 'custom', v); if (editor.end()) { wobble(); Sound.swish(); } }, 'צבע בצק אישי', function () { return editor.state.dough.id === 'custom' ? editor.state.dough.color : null; });
    box.appendChild(doughCustom.el);
  }
  function buildCoatStyles() {
    var box = $('coat-styles'); box.textContent = '';
    var shape = started ? editor.state.shape : 'round';
    var none = btnImg('bg-choice bg-choice--s', BASE + 'art/thumbs/base-' + shape + '.webp', 'בלי ציפוי'); none.dataset.mode = 'none';
    none.onclick = function () { ensureStarted(); if (editor.run('setCoatingNone').changed) { wobble(); Sound.swish(); } };
    var plain = btnImg('bg-choice bg-choice--s', BASE + 'art/thumbs/' + shape + '-strawberry.webp', 'ציפוי חלק'); plain.dataset.mode = 'plain';
    plain.onclick = function () { ensureStarted(); if (editor.run('setCoatingPlain', null).changed) { wobble(); Sound.swish(); } };
    box.appendChild(none); box.appendChild(plain);
    C.specialCoatings(cat, shape).forEach(function (c) {
      var b = btnImg('bg-choice bg-choice--s', BASE + 'art/thumbs/' + shape + '-' + c.id + '.webp', c.label); b.dataset.mode = 'special'; b.dataset.asset = c.id;
      b.onclick = function () { ensureStarted(); if (editor.run('setCoatingSpecial', c.id).changed) { wobble(); Sound.swish(); } };
      box.appendChild(b);
    });
    box.dataset.shape = shape;
  }
  function buildCoatColors() {
    var box = $('coat-colors'); box.textContent = '';
    C.COATING_COLORS.forEach(function (c) {
      box.appendChild(colorButton(c, function () { ensureStarted(); if (editor.run('setCoatingPlain', c.id).changed) { wobble(); Sound.swish(); } }, 'ציפוי '));
    });
    coatCustom = customButton(function (v) { ensureStarted(); editor.preview('setCoatingPlain', 'custom', v); }, function (v) { ensureStarted(); editor.preview('setCoatingPlain', 'custom', v); if (editor.end()) { wobble(); Sound.swish(); } }, 'צבע ציפוי אישי', function () { var c = editor.state.coating; return c.id === 'custom' && c.color ? c.color : null; });
    box.appendChild(coatCustom.el);
  }
  function buildCats() {
    var box = $('deco-cats'); box.textContent = '';
    cat.categories.forEach(function (c) {
      var b = el('button', 'bg-cat', c.label); b.type = 'button'; b.dataset.cat = c.id; b.setAttribute('aria-pressed', String(c.id === curCat));
      var first = cat.byCategory[c.id][0], im = el('img'); im.src = rd.artUrl(first.file); im.alt = ''; im.loading = 'lazy'; b.prepend(im);
      b.onclick = function () { curCat = c.id; buildCats(); buildDecoGrid(); Sound.tick(); };
      box.appendChild(b);
    });
  }
  function buildDecoGrid() {
    var box = $('deco-grid'); box.textContent = ''; box.scrollLeft = 0; box.scrollTop = 0;
    if (CAT_POOL[curCat]) {
      var sb = el('button', 'bg-deco bg-scatter'); sb.type = 'button'; sb.innerHTML = svgIc('sparkle') + '<span>פיזור</span>';
      sb.setAttribute('aria-label', curCat === 'sprinkles' ? 'פיזור סוכריות צבעוניות על הסופגנייה' : 'פיזור סוכריות עגולות על הסופגנייה');
      sb.onclick = function () {
        ensureStarted(); var pool = cat.byCategory[curCat].filter(function (d) { return CAT_POOL[curCat].test(d.id); }).map(function (d) { return d.id; });
        var r = editor.run('scatter', pool, curCat === 'sprinkles' ? 14 : 8);
        if (r.changed) { Sound.pop(); select(null); requestDraw(); } else toast('אין עוד מקום פנוי לפיזור');
      };
      box.appendChild(sb);
    }
    cat.byCategory[curCat].forEach(function (d) {
      var b = el('button', 'bg-deco'); b.type = 'button'; b.dataset.id = d.id; b.setAttribute('aria-label', 'הוספת ' + d.label); b.title = d.label;
      var im = el('img'); im.src = rd.artUrl(d.file); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false; b.appendChild(im);
      b.onclick = function () { if (b.dataset.dragged) return; Sound.unlock(); addDeco(d.id); };
      box.appendChild(b);
    });
    rd.preloadDecorations(cat.byCategory[curCat].map(function (d) { return d.id; }));
  }
  function setTab(t) {
    curTab = t;
    ['shape', 'dough', 'coat', 'deco'].forEach(function (k) {
      var tab = $('tab-' + k), on = k === t; tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1; $('pane-' + k).hidden = !on;
    });
    if (t === 'deco' && !$('deco-grid').children.length) { buildCats(); buildDecoGrid(); }
  }
  document.querySelector('.bg-tabs').addEventListener('click', function (e) { var b = e.target.closest('[role=tab]'); if (b) { setTab(b.id.slice(4)); Sound.tick(); } });
  document.querySelector('.bg-tabs').addEventListener('keydown', function (e) {
    var order = ['shape', 'dough', 'coat', 'deco'], i = order.indexOf(curTab), n = { ArrowLeft: 1, ArrowRight: -1, Home: -99, End: 99 }[e.key];   // RTL: שמאלה = הבא
    if (n == null) return; e.preventDefault(); i = Math.max(0, Math.min(3, n === -99 ? 0 : n === 99 ? 3 : i + n)); setTab(order[i]); $('tab-' + order[i]).focus();
  });

  /* ================= סנכרון מצב → ממשק ================= */
  function syncUI() {
    var st = editor.state;
    $('btn-undo').disabled = !editor.canUndo(); $('btn-redo').disabled = !editor.canRedo();
    $('start-hint').hidden = started || view !== 'editor';
    app.classList.toggle('is-empty', !started);
    document.querySelectorAll('#shapes .bg-choice').forEach(function (b) { b.setAttribute('aria-pressed', String(started && b.dataset.shape === st.shape)); });
    document.querySelectorAll('#dough-colors .bg-sw[data-id]').forEach(function (b) { b.setAttribute('aria-pressed', String(st.dough.id === b.dataset.id)); });
    if (doughCustom) { doughCustom.el.setAttribute('data-on', String(st.dough.id === 'custom')); if (st.dough.id === 'custom') { doughCustom.el.style.setProperty('--c', st.dough.color); } }
    if ($('coat-styles').dataset.shape !== (started ? st.shape : 'round')) buildCoatStyles();
    document.querySelectorAll('#coat-styles .bg-choice').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === st.coating.mode && (b.dataset.mode !== 'special' || b.dataset.asset === st.coating.assetId)));
    });
    var plainOn = st.coating.mode === 'plain';
    $('coat-colors').classList.toggle('is-off', !plainOn);
    document.querySelectorAll('#coat-colors .bg-sw[data-id]').forEach(function (b) { b.setAttribute('aria-pressed', String(plainOn && st.coating.id === b.dataset.id)); });
    if (coatCustom) { coatCustom.el.setAttribute('data-on', String(plainOn && st.coating.id === 'custom')); if (st.coating.id === 'custom' && st.coating.color) coatCustom.el.style.setProperty('--c', st.coating.color); }
    var add = $('btn-add-tray');
    add.querySelector('span').textContent = editingId ? 'עדכון במגש' : 'הוספה למגש';
    $('btn-add-copy').hidden = !editingId;
    add.disabled = !started; $('btn-save-one').disabled = !started;
    $('tray-count').textContent = trayState.items.length + '/' + C.MAX_TRAY;
    if (selId) select(selId, true); else requestDraw();
  }
  function wobble() { if (!reduceMotion) { anim.wobble = performance.now(); } requestDraw(); }
  function ensureStarted() { if (!started) startWith('round'); }
  function startWith(shape) {
    started = true; var d = C.newDonut(cat, { shape: shape }); editor.load(d); editor.markSaved(); editingId = null;
    wobble(); Sound.pop(); syncUI();
  }
  function doUndo() { if (view !== 'editor') setView('editor'); if (editor.undo()) { Sound.tick(); if (selId && !selected()) select(null); } }
  function doRedo() { if (view !== 'editor') setView('editor'); if (editor.redo()) Sound.tick(); }
  $('btn-undo').onclick = doUndo; $('btn-redo').onclick = doRedo;
  $('btn-sound').onclick = function () {
    Sound.set(!Sound.on); var b = $('btn-sound'); b.setAttribute('aria-pressed', String(Sound.on));
    b.querySelector('use').setAttribute('href', Sound.on ? '#i-sound' : '#i-mute'); b.setAttribute('aria-label', Sound.on ? 'צלילים: פועלים' : 'צלילים: כבויים');
  };

  /* ================= סופגנייה חדשה / מגש ================= */
  function hasWork() { return started && editor.isDirty() && !editor.isPristine(); }
  function newDonutFlow() {
    var go = function () { started = false; editingId = null; select(null); editor.load(C.newDonut(cat)); editor.markSaved(); setView('editor'); setTab('shape'); syncUI(); };
    if (!hasWork()) return go();
    confirmDlg('להתחיל סופגנייה חדשה?', 'הסופגנייה שעל המשטח עוד לא נשמרה במגש.', [
      { label: trayState.items.length < C.MAX_TRAY ? 'להוסיף למגש ולהתחיל חדשה' : 'למגש (הוא מלא)', value: 'add', primary: true },
      { label: 'להתחיל חדשה בלי לשמור', value: 'new' },
      { label: 'ביטול', value: 'cancel', quiet: true }
    ]).then(function (v) { if (v === 'add') { if (addToTray()) go(); } else if (v === 'new') go(); });
  }
  $('btn-new').onclick = newDonutFlow;
  function addToTray(asCopy) {
    if (!started) return false;
    if (editingId && !asCopy) {
      C.tray.replace(trayState, editingId, editor.state); editor.markSaved(); Sound.cheer(); confetti(); toast('הסופגנייה עודכנה במגש!'); syncUI(); return true;
    }
    var r = C.tray.add(trayState, editor.state);
    if (!r.ok) {
      pendingFull = C.clone(editor.state); Sound.soft();
      setView('tray'); $('tray-full').hidden = false;
      $('tray-full').textContent = 'המגש מלא (6 סופגניות). אפשר להסיר סופגנייה, או ללחוץ "החלפה" כדי לשים את החדשה במקומה.';
      renderTrayList(); return false;
    }
    editingId = r.id; editor.markSaved(); Sound.cheer(); confetti(); toast('נוספה למגש! (' + trayState.items.length + '/6)'); syncUI();
    return true;
  }
  $('btn-add-tray').onclick = function () { addToTray(false); };
  $('btn-add-copy').onclick = function () { addToTray(true); };

  function setView(v) {
    view = v; app.dataset.view = v;
    document.querySelectorAll('.bg-view-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === v)); });
    $('editor-panel').hidden = v !== 'editor'; $('tray-panel').hidden = v !== 'tray';
    $('editor-actions').hidden = v !== 'editor'; $('selbar').hidden = v !== 'editor' || !selected(); $('deco-colors').hidden = true;
    if (v === 'tray') { renderTrayList(); } else { $('tray-full').hidden = true; pendingFull = null; }
    layout(); syncUI();
  }
  document.querySelector('.bg-views').addEventListener('click', function (e) { var b = e.target.closest('.bg-view-btn'); if (b) { Sound.tick(); setView(b.dataset.view); } });
  $('btn-go-editor').onclick = function () { setView('editor'); };

  function buildServings() {
    var box = $('servings'); box.textContent = '';
    [['tray', 'מגש'], ['stand', 'מעמד עגול'], ['box', 'קופסה']].forEach(function (s) {
      var b = btnImg('bg-choice bg-choice--s', BASE + 'serving/' + rd.serving[s[0]].file.replace(/\.png$/, '.webp'), s[1]); b.dataset.serving = s[0];
      b.onclick = function () { C.tray.setServing(trayState, s[0], rd.serving); Sound.swish(); renderTrayList(); };
      box.appendChild(b);
    });
  }
  function renderTrayList() {
    var list = $('tray-items'), n = trayState.items.length; list.textContent = '';
    document.querySelectorAll('#servings .bg-choice').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.serving === trayState.serving)); });
    $('tray-empty').hidden = n > 0; $('tray-sub').textContent = '(' + n + '/' + C.MAX_TRAY + ')';
    if (!pendingFull) $('tray-full').hidden = true;
    document.querySelectorAll('.bg-outputs button').forEach(function (b) { b.disabled = !n; });
    trayState.items.forEach(function (d, i) {
      var li = el('li', 'bg-item' + (d.id === editingId ? ' is-editing' : '')), th = el('div', 'bg-item-th');
      rd.thumb(d, 120).then(function (c) { var cl = document.createElement('canvas'); cl.width = c.width; cl.height = c.height; cl.getContext('2d').drawImage(c, 0, 0); cl.setAttribute('aria-hidden', 'true'); th.appendChild(cl); });
      li.appendChild(th); li.appendChild(el('span', 'bg-item-n', String(i + 1)));
      var acts = el('div', 'bg-item-acts');
      function act(icon, label, fn, cls) { var b = el('button', 'bg-mini' + (cls ? ' ' + cls : '')); b.type = 'button'; b.innerHTML = svgIc(icon); b.setAttribute('aria-label', label + ' – סופגנייה ' + (i + 1)); b.title = label; b.onclick = fn; acts.appendChild(b); return b; }
      if (pendingFull) act('check', 'החלפה בחדשה', function () { C.tray.replace(trayState, d.id, pendingFull); pendingFull = null; editingId = d.id; editor.markSaved(); Sound.cheer(); confetti(); toast('הסופגנייה החדשה נכנסה למגש!'); renderTrayList(); syncUI(); }, 'bg-mini--go');
      act('edit', 'עריכה', function () { editItem(d.id); });
      act('copy', 'שכפול', function () { var r = C.tray.duplicate(trayState, d.id); if (!r.ok) toast('המגש מלא (6 סופגניות)'); else { Sound.pop(); renderTrayList(); syncUI(); } }).disabled = n >= C.MAX_TRAY;
      act('right', 'הזזה קדימה', function () { if (C.tray.move(trayState, d.id, -1).ok) { Sound.tick(); renderTrayList(); } }).disabled = i === 0;
      act('left', 'הזזה אחורה', function () { if (C.tray.move(trayState, d.id, 1).ok) { Sound.tick(); renderTrayList(); } }).disabled = i === n - 1;
      act('trash', 'הסרה מהמגש', function () {
        var r = C.tray.remove(trayState, d.id); if (!r.ok) return;
        if (editingId === d.id) editingId = null;
        Sound.soft(); renderTrayList(); syncUI();
        toast('הסופגנייה הוסרה מהמגש', { label: 'ביטול', run: function () { C.tray.insert(trayState, r.item, r.index); renderTrayList(); syncUI(); } });
      }, 'bg-danger');
      li.appendChild(acts); list.appendChild(li);
    });
    requestDraw();
  }
  function editItem(id) {
    var item = trayState.items.filter(function (d) { return d.id === id; })[0]; if (!item) return;
    var go = function () { started = true; editor.load(item); editor.markSaved(); editingId = id; select(null); setView('editor'); wobble(); };
    if (!hasWork() || editingId === id) return go();
    confirmDlg('לעבור לעריכת סופגנייה מהמגש?', 'הסופגנייה שעל המשטח עוד לא נשמרה.', [
      { label: 'לשמור אותה במגש קודם', value: 'add', primary: true }, { label: 'לעבור בלי לשמור', value: 'go' }, { label: 'ביטול', value: 'cancel', quiet: true }
    ]).then(function (v) { if (v === 'add') { if (addToTray()) go(); } else if (v === 'go') go(); });
  }
  var trayToken = 0;
  function drawTray() {
    var d = view2.dpr, tok = ++trayToken; ctx.setTransform(d, 0, 0, d, 0, 0);
    if (!trayState.items.length) {
      rd.servingImages(trayState.serving).then(function (a) {
        if (tok !== trayToken) return; ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, view2.w, view2.h);
        var im = a[0], k = Math.min((view2.w - 30) / im.naturalWidth, (view2.h - 90) / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
        ctx.drawImage(im, (view2.w - w) / 2, 60 + (view2.h - 70 - h) / 2, w, h); if (a[1]) ctx.drawImage(a[1], (view2.w - w) / 2, 60 + (view2.h - 70 - h) / 2, w, h);
      });
      return;
    }
    var off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height; var ox = off.getContext('2d'); ox.setTransform(d, 0, 0, d, 0, 0);
    rd.drawServing(ox, trayState, { x: 14, y: 62, w: view2.w - 28, h: view2.h - 76 }).then(function () {
      if (tok !== trayToken) return; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(off, 0, 0);
    });
  }

  /* ================= שמירה והדפסה ================= */
  var outMode = null, outName = '', outUrls = [], outBusy = 0;
  function revokeOut() { outUrls.forEach(function (u) { URL.revokeObjectURL(u); }); outUrls = []; }
  function saveBlob(blob, filename) {
    var u = URL.createObjectURL(blob), a = el('a'); a.href = u; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    editor.markSaved();
  }
  function canShareFile(f) { try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] })); } catch (e) { return false; } }
  function shareBlob(blob, filename) {
    var f = new File([blob], filename, { type: blob.type });
    return navigator.share({ files: [f], title: 'הסופגניות שלי' }).catch(function () {});
  }
  function stamp() { var d = new Date(); return d.getFullYear() + '' + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); }
  /* הדפסה: התמונות שהופקו (אותו renderer כמו בשמירה) מוצבות בעמודים בגודל A4 מדויק, בלי תפריטים */
  function printCanvases(list, orient) {
    var box = $('bg-print'); box.textContent = ''; var urls = [];
    var st = document.getElementById('bg-page-style') || el('style'); st.id = 'bg-page-style';
    st.textContent = '@page{size:A4 ' + orient + ';margin:0}'; document.head.appendChild(st);
    return Promise.all(list.map(function (c) { return R.toBlob(c, 'image/jpeg', 0.94); })).then(function (blobs) {
      return Promise.all(blobs.map(function (b) {
        var u = URL.createObjectURL(b); urls.push(u);
        var im = el('img', 'bg-print-page bg-print-page--' + orient); im.alt = ''; im.src = u; box.appendChild(im);
        return im.decode ? im.decode().catch(function () {}) : new Promise(function (r) { im.onload = r; });
      }));
    }).then(function () {
      document.body.classList.add('bg-printing');
      var done = function () { document.body.classList.remove('bg-printing'); box.textContent = ''; urls.forEach(function (u) { URL.revokeObjectURL(u); }); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      setTimeout(function () { window.print(); setTimeout(function () { if (!matchMedia('print').matches) done(); }, 1500); }, 60);
      editor.markSaved();
    });
  }
  function outButtons(list) {
    var acts = $('out-acts'); acts.textContent = '';
    list.forEach(function (b) {
      if (!b) return;
      var x = el('button', 'btn' + (b.primary ? ' btn--gold' : '')); x.type = 'button'; x.innerHTML = svgIc(b.icon) + '<span>' + b.label + '</span>'; x.dataset.out = b.id;
      x.onclick = function () { if (outBusy) return; outBusy = 1; x.disabled = true; Promise.resolve(b.run()).catch(function (e) { console.error(e); toast('משהו השתבש. נסו שוב.'); }).then(function () { outBusy = 0; x.disabled = false; }); };
      acts.appendChild(x);
    });
  }
  function previewCanvas(c, maxW) {
    var p = $('out-preview'); p.textContent = '';
    var k = Math.min(1, maxW / c.width), v = document.createElement('canvas'); v.width = Math.round(c.width * k); v.height = Math.round(c.height * k);
    var x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, v.width, v.height); p.appendChild(v); return v;
  }
  var nameT = 0;
  function openOut(mode, donuts) {
    outMode = mode; revokeOut();
    var d = $('dlg-out'), single = mode === 'single';
    $('out-h').textContent = { image: 'תמונת המגש', print: 'הדפסת המגש החגיגי', cut: 'הדפסה לגזירה', single: 'שמירת הסופגנייה' }[mode];
    $('namebox').hidden = mode === 'cut' || single;
    $('out-name').value = outName; updateTitlePreview();
    $('out-preview').innerHTML = '<p class="bg-loading">מכינים תצוגה…</p>'; $('out-acts').textContent = ''; $('out-hint').textContent = '';
    $('out-preview').className = 'bg-preview' + (single ? ' bg-preview--checker' : '') + (mode === 'cut' ? ' bg-preview--page' : '');
    d.showModal();
    if (mode === 'image' || mode === 'print') return refreshPersonal();
    if (mode === 'single') {
      var st = C.clone(editor.state);
      return rd.compose(st, 1, 6).then(function (r) {
        previewCanvas(r.canvas, 560);
        $('out-hint').textContent = 'תמונה שקופה (PNG) של הסופגנייה עם כל הקישוטים, בלי רקע וכפתורים.';
        var fn = 'hachagim-sheli-donut-' + stamp() + '.png';
        outButtons([
          { id: 'png', label: 'שמירת תמונה', icon: 'download', primary: true, run: function () { return R.toBlob(r.canvas, 'image/png').then(function (b) { saveBlob(b, fn); toast('התמונה נשמרה'); }); } },
          { id: 'share', label: 'שיתוף', icon: 'share', run: function () { return R.toBlob(r.canvas, 'image/png').then(function (b) { if (canShareFile(new File([b], fn, { type: 'image/png' }))) return shareBlob(b, fn); toast('השיתוף לא נתמך בדפדפן הזה. אפשר לשמור תמונה.'); }); } },
          { id: 'cut', label: 'הדפסה לגזירה', icon: 'cut', run: function () { d.close(); return openOut('cut', [st]); } }
        ]);
      });
    }
    if (mode === 'cut') {
      var list = donuts || trayState.items;
      return rd.renderCutoutPages(list).then(function (pages) {
        previewCanvas(pages[0], 420);
        $('out-hint').textContent = (pages.length > 1 ? pages.length + ' דפים. ' : '') + 'מדפיסים על A4 בגודל אמיתי (100%), בלי "התאמה לדף". כך הסופגניות בגודל של דפי היצירה. בדף יש קו של 5 ס"מ לבדיקה.';
        outButtons([
          { id: 'print', label: 'הדפסה', icon: 'print', primary: true, run: function () { d.close(); return printCanvases(pages, 'portrait'); } },
          { id: 'pdf', label: 'הורדת PDF', icon: 'download', run: function () { return R.pdfFromCanvases(pages, 210, 297).then(function (b) { saveBlob(b, 'hachagim-sheli-donuts-cutout-' + stamp() + '.pdf'); toast('הקובץ נשמר'); }); } }
        ]);
      });
    }
  }
  var personalCanvas = null;
  function refreshPersonal() {
    var tok = ++outBusyTok, mode = outMode;
    return rd.renderPersonal(trayState, outName, 1).then(function (c) {
      if (tok !== outBusyTok || !$('dlg-out').open) return;
      personalCanvas = c; previewCanvas(c, 900);
      $('out-hint').textContent = mode === 'print' ? 'דף A4 לרוחב. מומלץ להדפיס בגודל אמיתי (100%).' : 'תמונה חגיגית של המגש (JPEG, באיכות הדפסה).';
      var fn = 'hachagim-sheli-my-donuts-' + stamp();
      outButtons(mode === 'print' ? [
        { id: 'print', label: 'הדפסה', icon: 'print', primary: true, run: function () { $('dlg-out').close(); return printCanvases([personalCanvas], 'landscape'); } },
        { id: 'pdf', label: 'הורדת PDF', icon: 'download', run: function () { return R.pdfFromCanvases([personalCanvas], 297, 210).then(function (b) { saveBlob(b, fn + '.pdf'); toast('הקובץ נשמר'); }); } }
      ] : [
        { id: 'jpg', label: 'שמירת תמונה', icon: 'download', primary: true, run: function () { return R.toBlob(personalCanvas, 'image/jpeg', 0.92).then(function (b) { saveBlob(b, fn + '.jpg'); toast('התמונה נשמרה'); }); } },
        { id: 'share', label: 'שיתוף', icon: 'share', run: function () { return R.toBlob(personalCanvas, 'image/jpeg', 0.92).then(function (b) { if (canShareFile(new File([b], fn + '.jpg', { type: 'image/jpeg' }))) return shareBlob(b, fn + '.jpg'); toast('השיתוף לא נתמך בדפדפן הזה. אפשר לשמור תמונה.'); }); } }
      ]);
    });
  }
  var outBusyTok = 0;
  function updateTitlePreview() { $('out-title-preview').textContent = C.titleFor(rd.printLayout, $('out-name').value); }
  $('out-name').addEventListener('input', function () {
    outName = C.cleanName($('out-name').value); updateTitlePreview();
    clearTimeout(nameT); nameT = setTimeout(refreshPersonal, 350);
  });
  $('out-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  $('out-close').onclick = function () { $('dlg-out').close(); };
  $('dlg-out').addEventListener('close', function () { outBusyTok++; personalCanvas = null; $('out-preview').textContent = ''; });
  document.querySelector('.bg-outputs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && trayState.items.length) openOut(b.dataset.out); });
  $('btn-save-one').onclick = function () { if (started) openOut('single'); };

  /* ניצול גובה המסך: במחשב, אם יש מקום מתחת לכותרת המשחק נכנס כולו לחלון בלי גלילה. אחרת (טלפון, מסך נמוך)
     המשחק בגובה החלון כולו ומיושר לראש החלון בטעינה (רק אם הדף לא נגלל ואין קישור לעוגן) ובנגיעה הראשונה. */
  var FIT_MIN = 620, needsAlign = true;
  function fitApp() {
    var desk = window.matchMedia('(min-width:860px) and (min-aspect-ratio:1/1)').matches;
    var topDoc = app.getBoundingClientRect().top + window.scrollY, avail = Math.floor(window.innerHeight - topDoc - 12);
    if (desk && avail >= FIT_MIN) { app.style.height = Math.min(avail, 860) + 'px'; needsAlign = false; }
    else { app.style.height = ''; needsAlign = true; }
  }
  function alignApp(smooth) {
    if (!needsAlign) return;
    var t = app.getBoundingClientRect().top; if (Math.abs(t) > 8) app.scrollIntoView({ block: 'start', behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  }
  fitApp();
  window.addEventListener('resize', function () { fitApp(); });
  var fitted = false;
  app.addEventListener('pointerdown', function () { if (fitted) return; fitted = true; alignApp(true); }, true);
  window.addEventListener('load', function () { if (window.scrollY < 4 && !location.hash) { alignApp(false); fitted = needsAlign; } });

  window.addEventListener('beforeunload', function (e) { if (trayState.items.length || hasWork()) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= אתחול ================= */
  function getJSON(p) { return fetch(BASE + p).then(function (r) { if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); }); }
  Promise.all([getJSON('art/assets.json'), getJSON('serving/serving.json'), getJSON('print/bakery-personal-print-layout.json')]).then(function (a) {
    rd = new R(BASE, a[0], a[1], a[2]); cat = rd.cat;
    rd.plate().then(function (p) { plateImg = p; requestDraw(); });
    editor = new C.Editor(cat, C.newDonut(cat)); editor.markSaved();
    editor.onChange(function (ed, label) {
      /* בזמן גרירה/סיבוב/צביטה רק מציירים מחדש; עדכון הממשק המלא קורה בסוף המחווה ('gesture') */
      if (ed.gesture && (label === 'moveDecoration' || label === 'transformDecoration')) { requestDraw(); return; }
      if (selId && !selected()) selId = null; syncUI();
    });
    buildShapes(); buildDough(); buildCoatStyles(); buildCoatColors(); buildServings();
    var grid = $('deco-grid');
    grid.addEventListener('pointerdown', onPickDown);
    window.addEventListener('pointermove', onPickMove, { passive: false });
    window.addEventListener('pointerup', onPickUp); window.addEventListener('pointercancel', onPickUp);
    /* בזמן גרירה מהבורר: חוסמים את גלילת הרשת, אחרת הדפדפן ממשיך "תנופה" והנגיעה הבאה נבלעת */
    grid.addEventListener('touchmove', function (e) { if (pick && pick.ghost && e.cancelable) e.preventDefault(); }, { passive: false });
    new ResizeObserver(layout).observe(stage); layout(); syncUI();
    rd.baseLayer('round', null).catch(function () {});                         // טעינה מוקדמת מצומצמת: הבסיס הראשון בלבד
    app.classList.add('is-ready');
    window.__bakery = { core: C, renderer: rd, editor: editor, tray: function () { return trayState; }, view: function () { return view; }, started: function () { return started; }, select: select, selected: function () { return selId; }, s2a: s2a, a2s: a2s, painted: function () { return !!(started && res && resKey === layerKey(editor.state)); } };   // לבדיקות
  }).catch(function (e) {
    console.error(e);
    app.classList.add('is-error'); $('start-hint').hidden = false;
    $('start-hint').innerHTML = '<p><b>לא הצלחנו לטעון את המשחק</b><span>נסו לרענן את הדף.</span></p>';
  });
})();
