/* סופגנייה נגד סביבון – ממשק המשחק. הלוגיקה והמחשב נמצאים ב-core.js */
(function () {
  'use strict';
  var T = window.TicTacToe;
  var $ = function (id) { return document.getElementById(id); };
  var ASSET = '../../assets/games/tictactoe/';
  var NAME = {
    S: { noun: 'סופגנייה', the: 'הסופגנייה', win: 'הסופגנייה ניצחה!', img: 'sufganiyah.webp', won: 'sufganiyah-win.webp', alt: 'סופגנייה מנצחת' },
    D: { noun: 'סביבון', the: 'הסביבון', win: 'הסביבון ניצח!', img: 'dreidel.webp', won: 'dreidel-win.webp', alt: 'סביבון מנצח' }
  };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var board = $('board'), grid = $('grid'), cells = [], current = 4, lastSnap = null;
  var stars = null; // טיימר ניקוי החגיגה

  /* ---------- צליל (Web Audio, כבוי כברירת מחדל; ההעדפה נשמרת ב-localStorage אם מותר) ---------- */
  var KEY = 'hachagim-ttt-sound', memPref = '0';
  function readPref() { try { return window.localStorage.getItem(KEY) || '0'; } catch (e) { return memPref; } }
  function writePref(v) { memPref = v; try { window.localStorage.setItem(KEY, v); } catch (e) { /* חסום: נשארים עם הזיכרון */ } }
  var soundOn = readPref() === '1', actx = null;
  function ctx() {
    if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; try { actx = new AC(); } catch (e) { return null; } }
    if (actx.state === 'suspended' && actx.resume) actx.resume();
    return actx;
  }
  function tone(f, at, dur, type, vol, f2) {
    var c = ctx(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + at;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function sfx(kind) {
    if (!soundOn) return;
    if (kind === 'S') { tone(300, 0, 0.16, 'sine', 0.14, 560); tone(900, 0.05, 0.08, 'triangle', 0.04); }       // "פופ" רך
    else if (kind === 'D') { tone(660, 0, 0.09, 'triangle', 0.1); tone(990, 0.07, 0.12, 'triangle', 0.08); }    // "טיק-טינג" של סביבון
    else if (kind === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.11, 0.22, 'triangle', 0.11); }); }
    else if (kind === 'draw') { tone(440, 0, 0.18, 'sine', 0.1); tone(392, 0.16, 0.26, 'sine', 0.1); }
    else if (kind === 'on') { tone(660, 0, 0.1, 'sine', 0.08); }
  }
  function paintSound() {
    var b = $('btn-sound');
    b.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    $('sound-label').textContent = soundOn ? 'צלילים: מופעלים' : 'צלילים: כבויים';
    $('sound-use').setAttribute('href', soundOn ? '#i-sound' : '#i-mute');
  }
  $('btn-sound').addEventListener('click', function () { soundOn = !soundOn; writePref(soundOn ? '1' : '0'); paintSound(); sfx('on'); });
  paintSound();

  /* ---------- בניית הלוח ---------- */
  function cellLabel(i, p) {
    return 'שורה ' + (Math.floor(i / 3) + 1) + ', עמודה ' + (i % 3 + 1) + ': ' + (p ? NAME[p].noun : 'ריקה');
  }
  for (var i = 0; i < 9; i++) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'cell'; b.dataset.i = i; b.dataset.r = Math.floor(i / 3); b.dataset.c = i % 3;
    b.setAttribute('aria-label', cellLabel(i, null)); b.tabIndex = i === current ? 0 : -1;
    grid.appendChild(b); cells.push(b);
  }
  function setCurrent(i) { cells[current].tabIndex = -1; current = i; cells[i].tabIndex = 0; }
  grid.addEventListener('click', function (e) {
    var c = e.target.closest ? e.target.closest('.cell') : null; if (!c) return;
    var idx = +c.dataset.i; setCurrent(idx);
    var res = game.play(idx);
    if (!res.ok && res.reason === 'occupied') { c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); }
  });
  grid.addEventListener('animationend', function (e) { if (e.target.classList && e.target.classList.contains('nope')) e.target.classList.remove('nope'); });
  grid.addEventListener('keydown', function (e) {
    var r = Math.floor(current / 3), c = current % 3, n = current; // הלוח LTR: ימין = עמודה הבאה
    if (e.key === 'ArrowRight') c = Math.min(2, c + 1); else if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
    else if (e.key === 'ArrowDown') r = Math.min(2, r + 1); else if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
    else return;
    e.preventDefault(); n = r * 3 + c; setCurrent(n); cells[n].focus();
  });

  /* ---------- אפקטים ---------- */
  function sugar(cell) {
    if (reduced) return;
    var w = cell.offsetWidth, n = 9;
    for (var k = 0; k < n; k++) {
      var s = document.createElement('i'), a = Math.random() * Math.PI * 2, d = w * (0.28 + Math.random() * 0.3);
      s.className = 'sugar'; s.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px'); s.style.setProperty('--dy', Math.round(Math.sin(a) * d - w * 0.1) + 'px');
      s.style.setProperty('--sz', (3 + Math.random() * 4).toFixed(1) + 'px'); s.style.setProperty('--dl', (0.1 + Math.random() * 0.12).toFixed(2) + 's');
      cell.appendChild(s);
      (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1100); })(s);
    }
  }
  function celebrate(n) {
    var fx = $('fx'); if (reduced) return;
    clearTimeout(stars); fx.innerHTML = '';
    var R = board.offsetWidth * 0.46;
    for (var k = 0; k < n; k++) {
      var a = (k / n) * Math.PI * 2 + Math.random() * 0.4, d = R * (0.55 + Math.random() * 0.45), s = document.createElement('i');
      s.style.setProperty('--tx', Math.round(Math.cos(a) * d) + 'px'); s.style.setProperty('--ty', Math.round(Math.sin(a) * d) + 'px');
      s.style.setProperty('--s', Math.round(14 + Math.random() * 16) + 'px'); s.style.setProperty('--dl', (Math.random() * 0.25).toFixed(2) + 's');
      s.style.setProperty('--rot', Math.round(-200 + Math.random() * 400) + 'deg'); fx.appendChild(s);
    }
    stars = setTimeout(function () { fx.innerHTML = ''; }, 1800);
  }

  // קו הניצחון: מחושב ממרכזי הכפתורים בפועל (offset ביחס לגריד), לא מפיקסלים קבועים
  function lineGeom(line) {
    var a = cells[line[0]], z = cells[line[2]];
    return { x1: a.offsetLeft + a.offsetWidth / 2, y1: a.offsetTop + a.offsetHeight / 2, x2: z.offsetLeft + z.offsetWidth / 2, y2: z.offsetTop + z.offsetHeight / 2, cw: a.offsetWidth };
  }
  var shownLine = null;
  function drawLine(line, animate) {
    var svg = $('winline'), g = lineGeom(line), W = grid.clientWidth, H = grid.clientHeight;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var dx = g.x2 - g.x1, dy = g.y2 - g.y1, L0 = Math.hypot(dx, dy), ext = g.cw * 0.3; // מעט מעבר למרכזים כדי לכסות את שלושת הכלים
    g.x1 -= dx / L0 * ext; g.y1 -= dy / L0 * ext; g.x2 += dx / L0 * ext; g.y2 += dy / L0 * ext;
    var len = Math.hypot(g.x2 - g.x1, g.y2 - g.y1);
    svg.style.setProperty('--len', Math.ceil(len) + 'px');
    [].forEach.call(svg.querySelectorAll('line'), function (l) {
      l.setAttribute('x1', g.x1); l.setAttribute('y1', g.y1); l.setAttribute('x2', g.x2); l.setAttribute('y2', g.y2);
      l.setAttribute('stroke-width', (l.classList.contains('u') ? g.cw * 0.115 : g.cw * 0.062).toFixed(1));
    });
    if (animate) { svg.classList.remove('on'); void svg.getBoundingClientRect(); }
    svg.classList.add('on'); shownLine = line;
  }
  function hideLine() { $('winline').classList.remove('on'); shownLine = null; }
  if (window.ResizeObserver) new ResizeObserver(function () { if (shownLine) drawLine(shownLine, false); }).observe(grid);
  else window.addEventListener('resize', function () { if (shownLine) drawLine(shownLine, false); });

  /* ---------- כלים בתאים ---------- */
  function makePiece(cell, p, animate) {
    var im = new Image();
    im.className = 'piece piece--' + p + (animate ? ' pop-' + p : ''); im.alt = ''; im.width = 512; im.height = 512; im.draggable = false;
    im.addEventListener('error', function () { // התמונה לא נטענה: נשארת תווית טקסט כדי שאפשר יהיה לשחק
      if (im.parentNode) im.parentNode.removeChild(im);
      var t = document.createElement('span'); t.className = 'pt'; t.textContent = NAME[p].noun; cell.appendChild(t); cell.classList.add('fallback');
    });
    im.src = ASSET + NAME[p].img;
    cell.appendChild(im);
    return im;
  }
  function clearCell(cell) {
    [].slice.call(cell.querySelectorAll('.piece,.pt,.sugar')).forEach(function (n) { cell.removeChild(n); });
    cell.classList.remove('filled', 'win', 'fallback', 'filled-S', 'filled-D');
  }

  /* ---------- תצוגה ---------- */
  var live = $('live'), toastTimer = null;
  function say(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); }
  function turnText(s) {
    if (s.mode === 'cpu') return s.thinking ? 'המחשב חושב...' : (s.turn === s.human ? 'התור שלך' : 'המחשב חושב...');
    return 'התור של ' + NAME[s.turn].the;
  }
  function resultCopy(s) {
    if (s.status === 'draw') return { title: 'איזה משחק צמוד!', msg: s.mode === 'cpu' ? 'הפעם אף אחד לא ניצח. סיבוב נוסף?' : 'אף אחד לא ניצח הפעם. סיבוב נוסף?', img: 'draw.webp', alt: 'הסופגנייה והסביבון נותנים כיף', w: 900, ht: 675, wide: true };
    var n = NAME[s.winner], p;
    if (s.mode === 'cpu') p = s.winner === s.human ? 'כל הכבוד, ניצחת!' : 'הפעם המחשב ניצח. ננסה שוב?';
    else p = 'כל הכבוד ל' + (s.winner === 'S' ? 'סופגנייה' : 'סביבון') + '! מי ינצח בסיבוב הבא?';
    return { title: n.win, msg: p, img: n.won, alt: n.alt, w: 768, ht: 768, wide: false };
  }

  function render(s, ev) {
    lastSnap = s; ev = ev || {};
    var over = s.status !== 'playing', win = s.status === 'won';
    // לוח
    for (var i = 0; i < 9; i++) {
      var c = cells[i], p = s.board[i], has = c.classList.contains('filled');
      if (p && !has) {
        c.classList.add('filled', 'filled-' + p);
        makePiece(c, p, ev.type === 'move' && ev.index === i);
        if (ev.type === 'move' && ev.index === i && p === 'S') sugar(c);
      } else if (!p && has) clearCell(c);
      c.setAttribute('aria-label', cellLabel(i, p));
      c.setAttribute('aria-disabled', p || over || s.thinking || (s.mode === 'cpu' && s.turn !== s.human) ? 'true' : 'false');
      c.classList.toggle('win', win && s.line.indexOf(i) >= 0);
    }
    board.dataset.turn = s.turn;
    board.classList.toggle('locked', over || s.thinking || (s.mode === 'cpu' && s.turn !== s.human));
    board.classList.toggle('has-win', win);
    if (win) { if (ev.type === 'move' || !shownLine) drawLine(s.line, ev.type === 'move'); } else hideLine();

    // ניקוד
    document.querySelector('.ttt-layout').classList.toggle('has-roles', s.mode === 'cpu');
    function num(id, v) { var el = $(id); if (el.textContent !== String(v)) { el.textContent = v; var card = el.parentNode; card.classList.remove('bump'); void card.offsetWidth; if (v > 0) card.classList.add('bump'); } }
    num('num-S', s.scores.S); num('num-D', s.scores.D); num('num-draw', s.scores.draw);
    ['S', 'D'].forEach(function (p) {
      var card = $('score-' + p), role = $('role-' + p);
      card.classList.toggle('is-turn', !over && s.turn === p);
      card.classList.toggle('is-winner', win && s.winner === p);
      role.hidden = s.mode !== 'cpu'; role.textContent = s.mode === 'cpu' ? (s.human === p ? 'השחקן' : 'המחשב') : '';
    });

    // שורת התור
    var turn = $('turn'), timg = $('turn-img'); turn.classList.toggle('is-over', over);
    turn.classList.toggle('think', !over && s.mode === 'cpu' && (s.thinking || s.turn !== s.human));
    timg.hidden = over && !win; if (!timg.hidden) timg.src = ASSET + NAME[over ? s.winner : s.turn].img;
    $('turn-text').textContent = over ? 'הסיבוב הסתיים' : turnText(s);

    // תוצאה
    var res = $('result');
    if (over) {
      var r = resultCopy(s), im = $('result-img');
      res.hidden = false; $('result-h').textContent = r.title; $('result-p').textContent = r.msg;
      im.hidden = false; im.width = r.w; im.height = r.ht; im.alt = r.alt; im.classList.toggle('wide', r.wide); im.src = ASSET + r.img;
      if (ev.type === 'move') {
        res.style.animation = 'none'; void res.offsetWidth; res.style.animation = '';
        celebrate(win ? 18 : 9); sfx(win ? 'win' : 'draw');
        setTimeout(function () { if (lastSnap && lastSnap.status !== 'playing' && res.scrollIntoView) res.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }); }, win ? 650 : 350);
      }
    } else res.hidden = true;

    // הכרזות לקוראי מסך (מקור יחיד)
    if (ev.type === 'move') {
      if (over) say(resultCopy(s).title + ' ' + resultCopy(s).msg);
      else say(NAME[ev.piece].noun + ' בשורה ' + (Math.floor(ev.index / 3) + 1) + ', עמודה ' + (ev.index % 3 + 1) + '. ' + turnText(s));
      if (!over) sfx(ev.piece);
    } else if (ev.type === 'thinking') say('המחשב חושב');
    else if (ev.type === 'round') say('סיבוב חדש. ' + turnText(s));
    else if (ev.type === 'scores') say('הניקוד אופס');
  }

  // תמונות דקורטיביות (ניקוד, תור, פתיחה) שלא נטענו: מסתירים את אייקון התמונה השבורה, המשחק ממשיך עם הטקסט
  [].forEach.call(document.querySelectorAll('.ttt-score img, .ttt-turn img, .ttt-versus img, .opt--char img'), function (im) {
    im.addEventListener('error', function () { im.setAttribute('data-broken', ''); });
    im.addEventListener('load', function () { im.removeAttribute('data-broken'); });
  });

  var game = T.createGame({ onChange: render });

  /* ---------- מסך פתיחה ---------- */
  var form = $('setup-form'), optsTwo = $('opts-two'), optsCpu = $('opts-cpu');
  function val(name) { var el = form.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : null; }
  function syncSetup() {
    var cpu = val('mode') === 'cpu'; optsTwo.hidden = cpu; optsCpu.hidden = !cpu;
    $('cpu-hint').textContent = val('human') === 'D' ? 'הסופגנייה (המחשב) מתחילה בסיבוב הראשון, ובכל סיבוב מתחלפים.' : 'הסופגנייה (אתם) מתחילה בסיבוב הראשון, ובכל סיבוב מתחלפים.';
  }
  form.addEventListener('change', syncSetup); syncSetup();

  function preload() { ['sufganiyah-win.webp', 'dreidel-win.webp', 'draw.webp'].forEach(function (f) { var im = new Image(); im.src = ASSET + f; }); }
  function show(view) {
    var playing = view === 'game';
    $('setup').hidden = playing; $('game').hidden = !playing; document.body.classList.toggle('ttt-playing', playing);
    window.scrollTo(0, 0);
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var cpu = val('mode') === 'cpu';
    closeConfirm(true); hideLine(); $('fx').innerHTML = '';
    cells.forEach(clearCell); setCurrent(4);
    show('game'); preload();
    game.start({ mode: cpu ? 'cpu' : 'two', human: cpu ? val('human') : 'S', difficulty: cpu ? val('level') : 'medium' });
    say('המשחק התחיל. ' + turnText(game.state));
    cells[current].focus({ preventScroll: true });
  });

  /* ---------- פעולות ---------- */
  var confirmYes = null, confirmFrom = null;
  function openConfirm(text, yesLabel, onYes, from) {
    confirmYes = onYes; confirmFrom = from;
    $('confirm-t').textContent = text; $('confirm-yes').textContent = yesLabel;
    $('actions').hidden = true; $('confirm').hidden = false; $('confirm-no').focus();
  }
  function closeConfirm(silent) {
    if ($('confirm').hidden) return;
    $('confirm').hidden = true; $('actions').hidden = false; confirmYes = null;
    if (!silent && confirmFrom) confirmFrom.focus(); confirmFrom = null;
  }
  $('confirm-yes').addEventListener('click', function () { var f = confirmYes; closeConfirm(true); if (f) f(); });
  $('confirm-no').addEventListener('click', function () { closeConfirm(false); });
  $('confirm').addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); closeConfirm(false); } });

  function activeRound() { var s = game.state; return s.status === 'playing' && s.moves > 0; }
  $('btn-next').addEventListener('click', function () {
    if (activeRound()) openConfirm('להתחיל סיבוב חדש? הסיבוב הנוכחי יופסק.', 'כן, סיבוב חדש', function () { game.nextRound(); $('btn-next').focus(); }, $('btn-next'));
    else game.nextRound();
  });
  $('btn-reset').addEventListener('click', function () { game.resetScores(); });
  $('btn-mode').addEventListener('click', function () {
    function back() {
      game.stop(); closeConfirm(true); hideLine(); $('fx').innerHTML = ''; show('setup');
      var r = form.querySelector('input[name="mode"]:checked'); if (r) r.focus({ preventScroll: true });
    }
    if (activeRound()) openConfirm('לחזור לבחירת מצב המשחק? הסיבוב הנוכחי יופסק והניקוד יאופס.', 'כן, לשנות מצב', back, $('btn-mode'));
    else back();
  });

  $('result-img').addEventListener('error', function () { this.hidden = true; }); // בלי התמונה נשארים הכותרת וההודעה

  // יציאה מהעמוד: מבטלים טיימרים (וחוזרים לשחק אם העמוד שוחזר מהזיכרון)
  window.addEventListener('pagehide', function (e) { if (e.persisted) game.stop(); else game.destroy(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) game.resume(); });
})();
