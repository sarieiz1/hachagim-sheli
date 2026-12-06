(function () {
  'use strict';

  var ASSETS = '../../assets/games/guardians/v4/';      // ששת הספרייטים והסלע
  var BG = '../../assets/games/guardians/v5/';          // רקע הלוח: גרסת רוחב ופורטרט (נבחרת ב-CSS לפי יחס הלוח)
  var GAME_SECONDS = 45, MAX_SECONDS = 60, OIL_BONUS = 5, COUNTDOWN_MS = 3000;
  var STORE_KEY = 'hachagim.guardians.v1';

  // סוגי הדמויות. dur = מכפיל משך ההופעה.
  var TYPES = {
    soldier:   { img: 'soldier.webp',        label: 'חייל',                    pts: 10, dur: 1 },
    commander: { img: 'commander.webp',      label: 'מפקד',                    pts: 30, dur: 1 },
    shield:    { img: 'shield-soldier.webp', label: 'חייל עם מגן, שתי לחיצות', pts: 20, dur: 1.4 },
    oil:       { img: 'oil-bonus.webp',      label: 'פך שמן, בונוס זמן',       pts: 0,  dur: 1 },
    hasmonean: { img: 'hasmonean.webp',      label: 'חשמונאי, לא ללחוץ',       pts: 0,  dur: 1 },
    elephant:  { img: 'elephant.webp',       label: 'פיל, לא ללחוץ',           pts: 0,  dur: 1.5 }
  };

  var LEVELS = {
    1: { name: 'חשמונאי צעיר', cols: 2, rows: 2, min: 2000, max: 2500, par: 1, gap: [450, 800], hearts: false,
         weights: { soldier: 70, oil: 14, hasmonean: 16 } },
    2: { name: 'לוחם אמיץ',    cols: 3, rows: 2, min: 1200, max: 1700, par: 1, gap: [300, 600], hearts: true,
         weights: { soldier: 42, commander: 16, shield: 16, oil: 10, hasmonean: 16 } },
    3: { name: 'גיבור המכבים', cols: 3, rows: 3, min: 700,  max: 1200, par: 2, gap: [200, 450], hearts: true,
         weights: { soldier: 34, commander: 14, shield: 16, oil: 8, hasmonean: 14, elephant: 14 } }
  };

  var RISE_MS = 200, LEAVE_MS = 230, HIT_MS = 520;

  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), board = $('board'), fx = $('fx'), countEl = $('count'),
      timeEl = $('time'), scoreEl = $('score'), heartsEl = $('hearts'), barEl = $('bar'),
      timePill = timeEl.parentNode, ovPause = $('ov-pause'), ovEnd = $('ov-end');

  var state = 'menu';          // menu | countdown | playing | paused | over
  var prevState = null;
  var level = 1, cfg = LEVELS[1];
  var holes = [], score = 0, hearts = 3, timeLeft = GAME_SECONDS, elapsed = 0, spawnCd = 0, cd = 0, lastHole = -1;
  var raf = 0, lastTs = 0;
  var muted = false, best = {};

  // ---------- אחסון מקומי (אם זמין) ----------
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
      best = o.best || {}; muted = !!o.muted;
    } catch (e) { best = {}; }
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify({ best: best, muted: muted })); } catch (e) {} }
  function showBests() {
    [1, 2, 3].forEach(function (l) {
      var s = document.querySelector('[data-best="' + l + '"]'); if (s) s.textContent = best[l] || 0;
    });
  }

  // ---------- צלילים (Web Audio, רק אחרי אינטראקציה) ----------
  var ac = null;
  function audio() {
    if (muted) return null;
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  function tone(freq, dur, type, vol, delay, to) {
    var c = audio(); if (!c) return;
    var t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  var SND = {
    hit:   function () { tone(520, .12, 'triangle', .06, 0, 880); },
    big:   function () { tone(520, .1, 'triangle', .06); tone(780, .16, 'triangle', .06, .08); },
    crack: function () { tone(300, .07, 'square', .03, 0, 180); },
    oil:   function () { tone(880, .12, 'sine', .05); tone(1175, .2, 'sine', .05, .09); },
    wrong: function () { tone(220, .22, 'sine', .07, 0, 140); },
    bump:  function () { tone(140, .12, 'sine', .04); },
    tick:  function () { tone(660, .08, 'sine', .035); },
    go:    function () { tone(880, .18, 'sine', .05); },
    end:   function () { tone(523, .16, 'triangle', .05); tone(659, .16, 'triangle', .05, .14); tone(784, .3, 'triangle', .05, .28); }
  };

  // ---------- בניית הלוח ----------
  var preloaded = [];
  Object.keys(TYPES).forEach(function (k) { var i = new Image(); i.src = ASSETS + TYPES[k].img; preloaded.push(i); });
  var i0 = new Image(); i0.src = ASSETS + 'rock.webp'; preloaded.push(i0);
  ['background-landscape.webp', 'background-portrait.webp'].forEach(function (n) { var i = new Image(); i.src = BG + n; preloaded.push(i); });   // שניהם, כדי ששינוי כיוון מסך לא יגרום להבהוב

  function buildBoard() {
    board.querySelectorAll('.hole').forEach(function (n) { n.remove(); });
    board.style.setProperty('--cols', cfg.cols); board.style.setProperty('--rows', cfg.rows);
    holes = [];
    for (var i = 0; i < cfg.cols * cfg.rows; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'hole'; b.dataset.i = i; b.dataset.phase = 'empty';
      b.innerHTML = '<img class="char" alt="" draggable="false"><span class="dust"><i></i><i></i><i></i><i></i></span>' +
                    '<img class="rock" src="' + ASSETS + 'rock.webp" alt="" draggable="false">';
      b.setAttribute('aria-label', 'סלע ' + (i + 1) + ': ריק');
      board.insertBefore(b, fx);
      holes.push({ i: i, el: b, img: b.querySelector('.char'), type: null, phase: 'empty', age: 0, life: 0, t: 0, done: false, shield: false });
    }
  }

  function setPhase(h, phase) {
    h.phase = phase; h.t = 0; h.el.dataset.phase = phase;
    h.el.setAttribute('aria-label', 'סלע ' + (h.i + 1) + ': ' + (phase === 'up' && h.type ? TYPES[h.type].label : 'ריק'));
  }

  // ---------- תצוגה ----------
  function renderHud() {
    timeEl.textContent = Math.max(0, Math.ceil(timeLeft - 1e-6));
    scoreEl.textContent = score;
    barEl.style.transform = 'scaleX(' + Math.max(0, Math.min(1, timeLeft / GAME_SECONDS)) + ')';
    timePill.classList.toggle('low', timeLeft <= 10);
  }
  function renderHearts() {
    heartsEl.hidden = !cfg.hearts;
    heartsEl.innerHTML = '';
    for (var i = 0; i < 3; i++) {
      var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('class', 'heart' + (i >= hearts ? ' lost' : ''));
      s.innerHTML = '<use href="#i-heart"/>';
      heartsEl.appendChild(s);
    }
    heartsEl.setAttribute('aria-label', cfg.hearts ? 'לבבות שנותרו: ' + hearts : '');
  }
  function pop(h, text, cls) {
    var p = document.createElement('div');
    p.className = 'pop' + (cls ? ' ' + cls : ''); p.textContent = '\u200E' + text;
    p.style.left = (h.el.offsetLeft + h.el.offsetWidth / 2) + 'px';
    p.style.top = (h.el.offsetTop + h.el.offsetHeight * 0.12) + 'px';
    p.addEventListener('animationend', function () { p.remove(); });
    fx.appendChild(p);
  }
  function setCount(txt, sub) {
    if (!txt) { countEl.hidden = true; return; }
    countEl.hidden = false; countEl.innerHTML = '<span>' + (sub ? '<small>' + sub + '</small>' : '') + txt + '</span>';
  }

  // ---------- לוגיקה ----------
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pickType() {
    var w = cfg.weights, total = 0, k, adj = {};
    var oilActive = holes.some(function (h) { return h.phase !== 'empty' && h.type === 'oil'; });
    for (k in w) {
      var v = w[k];
      if (k === 'oil' && (oilActive || timeLeft > MAX_SECONDS - OIL_BONUS - 3)) v = 0;
      adj[k] = v; total += v;
    }
    var r = Math.random() * total;
    for (k in adj) { if ((r -= adj[k]) < 0) return k; }
    return 'soldier';
  }
  function progress() { return Math.min(1, elapsed / (GAME_SECONDS * 1000)); }

  function spawn() {
    var free = holes.filter(function (h) { return h.phase === 'empty'; });
    if (!free.length) return false;
    if (free.length > 1) free = free.filter(function (h) { return h.i !== lastHole; });
    var h = free[Math.floor(Math.random() * free.length)];
    var type = pickType(), tp = TYPES[type], p = progress();
    // הקצב עולה בהדרגה אך תמיד בתוך טווח הרמה: מההתחלה (ארוך) אל הסוף (קצר)
    var f = Math.random() * 0.5 + 0.5 * (1 - p);
    h.type = type; h.done = false; h.shield = type === 'shield'; h.age = 0;
    h.life = (cfg.min + (cfg.max - cfg.min) * f) * tp.dur;
    h.img.src = ASSETS + tp.img;
    lastHole = h.i;
    setPhase(h, 'up');
    return true;
  }

  function activeCount() { return holes.filter(function (h) { return h.phase !== 'empty'; }).length; }

  function step(dt) {
    if (state === 'countdown') {
      var before = Math.ceil(cd / 1000);
      cd -= dt;
      var now = Math.ceil(cd / 1000);
      if (cd <= 0) { setCount(''); SND.go(); state = 'playing'; spawnCd = 250; }
      else if (now !== before) { setCount(now, 'מוכנים?'); SND.tick(); }
      return;
    }
    if (state !== 'playing') return;

    timeLeft -= dt / 1000; elapsed += dt;
    if (timeLeft <= 0) { timeLeft = 0; renderHud(); endGame('time'); return; }

    holes.forEach(function (h) {
      if (h.phase === 'empty') return;
      h.t += dt;
      if (h.phase === 'up') {
        h.age += dt;
        if (h.age >= h.life) setPhase(h, 'leaving');
      } else if (h.phase === 'leaving') {
        if (h.t >= LEAVE_MS) setPhase(h, 'empty');
      } else if (h.phase === 'hit' || h.phase === 'wrong') {
        if (h.t >= HIT_MS) setPhase(h, 'empty');
      }
    });

    // הופעה חדשה: רק כשיש מקום (מספר מטרות מקסימלי לרמה), ללא חפיפה בין מטרות
    var busy = holes.filter(function (h) { return h.phase === 'up' || h.phase === 'leaving' || h.phase === 'hit' || h.phase === 'wrong'; }).length;
    var upNow = holes.filter(function (h) { return h.phase === 'up'; }).length;
    if (upNow < cfg.par && busy < holes.length) {
      spawnCd -= dt;
      if (spawnCd <= 0) { if (spawn()) spawnCd = rand(cfg.gap[0], cfg.gap[1]) * (1 - 0.35 * progress()); else spawnCd = 100; }
    }
    renderHud();
  }

  function loop(ts) {
    if (state !== 'countdown' && state !== 'playing') { raf = 0; return; }
    raf = requestAnimationFrame(loop);
    var dt = lastTs ? ts - lastTs : 16;
    lastTs = ts;
    if (dt < 0) dt = 0; if (dt > 100) dt = 100;   // קפיצות זמן (למשל חזרה מרקע) לא מקדמות את המשחק
    step(dt);
  }
  function startLoop() { stopLoop(); lastTs = 0; raf = requestAnimationFrame(loop); }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; lastTs = 0; }

  // ---------- לחיצות ----------
  function tap(i) {
    if (state !== 'playing') return;
    var h = holes[i];
    if (!h || h.phase !== 'up' || h.done) return;
    var t = h.type;
    if (t === 'elephant') {
      h.el.classList.remove('bump'); void h.el.offsetWidth; h.el.classList.add('bump');
      SND.bump(); return;
    }
    if (t === 'shield' && h.shield) {            // לחיצה ראשונה: המגן נשבר
      h.shield = false; h.life += 350;
      h.img.src = ASSETS + TYPES.soldier.img;
      h.el.classList.remove('crack'); void h.el.offsetWidth; h.el.classList.add('crack');
      h.el.setAttribute('aria-label', 'סלע ' + (i + 1) + ': חייל, המגן נשבר, לחצו שוב');
      SND.crack(); return;
    }
    h.done = true;                               // מניעת ניקוד כפול מאותה דמות
    h.el.classList.remove('crack', 'bump');
    if (t === 'hasmonean') {
      setPhase(h, 'wrong'); SND.wrong();
      if (cfg.hearts) {
        hearts = Math.max(0, hearts - 1); renderHearts(); pop(h, '−1 לב', 'bad');
        if (hearts <= 0) { renderHud(); endGame('hearts'); return; }
      } else {
        var lost = Math.min(5, score); score -= lost; pop(h, '−5', 'bad');
      }
    } else if (t === 'oil') {
      setPhase(h, 'hit');
      timeLeft = Math.min(MAX_SECONDS, timeLeft + OIL_BONUS); pop(h, '+5 שניות', 'time'); SND.oil();
    } else {
      setPhase(h, 'hit');
      var pts = TYPES[t].pts; score += pts; pop(h, '+' + pts);
      (pts >= 30 ? SND.big : SND.hit)();
    }
    renderHud();
  }

  board.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    var el = e.target.closest ? e.target.closest('.hole') : null;
    if (!el) return;
    e.preventDefault();
    tap(+el.dataset.i);
  });
  board.addEventListener('click', function (e) {          // הפעלה במקלדת (Enter/רווח) בלבד
    if (e.detail !== 0) return;
    var el = e.target.closest ? e.target.closest('.hole') : null;
    if (el) tap(+el.dataset.i);
  });
  document.addEventListener('keydown', function (e) {
    if (state === 'menu' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      if (state === 'paused') resume(); else if (state === 'playing' || state === 'countdown') pause();
      return;
    }
    if (state === 'playing' && /^[1-9]$/.test(e.key)) {
      var n = +e.key - 1; if (n < holes.length) { e.preventDefault(); tap(n); }
    }
  });

  // ---------- מצבי משחק ----------
  function hideOverlays() { ovPause.classList.remove('show'); ovEnd.classList.remove('show'); stage.classList.remove('paused'); }

  function clearField() {
    stopLoop();
    fx.innerHTML = '';
    holes.forEach(function (h) { h.phase = 'empty'; });
  }

  function startGame(lv) {
    clearField(); hideOverlays();
    level = lv; cfg = LEVELS[lv];
    score = 0; hearts = 3; timeLeft = GAME_SECONDS; elapsed = 0; spawnCd = 0; lastHole = -1; cd = COUNTDOWN_MS;
    buildBoard(); renderHearts(); renderHud();
    stage.classList.add('open'); document.body.classList.add('playing');
    state = 'countdown'; setCount(3, 'מוכנים?');
    $('btn-pause').focus({ preventScroll: true });
    startLoop();
  }

  function pause() {
    if (state !== 'playing' && state !== 'countdown') return;
    prevState = state; state = 'paused'; stopLoop();
    stage.classList.add('paused'); ovPause.classList.add('show');
    $('p-resume').focus({ preventScroll: true });
  }
  function resume() {
    if (state !== 'paused') return;
    state = prevState || 'playing'; ovPause.classList.remove('show'); stage.classList.remove('paused');
    $('btn-pause').focus({ preventScroll: true });
    startLoop();
  }

  function endGame(reason) {
    state = 'over'; stopLoop();
    var prev = best[level] || 0, isNew = score > prev;
    if (isNew) { best[level] = score; save(); showBests(); }
    $('end-reason').textContent = reason === 'hearts' ? 'נגמרו הלבבות, אבל עשיתם נהדר!' : 'נגמר הזמן!';
    $('end-score').textContent = score;
    $('end-best').textContent = 'השיא ברמה "' + cfg.name + '": ' + (best[level] || 0);
    $('end-new').hidden = !(isNew && score > 0);
    ovEnd.classList.add('show'); SND.end();
    $('e-again').focus({ preventScroll: true });
  }

  function toMenu() {
    clearField(); hideOverlays(); setCount('');
    stage.classList.remove('open'); document.body.classList.remove('playing');
    state = 'menu'; showBests();
    $('start').focus({ preventScroll: true });
  }

  // ---------- חיבור כפתורים ----------
  $('start').addEventListener('click', function () {
    var r = document.querySelector('input[name="level"]:checked');
    audio();                                    // הפעלת האודיו אחרי אינטראקציה
    startGame(r ? +r.value : 1);
  });
  $('btn-pause').addEventListener('click', pause);
  $('btn-menu').addEventListener('click', toMenu);
  $('p-resume').addEventListener('click', resume);
  $('p-restart').addEventListener('click', function () { startGame(level); });
  $('p-menu').addEventListener('click', toMenu);
  $('e-again').addEventListener('click', function () { startGame(level); });
  $('e-menu').addEventListener('click', toMenu);
  $('btn-mute').addEventListener('click', function () {
    muted = !muted; save(); updateMute(); if (!muted) { audio(); SND.hit(); }
  });
  function updateMute() {
    $('mute-use').setAttribute('href', muted ? '#i-mute' : '#i-sound');
    var b = $('btn-mute'); b.setAttribute('aria-pressed', muted ? 'true' : 'false');
    b.setAttribute('aria-label', muted ? 'הפעלת צלילים' : 'השתקת צלילים');
  }

  // הדף מוסתר (מעבר לכרטיסייה אחרת / נעילת מסך): משהים, כך שהזמן לא מתקדם
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  window.addEventListener('pagehide', pause);

  load(); showBests(); updateMute();
})();
