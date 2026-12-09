/* תופסים את החג – ממשק (Canvas, שליטה, צליל, שמירת שיא). הלוגיקה ב-core.js, ההגדרות לפי חג ב-config-<חג>.js */
(function () {
  'use strict';
  var CFG = (window.CatchHolidays || {})[document.body.getAttribute('data-holiday')];
  var Core = window.CatchCore;
  if (!CFG || !Core) return;
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var field = $('field'), canvas = $('canvas'), ctx = canvas.getContext('2d');
  var imgs = {}, W = 1, H = 1, mode = 'setup', training = false, game = null, raf = 0, last = 0, clock = 0, bannerUntil = 0;
  var keys = {}, particles = [], listeners = [], destroyed = false;
  var BASKET_RATIO = 181 / 297, KEY_SPEED = 1.05;

  /* ---------- שיא מקומי (נפרד לכל חג; ללא גישה למצב משחקים אחרים) ---------- */
  var BEST_KEY = 'hachagim-sheli:catch:' + CFG.id + ':best:v1', memBest = 0;
  function readBest() { try { return Math.max(0, parseInt(window.localStorage.getItem(BEST_KEY), 10) || 0); } catch (e) { return memBest; } }
  function writeBest(v) { memBest = v; try { window.localStorage.setItem(BEST_KEY, String(v)); } catch (e) { /* חסום: נשארים בזיכרון */ } }
  var best = readBest();
  function showBest() { var t = 'שיא אישי: ' + best; $('best-setup').textContent = t; $('ov-best').textContent = t; }

  /* ---------- מאזינים (נרשמים במקום אחד כדי שאפשר יהיה להסיר) ---------- */
  function on(target, type, fn, o) { target.addEventListener(type, fn, o); listeners.push([target, type, fn, o]); }

  /* ---------- צליל: קצר, אחרי אינטראקציה, ניתן להשתקה ---------- */
  var muted = false, ac = null;
  function audioInit() {
    try { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = ac || new AC(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; }
  }
  function tone(f, at, dur, type, vol, f2) {
    if (muted || !ac || ac.state !== 'running') return;
    try {
      var t0 = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { /* ללא צליל */ }
  }
  function sfx(kind) {
    if (kind === 'good') { tone(660, 0, 0.12, 'sine', 0.07, 990); }
    else if (kind === 'bonus') { [660, 830, 990, 1320].forEach(function (f, i) { tone(f, i * 0.07, 0.14, 'triangle', 0.06); }); }
    else if (kind === 'bad') { tone(220, 0, 0.16, 'triangle', 0.06, 150); }
    else if (kind === 'level') { tone(520, 0, 0.1, 'triangle', 0.06); tone(780, 0.1, 0.14, 'triangle', 0.06); }
    else if (kind === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.11, 0.22, 'triangle', 0.07); }); }
  }

  /* ---------- טעינת איורים ---------- */
  function loadImg(name, src) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { imgs[name] = im; res(); }; im.onerror = function () { rej(new Error(src)); }; im.src = src; });
  }
  if (CFG.assets.background) field.style.backgroundImage = 'url("' + CFG.assets.background + '")'; // רקע לפי החג
  var all = CFG.good.concat(CFG.bad), label = {};
  all.forEach(function (it) { label[it.id] = it.label; });
  CFG.sample.forEach(function (id, i) {
    var im = $('sample-' + i); im.src = CFG.assets.items + id + '.webp'; im.alt = ''; im.nextElementSibling.textContent = label[id];
  });
  Promise.all(all.map(function (it) { return loadImg(it.id, CFG.assets.items + it.id + '.webp'); }).concat(loadImg('basket', CFG.assets.basket)))
    .then(function () { $('btn-start').disabled = false; $('btn-practice').disabled = false; $('load-msg').textContent = ''; resize(); })
    .catch(function () { $('load-msg').textContent = 'לא הצלחנו לטעון את איורי המשחק. כדאי לרענן את הדף.'; });

  /* ---------- גאומטריה ---------- */
  function geometry() {
    var s = Math.max(48, Math.min(80, Math.min(W, H) * 0.16));
    var bw = Math.max(80, Math.min(145, W * 0.22)), bh = bw * BASKET_RATIO, by = H - bh - 6;
    var opening = by + bh * 0.22;
    return { s: s, bw: bw, bh: bh, by: by, catchPx: opening - s * 0.28, halfPx: bw * 0.40 + s * 0.22 };
  }
  function applyGeometry() {
    var g = geometry();
    if (game) game.setGeometry({ catchY: g.catchPx / H, halfW: g.halfPx / W, minSep: g.s * 1.15 / W, itemP: g.s * 1.15 / H });
    return g;
  }
  function resize() {
    var r = field.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    if (r.width < 2 || r.height < 2) return;
    W = r.width; H = r.height;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0);
    applyGeometry(); draw();
  }
  var ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(field); else on(window, 'resize', resize);

  /* ---------- HUD ---------- */
  var hudScore = $('hud-score'), hudLevel = $('hud-level'), hudLives = $('hud-lives');
  function hud() {
    var s = game.state;
    hudScore.textContent = s.score;
    hudLevel.textContent = training ? 'אימון' : (s.level + 1) + ' מתוך ' + CFG.levels.length;
    hudLives.classList.toggle('txt', training);
    if (training) { hudLives.textContent = 'ללא הגבלה'; hudLives.removeAttribute('aria-label'); }
    else {
      var h = ''; for (var i = 0; i < Core.START_LIVES; i++) h += '<span class="' + (i < s.lives ? 'on' : 'off') + '">' + (i < s.lives ? '♥' : '♡') + '</span>';
      hudLives.innerHTML = '<span aria-hidden="true">' + h + '</span>'; hudLives.setAttribute('aria-label', s.lives + ' לבבות');
    }
  }
  function say(t) { $('live').textContent = ''; setTimeout(function () { $('live').textContent = t; }, 30); }
  function banner(text, bad) { var b = $('banner'); b.textContent = text; b.className = 'catch-banner' + (bad ? ' bad' : ''); b.hidden = false; bannerUntil = clock + 1.4; }

  /* ---------- מצבים ---------- */
  function show(id, v) { $(id).hidden = !v; }
  function setPlaying(v) { document.body.classList.toggle('catch-playing', v); }
  function overlay(opts) {
    $('ov-h').textContent = opts.h; $('ov-p').textContent = opts.p;
    show('ov-best', !!opts.best); showBest();
    ['resume', 'again', 'practice', 'end', 'back'].forEach(function (k) { show('ov-' + k, opts.btns.indexOf(k) >= 0); });
    show('overlay', true);
    var first = $('ov-' + opts.btns[0]); if (first) first.focus({ preventScroll: true });
  }
  function startGame(practice) {
    audioInit(); cancelAnimationFrame(raf);
    training = !!practice; game = Core.create(CFG, { training: training });
    mode = 'playing'; particles = []; keys = {}; last = 0; clock = 0; bannerUntil = 0;
    show('setup', false); show('game', true); show('overlay', false); show('banner', false); setPlaying(true);
    $('btn-pause').disabled = false; $('btn-pause').textContent = '⏸ השהיה';
    $('btn-exit').textContent = training ? 'סיום אימון' : 'סיום';
    $('btn-pause').hidden = false;
    game.setBasket(0.5); resize(); hud(); field.focus({ preventScroll: true });
    var gr = $('game').getBoundingClientRect(); if (gr.bottom > window.innerHeight || gr.top < 0) $('game').scrollIntoView({ block: 'start' }); // כל המגרש והכפתורים במסך (גלילה רק אם צריך)
    say(training ? 'מצב אימון התחיל' : 'המשחק התחיל');
    raf = requestAnimationFrame(frame);
  }
  function pause() {
    if (mode !== 'playing') return;
    mode = 'paused'; cancelAnimationFrame(raf); keys = {}; last = 0;
    $('btn-pause').textContent = '▶ המשך';
    overlay({ h: 'המשחק בהשהיה', p: 'אפשר להמשיך בדיוק מהמקום שבו עצרתם.', btns: ['resume', 'again', 'end'] });
    say('המשחק בהשהיה');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = 'playing'; last = 0; show('overlay', false); $('btn-pause').textContent = '⏸ השהיה';
    field.focus({ preventScroll: true }); raf = requestAnimationFrame(frame);
  }
  function endGame(won) {
    cancelAnimationFrame(raf); keys = {}; mode = 'over'; game.finish(); show('banner', false);
    var s = game.state, record = false;
    if (!training && s.score > best) { best = s.score; record = true; writeBest(best); }
    var text = 'צברתם ' + s.score + ' נקודות' + (training ? '.' : '!') + (record ? ' שיא אישי חדש!' : '');
    $('btn-pause').disabled = true;
    overlay({ h: won ? 'כל הכבוד! סיימתם את כל השלבים!' : (training ? 'האימון הסתיים' : 'המשחק הסתיים'), p: text, best: !training, btns: ['again', 'practice', 'back'] });
    if (won) sfx('win');
    say((won ? 'סיימתם את כל השלבים. ' : 'המשחק הסתיים. ') + text);
  }
  function exitToSetup() {
    cancelAnimationFrame(raf); mode = 'setup'; keys = {}; show('overlay', false); show('game', false); show('setup', true); setPlaying(false);
    showBest(); $('btn-start').focus({ preventScroll: true });
  }
  function onExit() {
    if (mode === 'playing' || mode === 'paused') { if (training) exitToSetup(); else endGame(false); }
    else if (mode === 'over') exitToSetup();
  }

  /* ---------- לולאה ---------- */
  function onEvents(ev) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'catch') {
        if (!reduced) for (var k = 0; k < 8; k++) particles.push({ x: e.x, y: e.p, vx: (Math.random() - 0.5) * 0.4, vy: -0.2 - Math.random() * 0.22, life: 0.55, good: e.good });
        if (e.good) {
          banner(e.bonus ? 'רצף של ' + e.streak + '! בונוס +20' : '+' + e.points); sfx(e.bonus ? 'bonus' : 'good');
          if (e.bonus) say('רצף של ' + e.streak + ' תפיסות נכונות, בונוס!');
        } else {
          banner(training ? 'זה שייך לחג אחר' : 'אופס! זה שייך לחג אחר: הלב אבד', true); sfx('bad');
          say('נתפס ' + label[e.kind] + ', שייך לחג אחר' + (training ? '' : '. נשארו ' + e.lives + ' לבבות'));
          if (!reduced) { var st = hudLives.parentNode; st.classList.remove('hit'); void st.offsetWidth; st.classList.add('hit'); }
        }
        hud();
      } else if (e.type === 'level') { banner('שלב ' + (e.level + 1)); sfx('level'); hud(); say('שלב ' + (e.level + 1)); }
      else if (e.type === 'end') { endGame(e.won); return; }
    }
  }
  function frame(t) {
    if (mode !== 'playing') return;
    var dt = last ? (t - last) / 1000 : 0; last = t;
    if (dt > 0.05) dt = 0.05; // המשחק מתקדם רק בזמן פעיל; טאב איטי לא מקפיץ
    clock += dt;
    var g = geometry(), half = g.bw / 2 / W, bx = game.state.basketX;
    if (keys.ArrowLeft) bx -= dt * KEY_SPEED; if (keys.ArrowRight) bx += dt * KEY_SPEED;
    game.setBasket(Math.max(half, Math.min(1 - half, bx)));
    onEvents(game.step(dt));
    if (mode !== 'playing') return;
    for (var i = 0; i < particles.length; i++) { var p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 0.8; p.life -= dt; }
    particles = particles.filter(function (p) { return p.life > 0; });
    if (clock > bannerUntil) $('banner').hidden = true;
    draw(); raf = requestAnimationFrame(frame);
  }
  function draw() {
    if (!game || W <= 1) return;
    ctx.clearRect(0, 0, W, H);
    var g = geometry(), s = game.state, i;
    for (i = 0; i < s.objects.length; i++) {
      var o = s.objects[i], im = imgs[o.kind]; if (!im) continue;
      ctx.save(); ctx.translate(o.x * W, o.p * H); ctx.rotate(o.angle); ctx.drawImage(im, -g.s / 2, -g.s / 2, g.s, g.s); ctx.restore();
    }
    if (imgs.basket) ctx.drawImage(imgs.basket, s.basketX * W - g.bw / 2, g.by, g.bw, g.bh);
    for (i = 0; i < particles.length; i++) {
      var q = particles[i]; ctx.globalAlpha = Math.min(1, q.life * 3); ctx.fillStyle = q.good ? '#ffe09b' : '#f3a89f';
      ctx.beginPath(); ctx.arc(q.x * W, q.y * H, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- קלט ---------- */
  function movePointer(e) {
    if (mode !== 'playing') return;
    var r = field.getBoundingClientRect(), half = geometry().bw / 2 / W;
    game.setBasket(Math.max(half, Math.min(1 - half, (e.clientX - r.left) / r.width))); // צירי מסך פיזיים: לא מתהפך ב-RTL
  }
  on(field, 'pointerdown', function (e) { if (mode === 'playing') { try { field.setPointerCapture(e.pointerId); } catch (x) { /* */ } movePointer(e); } });
  on(field, 'pointermove', function (e) { if (e.pointerType === 'mouse' || e.buttons || (field.hasPointerCapture && field.hasPointerCapture(e.pointerId))) movePointer(e); });
  on(window, 'keydown', function (e) {
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && mode === 'playing') { e.preventDefault(); keys[e.key] = true; }
    else if (e.key === 'Escape') { if (mode === 'playing') pause(); else if (mode === 'paused') resume(); }
  });
  on(window, 'keyup', function (e) { delete keys[e.key]; });
  [['btn-left', 'ArrowLeft'], ['btn-right', 'ArrowRight']].forEach(function (pair) {
    var b = $(pair[0]), k = pair[1];
    on(b, 'pointerdown', function (e) { if (mode === 'playing') { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* */ } keys[k] = true; } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { on(b, t, function () { delete keys[k]; }); });
    on(b, 'click', function (e) { if (e.detail === 0 && mode === 'playing') { var half = geometry().bw / 2 / W; game.setBasket(Math.max(half, Math.min(1 - half, game.state.basketX + (k === 'ArrowLeft' ? -0.09 : 0.09)))); } }); // הפעלה במקלדת/קורא מסך
  });
  // עצירה בטאב מוסתר, באובדן פוקוס ובניווט החוצה
  on(document, 'visibilitychange', function () { if (document.hidden) pause(); });
  on(window, 'blur', function () { keys = {}; pause(); });
  on(window, 'pagehide', function (e) { pause(); if (!e.persisted) destroy(); });

  on($('btn-start'), 'click', function () { startGame(false); });
  on($('btn-practice'), 'click', function () { startGame(true); });
  on($('btn-pause'), 'click', function () { if (mode === 'playing') pause(); else if (mode === 'paused') resume(); });
  on($('btn-exit'), 'click', onExit);
  on($('ov-resume'), 'click', resume);
  on($('ov-again'), 'click', function () { startGame(training); });
  on($('ov-practice'), 'click', function () { startGame(true); });
  on($('ov-end'), 'click', onExit);
  on($('btn-sound'), 'click', function () {
    muted = !muted; var b = $('btn-sound'); b.textContent = muted ? '♪ צליל: מושתק' : '♪ צליל: פועל'; b.setAttribute('aria-pressed', String(!muted)); if (!muted) audioInit();
  });

  function destroy() {
    if (destroyed) return; destroyed = true; cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); }); listeners = [];
    if (ac && ac.close) { try { ac.close(); } catch (e) { /* */ } }
  }
  window.CatchGame = { destroy: destroy, state: function () { return { mode: mode, training: training, keys: Object.keys(keys), core: game && game.state }; }, _test: { game: function () { return game; }, catchY: function () { return geometry().catchPx / H; } } };
  showBest();
})();
