/* תופסים את החג – ליבת המשחק (ללא DOM; נטענת גם ב-Node לבדיקות).
   קואורדינטות מנורמלות: x = 0..1 לרוחב המגרש (פיזי, לא מושפע מ-RTL); p = התקדמות הנפילה כחלק מגובה המגרש.
   הגאומטריה (נקודת התפיסה ורוחב הפתח) מגיעה מהממשק ומתעדכנת בשינוי גודל בלי לאפס את המשחק. */
(function (root) {
  'use strict';
  var BAD_LEAD = 0.12;            // פריט נולד מעט מעל קצה המגרש
  var MAX_DT = 0.05;              // תקרת דלתא: טאב איטי לא "מקפיץ" פריטים
  var STREAK_EVERY = 5, STREAK_BONUS = 20, POINTS = 10, START_LIVES = 3;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function create(config, opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random;
    var training = !!opts.training;
    var geo = { catchY: 0.8, halfW: 0.15, minSep: 0.19, itemP: 0.2 };
    var s = {
      training: training, mode: 'playing', score: 0, lives: START_LIVES, streak: 0, bestStreak: 0, caught: 0, wrong: 0,
      level: 0, elapsed: 0, basketX: 0.5, objects: [], spawnIn: 0.55, nextId: 1, won: false
    };
    var levels = config.levels, total = config.secondsPerLevel * levels.length;

    function cfgNow() { return training ? config.training : levels[s.level]; }
    function pickFrom(list) { return list[Math.floor(rng() * list.length) % list.length]; }

    /* אין חפיפה בין פריטים: פריט חדש נולד רק במקום שאין בו פריט קרוב גם אופקית (minSep) וגם אנכית (itemP = גובה פריט כחלק מהמגרש).
       אם אין מקום פנוי, דוחים את ההופעה במעט במקום להעמיס. */
    function free(x) {
      return !s.objects.some(function (o) { return Math.abs(o.p + BAD_LEAD) < geo.itemP && Math.abs(o.x - x) < geo.minSep; });
    }
    function spawn() {
      var c = cfgNow(), x = -1, i;
      for (i = 0; i < 14; i++) { var cand = 0.12 + rng() * 0.76; if (free(cand)) { x = cand; break; } }
      if (x < 0) { s.spawnIn = 0.06; return; }
      var good = rng() >= c.bad;
      s.objects.push({ id: s.nextId++, kind: pickFrom(good ? config.good : config.bad).id, good: good, x: x, p: -BAD_LEAD, angle: (rng() - 0.5) * 0.3, done: false });
      s.spawnIn = c.spawn * (0.86 + rng() * 0.28);
    }

    function resolve(o, ev) {
      o.done = true; // הגנה מפני ספירה כפולה
      if (o.good) {
        s.streak++; s.caught++; s.bestStreak = Math.max(s.bestStreak, s.streak);
        var pts = POINTS, bonus = false;
        if (s.streak % STREAK_EVERY === 0) { pts += STREAK_BONUS; bonus = true; }
        s.score += pts;
        ev.push({ type: 'catch', good: true, kind: o.kind, x: o.x, p: o.p, points: pts, bonus: bonus, streak: s.streak });
      } else {
        s.streak = 0; s.wrong++;
        if (!training) s.lives--;
        ev.push({ type: 'catch', good: false, kind: o.kind, x: o.x, p: o.p, points: 0, bonus: false, streak: 0, lives: s.lives });
        if (!training && s.lives <= 0) { s.mode = 'over'; s.won = false; ev.push({ type: 'end', won: false }); }
      }
    }

    return {
      state: s,
      setGeometry: function (g) { geo.catchY = g.catchY; geo.halfW = g.halfW; if (g.minSep) geo.minSep = g.minSep; if (g.itemP) geo.itemP = g.itemP; },
      setBasket: function (x) { s.basketX = clamp(x, 0, 1); },
      /* מתקדם בדלתא של זמן פעיל בלבד (בהשהיה לא קוראים ל-step) ומחזיר רשימת אירועים */
      step: function (dt) {
        var ev = [];
        if (s.mode !== 'playing') return ev;
        dt = clamp(dt, 0, MAX_DT);
        s.elapsed += dt;
        if (!training) {
          var lv = Math.min(levels.length - 1, Math.floor(s.elapsed / config.secondsPerLevel));
          if (lv !== s.level) { s.level = lv; ev.push({ type: 'level', level: lv }); }
          if (s.elapsed >= total) { s.mode = 'over'; s.won = true; ev.push({ type: 'end', won: true }); return ev; }
        }
        var c = cfgNow();
        s.spawnIn -= dt;
        if (s.spawnIn <= 0) spawn();
        for (var i = s.objects.length - 1; i >= 0; i--) {
          var o = s.objects[i], prev = o.p;
          o.p += dt / c.fall;
          if (!o.done && prev < geo.catchY && o.p >= geo.catchY && Math.abs(o.x - s.basketX) < geo.halfW) {
            s.objects.splice(i, 1); resolve(o, ev);
            if (s.mode !== 'playing') break;
          } else if (o.p > 1.2) s.objects.splice(i, 1); // פספוס: ללא קנס ובלי איפוס רצף
        }
        return ev;
      },
      finish: function () { if (s.mode === 'playing') { s.mode = 'over'; s.won = false; } }
    };
  }

  var api = { create: create, POINTS: POINTS, STREAK_EVERY: STREAK_EVERY, STREAK_BONUS: STREAK_BONUS, START_LIVES: START_LIVES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatchCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
