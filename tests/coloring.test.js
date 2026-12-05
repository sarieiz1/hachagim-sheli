/* בדיקות למנוע הצביעה (ללא דפדפן): node tests/coloring.test.js */
const C = require('../craft/coloring/color/core.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// תמונה סינתטית: לבן עם קווים שחורים. rect(x0,y0,x1,y1) מצייר מסגרת בעובי t
function img(w, h) { const l = new Uint8Array(w * h).fill(255); return { w, h, l }; }
function px(im, x, y, v) { if (x >= 0 && y >= 0 && x < im.w && y < im.h) im.l[y * im.w + x] = v; }
function frame(im, x0, y0, x1, y1, t, gapAt) { // gapAt: {side:'top', from, to} - פער בצלע העליונה
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const edge = x < x0 + t || x > x1 - t || y < y0 + t || y > y1 - t; if (!edge) continue;
    if (gapAt && y < y0 + t && x >= gapAt.from && x <= gapAt.to) continue;
    px(im, x, y, 0);
  }
}
const run = (im, o) => C.analyze(im.l, im.w, im.h, o);

// 1. מסגרת סגורה: חוץ ופנים הם שני אזורים שונים
let a = img(60, 60); frame(a, 10, 10, 49, 49, 3);
let m = run(a);
const outside = C.regionAt(m, 2, 2), inside = C.regionAt(m, 30, 30);
ok(m.count === 2 && outside !== inside, 'closed frame: two regions (inside / outside)');
ok(C.regionAt(m, 11, 30) === inside || C.regionAt(m, 11, 30) === outside, 'tapping on the line resolves to a neighbouring region');
ok(m.labels.every(v => v > 0), 'every pixel (lines included) belongs to a region (colour goes under the line)');

// 2. מילוי: הצבע לא יוצא מהמסגרת, וחודר מתחת לקו
let data = new Uint8ClampedArray(m.w * m.h * 4); // שכבת צבע על כל התמונה (רק נבדוק את האזור הפנימי)
const bb = C.bounds(m, inside); const sub = new Uint8ClampedArray(bb.w * bb.h * 4);
ok(C.fillRegion(m, inside, sub, 255, 0, 0, 255) === true, 'fillRegion reports a change');
let painted = 0; for (let i = 3; i < sub.length; i += 4) if (sub[i] === 255) painted++;
ok(painted === m.area[inside] || painted >= m.area[inside], 'fill paints the whole region (area ' + painted + ')');
ok(bb.x >= 10 && bb.y >= 10 && bb.x + bb.w <= 50 && bb.y + bb.h <= 50, 'inside fill stays within the frame bounds ' + JSON.stringify(bb));
ok(C.fillRegion(m, inside, sub, 255, 0, 0, 255) === false, 'filling again with the same colour changes nothing (no history spam)');
ok(C.fillRegion(m, inside, sub, 0, 0, 255, 255) === true, 'filling with another colour replaces the old colour');

// 3. פער קטן (2px) נסגר ולכן אין זליגה; פער גדול (12px) כן מחבר
let g2 = img(60, 60); frame(g2, 10, 10, 49, 49, 3, { from: 28, to: 29 });
ok(run(g2).count === 2 && C.regionAt(run(g2), 30, 30) !== C.regionAt(run(g2), 2, 2), '2px gap in the outline does not leak');
let g12 = img(60, 60); frame(g12, 10, 10, 49, 49, 3, { from: 24, to: 35 });
let mg = run(g12); ok(C.regionAt(mg, 30, 30) === C.regionAt(mg, 2, 2), '12px gap leaks (expected: only tiny gaps are closed)');
ok(run(g2, { gapClose: 0 }).count === 1, 'without gap closing the 2px gap would leak (sanity check for the option)');

// 4. קווי מתאר מרוככים: פיקסלים אפורים (אנטי-אליאס) לא מפרידים ולא מייצרים אזורים מזויפים
let aa = img(40, 40); frame(aa, 5, 5, 34, 34, 2);
for (let i = 0; i < aa.l.length; i++) if (aa.l[i] === 255 && Math.random() < 0.02) aa.l[i] = 200;
ok(run(aa).count === 2, 'light-grey noise is not mistaken for lines');

// 5. שכבת הקווים: שחור, שקיפות לפי כהות
const la = C.lineArt(Uint8Array.from([0, 100, 200, 255]), 4);
ok(la[3] === 255 && la[7] > 100 && la[7] < 255 && la[11] > 0 && la[11] < la[7] && la[15] === 0, 'lineArt alpha follows darkness (black lines, white = transparent)');
ok(la[0] === 0 && la[1] === 0 && la[2] === 0, 'lineArt colour is pure black');

// 6. זום / גרירה / מיפוי נקודות
const vw = 400, vh = 600, iw = 1000, ih = 1400;
const fs = C.fitScale(vw, vh, iw, ih, 8); ok(Math.abs(fs - Math.min(384 / 1000, 584 / 1400)) < 1e-9, 'fitScale fits the whole drawing inside the viewport');
let t = C.clampPan({ s: fs, tx: 0, ty: 0 }, vw, vh, iw, ih, 8);
ok(Math.abs(t.tx - (vw - iw * fs) / 2) < 1e-9 && t.ty > 0, 'drawing smaller than viewport is centred');
let z = C.zoomAt(t, fs * 5, 200, 300); const before = C.toImage(t, 200, 300), after = C.toImage(z, 200, 300);
ok(Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9, 'zoom keeps the point under the finger fixed');
let zc = C.clampPan(z, vw, vh, iw, ih, 8);
ok(zc.tx <= 8 && zc.tx + iw * zc.s >= vw - 8 && zc.ty <= 8 && zc.ty + ih * zc.s >= vh - 8, 'zoomed drawing never exposes empty edges');
const far = C.clampPan({ s: fs * 5, tx: 5000, ty: -99999 }, vw, vh, iw, ih, 8);
ok(far.tx === 8 && far.ty === vh - ih * fs * 5 - 8, 'pan is clamped to the drawing edges');
const p = C.toImage({ s: 2, tx: 30, ty: 40 }, 130, 240); ok(p.x === 50 && p.y === 100, 'screen -> image coordinates are exact after zoom+pan');

// 7. צבעים
ok(JSON.stringify(C.parseHex('#ff8000')) === '[255,128,0]' && C.parseHex('zz') === null, 'parseHex');

// 8. ביצועים על גודל אמיתי (דף 1055×1491 עם רשת קווים)
const W = 1055, H = 1491, big = img(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x % 40 < 4 || y % 40 < 4) big.l[y * W + x] = 0;
const t0 = Date.now(); const bm = run(big); const ms = Date.now() - t0;
ok(bm.count === Math.ceil(W / 40) * Math.ceil(H / 40) - 0 || bm.count > 800, `real-size grid: ${bm.count} regions`);
ok(ms < 3000, `analysis of ${W}×${H} took ${ms}ms`);

console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
