/* בדיקות לוגיקה למשחק "מעצבים סופגניות" (craft/bakery/game/core.js). Node בלבד, בלי דפדפן:
   node tests/bakery-game.test.js */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const C = require('../craft/bakery/game/core.js');
const GAME = path.join(__dirname, '..', 'assets', 'bakery', 'game');
const manifest = JSON.parse(fs.readFileSync(path.join(GAME, 'art', 'assets.json'), 'utf8'));
const serving = JSON.parse(fs.readFileSync(path.join(GAME, 'serving', 'serving.json'), 'utf8')).serving;
const layout = JSON.parse(fs.readFileSync(path.join(GAME, 'print', 'bakery-personal-print-layout.json'), 'utf8'));
const cat = C.buildCatalog(manifest);

let n = 0, failed = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { failed++; console.log('✗ ' + name + '\n   ' + (e && e.stack || e)); } }

test('קטלוג: 4 צורות, 29 ציפויים, 48 קישוטים, 8 צבעי בצק, 7 קטגוריות', () => {
  assert.deepStrictEqual(cat.shapes, ['round', 'heart', 'mini', 'ring']);
  assert.strictEqual(Object.values(manifest.coatings).reduce((a, l) => a + l.length, 0), 29);
  assert.strictEqual(manifest.decorations.length, 48);
  assert.strictEqual(cat.dough.length, 8);
  assert.strictEqual(cat.dough[0].id, 'classic'); assert.strictEqual(cat.dough[0].color, null);
  assert.deepStrictEqual(cat.categories.map(c => c.id), ['fruit', 'sweets', 'chocolate_cookies', 'nuts', 'sprinkles', 'creams', 'drizzles']);
  manifest.decorations.forEach(d => assert.ok(cat.categories.some(c => c.id === d.category), d.id));
});

test('קובצי הנכסים קיימים (PNG מקור + WebP לטעינה + מסכות + תמונות בורר)', () => {
  const need = [];
  Object.values(manifest.bases).forEach(b => need.push(b.file));
  Object.values(manifest.coatings).forEach(l => l.forEach(c => need.push(c.file)));
  manifest.decorations.forEach(d => need.push(d.file));
  need.forEach(f => {
    assert.ok(fs.existsSync(path.join(GAME, 'art', f)), f);
    assert.ok(fs.existsSync(path.join(GAME, 'art', f.replace(/\.png$/, '.webp'))), f + ' webp');
  });
  manifest.coatings.ring.forEach(c => assert.ok(fs.existsSync(path.join(GAME, 'art', 'masks', 'ring-' + c.id + '.png')), 'mask ' + c.id));
  cat.shapes.forEach(s => { assert.ok(fs.existsSync(path.join(GAME, 'art', 'thumbs', 'base-' + s + '.webp'))); manifest.coatings[s].forEach(c => assert.ok(fs.existsSync(path.join(GAME, 'art', 'thumbs', s + '-' + c.id + '.webp')))); });
  ['tray', 'stand', 'box'].forEach(k => { assert.ok(fs.existsSync(path.join(GAME, 'serving', serving[k].file.replace('.png', '.webp')))); });
  assert.ok(fs.existsSync(path.join(GAME, 'serving', 'box-front.webp')));
});

test('סופגנייה חדשה: בצק קלאסי, בלי ציפוי, בלי קישוטים, סכמה תקינה', () => {
  const d = C.newDonut(cat);
  assert.strictEqual(d.v, 1); assert.strictEqual(d.shape, 'round');
  assert.deepStrictEqual(d.dough, { id: 'classic', color: null });
  assert.strictEqual(d.coating.mode, 'none'); assert.deepStrictEqual(d.decorations, []);
  assert.deepStrictEqual(C.validateDonut(cat, d), []);
});

