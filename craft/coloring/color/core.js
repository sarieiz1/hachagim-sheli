/* מנוע המילוי של פינת היצירה: מתרגם דף צביעה (שחור על לבן) למפת אזורים ומאפשר "דלי צבע" מדויק.
   קובץ טהור (בלי DOM) כדי שאפשר יהיה לבדוק אותו ב-Node: node tests/coloring.test.js */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ColoringCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LINE_LUM = 140;   // בהירות מתחת לערך הזה נחשבת קו
  var GAP_CLOSE = 1;    // כמה פעמים מעבים את הקו כדי לסגור פערים קטנים (1 סוגר פער של עד ~2 פיקסלים)

  /* בהירות לכל פיקסל מתוך RGBA */
  function luminance(rgba, n) {
    var lum = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) lum[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
    return lum;
  }

  /* עיבוד מקדים: ממפה כל פיקסל לאזור.
     1. קווים = פיקסלים כהים. 2. הקווים מעובים כדי לסגור פערים קטנים. 3. תיוג רכיבים קשירים (4 כיוונים) של מה שנשאר.
     4. פיקסלי הקו (כולל המעובים) נצבעים באזור הקרוב אליהם, כך שהצבע חודר מתחת לקו ואין "הילה" לבנה סביב קווי מתאר מרוככים. */
  function analyze(lum, w, h, opts) {
    opts = opts || {};
    var thr = opts.lineLum == null ? LINE_LUM : opts.lineLum;
    var gap = opts.gapClose == null ? GAP_CLOSE : opts.gapClose;
    var n = w * h, i, x, y;
    var blocked = new Uint8Array(n);
    for (i = 0; i < n; i++) blocked[i] = lum[i] < thr ? 1 : 0;
    for (var g = 0; g < gap; g++) {            // עיבוי 3×3 בשתי העברות (אופקית ואז אנכית)
      var tmp = new Uint8Array(n);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = y * w + x;
        tmp[i] = blocked[i] || (x > 0 && blocked[i - 1]) || (x < w - 1 && blocked[i + 1]) ? 1 : 0;
      }
      var out = new Uint8Array(n);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = y * w + x;
        out[i] = tmp[i] || (y > 0 && tmp[i - w]) || (y < h - 1 && tmp[i + w]) ? 1 : 0;
      }
      blocked = out;
    }

    var labels = new Int32Array(n);            // 0 = עדיין לא שויך
    var queue = new Int32Array(n);
    var count = 0;
    var area = [0], minX = [0], minY = [0], maxX = [0], maxY = [0];
    for (i = 0; i < n; i++) {
      if (blocked[i] || labels[i]) continue;
      count++;
      var head = 0, tail = 0, a = 0, bx0 = w, by0 = h, bx1 = 0, by1 = 0;
      labels[i] = count; queue[tail++] = i;
      while (head < tail) {
        var p = queue[head++]; a++;
        y = (p / w) | 0; x = p - y * w;
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
        if (x > 0 && !blocked[p - 1] && !labels[p - 1]) { labels[p - 1] = count; queue[tail++] = p - 1; }
        if (x < w - 1 && !blocked[p + 1] && !labels[p + 1]) { labels[p + 1] = count; queue[tail++] = p + 1; }
        if (y > 0 && !blocked[p - w] && !labels[p - w]) { labels[p - w] = count; queue[tail++] = p - w; }
        if (y < h - 1 && !blocked[p + w] && !labels[p + w]) { labels[p + w] = count; queue[tail++] = p + w; }
      }
      area.push(a); minX.push(bx0); minY.push(by0); maxX.push(bx1); maxY.push(by1);
    }

    /* הרחבת האזורים לתוך הקווים (BFS בכמה מקורות): כל פיקסל קו מקבל את האזור הקרוב אליו */
    var head2 = 0, tail2 = 0;
    for (i = 0; i < n; i++) if (labels[i]) queue[tail2++] = i;
    while (head2 < tail2) {
      var q = queue[head2++], L = labels[q];
      y = (q / w) | 0; x = q - y * w;
      var nb;
      if (x > 0 && !labels[nb = q - 1]) { labels[nb] = L; queue[tail2++] = nb; grow(L, x - 1, y); }
      if (x < w - 1 && !labels[nb = q + 1]) { labels[nb] = L; queue[tail2++] = nb; grow(L, x + 1, y); }
      if (y > 0 && !labels[nb = q - w]) { labels[nb] = L; queue[tail2++] = nb; grow(L, x, y - 1); }
      if (y < h - 1 && !labels[nb = q + w]) { labels[nb] = L; queue[tail2++] = nb; grow(L, x, y + 1); }
    }
    function grow(L, gx, gy) {
      if (gx < minX[L]) minX[L] = gx; if (gx > maxX[L]) maxX[L] = gx;
      if (gy < minY[L]) minY[L] = gy; if (gy > maxY[L]) maxY[L] = gy;
    }
    return { w: w, h: h, labels: labels, count: count, area: area, minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  /* איזה אזור נמצא בנקודה? מחזיר 0 אם אין (דף ריק לגמרי) */
  function regionAt(map, x, y) {
    x = Math.max(0, Math.min(map.w - 1, Math.round(x)));
    y = Math.max(0, Math.min(map.h - 1, Math.round(y)));
    return map.labels[y * map.w + x];
  }

  /* מלבן התוחם של אזור: {x,y,w,h} */
  function bounds(map, L) {
    return { x: map.minX[L], y: map.minY[L], w: map.maxX[L] - map.minX[L] + 1, h: map.maxY[L] - map.minY[L] + 1 };
  }

  /* צובע את האזור L בצבע (r,g,b,a) בתוך מערך RGBA של המלבן התוחם (data = ImageData.data של bounds(map,L)).
     מחזיר true אם משהו השתנה. */
  function fillRegion(map, L, data, r, g, b, a) {
    var bb = bounds(map, L), changed = false, w = map.w, labels = map.labels;
    for (var y = 0; y < bb.h; y++) {
      var row = (bb.y + y) * w + bb.x, o = y * bb.w * 4;
      for (var x = 0; x < bb.w; x++, o += 4) {
        if (labels[row + x] !== L) continue;
        if (data[o] !== r || data[o + 1] !== g || data[o + 2] !== b || data[o + 3] !== a) {
          data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a; changed = true;
        }
      }
    }
    return changed;
  }

  /* שכבת הקווים: שחור עם שקיפות לפי כהות הפיקסל המקורי (רכים ונקיים, בלי לבן רועש).
     מחזיר Uint8ClampedArray של RGBA. */
  function lineArt(lum, n) {
    var out = new Uint8ClampedArray(n * 4);
    for (var i = 0, j = 0; i < n; i++, j += 4) {
      var v = lum[i], al = v >= 235 ? 0 : v <= 50 ? 255 : Math.round((235 - v) * 255 / 185);
      out[j + 3] = al;                 // RGB נשאר 0 = שחור
    }
    return out;
  }

  /* ----- התאמת תצוגה: זום ו"התאם למסך" ----- */
  function fitScale(vw, vh, iw, ih, pad) {
    pad = pad || 0;
    return Math.max(0.01, Math.min((vw - 2 * pad) / iw, (vh - 2 * pad) / ih));
  }
  /* מגביל את ההזזה כך שהציור לא "בורח" מהמסך: כשהוא קטן מהמסך הוא ממורכז, וכשהוא גדול אי אפשר לחשוף שוליים ריקים */
  function clampPan(t, vw, vh, iw, ih, margin) {
    margin = margin == null ? 0 : margin;
    var sw = iw * t.s, sh = ih * t.s;
    var tx = sw + 2 * margin <= vw ? (vw - sw) / 2 : Math.min(margin, Math.max(vw - sw - margin, t.tx));
    var ty = sh + 2 * margin <= vh ? (vh - sh) / 2 : Math.min(margin, Math.max(vh - sh - margin, t.ty));
    return { s: t.s, tx: tx, ty: ty };
  }
  /* זום סביב נקודה במסך (cx,cy) כך שהנקודה שמתחת לאצבע נשארת במקומה */
  function zoomAt(t, newS, cx, cy) {
    var k = newS / t.s;
    return { s: newS, tx: cx - (cx - t.tx) * k, ty: cy - (cy - t.ty) * k };
  }
  /* מסך -> פיקסל בציור */
  function toImage(t, px, py) { return { x: (px - t.tx) / t.s, y: (py - t.ty) / t.s }; }

  /* צבע #rrggbb -> [r,g,b] */
  function parseHex(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    var v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  return { analyze: analyze, regionAt: regionAt, bounds: bounds, fillRegion: fillRegion, lineArt: lineArt, luminance: luminance,
    fitScale: fitScale, clampPan: clampPan, zoomAt: zoomAt, toImage: toImage, parseHex: parseHex, LINE_LUM: LINE_LUM, GAP_CLOSE: GAP_CLOSE };
});
