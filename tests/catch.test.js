// בדיקות ליבת "תופסים את החג" (Node בלבד). הרצה: node tests/catch.test.js
'use strict';
global.window = undefined;
const assert = require('assert');
const Core = require('../stories/catch-holiday/core.js');
require('../stories/catch-holiday/config-hanukkah.js');
const CFG = globalThis.CatchHolidays.hanukkah;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('PASS ' + name); };
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
const mk = (o) => { const g = Core.create(CFG, o); g.setGeometry({ catchY: 0.8, halfW: 0.15, minSep: 0.19 }); return g; };
const drop = (g, kind, good, x) => { g.state.objects.push({ id: 900 + g.state.objects.length, kind, good, x, p: 0.79, angle: 0, done: false }); g.state.spawnIn = 99; };
const run = (g, sec) => { const ev = []; for (let i = 0; i < sec * 60; i++) ev.push(...g.step(1 / 60)); return ev; };

t('config: 6 correct + 6 other-holiday items, 5 levels of 20s', () => {
  assert.strictEqual(CFG.good.length, 6); assert.strictEqual(CFG.bad.length, 6); assert.strictEqual(CFG.levels.length, 5); assert.strictEqual(CFG.secondsPerLevel, 20);
  assert.deepStrictEqual(CFG.levels[0], { spawn: 1.4, fall: 4.8, bad: 0.28 }); assert.deepStrictEqual(CFG.levels[4], { spawn: 0.68, fall: 2.9, bad: 0.48 });
  for (let i = 1; i < 5; i++) assert(CFG.levels[i].spawn < CFG.levels[i - 1].spawn && CFG.levels[i].fall < CFG.levels[i - 1].fall && CFG.levels[i].bad > CFG.levels[i - 1].bad);
});
t('correct catch: +10 and streak', () => {
  const g = mk(); g.setBasket(0.5); drop(g, 'dreidel', true, 0.5); run(g, 0.2);
  assert.strictEqual(g.state.score, 10); assert.strictEqual(g.state.streak, 1); assert.strictEqual(g.state.lives, 3);
});
t('5 consecutive correct = +20 bonus on the 5th (10*5+20)', () => {
  const g = mk(); g.setBasket(0.5); let bonuses = 0;
  for (let i = 0; i < 5; i++) { drop(g, 'gelt', true, 0.5); bonuses += run(g, 0.2).filter(e => e.bonus).length; }
  assert.strictEqual(g.state.score, 70); assert.strictEqual(bonuses, 1);
});
t('wrong catch: lose one heart, reset streak, no score loss', () => {
  const g = mk(); g.setBasket(0.5); drop(g, 'gelt', true, 0.5); run(g, 0.2); drop(g, 'shofar', false, 0.5); run(g, 0.2);
  assert.strictEqual(g.state.lives, 2); assert.strictEqual(g.state.streak, 0); assert.strictEqual(g.state.score, 10);
});
t('missed item: no penalty, streak kept', () => {
  const g = mk(); g.setBasket(0.1); drop(g, 'gelt', true, 0.5); run(g, 0.2);
  g.state.streak = 3; drop(g, 'shofar', false, 0.9); run(g, 3);
  assert.strictEqual(g.state.lives, 3); assert.strictEqual(g.state.streak, 3); assert.strictEqual(g.state.score, 0);
});
t('0 lives ends the game', () => {
  const g = mk(); g.setBasket(0.5); let end = null;
  for (let i = 0; i < 3; i++) { drop(g, 'matzah', false, 0.5); const e = run(g, 0.2).find(x => x.type === 'end'); if (e) end = e; }
  assert.strictEqual(g.state.lives, 0); assert.deepStrictEqual(end, { type: 'end', won: false }); assert.strictEqual(g.state.mode, 'over');
  assert.deepStrictEqual(g.step(0.016), []);
});
t('no double counting: one item resolves once', () => {
  const g = mk(); g.setBasket(0.5); drop(g, 'gelt', true, 0.5); const ev = run(g, 2).filter(e => e.type === 'catch');
  assert.strictEqual(ev.length, 1); assert.strictEqual(g.state.score, 10);
});
t('levels advance every 20s and the game ends after 100s with a win', () => {
  const g = mk({ rng: seq(0.99, 0.5) }); g.setBasket(0.01); const lv = [];
  let end; for (let i = 0; i < 100 * 60 + 10 && g.state.mode === 'playing'; i++) for (const e of g.step(1 / 60)) { if (e.type === 'level') lv.push([e.level, g.state.elapsed]); if (e.type === 'end') end = e; }
  assert.deepStrictEqual(lv.map(x => x[0]), [1, 2, 3, 4]); lv.forEach((x, i) => assert(Math.abs(x[1] - 20 * (i + 1)) < 0.1));
  assert.deepStrictEqual(end, { type: 'end', won: true }); assert(Math.abs(g.state.elapsed - 100) < 0.1);
});
t('delta time: same result for 30fps and 120fps', () => {
  const a = mk({ rng: seq(0.9, 0.3, 0.6) }), b = mk({ rng: seq(0.9, 0.3, 0.6) });
  for (let i = 0; i < 30 * 5; i++) a.step(1 / 30); for (let i = 0; i < 120 * 5; i++) b.step(1 / 120);
  assert(Math.abs(a.state.elapsed - b.state.elapsed) < 1e-6); assert.strictEqual(a.state.objects.length, b.state.objects.length);
  a.state.objects.forEach((o, i) => assert(Math.abs(o.p - b.state.objects[i].p) < 0.02));
});
t('dt is clamped (a stalled tab cannot skip the game)', () => { const g = mk(); g.step(10); assert(g.state.elapsed <= 0.051); });
t('spawn avoids stacking on recent items', () => {
  const g = mk({ rng: seq(0.9, 0.5) }); g.setBasket(0.99);
  for (let i = 0; i < 400; i++) { g.step(1 / 60); const young = g.state.objects.filter(o => o.p < 0.2); for (const a of young) for (const b of young) if (a !== b) assert(Math.abs(a.x - b.x) >= 0.19 - 1e-9 || Math.abs(a.p - b.p) > 0.1, 'overlap'); }
});
t('training: slow, no lives lost, no end, streak still resets', () => {
  const g = mk({ training: true }); g.setBasket(0.5); drop(g, 'gelt', true, 0.5); run(g, 0.2); drop(g, 'shofar', false, 0.5); run(g, 0.2);
  assert.strictEqual(g.state.lives, 3); assert.strictEqual(g.state.streak, 0); assert.strictEqual(g.state.mode, 'playing');
  run(g, 130); assert.strictEqual(g.state.mode, 'playing'); assert(CFG.training.fall > CFG.levels[0].fall && CFG.training.spawn > CFG.levels[0].spawn);
});
t('wrong-item share roughly matches the level (28% / 48%)', () => {
  for (const [lv, want] of [[0, 0.28], [4, 0.48]]) {
    let r = 1; const rng = () => (r = (r * 16807) % 2147483647) / 2147483647; const g = mk({ rng }); g.state.level = lv; g.setBasket(2);
    // מקפיאים את הרמה לבדיקה בלבד: קוראים ל-step בלי להתקדם בזמן הרמה
    let bad = 0, tot = 0, seen = new Set(); for (let i = 0; i < 60 * 600; i++) { g.state.elapsed = lv * 20 + 1; g.step(1 / 60); g.state.objects.forEach(o => { if (!seen.has(o.id)) { seen.add(o.id); tot++; if (!o.good) bad++; } }); }
    assert(Math.abs(bad / tot - want) < 0.06, `level ${lv}: ${bad}/${tot}`);
  }
});
t('advanced level: no overlapping falling items on small/landscape fields; throughput stays healthy', () => {
  for (const [W, H] of [[288, 250], [320, 300], [700, 190], [700, 420], [1200, 560]]) {
    const sz = Math.max(48, Math.min(80, Math.min(W, H) * 0.16)), minSep = sz * 1.15 / W, itemP = sz * 1.15 / H;
    let r = 7; const rng = () => { r = (r + 0x6D2B79F5) | 0; let x = Math.imul(r ^ (r >>> 15), 1 | r); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const g = mk({ rng }); g.setGeometry({ catchY: 0.8, halfW: 0.15, minSep, itemP }); g.setBasket(2); g.state.level = 4;
    const seen = new Set(); let worst = 0;
    for (let i = 0; i < 60 * 90; i++) {
      g.state.elapsed = 85; g.step(1 / 60);
      const o = g.state.objects; o.forEach(a => seen.add(a.id));
      for (let a = 0; a < o.length; a++) for (let b = a + 1; b < o.length; b++) if (Math.abs(o[a].p - o[b].p) < itemP && Math.abs(o[a].x - o[b].x) < minSep) worst++;
    }
    assert.strictEqual(worst, 0, `${W}x${H}: ${worst} overlapping frames`);
    assert(seen.size >= 90 / 0.68 * 0.7, `${W}x${H}: only ${seen.size} items in 90s`);
  }
});
console.log(`\n${n} tests passed`);