test('צבע בצק וציפוי: מזהים קבועים, צבע אישי, ציפוי מקורי כשקיים וצביעה כשלא', () => {
  const e = new C.Editor(cat, C.newDonut(cat));
  e.run('setDough', 'blue'); assert.deepStrictEqual(e.state.dough, { id: 'blue', color: '#98cbdc' });
  e.run('setDough', 'custom', '#123ABC'); assert.deepStrictEqual(e.state.dough, { id: 'custom', color: '#123abc' });
  assert.strictEqual(e.run('setDough', 'custom', 'red').changed, false);
  e.run('setCoatingPlain', 'chocolate');
  assert.deepStrictEqual(C.resolveCoating(cat, 'round', e.state.coating), { kind: 'asset', assetId: 'chocolate' });
  e.run('setCoatingPlain', 'purple');
  assert.deepStrictEqual(C.resolveCoating(cat, 'round', e.state.coating), { kind: 'asset', assetId: 'purple' });
  assert.strictEqual(C.resolveCoating(cat, 'heart', e.state.coating).kind, 'recolor');       // אין סגול ללב → צביעה
  e.run('setCoatingPlain', 'white');
  assert.deepStrictEqual(C.resolveCoating(cat, 'ring', e.state.coating), { kind: 'recolor', assetId: 'vanilla', color: '#f5f2ef' });
  e.run('setCoatingPlain', 'blue');
  assert.deepStrictEqual(C.resolveCoating(cat, 'mini', e.state.coating), { kind: 'recolor', assetId: 'strawberry', color: '#69bddc' });
  e.run('setCoatingPlain', 'custom', '#86401F');                                              // צבע אישי זהה לגוון מוכן: נצבע (לא מוחלף בנכס)
  assert.strictEqual(C.resolveCoating(cat, 'round', e.state.coating).kind, 'recolor');
  e.run('setCoatingNone'); assert.strictEqual(C.resolveCoating(cat, 'round', e.state.coating).kind, 'none');
  e.run('setCoatingPlain', null); assert.strictEqual(e.state.coating.color, '#86401f', 'חלק = הגוון האחרון');
  assert.strictEqual(e.run('setCoatingSpecial', 'nope').changed, false);
  e.run('setCoatingSpecial', 'vanilla_drizzle'); assert.deepStrictEqual(C.resolveCoating(cat, 'round', e.state.coating), { kind: 'asset', assetId: 'vanilla_drizzle' });
});

test('בחירת צבע לא מוחקת קישוטים', () => {
  const e = new C.Editor(cat, C.newDonut(cat));
  e.run('addDecoration', 'strawberry', null, C.rng(1)); e.run('addDecoration', 'cherries', null, C.rng(2));
  e.run('setDough', 'pink'); e.run('setCoatingPlain', 'red'); e.run('setCoatingSpecial', 'pink_pearls'); e.run('setCoatingNone');
  assert.strictEqual(e.state.decorations.length, 2);
});

test('שינוי צורה: שומר בצק וציפוי חלק, מתאים מיקומים, ציפוי מיוחד חסר → חלק בגוון דומה + הודעה', () => {
  const e = new C.Editor(cat, C.newDonut(cat));
  e.run('setDough', 'chocolate'); e.run('setCoatingPlain', 'pistachio');
  e.run('addDecoration', 'strawberry', { x: 0.5, y: 0.39 });
  e.run('addDecoration', 'candy_blue', { x: 0.3, y: 0.4 });
  let r = e.run('setShape', 'mini');
  assert.ok(r.changed); assert.strictEqual(r.notice, null);
  assert.strictEqual(e.state.dough.id, 'chocolate'); assert.strictEqual(e.state.coating.id, 'pistachio');
  assert.strictEqual(e.state.decorations.length, 2, 'אין מחיקה סמויה');
  e.state.decorations.forEach(d => assert.ok(C.inTop('mini', d.x, d.y, -30), 'בתוך המשטח של מיני ' + JSON.stringify(d)));
  assert.ok(e.state.decorations[0].scale < 1, 'מיני: קישוטים קטנים יותר');
  e.run('setShape', 'round'); e.run('setCoatingSpecial', 'vanilla_pistachios');
  r = e.run('setShape', 'heart');
  assert.strictEqual(r.notice, 'special-fallback');
  assert.deepStrictEqual([e.state.coating.mode, e.state.coating.id], ['plain', 'vanilla']);
  e.run('setCoatingSpecial', 'chocolate_sprinkles'); r = e.run('setShape', 'ring');
  assert.strictEqual(r.notice, null, 'קיים גם בדונאטס'); assert.strictEqual(e.state.coating.assetId, 'chocolate_sprinkles');
  r = e.run('setShape', 'mini'); assert.strictEqual(e.state.coating.id, 'chocolate');
  assert.strictEqual(e.run('setShape', 'mini').changed, false);
});

