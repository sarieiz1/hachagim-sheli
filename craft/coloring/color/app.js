/* מסך הצביעה של פינת היצירה.
   שכבות: [שכבת צבע (canvas)] מתחת ל-[שכבת קווים שחורים שקופה (canvas)], כך שהקווים המקוריים אף פעם לא נמחקים.
   מילוי: לפי מפת אזורים שנבנית פעם אחת בטעינה (core.js). זום וגרירה: טרנספורמציית CSS + Pointer Events. */
(function () {
  'use strict';
  var C = window.ColoringCore, Craft = window.Craft;
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app'), view = $('view'), world = $('world'), paint = $('paint'), lines = $('lines');
  var pctx = paint.getContext('2d', { willReadFrequently: true });
  var backup = document.createElement('canvas'), bctx = backup.getContext('2d', { willReadFrequently: true });

  var PAD = 6;                 // שוליים סביב הציור במצב "התאם למסך"
  var MAX_ZOOM = 6;            // 600% ביחס להתאמה למסך (100% = כל הציור במסך)
  var HIST_BYTES = 64 * 1024 * 1024, HIST_MAX = 80;
  var COLORS = [
    ['#e53935', 'אדום'], ['#d81b60', 'ורוד עז'], ['#8a1736', 'בורדו'], ['#f48fb1', 'ורוד'], ['#ffd1dc', 'ורוד בהיר'], ['#ff7043', 'כתום-אדום'],
    ['#fb8c00', 'כתום'], ['#ffb74d', 'כתום בהיר'], ['#f2b730', 'זהב'], ['#ffd600', 'צהוב'], ['#fff59d', 'צהוב בהיר'], ['#f5deb3', 'חול'],
    ['#c5e1a5', 'ירוק בהיר'], ['#9ccc65', 'ירוק אביב'], ['#43a047', 'ירוק'], ['#1b6b3a', 'ירוק כהה'], ['#7a8b2e', 'זית'], ['#00acc1', 'טורקיז'],
    ['#0c5560', 'טורקיז כהה'], ['#4fc3f7', 'תכלת'], ['#1e88e5', 'כחול'], ['#1a3a8a', 'כחול כהה'], ['#b39ddb', 'סגול בהיר'], ['#8e24aa', 'סגול'],
    ['#ffcc99', 'עור בהיר'], ['#d9a066', 'עור שזוף'], ['#c68642', 'חום בהיר'], ['#8d5524', 'חום'], ['#5d3a1a', 'חום כהה'], ['#9e9e9e', 'אפור'],
    ['#e0e0e0', 'אפור בהיר'], ['#424242', 'אפור כהה'], ['#ffffff', 'לבן']
  ];

  var page = null, W = 0, H = 0, map = null, ready = false;
  var T = { s: 1, tx: 0, ty: 0 }, fitS = 1, vw = 0, vh = 0, fitMode = true;
  var st = { tool: 'fill', paintTool: 'fill', color: '#e53935', size: 16, max: false };
  var undoS = [], redoS = [];
  var dirty = false, saveTimer = 0, saving = null;

  /* ============ טעינה ============ */
  function showError(msg) { $('loading').hidden = true; $('error-msg').textContent = msg; $('error').hidden = false; }
  function loadImage(url) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('image')); }; im.src = url; }); }
  function frame() { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); }

  function init() {
    var id = new URLSearchParams(location.search).get('page');
    if (!id) return showError('לא נבחר ציור. חזרו לגלריה ובחרו ציור לצביעה.');
    Craft.loadPages().then(function (pages) {
      page = pages.filter(function (p) { return p.id === id; })[0];
      if (!page) return showError('הציור שחיפשתם לא נמצא. חזרו לגלריה ובחרו ציור אחר.');
      $('name').textContent = page.title; document.title = page.title + ' – דפי צביעה – החגים שלי';
      return loadImage(page.url).then(function (im) { return frame().then(function () { return prepare(im); }); });
    }).catch(function () { showError('לא הצלחנו לטעון את הציור. בדקו את החיבור ונסו שוב.'); });
  }

  function prepare(im) {
    W = im.naturalWidth; H = im.naturalHeight;
    [paint, lines, backup].forEach(function (c) { c.width = W; c.height = H; });
    world.style.width = W + 'px'; world.style.height = H + 'px';
    var tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
    var tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#fff'; tctx.fillRect(0, 0, W, H); tctx.drawImage(im, 0, 0);
    // שכבת הקווים היא המקור עצמו, בלי שינוי (עם החלקת קצוות). היא מוצגת בכפל (multiply) מעל הצבע.
    lines.getContext('2d').drawImage(im, 0, 0);
    var artLum = C.luminance(tctx.getImageData(0, 0, W, H).data, W * H);
    return loadMask().then(function (mask) {
      // מפת האזורים: ממסכת הגבולות אם יש (בלי עיבוי ובלי סף נוסף), אחרת מהציור עצמו
      map = mask ? C.analyze(mask, W, H, { lineLum: 128, gapClose: 0 }) : C.analyze(artLum, W, H, { gapClose: page.gapClose });
      document.documentElement.setAttribute('data-mask', mask ? '1' : '0');
    }).then(restoreSaved).then(function () {
      ready = true; $('loading').hidden = true; layout(true);
      document.documentElement.setAttribute('data-ready', '1');
    });
  }
  /* טוען את המסכה (אם הוגדרה) במידות הטבעיות. אם לא נטענה או שהמידות לא זהות לציור, חוזרים לחישוב מהציור. */
  function loadMask() {
    if (!page.mask) return Promise.resolve(null);
    return loadImage(page.mask).then(function (mi) {
      if (mi.naturalWidth !== W || mi.naturalHeight !== H) return null;
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(mi, 0, 0);
      return C.luminance(x.getImageData(0, 0, W, H).data, W * H);
    }).catch(function () { return null; });
  }

  /* ============ תצוגה: זום וגרירה ============ */
  function applyT() {
    world.style.transform = 'translate(' + T.tx + 'px,' + T.ty + 'px) scale(' + T.s + ')';
    $('z-pct').textContent = Math.round(T.s / fitS * 100) + '%';
    $('z-in').disabled = T.s >= fitS * MAX_ZOOM - 1e-6; $('z-out').disabled = T.s <= fitS + 1e-6;
    fitMode = Math.abs(T.s / fitS - 1) < 0.005;
  }
  function fitT() { return C.clampPan({ s: fitS, tx: 0, ty: 0 }, vw, vh, W, H, PAD); }
  function setT(t) { T = C.clampPan(t, vw, vh, W, H, PAD); applyT(); }
  function layout(force) {
    if (!W) return;
    var nvw = view.clientWidth, nvh = view.clientHeight; if (!nvw || !nvh) return;
    var oldFit = fitS, ovw = vw, ovh = vh, wasFit = fitMode;
    vw = nvw; vh = nvh; fitS = C.fitScale(vw, vh, W, H, PAD);
    if (force || wasFit || !ovw) { T = fitT(); applyT(); return; }
    var rel = T.s / oldFit, ctr = C.toImage(T, ovw / 2, ovh / 2);
    setT({ s: rel * fitS, tx: vw / 2 - ctr.x * rel * fitS, ty: vh / 2 - ctr.y * rel * fitS });
  }
  function zoomBy(f, cx, cy, smooth) {
    var s = Math.min(fitS * MAX_ZOOM, Math.max(fitS, T.s * f));
    if (cx == null) { cx = vw / 2; cy = vh / 2; }
    if (smooth) { world.classList.add('smooth'); clearTimeout(zoomBy.t); zoomBy.t = setTimeout(function () { world.classList.remove('smooth'); }, 260); }
    setT(C.zoomAt(T, s, cx, cy));
  }
  function fitView() { world.classList.add('smooth'); clearTimeout(zoomBy.t); zoomBy.t = setTimeout(function () { world.classList.remove('smooth'); }, 260); T = fitT(); applyT(); }

  var vrect = null;
  function local(e) { var r = vrect = view.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function toImg(p) { return C.toImage(T, p.x, p.y); }

  var ptrs = new Map(), g = { mode: 'none' }, stroke = null;
  function slop(type) { return type === 'mouse' ? 4 : 10; }

  view.addEventListener('pointerdown', function (e) {
    if (!ready || e.target.closest('.cr-zoom,.cr-error,.cr-loading')) return;
    try { view.setPointerCapture(e.pointerId); } catch (x) {}
    var p = local(e); ptrs.set(e.pointerId, { x: p.x, y: p.y });
    world.classList.remove('smooth');
    if (ptrs.size === 1) {
      g = { mode: 'tap', id: e.pointerId, sx: p.x, sy: p.y, T0: { s: T.s, tx: T.tx, ty: T.ty }, type: e.pointerType };
      var tool = st.tool;
      if (e.pointerType === 'mouse' && e.button !== 0) g.mode = e.button === 1 || e.button === 2 ? 'pan' : 'ignore';
      else if (tool === 'hand') g.mode = 'pan';
      else if (tool === 'brush' || tool === 'erase') { g.mode = 'draw'; beginStroke(toImg(p)); }
    } else if (ptrs.size === 2) { cancelStroke(); startPinch(); }
    e.preventDefault();
  });
  view.addEventListener('pointermove', function (e) {
    if (!ptrs.has(e.pointerId)) { hoverCursor(e); return; }
    var p = local(e); ptrs.set(e.pointerId, { x: p.x, y: p.y });
    if (g.mode === 'draw' && e.pointerId === g.id) {
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!evs || !evs.length) evs = [e];
      for (var i = 0; i < evs.length; i++) { var q = local(evs[i]); strokeTo(toImg(q)); }
      hoverCursor(e);
    } else if (g.mode === 'tap' && e.pointerId === g.id) {
      if (Math.hypot(p.x - g.sx, p.y - g.sy) > slop(g.type)) { g.mode = 'pan'; }
    } else if (g.mode === 'pan' && e.pointerId === g.id) {
      setT({ s: g.T0.s, tx: g.T0.tx + (p.x - g.sx), ty: g.T0.ty + (p.y - g.sy) });
    } else if (g.mode === 'pinch') {
      pinchMove();
    }
  });
  function endPointer(e, cancelled) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    try { view.releasePointerCapture(e.pointerId); } catch (x) {}
    var m = g.mode, mine = e.pointerId === g.id;
    if (m === 'tap' && mine) { if (!cancelled) doFill(toImg({ x: g.sx, y: g.sy }), { x: g.sx, y: g.sy }); g = { mode: 'none' }; }   // הקשה = מילוי במקום שבו האצבע נגעה
    else if (m === 'draw' && mine) { if (cancelled) cancelStroke(); else endStroke(); g = { mode: 'none' }; }
    else if (m === 'pinch' && ptrs.size < 2) g = { mode: 'ignore' };                                                              // אחרי זום לא צובעים בטעות
    else if (m === 'pan' && mine) g = { mode: 'none' };
    if (!ptrs.size) g = { mode: 'none' };
  }
  view.addEventListener('pointerup', function (e) { endPointer(e, false); });
  view.addEventListener('pointercancel', function (e) { endPointer(e, true); });
  view.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') $('cursor').style.display = 'none'; });
  view.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  // מונע זום-עמוד של Safari בצביטה; הזום שלנו נעשה לבד
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { view.addEventListener(n, function (e) { e.preventDefault(); }); });
  view.addEventListener('wheel', function (e) {
    if (!ready) return; e.preventDefault();
    var p = local(e), k = e.ctrlKey ? 0.01 : 0.0018; if (e.deltaMode === 1) k *= 16;
    zoomBy(Math.exp(-e.deltaY * k), p.x, p.y, false);
  }, { passive: false });

  function pair() { var it = ptrs.values(), a = it.next().value, b = it.next().value; return [a, b]; }
  function startPinch() {
    var q = pair(), cx = (q[0].x + q[1].x) / 2, cy = (q[0].y + q[1].y) / 2;
    g = { mode: 'pinch', d0: Math.max(10, Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y)), T0: { s: T.s, tx: T.tx, ty: T.ty }, c0: { x: cx, y: cy } };
    g.ip = C.toImage(g.T0, cx, cy);
  }
  function pinchMove() {
    var q = pair(), cx = (q[0].x + q[1].x) / 2, cy = (q[0].y + q[1].y) / 2, d = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
    var s = Math.min(fitS * MAX_ZOOM, Math.max(fitS, g.T0.s * d / g.d0));
    setT({ s: s, tx: cx - g.ip.x * s, ty: cy - g.ip.y * s });      // הנקודה שמתחת לאצבעות נשארת במקומה, וגם הזזה בשתי אצבעות עובדת
  }

  /* ============ היסטוריה: ביטול / ביצוע מחדש ============ */
  function histBytes() { var n = 0, i; for (i = 0; i < undoS.length; i++) n += undoS[i].data.data.length; for (i = 0; i < redoS.length; i++) n += redoS[i].data.data.length; return n; }
  function pushHist(entry) {
    undoS.push(entry); redoS.length = 0;
    while (undoS.length > HIST_MAX || (undoS.length > 1 && histBytes() > HIST_BYTES)) undoS.shift();
    histUI(); markDirty();
  }
  function swap(e) { var cur = pctx.getImageData(e.x, e.y, e.w, e.h); pctx.putImageData(e.data, e.x, e.y); e.data = cur; }
  function undo() { if (g.mode === 'draw') return; var e = undoS.pop(); if (!e) return; swap(e); redoS.push(e); histUI(); markDirty(); }
  function redo() { if (g.mode === 'draw') return; var e = redoS.pop(); if (!e) return; swap(e); undoS.push(e); histUI(); markDirty(); }
  function histUI() { $('btn-undo').disabled = $('btn-undo2').disabled = !undoS.length; $('btn-redo').disabled = $('btn-redo2').disabled = !redoS.length; }

  /* ============ דלי צבע ============ */
  function doFill(ip, sp) {
    var L = C.regionAt(map, ip.x, ip.y); if (!L) return;
    var bb = C.bounds(map, L), img = pctx.getImageData(bb.x, bb.y, bb.w, bb.h);
    var before = new ImageData(new Uint8ClampedArray(img.data), bb.w, bb.h), rgb = C.parseHex(st.color);
    if (C.fillRegion(map, L, img.data, rgb[0], rgb[1], rgb[2], 255)) {
      pctx.putImageData(img, bb.x, bb.y);
      pushHist({ x: bb.x, y: bb.y, w: bb.w, h: bb.h, data: before });
    }
    ripple(sp);
  }
  function ripple(p) {
    var r = document.createElement('i'); r.className = 'cr-ripple'; r.style.left = p.x + 'px'; r.style.top = p.y + 'px'; r.style.setProperty('--c', st.color);
    view.appendChild(r); setTimeout(function () { r.remove(); }, 520);
  }

  /* ============ מכחול ומחק ============ */
  function strokeStyle() {
    pctx.globalCompositeOperation = st.tool === 'erase' ? 'destination-out' : 'source-over';
    pctx.strokeStyle = pctx.fillStyle = st.color; pctx.lineWidth = st.size; pctx.lineCap = pctx.lineJoin = 'round';
  }
  function grow(pt) {
    var r = st.size / 2 + 2;
    stroke.x0 = Math.min(stroke.x0, pt.x - r); stroke.y0 = Math.min(stroke.y0, pt.y - r); stroke.x1 = Math.max(stroke.x1, pt.x + r); stroke.y1 = Math.max(stroke.y1, pt.y + r);
  }
  function beginStroke(pt) {
    bctx.globalCompositeOperation = 'copy'; bctx.drawImage(paint, 0, 0); bctx.globalCompositeOperation = 'source-over';
    stroke = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, last: pt }; grow(pt);
    strokeStyle(); pctx.beginPath(); pctx.arc(pt.x, pt.y, st.size / 2, 0, 6.2832); pctx.fill(); pctx.globalCompositeOperation = 'source-over';
  }
  function strokeTo(pt) {
    if (!stroke) return; var a = stroke.last;
    if (Math.abs(pt.x - a.x) < 0.3 && Math.abs(pt.y - a.y) < 0.3) return;
    strokeStyle(); pctx.beginPath(); pctx.moveTo(a.x, a.y); pctx.lineTo(pt.x, pt.y); pctx.stroke(); pctx.globalCompositeOperation = 'source-over';
    grow(pt); stroke.last = pt;
  }
  function strokeRect() {
    var x = Math.max(0, Math.floor(stroke.x0)), y = Math.max(0, Math.floor(stroke.y0)), x1 = Math.min(W, Math.ceil(stroke.x1)), y1 = Math.min(H, Math.ceil(stroke.y1));
    return { x: x, y: y, w: Math.max(1, x1 - x), h: Math.max(1, y1 - y) };
  }
  function cancelStroke() {   // מחווה של זום באה באמצע צביעה: מחזירים את מה שנצבע
    if (!stroke) return; var r = strokeRect(); pctx.putImageData(bctx.getImageData(r.x, r.y, r.w, r.h), r.x, r.y); stroke = null;
  }
  function endStroke() {
    if (!stroke) return; var r = strokeRect(); var data = bctx.getImageData(r.x, r.y, r.w, r.h); stroke = null;
    pushHist({ x: r.x, y: r.y, w: r.w, h: r.h, data: data });
  }
  function hoverCursor(e) {
    var c = $('cursor');
    if (e.pointerType !== 'mouse' || (st.tool !== 'brush' && st.tool !== 'erase')) { c.style.display = 'none'; return; }
    var p = local(e), d = Math.max(6, st.size * T.s);
    c.style.cssText = 'display:block;width:' + d + 'px;height:' + d + 'px;left:' + p.x + 'px;top:' + p.y + 'px';
  }

  /* ============ איפוס ============ */
  function openReset() { var o = $('ov-reset'); o.hidden = false; $('reset-no').focus(); }
  function closeReset() { $('ov-reset').hidden = true; }
  function doReset() {
    closeReset();
    var data = pctx.getImageData(0, 0, W, H); pctx.clearRect(0, 0, W, H);
    pushHist({ x: 0, y: 0, w: W, h: H, data: data }); Craft.toast('הציור אופס. אפשר ללחוץ ״ביטול פעולה״ כדי לחזור');
  }

  /* ============ שמירה מקומית ============ */
  function toBlob(c, type, q) { return new Promise(function (r) { c.toBlob(r, type, q); }); }
  function composite(w, h) {
    var c = document.createElement('canvas'); c.width = w || W; c.height = h || H; var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    x.drawImage(paint, 0, 0, c.width, c.height); x.globalCompositeOperation = 'multiply'; x.drawImage(lines, 0, 0, c.width, c.height); return c;
  }
  function hasPaint() { var d = pctx.getImageData(0, 0, W, H).data; for (var i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }
  function markDirty() { dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1500); }
  function saveNow() {
    clearTimeout(saveTimer);
    if (!dirty || !ready) return saving || Promise.resolve(false);
    if (saving) return saving.then(saveNow);
    dirty = false;
    saving = (hasPaint() ? Promise.all([toBlob(paint, 'image/png'), toBlob(composite(260, Math.round(260 * H / W)), 'image/jpeg', 0.82)]).then(function (b) {
      return Craft.Store.put({ id: page.id, blob: b[0], thumb: b[1], updated: Date.now(), painted: true }).then(function () { return true; });
    }) : Craft.Store.del(page.id).then(function () { return true; })).catch(function () { return false; }).then(function (ok) { saving = null; return ok; });
    return saving;
  }
  function restoreSaved() {
    return Craft.Store.get(page.id).then(function (rec) {
      if (!rec || !rec.blob) return;
      var u = URL.createObjectURL(rec.blob);
      return loadImage(u).then(function (im) { pctx.drawImage(im, 0, 0, W, H); setTimeout(function () { Craft.toast('המשכתם בציור ששמרתם קודם'); }, 400); }).catch(function () {}).then(function () { URL.revokeObjectURL(u); });
    }).catch(function () {});
  }

  /* ============ הורדה והדפסה ============ */
  function fname(suffix) { return 'hachagim-sheli-' + page.id + suffix + '.png'; }
  function savePNG() { toBlob(composite(), 'image/png').then(function (b) { return Craft.saveBlob(b, fname('')); }).then(function () { Craft.toast('התמונה מוכנה'); }); }
  function printColored() { toBlob(composite(), 'image/png').then(function (b) { return Craft.printImage(URL.createObjectURL(b)); }).catch(function () { Craft.toast('לא הצלחנו להכין את ההדפסה'); }); }

  /* ============ ממשק: כלים, צבעים, תפריט ============ */
  function setTool(t) {
    st.tool = t; if (t === 'fill' || t === 'brush') st.paintTool = t;
    app.dataset.tool = t; view.dataset.tool = t;
    document.querySelectorAll('.cr-tool').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tool === t)); });
    $('cursor').style.display = 'none';
  }
  function selectColor(hex, fromCustom) {
    st.color = hex.toLowerCase();
    document.querySelectorAll('#palette button').forEach(function (b) { var on = !fromCustom && b.dataset.c === st.color; b.setAttribute('aria-checked', String(on)); b.classList.toggle('sel', on); });
    $('cur-swatch').style.background = st.color; st.fromCustom = !!fromCustom;
    $('custom').classList.toggle('sel', !!fromCustom);
    if (st.tool === 'erase' || st.tool === 'hand') setTool(st.paintTool);
  }
  function buildPalette() {
    var pal = $('palette');
    COLORS.forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
      b.dataset.c = c[0]; b.setAttribute('aria-label', c[1]); b.title = c[1]; b.style.setProperty('--c', c[0]);
      b.addEventListener('click', function () { selectColor(c[0], false); closePalettePop(); });
      pal.appendChild(b);
    });
  }
  function setSize(n) {
    st.size = n; document.querySelectorAll('#sizes button').forEach(function (b) { b.setAttribute('aria-checked', String(+b.dataset.size === n)); });
  }
  function closePalettePop() { app.classList.remove('pal-open'); $('btn-colors').setAttribute('aria-expanded', 'false'); }
  function setMax(on) {
    st.max = on; app.classList.toggle('max', on); closePalettePop(); closeMenu();
    $('z-max').setAttribute('aria-pressed', String(on)); $('z-max').setAttribute('aria-label', on ? 'יציאה מתצוגה מלאה' : 'תצוגה מלאה');
    $('z-max-use').setAttribute('href', on ? '#i-shrink' : '#i-expand');
    var fs = document.fullscreenElement;
    try {
      if (on && !Craft.isIOS && app.requestFullscreen && !fs) app.requestFullscreen().catch(function () {});
      else if (!on && fs && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    } catch (x) {}
    setTimeout(function () { layout(false); }, 30);
  }
  function closeMenu() { $('menu').hidden = true; $('btn-menu').setAttribute('aria-expanded', 'false'); }
  function toggleMenu() {
    var m = $('menu'), open = m.hidden; m.hidden = !open; $('btn-menu').setAttribute('aria-expanded', String(open));
    if (open) { var f = m.querySelector('button'); f && f.focus(); }
  }

  function wireUI() {
    buildPalette(); selectColor(st.color, false); setSize(st.size); setTool('fill'); histUI();
    document.querySelectorAll('.cr-tool').forEach(function (b) { b.addEventListener('click', function () { setTool(b.dataset.tool); }); });
    document.querySelectorAll('#sizes button').forEach(function (b) { b.addEventListener('click', function () { setSize(+b.dataset.size); }); });
    /* צבע חופשי: בוחר הצבע המשותף (HG.colorPicker); עדכון חי, וביטול מחזיר את הצבע הקודם */
    $('custom').addEventListener('click', function () {
      var prev = st.color, prevCustom = st.fromCustom;
      HG.colorPicker.open({ value: st.color, title: 'צבע משלי',
        onInput: function (v) { selectColor(v, true); },
        onChange: function (v) { selectColor(v, true); closePalettePop(); },
        onCancel: function () { selectColor(prev, prevCustom); } });
    });
    $('btn-undo').addEventListener('click', undo); $('btn-redo').addEventListener('click', redo);
    $('btn-undo2').addEventListener('click', undo); $('btn-redo2').addEventListener('click', redo);
    $('z-in').addEventListener('click', function () { zoomBy(1.5, null, null, true); });
    $('z-out').addEventListener('click', function () { zoomBy(1 / 1.5, null, null, true); });
    $('z-fit').addEventListener('click', fitView);
    $('z-max').addEventListener('click', function () { setMax(!st.max); });
    $('exit-max').addEventListener('click', function () { setMax(false); });
    $('btn-colors').addEventListener('click', function () { var on = !app.classList.contains('pal-open'); app.classList.toggle('pal-open', on); this.setAttribute('aria-expanded', String(on)); });
    $('btn-png').addEventListener('click', savePNG); $('btn-print').addEventListener('click', printColored);
    $('btn-menu').addEventListener('click', function (e) { e.stopPropagation(); toggleMenu(); });
    $('m-save').addEventListener('click', function () {
      closeMenu(); dirty = true;
      Craft.Store.available().then(function (ok) { if (!ok) return Craft.toast('השמירה במכשיר לא זמינה בדפדפן הזה. אפשר לשמור את הציור כתמונה.'); return saveNow().then(function () { Craft.toast('הציור נשמר במכשיר. אפשר לחזור אליו בכל עת'); }); });
    });
    $('m-dl-blank').addEventListener('click', function () { closeMenu(); Craft.downloadURL(page.url, fname('-blank')); });
    $('m-pr-blank').addEventListener('click', function () { closeMenu(); Craft.printImage(page.url).catch(function () { Craft.toast('לא הצלחנו להכין את ההדפסה'); }); });
    $('m-max').addEventListener('click', function () { setMax(true); });
    $('m-reset').addEventListener('click', function () { closeMenu(); openReset(); });
    $('reset-yes').addEventListener('click', doReset); $('reset-no').addEventListener('click', closeReset);
    document.addEventListener('click', function (e) { if (!e.target.closest('#menu,#btn-menu')) closeMenu(); if (!e.target.closest('.cr-dock')) closePalettePop(); });
    $('btn-back').addEventListener('click', function (e) {
      if (!dirty && !saving) return; e.preventDefault(); var href = this.href, go = function () { location.href = href; };
      Promise.race([saveNow(), new Promise(function (r) { setTimeout(r, 2000); })]).then(go, go);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (!$('ov-reset').hidden) closeReset(); else if (!$('menu').hidden) { closeMenu(); $('btn-menu').focus(); } else if (app.classList.contains('pal-open')) closePalettePop(); else if (st.max) setMax(false); return; }
      if (e.target.matches('input')) return;
      var k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && k === 'y') { e.preventDefault(); redo(); }
      else if (!mod && (k === '+' || k === '=')) zoomBy(1.3, null, null, true);
      else if (!mod && (k === '-' || k === '_')) zoomBy(1 / 1.3, null, null, true);
      else if (!mod && k === '0') fitView();
      else if (e.target === view && k.indexOf('arrow') === 0) { e.preventDefault(); var d = 70; setT({ s: T.s, tx: T.tx + (k === 'arrowleft' ? d : k === 'arrowright' ? -d : 0), ty: T.ty + (k === 'arrowup' ? d : k === 'arrowdown' ? -d : 0) }); }
    });
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && st.max) setMax(false); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveNow(); });
    window.addEventListener('pagehide', saveNow);
    window.addEventListener('blur', function () { if (g.mode === 'draw') { cancelStroke(); } ptrs.clear(); g = { mode: 'none' }; });
    if (window.ResizeObserver) new ResizeObserver(function () { layout(false); }).observe(view); else window.addEventListener('resize', function () { layout(false); });
    window.addEventListener('orientationchange', function () { setTimeout(function () { layout(false); }, 250); });
    setTimeout(function () { $('tip').classList.add('hide'); }, 6000);
  }

  window.__coloring = { get T() { return T; }, get fitS() { return fitS; }, get W() { return W; }, get H() { return H; }, get map() { return map; }, st: st,
    state: function () { return { undo: undoS.length, redo: redoS.length, mode: g.mode, dirty: dirty }; } };   // לבדיקות
  wireUI(); init();
})();
