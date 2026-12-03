(function () {
  'use strict';
  var WS = window.WordSearch;
  var STORE_KEY = 'hachagim.wordsearch.v1';
  var $ = function (id) { return document.getElementById(id); };

  var stage = $('stage'), board = $('board'), cellsEl = $('cells'), pillsEl = $('pills'), wordsEl = $('words'),
      hudEl = stage.querySelector('.ws-hud'), timeEl = $('time'), cntEl = $('cnt'), totEl = $('tot'),
      factEl = $('fact'), liveEl = $('live'), ovEnd = $('ov-end'), hintBtn = $('btn-hint');
  var menorahEl = $('menorah');

  // צבעים שונים לכל מילה שנמצאה
  var COLORS = ['#1b8a85', '#b32350', '#d98a0f', '#4a5bc4', '#3f9d4f', '#d9602a', '#8a4fc2', '#d1427f',
                '#2a8fcb', '#7d8a1c', '#c9433b', '#1f9f86', '#9a5a22', '#a82a98', '#4f7390'];
  var LIGHT_ORDER = [4, 8, 7, 6, 5, 3, 2, 1, 0]; // שמש ואז הנרות מימין לשמאל (אינדקסים משמאל לימין)

  var puzzle = null, N = 8, level = 1, found = {}, foundCount = 0, total = 0, colorOf = {};
  var anchor = null, hintIdx = -1, drag = null, muted = false, playing = false;
  var elapsed = 0, tickAt = 0, timerId = 0, factTimer = 0;

  try { muted = !!(JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}).muted; } catch (e) {}
  function saveMuted() { try { localStorage.setItem(STORE_KEY, JSON.stringify({ muted: muted })); } catch (e) {} }

  // ---------- צלילים (Web Audio, רק אחרי אינטראקציה) ----------
  var ac = null;
  function audio() {
    if (muted) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  function tone(f, d, type, vol, delay, to) {
    var c = audio(); if (!c) return;
    var t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + d);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + d + 0.03);
  }
  var SND = {
    pick:  function () { tone(620, .06, 'sine', .035); },
    found: function () { tone(659, .16, 'triangle', .06); tone(880, .18, 'triangle', .06, .1); tone(1175, .3, 'sine', .05, .2); },
    wrong: function () { tone(260, .16, 'sine', .04, 0, 180); },
    hint:  function () { tone(988, .12, 'sine', .04); tone(1319, .16, 'sine', .04, .09); },
    win:   function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, .3, 'triangle', .055, i * .13); }); }
  };

  // ---------- טיימר (עולה, ללא הגבלה; עוצר כשהדף מוסתר) ----------
  function fmt(ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60); s = s % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function tick() { var now = performance.now(); elapsed += now - tickAt; tickAt = now; timeEl.textContent = fmt(elapsed); }
  function timerStart() { timerStop(); tickAt = performance.now(); timerId = setInterval(tick, 250); }
  function timerStop() { if (timerId) { tick(); clearInterval(timerId); timerId = 0; } }
  document.addEventListener('visibilitychange', function () {
    if (!playing) return;
    if (document.hidden) timerStop(); else timerStart();
  });

  // ---------- בניית הלוח ----------
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function cellEl(r, c) { return cellsEl.querySelector('[data-r="' + r + '"][data-c="' + c + '"]'); }

  function build() {
    N = puzzle.size; total = puzzle.words.length; found = {}; foundCount = 0; colorOf = {}; anchor = null; hintIdx = -1; drag = null;
    board.style.setProperty('--n', N); cellsEl.style.setProperty('--n', N);
    cellsEl.innerHTML = ''; pillsEl.innerHTML = ''; wordsEl.innerHTML = '';
    for (var r = 0; r < N; r++) {
      var row = document.createElement('div'); row.className = 'row'; row.setAttribute('role', 'row');
      for (var c = 0; c < N; c++) {
        var d = document.createElement('div');
        d.className = 'cell' + ((r + c) % 2 ? ' alt' : ''); d.setAttribute('role', 'gridcell');
        d.dataset.r = r; d.dataset.c = c; d.textContent = puzzle.grid[r][c];
        d.tabIndex = (r === 0 && c === 0) ? 0 : -1;
        d.setAttribute('aria-label', puzzle.grid[r][c] + ', שורה ' + (r + 1) + ', עמודה ' + (c + 1));
        row.appendChild(d);
      }
      cellsEl.appendChild(row);
    }
    puzzle.words.forEach(function (w, i) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = w.text; b.disabled = true; b.dataset.i = i;
      b.addEventListener('click', function () { if (found[i]) showFact(i); });
      li.appendChild(b); wordsEl.appendChild(li);
    });
    totEl.textContent = total; cntEl.textContent = 0;
    updateMenorah(); hintBtn.disabled = false;
  }

  function layout() {
    var W = stage.clientWidth, H = stage.clientHeight, hud = hudEl.offsetHeight || 56;
    var wide = W >= 560 && W / H > 1.3, bs;
    if (wide) bs = Math.min(H - hud - 34, W - (H < 520 ? 300 : 400));
    else bs = Math.min(W - 16, 620, Math.max(250, H - hud - 110 - 30));
    bs = Math.max(220, Math.floor(bs));
    board.style.setProperty('--bs', bs + 'px');
  }
  window.addEventListener('resize', function () { if (playing) layout(); });
  window.addEventListener('orientationchange', function () { setTimeout(function () { if (playing) layout(); }, 250); });

  // ---------- חנוכייה (מד התקדמות) ----------
  function updateMenorah(full) {
    var k = (full || (total && foundCount >= total)) ? 9 : Math.min(8, Math.round(foundCount / total * 9));
    var lit = LIGHT_ORDER.slice(0, k);
    var flames = menorahEl.querySelectorAll('.mf');
    for (var i = 0; i < flames.length; i++) flames[i].classList.toggle('on', lit.indexOf(+flames[i].dataset.i) >= 0);
    var svg = menorahEl.querySelector('svg'); if (svg) svg.style.setProperty('--lit', k / 9);
  }

  // ---------- ציורים על הלוח ----------
  function pillGeom(r0, c0, dr, dc, len) {
    var step = Math.hypot(dr, dc);
    var cx = ((c0 + dc * (len - 1) / 2) + .5) / N * 100, cy = ((r0 + dr * (len - 1) / 2) + .5) / N * 100;
    return { left: cx + '%', top: cy + '%', width: (((len - 1) * step + .86) / N * 100) + '%', height: (.86 / N * 100) + '%',
             ang: Math.atan2(dr, dc) * 180 / Math.PI };
  }
  function drawPill(path, cls, color) {
    var p = document.createElement('div'); p.className = 'pill' + (cls ? ' ' + cls : '');
    var a = path[0], b = path[path.length - 1], len = path.length;
    var dr = len > 1 ? (b[0] - a[0]) / (len - 1) : 0, dc = len > 1 ? (b[1] - a[1]) / (len - 1) : 0;
    var g = pillGeom(a[0], a[1], dr, dc, len);
    p.style.left = g.left; p.style.top = g.top; p.style.width = g.width; p.style.height = g.height; p.style.setProperty('--ang', g.ang + 'deg');
    if (color) { p.style.setProperty('--pc', color); p.style.setProperty('--pb', hexA(color, .34)); }
    pillsEl.appendChild(p); return p;
  }
  var selPill = null;
  function clearSel() { if (selPill) { selPill.remove(); selPill = null; } }
  function showSel(path) { clearSel(); if (path && path.length > 1) selPill = drawPill(path, 'sel'); }
  function setAnchor(r, c) {
    var old = cellsEl.querySelector('.anchor'); if (old) old.classList.remove('anchor');
    anchor = (r === null) ? null : { r: r, c: c };
    if (anchor) cellEl(r, c).classList.add('anchor');
  }

  // ---------- הערכת סימון ----------
  function evaluate(r0, c0, r1, c1) {
    var path = WS.linePath(puzzle, r0, c0, r1, c1);
    var idx = WS.matchSelection(puzzle, path, found);
    clearSel(); setAnchor(null);
    if (idx >= 0) { markFound(idx, path); return true; }
    if (path) { var p = drawPill(path, 'bad', '#c23b5a'); setTimeout(function () { p.remove(); }, 450); SND.wrong(); }
    return false;
  }

  function markFound(idx, path) {
    found[idx] = true; foundCount++;
    var color = COLORS[(foundCount - 1) % COLORS.length]; colorOf[idx] = color;
    drawPill(path, 'new', color);
    var chip = wordsEl.querySelector('[data-i="' + idx + '"]');
    chip.classList.add('found'); chip.classList.remove('hinted'); chip.disabled = false; chip.style.setProperty('--pc', color);
    chip.setAttribute('aria-label', puzzle.words[idx].text + ', נמצאה. לחצו לקריאת הסבר');
    if (hintIdx === idx) { clearHint(); }
    cntEl.textContent = foundCount; updateMenorah();
    liveEl.textContent = 'נמצאה המילה ' + puzzle.words[idx].text + '. נמצאו ' + foundCount + ' מתוך ' + total + '.';
    if (foundCount >= total) { finish(); return; }
    SND.found(); showFact(idx);
  }

  // ---------- רמז ----------
  function clearHint() {
    var h = cellsEl.querySelector('.hint'); if (h) h.classList.remove('hint');
    var c = wordsEl.querySelector('.hinted'); if (c) c.classList.remove('hinted');
    hintIdx = -1;
  }
  function giveHint() {
    if (!playing) return;
    var n = puzzle.words.length, start = hintIdx < 0 ? 0 : hintIdx + 1, pick = -1;
    for (var k = 0; k < n; k++) { var i = (start + k) % n; if (!found[i]) { pick = i; break; } }
    if (pick < 0) return;
    clearHint(); hintIdx = pick;
    var w = puzzle.words[pick];
    cellEl(w.r, w.c).classList.add('hint');
    wordsEl.querySelector('[data-i="' + pick + '"]').classList.add('hinted');
    liveEl.textContent = 'רמז: המילה ' + w.text + ' מתחילה באות ' + puzzle.grid[w.r][w.c] + ', בשורה ' + (w.r + 1) + ' ובעמודה ' + (w.c + 1) + '.';
    SND.hint();
  }

  // ---------- הסבר על מילה שנמצאה ----------
  function showFact(i) {
    var w = puzzle.words[i];
    $('fact-h').textContent = w.text;
    $('fact-p').textContent = w.info || 'כל הכבוד, מצאתם את המילה!';
    factEl.classList.add('show'); clearTimeout(factTimer);
    factTimer = setTimeout(hideFact, w.info ? 10000 : 2200);
  }
  function hideFact() { factEl.classList.remove('show'); clearTimeout(factTimer); }
  $('fact-x').addEventListener('click', hideFact);

  // ---------- אינטראקציה: גרירה והקשה ----------
  function pointerCell(e) {
    var r = cellsEl.getBoundingClientRect(), cs = r.width / N;
    return { rf: (e.clientY - r.top) / cs - .5, cf: (e.clientX - r.left) / cs - .5 };
  }
  var DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
  function snap(r0, c0, rf, cf) {
    var dr = rf - r0, dc = cf - c0;
    if (Math.hypot(dr, dc) < .65) return { r: r0, c: c0 };
    var k = Math.round(Math.atan2(dr, dc) / (Math.PI / 4)), d = DIRS[((k % 8) + 8) % 8];
    var t = (dr * d[0] + dc * d[1]) / (d[0] * d[0] + d[1] * d[1]);
    var L = Math.max(1, Math.round(t)), max = 99;
    if (d[0] > 0) max = Math.min(max, N - 1 - r0); else if (d[0] < 0) max = Math.min(max, r0);
    if (d[1] > 0) max = Math.min(max, N - 1 - c0); else if (d[1] < 0) max = Math.min(max, c0);
    L = Math.min(L, max);
    return { r: r0 + d[0] * L, c: c0 + d[1] * L };
  }
  function clampCell(v) { return Math.max(0, Math.min(N - 1, Math.round(v))); }

  board.addEventListener('pointerdown', function (e) {
    if (!playing || (e.button !== undefined && e.button !== 0)) return;
    e.preventDefault();
    var p = pointerCell(e), r = clampCell(p.rf), c = clampCell(p.cf);
    drag = { r0: r, c0: c, r1: r, c1: c, id: e.pointerId };
    try { board.setPointerCapture(e.pointerId); } catch (x) {}
    SND.pick();
  });
  board.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = pointerCell(e), s = snap(drag.r0, drag.c0, p.rf, p.cf);
    if (s.r !== drag.r1 || s.c !== drag.c1) {
      drag.r1 = s.r; drag.c1 = s.c;
      showSel(WS.linePath(puzzle, drag.r0, drag.c0, s.r, s.c));
      if (!anchor || anchor.r !== drag.r0 || anchor.c !== drag.c0) { /* גרירה מבטלת עוגן קודם */ setAnchor(null); }
    }
  });
  function endDrag(e, cancel) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var d = drag; drag = null; clearSel();
    try { board.releasePointerCapture(e.pointerId); } catch (x) {}
    if (cancel) return;
    if (d.r1 !== d.r0 || d.c1 !== d.c0) { evaluate(d.r0, d.c0, d.r1, d.c1); }
    else tapCell(d.r0, d.c0);
  }
  board.addEventListener('pointerup', function (e) { endDrag(e, false); });
  board.addEventListener('pointercancel', function (e) { endDrag(e, true); });
  board.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // הקשה על האות הראשונה ואז על האחרונה
  function tapCell(r, c) {
    if (!anchor) { setAnchor(r, c); return; }
    if (anchor.r === r && anchor.c === c) { setAnchor(null); return; }
    if (WS.linePath(puzzle, anchor.r, anchor.c, r, c)) { evaluate(anchor.r, anchor.c, r, c); }
    else { setAnchor(r, c); SND.pick(); }   // לא על קו ישר: העוגן עובר לאות החדשה
  }

  // מקלדת: חצים לניווט, Enter/רווח לסימון, Esc לביטול
  cellsEl.addEventListener('keydown', function (e) {
    var t = e.target; if (!t || !t.dataset || t.dataset.r === undefined) return;
    var r = +t.dataset.r, c = +t.dataset.c, nr = r, nc = c;
    if (e.key === 'ArrowRight') nc++; else if (e.key === 'ArrowLeft') nc--; else if (e.key === 'ArrowDown') nr++; else if (e.key === 'ArrowUp') nr--;
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapCell(r, c); return; }
    else if (e.key === 'Escape') { setAnchor(null); return; }
    else return;
    e.preventDefault();
    nr = Math.max(0, Math.min(N - 1, nr)); nc = Math.max(0, Math.min(N - 1, nc));
    t.tabIndex = -1; var n = cellEl(nr, nc); n.tabIndex = 0; n.focus();
  });

  // ---------- זרימת המשחק ----------
  function start(lv) {
    hideFact(); ovEnd.classList.remove('show');
    level = lv; puzzle = WS.generate(lv);
    build(); playing = true; elapsed = 0; timeEl.textContent = '00:00';
    stage.classList.add('open'); document.body.classList.add('playing'); stage.scrollTop = 0;
    layout(); timerStart();
    liveEl.textContent = 'תפזורת חדשה: לוח ' + N + ' על ' + N + ', ' + total + ' מילים.';
  }

  function finish() {
    playing = false; timerStop(); drag = null; clearHint(); setAnchor(null); hideFact(); hintBtn.disabled = true;
    updateMenorah(true);
    SND.win();
    $('end-words').textContent = foundCount + ' מתוך ' + total; $('end-time').textContent = fmt(elapsed);
    var dl = $('learned-list'); dl.innerHTML = '';
    puzzle.words.forEach(function (w) {
      if (!w.info) return;
      var dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = w.text; dd.textContent = w.info; dl.appendChild(dt); dl.appendChild(dd);
    });
    $('learned').hidden = !dl.children.length;
    var m = menorahEl.querySelector('svg').cloneNode(true); m.removeAttribute('id'); m.setAttribute('class', 'menorah-end');
    var slot = $('menorah-end'); slot.innerHTML = ''; slot.appendChild(m);
    setTimeout(function () { ovEnd.classList.add('show'); confetti(); $('e-again').focus({ preventScroll: true }); }, 900);
  }

  function confetti() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    var cols = ['#f2b730', '#ffe38a', '#e2456f', '#2fb3a8', '#fff'];
    for (var i = 0; i < 40; i++) {
      var s = document.createElement('i'), sz = 12 + Math.random() * 18;
      s.style.cssText = 'left:' + Math.random() * 100 + '%;width:' + sz + 'px;height:' + sz + 'px;background:' + cols[i % cols.length] +
        ';animation-duration:' + (2.4 + Math.random() * 2.2) + 's;animation-delay:' + Math.random() * .8 + 's';
      box.appendChild(s);
    }
    document.body.appendChild(box); setTimeout(function () { box.remove(); }, 5600);
  }

  function toMenu() {
    playing = false; timerStop(); drag = null; hideFact(); ovEnd.classList.remove('show');
    stage.classList.remove('open'); document.body.classList.remove('playing');
    $('start').focus({ preventScroll: true });
  }

  function updateMute() {
    $('mute-use').setAttribute('href', muted ? '#i-mute' : '#i-sound');
    var b = $('btn-mute'); b.setAttribute('aria-pressed', muted ? 'true' : 'false');
    b.setAttribute('aria-label', muted ? 'הפעלת צלילים' : 'השתקת צלילים');
  }

  $('start').addEventListener('click', function () {
    var r = document.querySelector('input[name="level"]:checked'); audio(); start(r ? +r.value : 1);
  });
  hintBtn.addEventListener('click', giveHint);
  $('btn-menu').addEventListener('click', toMenu);
  $('e-again').addEventListener('click', function () { start(level); });
  $('e-menu').addEventListener('click', toMenu);
  $('btn-mute').addEventListener('click', function () { muted = !muted; saveMuted(); updateMute(); if (!muted) { audio(); SND.pick(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && playing && !anchor && factEl.classList.contains('show')) hideFact(); });
  updateMute();
})();