test('דונאטס: קישוט שממופה לחור נדחף החוצה', () => {
  const p = C.mapPoint('round', 'ring', 0.5, 0.42);
  assert.ok(!C.inHole('ring', p.x, p.y, 0), JSON.stringify(p));
});

test('הוספת קישוט: מיקום הגיוני על המשטח, לא בחור, ריבוי אותו רכיב', () => {
  ['round', 'heart', 'mini', 'ring'].forEach(shape => {
    const e = new C.Editor(cat, C.newDonut(cat, { shape }));
    const rnd = C.rng(7);
    for (let i = 0; i < 8; i++) e.run('addDecoration', 'candy_pink', null, rnd);
    assert.strictEqual(e.state.decorations.length, 8);
    e.state.decorations.forEach(d => { assert.ok(C.inTop(shape, d.x, d.y, -2), shape + ' ' + d.x + ',' + d.y); assert.ok(!C.inHole(shape, d.x, d.y, 0), 'hole'); });
    const ids = new Set(e.state.decorations.map(d => d.id)); assert.strictEqual(ids.size, 8);
  });
  const e = new C.Editor(cat, C.newDonut(cat));
  e.run('addDecoration', 'cream_vanilla'); const d = e.state.decorations[0];
  assert.ok(Math.abs(d.x - 0.5) < 0.01, 'קצפת במרכז'); assert.strictEqual(d.rotation, 0);
  assert.strictEqual(e.run('addDecoration', 'nothing').changed, false);
});

test('הזזה, סיבוב, גודל, צבע, הבאה לחזית, שכפול ומחיקה', () => {
  const e = new C.Editor(cat, C.newDonut(cat));
  const a = e.run('addDecoration', 'star_blue', { x: 0.4, y: 0.4 }).id, b = e.run('addDecoration', 'cookie', { x: 0.6, y: 0.4 }).id;
  e.run('moveDecoration', a, 0.45, 0.35); assert.deepStrictEqual([e.state.decorations[0].x, e.state.decorations[0].y], [0.45, 0.35]);
  e.run('moveDecoration', a, 5, -5); assert.deepStrictEqual([e.state.decorations[0].x, e.state.decorations[0].y], [1.1, -0.1], 'הגבלה סבירה');
  e.run('transformDecoration', a, { rotate: 200 }); assert.strictEqual(e.state.decorations[0].rotation, -160);
  e.run('transformDecoration', a, { scaleBy: 100 }); assert.strictEqual(e.state.decorations[0].scale, 2.6);
  e.run('transformDecoration', a, { scale: 0.01 }); assert.strictEqual(e.state.decorations[0].scale, 0.3);
  assert.ok(e.run('setDecorationColor', a, '#ff0000').changed);
  assert.strictEqual(e.run('setDecorationColor', b, '#ff0000').changed, false, 'עוגייה לא נצבעת');
  e.run('bringToFront', a); assert.strictEqual(e.state.decorations[1].id, a);
  const c = e.run('duplicateDecoration', a).id; assert.strictEqual(e.state.decorations.length, 3);
  assert.strictEqual(e.state.decorations[2].assetId, 'star_blue'); assert.notStrictEqual(c, a);
  e.run('removeDecoration', a); assert.strictEqual(e.state.decorations.length, 2);
  assert.strictEqual(e.run('removeDecoration', 'nope').changed, false);
});

