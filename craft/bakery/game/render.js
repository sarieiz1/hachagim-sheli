/* מאפיית הסופגניות – מנהל הנכסים, הצביעה וה-renderer (דפדפן בלבד; הלוגיקה הטהורה ב-core.js).
   - טעינה עצלה של הנכסים (WebP שהופקו מה-PNG המקוריים ב-tools/bakery-game-assets.py; אותן מידות ו-origin).
   - צביעת שכבה בודדת (בצק / ציפוי / קישוט) במיפוי בהירות, עם cache מסוג LRU מוגבל בכמות ובזיכרון.
     לא מעבדים פיקסלים בזמן ציור/גרירה: רק כשמשתנה צבע או נכס, ואז התוצאה נשמרת ב-cache.
   - הרכבת סופגנייה, כלי הגשה, תוצר אישי (A4 לרוחב, 300DPI), דפי גזירה בקנה מידה פיזי ו-PDF מקומי קטן.
   הכול בצד הלקוח, בלי שירותים חיצוניים. */
(function () {
  'use strict';
  var C = window.BakeryCore;

  /* ---------- LRU לפי כמות וזיכרון ---------- */
  function LRU(maxItems, maxBytes) { this.map = new Map(); this.maxItems = maxItems; this.maxBytes = maxBytes; this.bytes = 0; this.hits = 0; this.misses = 0; }
  LRU.prototype.get = function (k) {
    if (!this.map.has(k)) { this.misses++; return undefined; }
    var e = this.map.get(k); this.map.delete(k); this.map.set(k, e); this.hits++; return e.v;
  };
  LRU.prototype.set = function (k, v, bytes) {
    if (this.map.has(k)) { this.bytes -= this.map.get(k).b; this.map.delete(k); }
    this.map.set(k, { v: v, b: bytes || 0 }); this.bytes += bytes || 0;
    while ((this.map.size > this.maxItems || this.bytes > this.maxBytes) && this.map.size > 1) {
      var first = this.map.keys().next().value, e = this.map.get(first); this.map.delete(first); this.bytes -= e.b;
      if (e.v && e.v.width && e.v.getContext) { e.v.width = 0; e.v.height = 0; }      // שחרור זיכרון הקנבס
    }
  };
  LRU.prototype.stats = function () { return { items: this.map.size, bytes: this.bytes, hits: this.hits, misses: this.misses }; };

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function ctx2d(c, read) { return c.getContext('2d', read ? { willReadFrequently: true } : undefined); }

  function Renderer(baseUrl, manifest, serving, printLayout) {
    this.base = baseUrl;                         // כתובת assets/bakery/game/
    this.cat = C.buildCatalog(manifest);
    this.serving = serving.serving;
    this.printLayout = printLayout;
    this.images = new Map();                     // path -> Promise<img>  (נכסים קטנים / בשימוש חוזר)
    this.bigImages = new LRU(14, 26e6);          // path -> img  (בסיסים, ציפויים, כלי הגשה – משתחררים כשלא בשימוש)
    this.layers = new LRU(18, 26e6);             // שכבות צבועות בגודל המקור (600×600 ≈ 1.44MB)
    this.decoTints = new LRU(80, 8e6);           // קישוטים צבועים (קטנים)
    this.anchors = new Map();                    // path -> חציון בהירות
    this.masks = new Map();                      // path -> Uint8Array
    this.composed = new LRU(30, 14e6);           // סופגניות מורכבות קטנות (תמונות ממוזערות)
    this.stats = { recolorMs: 0, recolorCount: 0 };
    this.walls = {};                             // serving id -> wallTop(x)
  }
  var P = Renderer.prototype;

  P.url = function (rel, keepExt) { return this.base + (keepExt ? rel : rel.replace(/\.png$/, '.webp')); };
  P.artUrl = function (file) { return this.url('art/' + file); };
  P.loadImage = function (src, big) {
    var self = this;
    if (big) { var hit = this.bigImages.get(src); if (hit) return Promise.resolve(hit); }
    else if (this.images.has(src)) return this.images.get(src);
    var p = new Promise(function (res, rej) {
      var im = new Image(); im.decoding = 'async';
      im.onload = function () { (im.decode ? im.decode().catch(function () {}) : Promise.resolve()).then(function () { res(im); }); };
      im.onerror = function () { rej(new Error('טעינה נכשלה: ' + src)); };
      im.src = src;
    });
    if (big) return p.then(function (im) { self.bigImages.set(src, im, im.naturalWidth * im.naturalHeight * 4); return im; });
    this.images.set(src, p);
    p.catch(function () { self.images.delete(src); });
    return p;
  };
  P.pixels = function (img) {
    var c = canvas(img.naturalWidth || img.width, img.naturalHeight || img.height), x = ctx2d(c, true);
    x.drawImage(img, 0, 0); return { c: c, x: x, d: x.getImageData(0, 0, c.width, c.height) };
  };
  P.anchorOf = function (key, data) { if (!this.anchors.has(key)) this.anchors.set(key, C.lumaAnchor(data)); return this.anchors.get(key); };
  P.mask = function (file) {
    var self = this, src = this.url('art/' + file, true);
    if (this.masks.has(src)) return this.masks.get(src);
    var p = this.loadImage(src).then(function (im) {
      var px = self.pixels(im).d.data, m = new Uint8Array(px.length / 4);
      for (var i = 0, j = 0; i < px.length; i += 4, j++) m[j] = px[i];
      return m;
    });
    this.masks.set(src, p); return p;
  };

  /* שכבת בצק: classic = התמונה המקורית ללא עיבוד */
  P.baseLayer = function (shape, color) {
    var self = this, file = this.cat.bases[shape].file, src = this.artUrl(file);
    if (!color) return this.loadImage(src, true);
    var key = 'base|' + shape + '|' + color, hit = this.layers.get(key);
    if (hit) return Promise.resolve(hit);
    return this.loadImage(src, true).then(function (im) {
      var hit2 = self.layers.get(key); if (hit2) return hit2;
      var t = performance.now(), px = self.pixels(im);
      C.recolorPixels(px.d.data, color, self.anchorOf('a|' + file, px.d.data));
      px.x.putImageData(px.d, 0, 0);
      self.stats.recolorMs += performance.now() - t; self.stats.recolorCount++;
      self.layers.set(key, px.c, px.c.width * px.c.height * 4); return px.c;
    });
  };
  /* שכבת ציפוי. בדונאטס, כשהבצק צבוע, גם פס הבצק המצויר בתוך הציפוי נצבע בצבע הבצק (לפי המסכה) */
  P.coatLayer = function (shape, coating, doughColor) {
    var self = this, r = C.resolveCoating(this.cat, shape, coating);
    if (r.kind === 'none') return Promise.resolve(null);
    var info = this.cat.coatings[shape][r.assetId], src = this.artUrl(info.file);
    var useMask = shape === 'ring' && !!doughColor, color = r.kind === 'recolor' ? r.color : null;
    if (!color && !useMask) return this.loadImage(src, true);
    var key = 'coat|' + shape + '|' + r.assetId + '|' + (color || '-') + '|' + (useMask ? doughColor : '-'), hit = this.layers.get(key);
    if (hit) return Promise.resolve(hit);
    var baseFile = this.cat.bases[shape].file;
    return Promise.all([this.loadImage(src, true), useMask ? this.mask('masks/ring-' + r.assetId + '.png') : null,
      useMask ? this.loadImage(this.artUrl(baseFile), true) : null]).then(function (a) {
      var hit2 = self.layers.get(key); if (hit2) return hit2;
      var t = performance.now(), px = self.pixels(a[0]), baseAnchor = null;
      if (useMask) { if (!self.anchors.has('a|' + baseFile)) self.anchorOf('a|' + baseFile, self.pixels(a[2]).d.data); baseAnchor = self.anchors.get('a|' + baseFile); }
      C.recolorPixels(px.d.data, color, color ? self.anchorOf('a|' + info.file, px.d.data) : 0, a[1], useMask ? doughColor : null, baseAnchor);
      px.x.putImageData(px.d, 0, 0);
      self.stats.recolorMs += performance.now() - t; self.stats.recolorCount++;
      self.layers.set(key, px.c, px.c.width * px.c.height * 4); return px.c;
    });
  };
  P.decoImage = function (assetId, color) {
    var self = this, a = this.cat.decorations[assetId], src = this.artUrl(a.file);
    if (!color) return this.loadImage(src);
    var key = assetId + '|' + color, hit = this.decoTints.get(key);
    if (hit) return Promise.resolve(hit);
    return this.loadImage(src).then(function (im) {
      var px = self.pixels(im);
      C.recolorPixels(px.d.data, color, self.anchorOf('a|' + a.file, px.d.data));
      px.x.putImageData(px.d, 0, 0);
      self.decoTints.set(key, px.c, px.c.width * px.c.height * 4); return px.c;
    });
  };
  /* כל המשאבים לציור סופגנייה (מבטיח שהכול טעון לפני ציור סינכרוני) */
  P.prepare = function (d) {
    var self = this;
    return Promise.all([
      this.baseLayer(d.shape, d.dough.color),
      this.coatLayer(d.shape, d.coating, d.dough.color),
      Promise.all(d.decorations.map(function (k) { return self.decoImage(k.assetId, k.color); }))
    ]).then(function (a) {
      var decos = {}; d.decorations.forEach(function (k, i) { decos[k.id] = a[2][i]; });
      return { base: a[0], coat: a[1], decos: decos };
    });
  };
  P.preloadDecorations = function (ids) { var self = this; return Promise.all(ids.map(function (id) { return self.loadImage(self.artUrl(self.cat.decorations[id].file)).catch(function () {}); })); };

  /* ציור סינכרוני: נקודת קנבס (u,v) → (ox + u*s, oy + v*s). שכבות: בסיס, ציפוי, קישוטים לפי הסדר. */
  /* part (לא חובה): { base: false } בלי בצק וציפוי; from/to – רק טווח מהקישוטים (לשכבות המטמון בזמן גרירה) */
  P.drawDonut = function (x, d, res, s, ox, oy, part) {
    x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (!part || part.base !== false) {
      x.drawImage(res.base, ox, oy, C.ART * s, C.ART * s);
      if (res.coat) x.drawImage(res.coat, ox, oy, C.ART * s, C.ART * s);
    }
    var cat = this.cat, list = part ? d.decorations.slice(part.from || 0, part.to == null ? d.decorations.length : part.to) : d.decorations;
    list.forEach(function (k) {
      var im = res.decos[k.id]; if (!im) return;
      var sz = C.decoSize(cat, k);
      x.save(); x.translate(ox + k.x * C.ART * s, oy + k.y * C.ART * s); x.rotate(k.rotation * Math.PI / 180);
      x.drawImage(im, -sz.w * s / 2, -sz.h * s / 2, sz.w * s, sz.h * s); x.restore();
    });
    x.restore();
  };
  /* תחום גאומטרי (בקואורדינטות הקנבס) כולל קישוטים מסובבים */
  P.bounds = function (d) {
    var b = C.doughBounds(this.cat, d.shape), r = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }, cat = this.cat;
    d.decorations.forEach(function (k) {
      var sz = C.decoSize(cat, k), a = k.rotation * Math.PI / 180, cw = Math.abs(Math.cos(a)), sw = Math.abs(Math.sin(a));
      var hw = (sz.w * cw + sz.h * sw) / 2, hh = (sz.w * sw + sz.h * cw) / 2, cx = k.x * C.ART, cy = k.y * C.ART;
      r.x0 = Math.min(r.x0, cx - hw); r.x1 = Math.max(r.x1, cx + hw); r.y0 = Math.min(r.y0, cy - hh); r.y1 = Math.max(r.y1, cy + hh);
    });
    return r;
  };
  /* סופגנייה מורכבת על קנבס שקוף בגודל התחום (scale = פיקסלים ליחידת קנבס), חתוכה לפי ה-alpha בפועל */
  P.compose = function (d, scale, pad) {
    var self = this; pad = pad == null ? 4 : pad;
    return this.prepare(d).then(function (res) {
      var b = self.bounds(d), w = (b.x1 - b.x0) * scale + pad * 2, h = (b.y1 - b.y0) * scale + pad * 2;
      var c = canvas(w, h), x = ctx2d(c, true);
      self.drawDonut(x, d, res, scale, pad - b.x0 * scale, pad - b.y0 * scale);
      var t = trimAlpha(c, pad);
      return { canvas: t.canvas, scale: scale, x0: b.x0 - (pad - t.left) / scale, y0: b.y0 - (pad - t.top) / scale };
    });
  };
  P.thumb = function (d, size) {
    var key = JSON.stringify(d) + '@' + size, hit = this.composed.get(key), self = this;
    if (hit) return Promise.resolve(hit);
    return this.compose(d, size / C.ART, 2).then(function (r) { self.composed.set(key, r.canvas, r.canvas.width * r.canvas.height * 4); return r.canvas; });
  };

  function trimAlpha(c, pad) {
    var x = ctx2d(c, true), w = c.width, h = c.height, data = x.getImageData(0, 0, w, h).data;
    var top = h, left = w, right = -1, bottom = -1;
    for (var y = 0; y < h; y++) for (var i = 0; i < w; i++) if (data[(y * w + i) * 4 + 3] > 2) {
      if (y < top) top = y; if (y > bottom) bottom = y; if (i < left) left = i; if (i > right) right = i;
    }
    if (right < 0) return { canvas: c, left: 0, top: 0 };
    left = Math.max(0, left - pad); top = Math.max(0, top - pad); right = Math.min(w - 1, right + pad); bottom = Math.min(h - 1, bottom + pad);
    var o = canvas(right - left + 1, bottom - top + 1); ctx2d(o).drawImage(c, -left, -top);
    return { canvas: o, left: left, top: top };
  }

  /* ---------- כלי הגשה ---------- */
  P.servingImages = function (id) {
    var s = this.serving[id], self = this;
    return Promise.all([this.loadImage(this.url('serving/' + s.file), true), s.frontOverlay ? this.loadImage(this.url('serving/' + s.frontOverlay), true) : null]);
  };
  /* ראש הדופן הקדמית (שכבה שמצוירת מעל הסופגניות, למשל בקופסה) לכל עמודה בתמונת הכלי – מחושב פעם אחת מה-alpha */
  P.wallProfile = function (id, img) {
    if (!img) return null;
    if (this.walls[id]) return this.walls[id];
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = canvas(w, h), x = ctx2d(c, true);
    x.drawImage(img, 0, 0); var d = x.getImageData(0, 0, w, h).data, top = new Float32Array(w);
    for (var i = 0; i < w; i++) { top[i] = -1; for (var y = 0; y < h; y++) if (d[(y * w + i) * 4 + 3] > 128) { top[i] = y; break; } }
    var s = this.serving[id], kx = s.size[0] / w, ky = s.size[1] / h;
    var fn = function (X) { var i = Math.round(X / kx); if (i < 0 || i >= w || top[i] < 0) return null; return top[i] * ky; };
    this.walls[id] = fn; return fn;
  };
  /* הסצנה ביחידות התמונה של הכלי: מיקום כל סופגנייה ותחום כולל (כולל קישוטים שבולטים מעל הכלי).
     wallTop (לא חובה): ראש הדופן הקדמית; משמש להרמה לפי הסתרה (core.occlusionLift) – בלי ריחוף גלוי. */
  P.sceneLayout = function (t, wallTop) {
    var s = this.serving[t.serving], W = s.size[0], H = s.size[1], cat = this.cat, self = this;
    var slots = C.slotsFor(s, t.items.length), box = { x0: 0, y0: 0, x1: W, y1: H };
    var placed = t.items.map(function (d, i) {
      var vis = self.bounds(d), p = C.slotPlacement(cat, d, slots[i], W, H, vis), b = C.doughBounds(cat, d.shape);
      return { d: d, slot: slots[i], p: p, vis: vis, rect: { x0: p.dx + b.x0 * p.scale, x1: p.dx + b.x1 * p.scale, top: p.dy + b.y0 * p.scale, bottom: p.dy + b.y1 * p.scale, slotY: slots[i].y } };
    });
    var lifts = C.occlusionLift(placed.map(function (q) { return q.rect; }), wallTop || null);
    placed.forEach(function (q, i) {
      q.p.dy -= lifts[i]; q.lift = lifts[i];
      box.x0 = Math.min(box.x0, q.p.dx + q.vis.x0 * q.p.scale); box.y0 = Math.min(box.y0, q.p.dy + q.vis.y0 * q.p.scale);
      box.x1 = Math.max(box.x1, q.p.dx + q.vis.x1 * q.p.scale); box.y1 = Math.max(box.y1, q.p.dy + q.vis.y1 * q.p.scale);
    });
    placed.sort(function (a, b) { return a.slot.y - b.slot.y || a.slot.x - b.slot.x; });
    return { W: W, H: H, placed: placed, box: box };
  };
  /* צל מגע רך מתחת לסופגנייה (cx, y = אמצע תחתית הבצק בפיקסלי היעד, w = רוחב הבצק) – מעגן אותה למשטח */
  function contactShadow(x, cx, y, w, alpha) {
    var rx = w * 0.5, ry = Math.max(2, w * 0.085), g = x.createRadialGradient(cx, y, 0, cx, y, rx);
    g.addColorStop(0, 'rgba(90,40,25,' + (alpha || 0.4) + ')'); g.addColorStop(0.55, 'rgba(90,40,25,' + ((alpha || 0.4) * 0.45) + ')'); g.addColorStop(1, 'rgba(90,40,25,0)');
    x.save(); x.translate(cx, y); x.scale(1, ry / rx); x.translate(-cx, -y); x.fillStyle = g; x.beginPath(); x.arc(cx, y, rx, 0, Math.PI * 2); x.fill(); x.restore();
  }
  P.contactShadow = contactShadow;
  /* ציור הסצנה כך שכל התחום נכנס ל-rect (contain, ממורכז) */
  P.drawServing = function (x, t, rect) {
    var self = this;
    return this.servingImages(t.serving).then(function (imgs) {
      var L = self.sceneLayout(t, self.wallProfile(t.serving, imgs[1]));
      return Promise.all(L.placed.map(function (q) { return self.prepare(q.d); })).then(function (res) {
        var bw = L.box.x1 - L.box.x0, bh = L.box.y1 - L.box.y0, k = Math.min(rect.w / bw, rect.h / bh);
        var ox = rect.x + (rect.w - bw * k) / 2 - L.box.x0 * k, oy = rect.y + (rect.h - bh * k) / 2 - L.box.y0 * k;
        x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        x.drawImage(imgs[0], ox, oy, L.W * k, L.H * k);
        L.placed.forEach(function (q, i) {
          var b = C.doughBounds(self.cat, q.d.shape), s = q.p.scale * k, dx = ox + q.p.dx * k, dy = oy + q.p.dy * k;
          /* הצל נשאר על רצפת הכלי גם כשהסופגנייה הורמה (הוא ממילא מוסתר מאחורי מה שלפניה) */
          contactShadow(x, dx + b.cx * s, dy + (b.y1 - 4) * s + q.lift * k, b.w * s * 0.92);
          self.drawDonut(x, q.d, res[i], s, dx, dy);
        });
        if (imgs[1]) x.drawImage(imgs[1], ox, oy, L.W * k, L.H * k);          // דופן הקופסה מעל הסופגניות
        x.restore();
        return { k: k, ox: ox, oy: oy, layout: L };
      });
    });
  };
  /* צלחת העבודה של העורך: החלק העליון של איור המעמד, עם מעבר רך במקום שבו מתחילה הרגל.
     מחזיר { canvas, ax, ay (נקודת העיגון של הסופגנייה בפיקסלי הקנבס), units (רוחב ביחידות הקנבס של האיור) } */
  P.plate = function () {
    if (this._plate) return this._plate;
    var self = this, PL = C.PLATE, s = this.serving[PL.serving], slot = s && s.slots && s.slots['1'] && s.slots['1'][0];
    if (!s || !slot) return (this._plate = Promise.resolve(null));
    this._plate = this.loadImage(this.url('serving/' + s.file)).then(function (img) {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, ch = Math.round(h * PL.cropBottom);
      var c = canvas(w, ch), x = ctx2d(c); x.drawImage(img, 0, 0);
      x.globalCompositeOperation = 'destination-in';
      /* מילוי אחד לכל הקנבס: ב-destination-in כל מה שמחוץ למילוי נמחק */
      var g = x.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, '#000'); g.addColorStop(h * PL.fadeFrom / ch, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, ch);
      return { canvas: c, ax: slot.x * w, ay: slot.y * h, units: PL.widthUnits, pxW: w };
    }).catch(function () { return null; });
    return this._plate;
  };

  /* ---------- תוצר אישי: התבנית A4 לרוחב 3508×2480 ---------- */
  P.fontsReady = function () {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([document.fonts.load('800 100px Heebo', 'הסופגניות שלי'), document.fonts.load('700 40px Heebo', 'מאפיית')]).catch(function () {});
  };
  P.renderPersonal = function (t, name, scale) {
    var self = this, L = this.printLayout, k = scale || 1, pg = L.page;
    return Promise.all([this.loadImage(this.url('print/' + L.background, true)), this.fontsReady()]).then(function (a) {
      var c = canvas(pg.width * k, pg.height * k), x = ctx2d(c);
      x.drawImage(a[0], 0, 0, c.width, c.height);
      var T = L.title, text = C.titleFor(L, name), box = T.box, maxW = (box[2] - 300) * k;
      var size = C.fitFont(function (s, sz) { x.font = '800 ' + sz + 'px Heebo, Arial, sans-serif'; return x.measureText(s).width; }, text, maxW, T.fontSize * k, T.minFontSize * k);
      x.font = '800 ' + size + 'px Heebo, Arial, sans-serif'; x.fillStyle = T.color; x.textAlign = 'center'; x.textBaseline = 'middle';
      try { x.direction = 'rtl'; } catch (e) {}
      x.fillText(text, T.center[0] * k, T.center[1] * k + size * 0.04, maxW);
      var A = L.servingArea;
      if (!t.items.length) return c;
      return self.drawServing(x, t, { x: A.x * k, y: A.y * k, w: A.width * k, h: A.height * k }).then(function () { return c; });
    });
  };

  /* ---------- דפי גזירה בקנה מידה אמיתי (A4 לאורך, 300DPI) ----------
     רוחב הבצק בהדפסה זהה לדפי ההדפסה הקיימים (C.GEOM[*].mm). קו גזירה מקווקו: מעטפת קמורה של הצללית בפועל
     (כולל קישוטים), מורחבת ב-3 מ"מ – קו נוח לגזירה גם לילדים, ללא חפיפות בין פריטים. */
  var DPI = 300, PXMM = DPI / 25.4, A4 = { w: 210, h: 297 }, OFFSET_MM = 3;
  function hull(pts) {
    pts.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  /* קו גזירה במ"מ, יחסית לפינה השמאלית-עליונה של התמונה המורכבת */
  function cutOutline(c, pxPerMm) {
    var step = Math.max(1, Math.round(pxPerMm / 2)), x = ctx2d(c, true), w = c.width, h = c.height, data = x.getImageData(0, 0, w, h).data, pts = [];
    for (var y = 0; y < h; y += step) {
      var first = -1, last = -1;
      for (var i = 0; i < w; i += step) if (data[(y * w + i) * 4 + 3] > 24) { if (first < 0) first = i; last = i; }
      if (first >= 0) { pts.push([first, y]); pts.push([last, y]); }
    }
    for (var i2 = 0; i2 < w; i2 += step) {
      var f = -1, l = -1;
      for (var y2 = 0; y2 < h; y2 += step) if (data[(y2 * w + i2) * 4 + 3] > 24) { if (f < 0) f = y2; l = y2; }
      if (f >= 0) { pts.push([i2, f]); pts.push([i2, l]); }
    }
    var hl = hull(pts).map(function (p) { return [p[0] / pxPerMm, p[1] / pxPerMm]; }), ring = [];
    hl.forEach(function (p) { for (var a = 0; a < 24; a++) ring.push([p[0] + Math.cos(a / 24 * Math.PI * 2) * OFFSET_MM, p[1] + Math.sin(a / 24 * Math.PI * 2) * OFFSET_MM]); });
    return hull(ring);
  }
  P.cutoutItems = function (donuts) {
    var self = this;
    return Promise.all(donuts.map(function (d) {
      var mmU = C.mmPerUnit(self.cat, d.shape), scale = mmU * PXMM;          // פיקסלים (300DPI) ליחידת קנבס
      return self.compose(d, scale, 2).then(function (r) {
        var poly = cutOutline(r.canvas, PXMM), xs = poly.map(function (p) { return p[0]; }), ys = poly.map(function (p) { return p[1]; });
        var mnx = Math.min.apply(null, xs), mny = Math.min.apply(null, ys), mxx = Math.max.apply(null, xs), mxy = Math.max.apply(null, ys);
        var b = C.doughBounds(self.cat, d.shape);
        return { d: d, img: r.canvas, poly: poly.map(function (p) { return [p[0] - mnx, p[1] - mny]; }), imgX: -mnx, imgY: -mny,
          w: mxx - mnx, h: mxy - mny, doughMm: b.w * mmU };
      });
    }));
  };
  P.renderCutoutPages = function (donuts) {
    var self = this;
    return Promise.all([this.cutoutItems(donuts), this.fontsReady()]).then(function (a) {
      var items = a[0], pages = C.packPages(items.map(function (it) { return { w: it.w, h: it.h }; }), { w: A4.w, h: A4.h, margin: 12, top: 34, gap: 4 });
      return pages.map(function (pg, pi) {
        var c = canvas(A4.w * PXMM, A4.h * PXMM), x = ctx2d(c);
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.fillStyle = '#833f55'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; try { x.direction = 'rtl'; } catch (e) {}
        x.font = '800 ' + Math.round(8 * PXMM) + 'px Heebo, Arial, sans-serif';
        x.fillText('הסופגניות שלי לגזירה' + (pages.length > 1 ? ' (' + (pi + 1) + '/' + pages.length + ')' : ''), c.width / 2, 20 * PXMM);
        x.fillStyle = '#5b4a40'; x.font = '500 ' + Math.round(3.6 * PXMM) + 'px Heebo, Arial, sans-serif';
        x.fillText('מדפיסים על A4 בגודל אמיתי (100%), בלי "התאמה לדף". גוזרים לאורך הקו המקווקו.', c.width / 2, 27 * PXMM);
        /* סרגל בדיקה: 5 ס"מ בדיוק */
        var sx = 12 * PXMM, sy = (A4.h - 7) * PXMM, sl = 50 * PXMM;
        x.strokeStyle = '#5b4a40'; x.lineWidth = 0.35 * PXMM; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + sl, sy);
        for (var t = 0; t <= 5; t++) { x.moveTo(sx + t * 10 * PXMM, sy - (t % 5 ? 1.2 : 2) * PXMM); x.lineTo(sx + t * 10 * PXMM, sy); }
        x.stroke(); x.textAlign = 'left'; x.font = '500 ' + Math.round(3 * PXMM) + 'px Heebo, Arial, sans-serif';
        x.fillText('5 ס"מ (לבדיקת גודל ההדפסה)', sx + sl + 3 * PXMM, sy);
        pg.forEach(function (r) {
          var it = items[r.i], ox = r.x * PXMM, oy = r.y * PXMM;
          x.drawImage(it.img, ox + it.imgX * PXMM, oy + it.imgY * PXMM);
          x.save(); x.setLineDash([2.2 * PXMM, 1.6 * PXMM]); x.lineWidth = 0.35 * PXMM; x.strokeStyle = '#3d3330'; x.beginPath();
          it.poly.forEach(function (p, j) { var px = ox + p[0] * PXMM, py = oy + p[1] * PXMM; if (j) x.lineTo(px, py); else x.moveTo(px, py); });
          x.closePath(); x.stroke(); x.restore();
        });
        return c;
      });
    }).then(function (pages) { return pages; });
  };
  P.cutoutMeasure = function (donuts) { return this.cutoutItems(donuts); };

  /* ---------- קבצים ---------- */
  function toBlob(c, type, q) {
    return new Promise(function (res, rej) {
      if (c.toBlob) c.toBlob(function (b) { b ? res(b) : rej(new Error('toBlob')); }, type, q);
      else { try { var u = c.toDataURL(type, q), bin = atob(u.split(',')[1]), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); res(new Blob([a], { type: type })); } catch (e) { rej(e); } }
    });
  }
  /* PDF מינימלי מקומי: כל עמוד = תמונת JPEG אחת שממלאת עמוד בגודל מדויק (A4). כך הדפסה ב"גודל אמיתי" שומרת על קנה המידה. */
  function makePdf(pages) {
    var enc = new TextEncoder(), parts = [], offsets = [], len = 0, n = 2 + pages.length * 3;
    function add(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }
    function obj(i, body, stream) {
      offsets[i] = len; add(i + ' 0 obj\n' + body + '\n');
      if (stream) { add('stream\n'); add(stream); add('\nendstream\n'); }
      add('endobj\n');
    }
    add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    var kids = pages.map(function (p, i) { return (3 + i * 3) + ' 0 R'; }).join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + pages.length + ' >>');
    pages.forEach(function (p, i) {
      var po = 3 + i * 3, io = po + 1, co = po + 2, W = p.wPt.toFixed(2), H = p.hPt.toFixed(2);
      var content = enc.encode('q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q');
      obj(po, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + io + ' 0 R >> >> /Contents ' + co + ' 0 R >>');
      obj(io, '<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>', p.jpeg);
      obj(co, '<< /Length ' + content.length + ' >>', content);
    });
    var xref = len, s = 'xref\n0 ' + (n + 1) + '\n0000000000 65535 f \n';
    for (var i = 1; i <= n; i++) s += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    add(s + 'trailer\n<< /Size ' + (n + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }
  function pdfFromCanvases(list, wMm, hMm) {
    return Promise.all(list.map(function (c) { return toBlob(c, 'image/jpeg', 0.92).then(function (b) { return b.arrayBuffer(); }); })).then(function (bufs) {
      return makePdf(bufs.map(function (buf, i) { return { jpeg: new Uint8Array(buf), w: list[i].width, h: list[i].height, wPt: wMm / 25.4 * 72, hPt: hMm / 25.4 * 72 }; }));
    });
  }

  Renderer.LRU = LRU; Renderer.toBlob = toBlob; Renderer.makePdf = makePdf; Renderer.pdfFromCanvases = pdfFromCanvases;
  Renderer.DPI = DPI; Renderer.PXMM = PXMM; Renderer.trimAlpha = trimAlpha;
  window.BakeryRender = Renderer;
})();
