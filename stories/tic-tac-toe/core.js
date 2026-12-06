/* סופגנייה נגד סביבון – לוגיקת המשחק (ללא DOM, ניתנת לבדיקה ב-Node: node tests/tictactoe.test.js)
   S = סופגנייה, D = סביבון. לוח: מערך של 9 תאים (0–8, שורה אחר שורה), כל תא null / 'S' / 'D'. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TicTacToe = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var S = 'S', D = 'D';
  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  var LEVELS = ['easy', 'medium', 'hard'];
  var THINK_MIN = 350, THINK_MAX = 550; // השהיית "המחשב חושב..." במילישניות

  function other(p) { return p === S ? D : S; }
  function emptyBoard() { return [null, null, null, null, null, null, null, null, null]; }
  function emptyCells(b) { var r = []; for (var i = 0; i < 9; i++) if (!b[i]) r.push(i); return r; }

  /* ניצחון: מחזיר {winner, line} לשלישייה הראשונה (לפי סדר LINES) או null */
  function findWin(b) {
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i], a = b[l[0]];
      if (a && a === b[l[1]] && a === b[l[2]]) return { winner: a, line: l.slice() };
    }
    return null;
  }

  /* ---------- מחשב ---------- */
  function pick(arr, rng) { return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))]; }

  // תא שבו שחקן p ינצח מיידית (או -1)
  function winningCells(b, p) {
    var r = [];
    emptyCells(b).forEach(function (i) { b[i] = p; if (findWin(b)) r.push(i); b[i] = null; });
    return r;
  }

  // minimax (negamax) מלא. ערך מנקודת מבטו של מי שבתור: נצחון = +(1+תאים ריקים) (מהר יותר = גבוה יותר),
  // הפסד = -(1+תאים ריקים) (איטי יותר = פחות גרוע), תיקו = 0. התוצאה תלויה רק בלוח ובתור, ולכן אפשר לשמור במטמון.
  var memo = Object.create(null);
  function value(b, toMove) {
    var key = b.map(function (c) { return c || '-'; }).join('') + toMove;
    var hit = memo[key]; if (hit !== undefined) return hit;
    var res, empties = emptyCells(b);
    if (findWin(b)) res = -(1 + empties.length); // המהלך הקודם כבר ניצח
    else if (!empties.length) res = 0;
    else {
      res = -Infinity;
      for (var k = 0; k < empties.length; k++) {
        b[empties[k]] = toMove;
        var v = -value(b, other(toMove));
        b[empties[k]] = null;
        if (v > res) res = v;
      }
    }
    memo[key] = res; return res;
  }
  // כל המהלכים האופטימליים של p בלוח הנתון (p בתור)
  function bestMoves(b, p) {
    var best = -Infinity, out = [];
    emptyCells(b).forEach(function (i) {
      b[i] = p; var v = -value(b, other(p)); b[i] = null;
      if (v > best) { best = v; out = [i]; } else if (v === best) out.push(i);
    });
    return out;
  }

  /* בחירת מהלך למחשב (p בתור). מחזיר אינדקס, או -1 אם אין מהלך. אינו משנה את הלוח שהתקבל. */
  function chooseMove(board, p, level, rng) {
    rng = rng || Math.random;
    var b = board.slice(), free = emptyCells(b);
    if (!free.length || findWin(b)) return -1;
    if (level === 'hard') return pick(bestMoves(b, p), rng);
    if (level === 'medium') {
      var w = winningCells(b, p); if (w.length) return pick(w, rng);
      var blk = winningCells(b, other(p)); if (blk.length) return pick(blk, rng);
    }
    return pick(free, rng); // קל (וברירת מחדל): תא פנוי באקראי
  }

  /* ---------- בקר המשחק ---------- */
  /* opts: rng, setTimeout, clearTimeout (להזרקה בבדיקות), onChange(snapshot, event) */
  function createGame(opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random;
    var setT = opts.setTimeout || function (fn, ms) { return setTimeout(fn, ms); };
    var clearT = opts.clearTimeout || function (id) { clearTimeout(id); };
    var onChange = opts.onChange || function () {};
    var timer = null, token = 0, destroyed = false;
    var st = { mode: 'two', human: S, difficulty: 'medium', board: emptyBoard(), starter: S, turn: S, status: 'idle',
      winner: null, line: null, scores: { S: 0, D: 0, draw: 0 }, thinking: false, round: 1, moves: 0 };

    function snap() {
      return { mode: st.mode, human: st.human, difficulty: st.difficulty, board: st.board.slice(), starter: st.starter, turn: st.turn,
        status: st.status, winner: st.winner, line: st.line && st.line.slice(), scores: { S: st.scores.S, D: st.scores.D, draw: st.scores.draw },
        thinking: st.thinking, round: st.round, moves: st.moves, computer: st.mode === 'cpu' ? other(st.human) : null };
    }
    function emit(ev) { if (!destroyed) onChange(snap(), ev); }
    function cancel() { token++; if (timer !== null) { clearT(timer); timer = null; } st.thinking = false; }
    function computerTurn() { return st.mode === 'cpu' && st.status === 'playing' && st.turn !== st.human; }

    // מניח את הכלי של השחקן בתור בתא i ומעדכן תוצאה וניקוד (פעם אחת בלבד לכל סיבוב, כי אחרי הסיום המצב כבר אינו 'playing')
    function place(i) {
      var piece = st.turn;
      st.board[i] = piece; st.moves++;
      var w = findWin(st.board); // ניצחון נבדק לפני תיקו
      if (w) { st.status = 'won'; st.winner = w.winner; st.line = w.line; st.scores[w.winner]++; }
      else if (st.moves >= 9) { st.status = 'draw'; st.scores.draw++; }
      else st.turn = other(piece);
      emit({ type: 'move', index: i, piece: piece, by: null });
    }
    function scheduleComputer() {
      if (!computerTurn() || timer !== null) return;
      var t = token, delay = THINK_MIN + Math.floor(rng() * (THINK_MAX - THINK_MIN + 1));
      st.thinking = true; emit({ type: 'thinking' });
      timer = setT(function () {
        timer = null;
        if (destroyed || t !== token || !computerTurn()) return;
        st.thinking = false;
        var i = chooseMove(st.board, st.turn, st.difficulty, rng);
        if (i >= 0) place(i);
      }, delay);
    }
    function validCfg(c) {
      c = c || {};
      return { mode: c.mode === 'cpu' ? 'cpu' : 'two', human: c.human === D ? D : S, difficulty: LEVELS.indexOf(c.difficulty) >= 0 ? c.difficulty : 'medium' };
    }
    function resetBoard() {
      st.board = emptyBoard(); st.turn = st.starter; st.status = 'playing'; st.winner = null; st.line = null; st.moves = 0;
    }

    var api = {
      // משחק חדש: מאפס ניקוד, הסופגנייה מתחילה
      start: function (cfg) {
        if (destroyed) return;
        cancel(); var c = validCfg(cfg);
        st.mode = c.mode; st.human = c.human; st.difficulty = c.difficulty;
        st.scores = { S: 0, D: 0, draw: 0 }; st.round = 1; st.starter = S; resetBoard();
        emit({ type: 'start' }); scheduleComputer();
      },
      // מהלך של שחקן אנושי. מחזיר {ok, reason}
      play: function (i) {
        if (destroyed) return { ok: false, reason: 'destroyed' };
        if (st.status !== 'playing') return { ok: false, reason: 'not-playing' };
        if (st.thinking || computerTurn()) return { ok: false, reason: 'locked' };
        if (typeof i !== 'number' || i % 1 !== 0 || i < 0 || i > 8) return { ok: false, reason: 'invalid' };
        if (st.board[i]) return { ok: false, reason: 'occupied' };
        place(i); scheduleComputer();
        return { ok: true };
      },
      // סיבוב נוסף: מאפס רק את הלוח, שומר ניקוד ומחליף את המתחיל
      nextRound: function () {
        if (destroyed || st.status === 'idle') return;
        cancel(); st.starter = other(st.starter); st.round++; resetBoard();
        emit({ type: 'round' }); scheduleComputer();
      },
      // איפוס ניקוד בלבד (הלוח, המצב והדמות נשארים)
      resetScores: function () {
        if (destroyed) return; st.scores = { S: 0, D: 0, draw: 0 }; emit({ type: 'scores' });
      },
      // ביטול טיימרים (יציאה מהמשחק / פירוק)
      stop: function () { cancel(); },
      // חזרה ממצב עצירה (למשל עמוד ששוחזר מהזיכרון): אם תור המחשב ממתין, ממשיכים
      resume: function () { if (!destroyed) scheduleComputer(); },
      destroy: function () { cancel(); destroyed = true; },
      get state() { return snap(); },
      get pending() { return timer !== null; }
    };
    return api;
  }

  return { S: S, D: D, LINES: LINES, LEVELS: LEVELS, THINK_MIN: THINK_MIN, THINK_MAX: THINK_MAX,
    other: other, emptyBoard: emptyBoard, emptyCells: emptyCells, findWin: findWin,
    chooseMove: chooseMove, bestMoves: bestMoves, winningCells: winningCells, createGame: createGame };
});