test('ביטול/שחזור: כל פעולה צעד אחד, גרירה שלמה = צעד אחד, היסטוריה מוגבלת', () => {
  const e = new C.Editor(cat, C.newDonut(cat), { limit: 5 });
  e.run('setShape', 'heart'); e.run('setDough', 'pink'); const id = e.run('addDecoration', 'cherries', { x: 0.5, y: 0.4 }).id;
  e.begin(); for (let i = 1; i <= 20; i++) e.preview('moveDecoration', id, 0.5 + i / 100, 0.4); assert.ok(e.end());
  assert.strictEqual(e.state.decorations[0].x, 0.7);
  e.undo(); assert.strictEqual(e.state.decorations[0].x, 0.5, 'גרירה בוטלה בצעד אחד');
  e.undo(); assert.strictEqual(e.state.decorations.length, 0);
  e.undo(); assert.strictEqual(e.state.dough.id, 'classic');
  e.redo(); e.redo(); assert.strictEqual(e.state.decorations.length, 1);
  e.begin(); assert.strictEqual(e.end(), false, 'גרירה בלי שינוי לא נרשמת');
  for (let i = 0; i < 10; i++) e.run('setDough', i % 2 ? 'blue' : 'pink');
  let k = 0; while (e.undo()) k++; assert.strictEqual(k, 5, 'מגבלת היסטוריה');
  const e2 = new C.Editor(cat, C.newDonut(cat));
  e2.run('setDough', 'blue'); e2.undo(); e2.run('setDough', 'pink'); assert.strictEqual(e2.canRedo(), false, 'פעולה חדשה מנקה שחזור');
  e2.begin(); e2.preview('setDough', 'custom', '#111111'); e2.cancel(); assert.strictEqual(e2.state.dough.id, 'pink');
});

test('פיזור: ישויות נפרדות, על המשטח בלבד, לא בחור, מרווח מינימלי, צעד אחד', () => {
  const pool = manifest.decorations.filter(d => /^sprinkle_/.test(d.id)).map(d => d.id);
  ['round', 'ring', 'mini', 'heart'].forEach(shape => {
    const e = new C.Editor(cat, C.newDonut(cat, { shape }));
    const r = e.run('scatter', pool, 14, C.rng(42));
    assert.ok(r.changed); assert.ok(e.state.decorations.length >= 10, shape + ': ' + e.state.decorations.length);
    e.state.decorations.forEach(d => {
      assert.ok(pool.includes(d.assetId)); assert.ok(!C.inHole(shape, d.x, d.y, 10), 'not in hole'); assert.ok(C.inTop(shape, d.x, d.y, 0), shape + ' top');
    });
    assert.strictEqual(new Set(e.state.decorations.map(d => d.id)).size, e.state.decorations.length);
    e.undo(); assert.strictEqual(e.state.decorations.length, 0, 'פיזור = צעד אחד');
  });
  const e = new C.Editor(cat, C.newDonut(cat, { shape: 'mini' }));
  let total = 0; for (let i = 0; i < 12; i++) { e.run('scatter', pool, 14, C.rng(i + 1)); total = e.state.decorations.length; }
  assert.ok(total < 60, 'כשאין מקום פנוי מפסיקים להוסיף (מיני): ' + total);
  const big = new C.Editor(cat, C.newDonut(cat));
  for (let i = 0; i < 200; i++) big.run('addDecoration', 'candy_blue', { x: 0.5, y: 0.4 });
  assert.strictEqual(big.state.decorations.length, C.MAX_DECOS, 'תקרת קישוטים');
});

test('summarize: תיאור יציב להרחבה עתידית (הזמנות) – ספירת קישוטים לפי רכיב וקטגוריה', () => {
  const e = new C.Editor(cat, C.newDonut(cat, { shape: 'ring' }));
  e.run('setCoatingSpecial', 'vanilla_candies'); e.run('addDecoration', 'strawberry'); e.run('addDecoration', 'strawberry'); e.run('addDecoration', 'pistachio');
  const s = C.summarize(cat, e.state);
  assert.deepStrictEqual(s, { shape: 'ring', dough: 'classic', coating: 'special:vanilla_candies', decorations: 3, byAsset: { strawberry: 2, pistachio: 1 }, byCategory: { fruit: 2, nuts: 1 } });
  const round = JSON.parse(JSON.stringify(e.state)); assert.deepStrictEqual(C.validateDonut(cat, round), [], 'סריאליזציה JSON הלוך-חזור');
  round.decorations[0].assetId = 'x'; assert.ok(C.validateDonut(cat, round).length);
});

test('מגש: עד 6, עריכה/החלפה, שכפול, הסרה והחזרה, סדר, כלי הגשה', () => {
  const t = C.newTray(), d = C.newDonut(cat);
  for (let i = 0; i < 6; i++) assert.ok(C.tray.add(t, d).ok);
  assert.deepStrictEqual(C.tray.add(t, d), { ok: false, reason: 'full' });
  assert.strictEqual(new Set(t.items.map(x => x.id)).size, 6, 'כל פריט עצמאי');
  assert.strictEqual(C.tray.duplicate(t, t.items[0].id).ok, false);
  const id2 = t.items[1].id, red = Object.assign(C.clone(d), { dough: { id: 'red_velvet', color: '#b84b50' } });
  C.tray.replace(t, id2, red); assert.strictEqual(t.items[1].dough.id, 'red_velvet'); assert.strictEqual(t.items[1].id, id2);
  const rm = C.tray.remove(t, id2); assert.ok(rm.ok); assert.strictEqual(t.items.length, 5);
  C.tray.insert(t, rm.item, rm.index); assert.strictEqual(t.items[1].id, id2, 'ביטול הסרה מחזיר למקום');
  C.tray.move(t, id2, -1); assert.strictEqual(t.items[0].id, id2);
  assert.strictEqual(C.tray.move(t, id2, -1).ok, false);
  C.tray.remove(t, t.items[5].id); assert.ok(C.tray.duplicate(t, id2).ok); assert.strictEqual(t.items[1].dough.id, 'red_velvet');
  assert.ok(C.tray.setServing(t, 'box', serving).ok); assert.strictEqual(C.tray.setServing(t, 'plate', serving).ok, false);
  t.items[0].dough.color = '#000000'; assert.strictEqual(t.items[1].dough.color, '#b84b50', 'עותקים ולא הפניות');
});

test('פריסת כלי ההגשה: 1–6 בכל כלי, בתוך התמונה, מיני קטנה יותר, הקטנה כשקישוט גבוה', () => {
  ['tray', 'stand', 'box'].forEach(k => {
    const s = serving[k], W = s.size[0], H = s.size[1];
    for (let nItems = 1; nItems <= 6; nItems++) {
      const slots = C.slotsFor(s, nItems); assert.strictEqual(slots.length, nItems, k + nItems);
      slots.forEach(sl => {
        const d = C.newDonut(cat), p = C.slotPlacement(cat, d, sl, W, H, null), b = C.doughBounds(cat, 'round');
        const x0 = p.dx + b.x0 * p.scale, x1 = p.dx + b.x1 * p.scale, y1 = p.dy + b.y1 * p.scale;
        assert.ok(x0 > -1 && x1 < W + 1, k + ' רוחב בתוך הכלי'); assert.ok(Math.abs(y1 - sl.y * H) < 1e-6, 'תחתית הבצק בעוגן');
        assert.ok(Math.abs((x0 + x1) / 2 - sl.x * W) < 1e-6, 'מרכז בעוגן');
      });
      const order = C.drawOrder(slots); for (let i = 1; i < order.length; i++) assert.ok(order[i].y >= order[i - 1].y, 'מאחור לפנים');
    }
  });
  const sl = C.slotsFor(serving.tray, 1)[0], round = C.newDonut(cat), mini = C.newDonut(cat, { shape: 'mini' });
  const pr = C.slotPlacement(cat, round, sl, 1167, 637, null), pm = C.slotPlacement(cat, mini, sl, 1167, 637, null);
  assert.strictEqual(pr.scale, pm.scale, 'אותו קנה מידה → מיני קטנה באופן טבעי');
  const tall = { x0: 44, y0: -120, x1: 556, y1: 550 };
  assert.ok(C.slotPlacement(cat, round, sl, 1167, 637, tall).scale < pr.scale, 'קישוט גבוה → הקטנה');
  assert.ok(C.slotPlacement(cat, round, sl, 1167, 637, tall).scale >= pr.scale / 1.34, 'הקטנה מוגבלת');
});

test('כותרת התוצר: ריק/רווחים → ברירת מחדל, שם עברי, ניקוי תווים, קיצור, הקטנת גופן', () => {
  assert.strictEqual(C.titleFor(layout, ''), 'הסופגניות שלי');
  assert.strictEqual(C.titleFor(layout, '   '), 'הסופגניות שלי');
  assert.strictEqual(C.titleFor(layout, 'נועה'), 'הסופגניות של נועה');
  assert.strictEqual(C.titleFor(layout, '  נועה   ושירה '), 'הסופגניות של נועה ושירה');
  assert.strictEqual(C.cleanName('<b>דני</b>'), 'bדני/b');
  assert.strictEqual(C.cleanName('א'.repeat(60)).length, 24);
  const measure = (t, s) => t.length * s * 0.55;
  const long = C.titleFor(layout, 'אלכסנדרה-מרגריטה בת שבע');
  const size = C.fitFont(measure, long, 1148, layout.title.fontSize, layout.title.minFontSize);
  assert.ok(size < layout.title.fontSize && size >= layout.title.minFontSize);
  assert.strictEqual(C.fitFont(measure, 'הסופגניות שלי', 1148, 106, 58), 106);
});

test('קנה מידה פיזי לגזירה: רוחב הבצק כמו בדפי ההדפסה (עגולה 53, לב 46, דונאטס 53, מיני 31 מ"מ)', () => {
  const want = { round: 53, heart: 46, ring: 53, mini: 31 };
  Object.keys(want).forEach(s => {
    const mm = C.doughBounds(cat, s).w * C.mmPerUnit(cat, s);
    assert.ok(Math.abs(mm - want[s]) < 0.6, s + ' ' + mm.toFixed(2));
  });
});

test('פריסת דפי גזירה: בתוך השוליים, בלי חפיפות, מעבר לדף נוסף כשאין מקום', () => {
  const items = []; for (let i = 0; i < 14; i++) items.push({ w: 60 + (i % 3) * 5, h: 58 + (i % 2) * 20 });
  const pages = C.packPages(items, { w: 210, h: 297, margin: 12, top: 34, gap: 4 });
  assert.ok(pages.length >= 2, 'כמה דפים');
  assert.strictEqual(pages.reduce((a, p) => a + p.length, 0), 14);
  pages.forEach(p => {
    p.forEach(r => { assert.ok(r.x >= 11.99 && r.x + r.w <= 198.01 && r.y >= 34 && r.y + r.h <= 285.01, JSON.stringify(r)); });
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const a = p[i], b = p[j], sep = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y; assert.ok(sep, 'חפיפה');
    }
  });
  assert.throws(() => C.packPages([{ w: 300, h: 10 }]), /גדול/);
});

test('צביעה: שומרת alpha ומרקם, צבע מקור לא משתנה בלי צבע, עוגן בהירות, מסכה', () => {
  const px = new Uint8ClampedArray([200, 150, 100, 255, 60, 40, 20, 128, 250, 240, 230, 0, 120, 90, 60, 255]);
  const anchor = C.lumaAnchor(px); assert.ok(anchor > 40 && anchor < 230);
  const out = C.recolorPixels(px.slice(), '#69bddc', anchor);
  assert.deepStrictEqual([out[3], out[7], out[11], out[15]], [255, 128, 0, 255], 'alpha נשמר');
  assert.deepStrictEqual([out[8], out[9], out[10]], [250, 240, 230], 'פיקסל שקוף לא נוגעים');
  const L = i => C.luma(out[i], out[i + 1], out[i + 2]);
  assert.ok(L(0) > L(12) && L(12) > L(4), 'סדר הבהירות (צללים/היילייטים) נשמר');
  assert.ok(out[2] > out[0], 'הגוון כחול');
  const same = C.recolorPixels(px.slice(), null, anchor); assert.deepStrictEqual(Array.from(same), Array.from(px));
  const lut = C.makeMapper([245, 242, 239], 150); assert.ok(lut[50 * 3] > lut[50 * 3 + 2], 'צל של לבן חמים ולא אפור-כחלחל');
  const mask = new Uint8Array([255, 0, 0, 0]);
  const m = C.recolorPixels(px.slice(), '#ff0000', anchor, mask, '#0000ff', anchor);
  assert.ok(m[2] > m[0], 'אזור המסכה בצבע הבצק'); assert.ok(m[12] > m[14], 'מחוץ למסכה בצבע הציפוי');
  const m2 = C.recolorPixels(px.slice(), '#ff0000', anchor, mask, null);
  assert.deepStrictEqual([m2[0], m2[1], m2[2]], [200, 150, 100], 'בצק קלאסי: פס הבצק נשאר מקורי');
});

test('כלי הגשה: הרמה לפי הסתרה – רק כשהתחתית נשארת מוסתרת (בלי ריחוף), והיחס בין הסוגים נשמר', () => {
  /* סופגנייה קדמית שרובה מאחורי הדופן מורמת, ותחתיתה עדיין מתחת לראש הדופן */
  const wall = x => 100;
  const front = { x0: 0, x1: 100, top: 60, bottom: 160, slotY: 0.8 };
  let L = C.occlusionLift([front], wall);
  assert.ok(L[0] > 0, 'מורמת'); assert.ok(front.bottom - L[0] > 100, 'התחתית עדיין מוסתרת');
  assert.ok((front.bottom - L[0] - 100) / (front.bottom - front.top) <= 0.2501, 'לכל היותר רבע מוסתר');
  /* סופגנייה שתחתיתה מעל הדופן (על הרצפה) לא זזה */
  assert.deepStrictEqual(C.occlusionLift([{ x0: 0, x1: 100, top: 0, bottom: 90, slotY: 0.8 }], wall), [0]);
  /* מיני בשורה האחורית מאחורי סופגנייה גדולה: מורמת עד חצי גלוי, והתחתית נשארת מאחורי הגדולה */
  const big = { x0: 0, x1: 120, top: 40, bottom: 160, slotY: 0.8 }, mini = { x0: 20, x1: 80, top: 60, bottom: 100, slotY: 0.5 };
  L = C.occlusionLift([mini, big], null);
  const oTop = big.top + 0.15 * (big.bottom - big.top);
  assert.ok(L[0] > 0 && L[1] === 0);
  assert.ok(mini.bottom - L[0] > oTop, 'תחתית המיני עדיין מוסתרת');
  /* בלי חפיפה אופקית – אין הרמה */
  assert.deepStrictEqual(C.occlusionLift([{ x0: 300, x1: 360, top: 60, bottom: 100, slotY: 0.5 }, big], null), [0, 0]);
  /* הרמה מוגבלת */
  L = C.occlusionLift([{ x0: 0, x1: 100, top: 300, bottom: 400, slotY: 0.9 }], x => 0);
  assert.ok(L[0] <= 60.0001);
  /* הקטנת קישוט גבוה מתונה: היחס מיני/גדולה נשאר קרוב ל-31/53 */
  const cat = C.buildCatalog(manifest), slot = { x: 0.5, y: 0.6, width: 0.2 };
  const r = C.slotPlacement(cat, C.newDonut(cat, { shape: 'round' }), slot, 1000, 800, { x0: 44, y0: -400, x1: 556, y1: 550 });
  const plain = C.slotPlacement(cat, C.newDonut(cat, { shape: 'round' }), slot, 1000, 800, null);
  assert.ok(r.scale >= plain.scale / 1.1501, 'לכל היותר 15%');
});

test('צלחת העבודה והתאמת המשטח: קבועים תקינים', () => {
  assert.ok(C.PLATE.widthUnits > C.FULL_DOUGH && C.PLATE.cropBottom > C.PLATE.fadeFrom && C.PLATE.cropBottom < 1);
  const cat = C.buildCatalog(manifest);
  cat.shapes.forEach(s => { const b = C.doughBounds(cat, s); assert.ok(b.y1 <= C.STAGE_FIT.doughBottom && b.y0 >= C.STAGE_FIT.top - 10, s); });
  assert.ok(C.STAGE_FIT.plateBottom > C.STAGE_FIT.doughBottom);
});

console.log('\n' + (n - failed) + '/' + n + ' בדיקות עברו');
if (failed) process.exit(1);
