// בדיקות לוגיקה למשחק "סופגנייה נגד סביבון". הרצה: node tests/tictactoe.test.js
'use strict';
const T = require('../stories/tic-tac-toe/core.js');
const { S, D } = T;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// rng דטרמיניסטי (LCG) לבדיקות
function seeded(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
// טיימרים מזויפים: מאפשרים לבדוק השהיה, ביטול וכפילויות בלי להמתין
function fakeTimers() {
  let now = 0, id = 0, q = [];
  return {
    setTimeout: (fn, ms) => { q.push({ id: ++id, at: now + ms, fn }); return id; },
    clearTimeout: (i) => { q = q.filter(t => t.id !== i); },
    advance(ms) { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at); const t = q[0]; if (!t || t.at > end) break; q.shift(); now = t.at; t.fn(); } now = end; },
    get count() { return q.length; }
  };
}
const B = (s) => s.split('').map(c => c === 'S' ? S : c === 'D' ? D : null); // '.' = ריק

/* ---------- 8 צירופי ניצחון, שני הכלים ---------- */
ok(T.LINES.length === 8, '8 winning lines');
for (const p of [S, D]) {
  let all = true;
  for (const line of T.LINES) {
    const b = T.emptyBoard(); line.forEach(i => b[i] = p);
    const w = T.findWin(b);
    if (!w || w.winner !== p || w.line.join() !== line.join()) all = false;
  }
  ok(all, `findWin detects all 8 lines for ${p}`);
}
ok(T.findWin(T.emptyBoard()) === null, 'empty board: no winner');
ok(T.findWin(B('SDSDSDDSD')) === null, 'full drawn board: no winner');
ok(T.findWin(B('SS.DD....')) === null, 'two in a row is not a win');
{ // שתי שלישיות בבת אחת: מדגישים אחת באופן עקבי (הראשונה לפי סדר LINES)
  const w = T.findWin(B('SSSSDDSDD')); ok(w && w.winner === S && w.line.join() === '0,1,2', 'double line: first line (row 0) reported consistently');
}

/* ---------- בקר: מהלכים, תור, ניצחון, תיקו, ניקוד ---------- */
function newGame(cfg, seed) {
  const ft = fakeTimers(), events = [];
  const g = T.createGame({ rng: seeded(seed || 1), setTimeout: ft.setTimeout, clearTimeout: ft.clearTimeout, onChange: (s, e) => events.push(e.type) });
  g.start(cfg || { mode: 'two' }); return { g, ft, events };
}
{
  const { g } = newGame({ mode: 'two' });
  ok(g.state.status === 'playing' && g.state.turn === S && g.state.starter === S, 'start: playing, Sufganiyah starts');
  ok(g.play(4).ok && g.state.board[4] === S && g.state.turn === D, 'legal move places piece and passes the turn');
  const r = g.play(4);
  ok(!r.ok && r.reason === 'occupied' && g.state.board[4] === S && g.state.turn === D, 'occupied cell: rejected, turn unchanged, piece not overwritten');
  ok(['x', -1, 9, 1.5, NaN, null, undefined, '3'].every(v => !g.play(v).ok) && g.state.turn === D && g.state.moves === 1, 'invalid indices rejected without changing the turn');
}
{ // ניצחון של סופגנייה בשורה העליונה, ניקוד פעם אחת, אין המשך משחק
  const { g } = newGame({ mode: 'two' });
  [0, 3, 1, 4, 2].forEach(i => g.play(i));
  const s = g.state;
  ok(s.status === 'won' && s.winner === S && s.line.join() === '0,1,2', 'Sufganiyah wins row 0; winning line stored');
  ok(s.scores.S === 1 && s.scores.D === 0 && s.scores.draw === 0, 'score counted once for the finished round');
  const before = JSON.stringify(g.state);
  ok(!g.play(8).ok && g.play(8).reason === 'not-playing' && JSON.stringify(g.state) === before, 'no moves after a win; state and score untouched');
  g.play(8); g.play(8); ok(g.state.scores.S === 1, 'repeated clicks after a win do not add score');
}
{ // ניצחון של סביבון באלכסון
  const { g } = newGame({ mode: 'two' });
  [1, 0, 2, 4, 5, 8].forEach(i => g.play(i));
  ok(g.state.status === 'won' && g.state.winner === D && g.state.line.join() === '0,4,8' && g.state.scores.D === 1, 'Dreidel wins the main diagonal');
}
{ // תיקו
  const { g } = newGame({ mode: 'two' });
  // S D S / S D D / D S S  => תיקו
  [0, 1, 2, 4, 3, 5, 7, 6, 8].forEach(i => g.play(i));
  ok(g.state.status === 'draw' && g.state.winner === null && g.state.line === null && g.state.scores.draw === 1, 'full board without a line is a draw, counted once');
  ok(!g.play(0).ok && g.state.scores.draw === 1, 'no moves or extra draw after the end');
}
{ // ניצחון נבדק לפני תיקו: המהלך התשיעי מנצח
  const { g } = newGame({ mode: 'two' });
  // S D S / D S D / D S S? בונים סדרה שבה המהלך ה-9 של S משלים אלכסון על לוח מלא
  // S:0,2,4,5,8 D:1,3,6,7 -> סדר מהלכים: S0 D1 S2 D3 S4 D6 S5 D7 S8
  [0, 1, 2, 3, 4, 6, 5, 7, 8].forEach(i => g.play(i));
  ok(g.state.moves === 9 && g.state.status === 'won' && g.state.winner === S && g.state.scores.draw === 0, 'win on the 9th move is a win, not a draw');
}

/* ---------- סיבוב נוסף, החלפת מתחיל, איפוס ---------- */
{
  const { g } = newGame({ mode: 'two' });
  [0, 3, 1, 4, 2].forEach(i => g.play(i)); // S ניצח
  g.nextRound();
  let s = g.state;
  ok(s.status === 'playing' && s.board.every(c => c === null) && s.starter === D && s.turn === D && s.round === 2, 'next round: empty board, starter switches to Dreidel');
  ok(s.scores.S === 1, 'next round keeps the score');
  g.play(0); ok(g.state.board[0] === D && g.state.turn === S, 'second round: Dreidel plays first');
  g.nextRound(); s = g.state; ok(s.starter === S && s.round === 3, 'third round: starter switches back');
  g.play(4); g.resetScores();
  ok(g.state.scores.S === 0 && g.state.scores.D === 0 && g.state.scores.draw === 0 && g.state.board[4] === S && g.state.status === 'playing' && g.state.mode === 'two', 'reset scores mid-round keeps board, status and mode');
  g.start({ mode: 'two' });
  ok(g.state.starter === S && g.state.round === 1 && g.state.moves === 0, 'start() = new game: scores reset, Sufganiyah starts again');
}
{ // איפוס ניקוד אחרי סיום משאיר את הלוח והתוצאה
  const { g } = newGame({ mode: 'two' });
  [0, 3, 1, 4, 2].forEach(i => g.play(i)); g.resetScores();
  ok(g.state.status === 'won' && g.state.scores.S === 0 && g.state.line.join() === '0,1,2', 'reset scores after a finished round keeps the finished board');
}

/* ---------- רמות המחשב ---------- */
{
  const rng = seeded(7), pos = B('SD..S..D.'), free = T.emptyCells(pos);
  ok(['easy', 'medium', 'hard'].every(lv => { for (let k = 0; k < 200; k++) if (free.indexOf(T.chooseMove(pos, S, lv, rng)) < 0) return false; return true; }), 'every level picks only legal (empty) cells');
  ok(T.chooseMove(B('SDSDSDDSD'), S, 'hard', rng) === -1 && T.chooseMove(B('SSS......'), D, 'easy', rng) === -1, 'no move on a full or already-won board');
  const input = B('S.D.D....'), copy = input.slice(); T.chooseMove(input, S, 'hard', rng); ok(input.join() === copy.join(), 'chooseMove does not mutate the board');
}
{ // קל: אקראי – משתמש בכל התאים הפנויים
  const rng = seeded(3), seen = new Set();
  for (let k = 0; k < 300; k++) seen.add(T.chooseMove(T.emptyBoard(), S, 'easy', rng));
  ok(seen.size === 9, 'easy: random over all free cells (saw all 9 on an empty board)');
}
{ // בינוני: ניצחון, חסימה, והעדפת ניצחון על חסימה
  const rng = seeded(11), rep = (fn) => { for (let k = 0; k < 50; k++) if (!fn()) return false; return true; };
  ok(rep(() => T.chooseMove(B('SS.DD....'), S, 'medium', rng) === 2), 'medium: takes the immediate win even though it could block instead');
  ok(rep(() => T.chooseMove(B('D.D.S....'), S, 'medium', rng) === 1), 'medium: blocks the opponent\'s immediate win');
  ok(rep(() => T.chooseMove(B('D...D....'), S, 'medium', rng) === 8), 'medium: blocks a diagonal threat');
  const seen = new Set(); for (let k = 0; k < 200; k++) seen.add(T.chooseMove(B('S...D....'), S, 'medium', rng));
  ok(seen.size > 3, 'medium: random free cell when there is nothing to win or block');
}
{ // קשה: לוקח ניצחון, חוסם, ומעדיף ניצחון מהיר
  const rng = seeded(5), rep = (fn) => { for (let k = 0; k < 30; k++) if (!fn()) return false; return true; };
  ok(rep(() => T.chooseMove(B('SS.DD....'), S, 'hard', rng) === 2), 'hard: wins immediately when it can');
  ok(rep(() => T.chooseMove(B('D.D.S....'), S, 'hard', rng) === 1), 'hard: blocks an immediate loss');
  ok(rep(() => T.chooseMove(B('S.D.S.D..'), S, 'hard', rng) === 8), 'hard: prefers the immediate win (S on 0 and 4 wins at 8)');
}

/* ---------- קשה לעולם אינו מפסיד: מיצוי כל רצפי המשחק של היריב ---------- */
function exhaust(aiPiece) {
  // היריב מנסה כל תא פנוי בכל תור. המחשב: כל המהלכים האופטימליים (לכל שבירת שוויון) – לא מפסיד באף מסלול
  let games = 0, aiWins = 0, humanWins = 0, draws = 0;
  (function go(b, turn) {
    const w = T.findWin(b);
    if (w) { games++; if (w.winner === aiPiece) aiWins++; else humanWins++; return; }
    const free = T.emptyCells(b);
    if (!free.length) { games++; draws++; return; }
    const moves = turn === aiPiece ? T.bestMoves(b.slice(), turn) : free;
    for (const i of moves) { b[i] = turn; go(b, T.other(turn)); b[i] = null; }
  })(T.emptyBoard(), S);
  return { games, aiWins, humanWins, draws };
}
for (const p of [S, D]) {
  const r = exhaust(p);
  ok(r.humanWins === 0 && r.games > 0, `hard (${p === S ? 'moving first' : 'moving second'}) never loses: ${r.games} lines of play, ai wins ${r.aiWins}, draws ${r.draws}, human wins ${r.humanWins}`);
}
{ // כמו למעלה, אבל דרך chooseMove האמיתי עם רנדומליות שונות (לא רק bestMoves)
  let lost = 0, rounds = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const rng = seeded(seed);
    for (const ai of [S, D]) {
      const b = T.emptyBoard(); let turn = S;
      for (;;) {
        if (T.findWin(b)) { if (T.findWin(b).winner !== ai) lost++; break; }
        const f = T.emptyCells(b); if (!f.length) break;
        const i = turn === ai ? T.chooseMove(b, ai, 'hard', rng) : f[Math.floor(rng() * f.length)];
        b[i] = turn; turn = T.other(turn);
      }
      rounds++;
    }
  }
  ok(lost === 0, `hard via chooseMove vs random opponents: 0 losses in ${rounds} rounds`);
  // קשה מול קשה = תיקו תמיד
  let drawsOnly = true;
  for (let seed = 1; seed <= 20; seed++) { const rng = seeded(seed), b = T.emptyBoard(); let turn = S; while (!T.findWin(b) && T.emptyCells(b).length) { b[T.chooseMove(b, turn, 'hard', rng)] = turn; turn = T.other(turn); } if (T.findWin(b)) drawsOnly = false; }
  ok(drawsOnly, 'hard vs hard always ends in a draw');
}
{ // קשה שהמהלך הראשון שלו חוקי מלוח ריק, והוא מגוון (שבירת שוויון אקראית)
  const rng = seeded(9), first = new Set(); for (let k = 0; k < 100; k++) first.add(T.chooseMove(T.emptyBoard(), S, 'hard', rng));
  ok([...first].every(i => i >= 0 && i < 9) && first.size >= 2, 'hard: opening move is legal and ties are broken randomly');
}

/* ---------- מחשב בבקר: התחלה אוטומטית, השהיה, נעילה, ביטול טיימרים ---------- */
{ // המשתמש סביבון, המחשב (סופגנייה) מתחיל לבד
  const { g, ft } = newGame({ mode: 'cpu', human: D, difficulty: 'easy' }, 4);
  ok(g.state.thinking && g.pending && g.state.moves === 0, 'computer starts: thinking, nothing placed yet');
  ft.advance(349); ok(g.state.moves === 0, 'no computer move before 350ms');
  ft.advance(202); // 551ms
  ok(g.state.moves === 1 && g.state.turn === D && !g.state.thinking && !g.pending, 'computer made the first move within 350–550ms; it is now the human\'s turn');
  ok(g.play(g.state.board.findIndex(c => c === null)).ok, 'human can move after the computer');
}
{ // המשתמש סופגנייה: אין מהלך מחשב לפני מהלך האדם; נעילת קלט בזמן החשיבה
  const { g, ft } = newGame({ mode: 'cpu', human: S, difficulty: 'medium' }, 2);
  ok(!g.state.thinking && !g.pending && g.state.turn === S, 'human Sufganiyah starts: no pending computer move');
  ok(g.play(0).ok, 'human plays'); ok(g.state.thinking && g.pending, 'computer is thinking after the human move');
  const snapBefore = JSON.stringify(g.state);
  const r1 = g.play(1), r2 = g.play(2), r3 = g.play(8);
  ok(!r1.ok && r1.reason === 'locked' && !r2.ok && !r3.ok && JSON.stringify(g.state) === snapBefore, 'rapid clicks while the computer thinks are ignored (no double move)');
  ft.advance(600);
  ok(g.state.moves === 2 && g.state.turn === S && g.state.board.filter(Boolean).length === 2, 'exactly one computer move was made');
  ft.advance(5000); ok(g.state.moves === 2, 'no extra move later (single timer)');
}
{ // ביטול טיימר: סיבוב חדש, משחק חדש, איפוס ופירוק
  let t = newGame({ mode: 'cpu', human: S, difficulty: 'easy' }, 8); t.g.play(0); ok(t.g.pending, 'pending computer move exists');
  t.g.nextRound(); // המתחיל מתחלף למחשב => ייתכן טיימר חדש של המחשב בלבד
  t.ft.advance(600); ok(t.g.state.moves === 1 && t.g.state.board.filter(Boolean).length === 1 && t.g.state.round === 2, 'nextRound cancels the old timer: only the new round\'s computer move is made');
  t = newGame({ mode: 'cpu', human: S, difficulty: 'easy' }, 8); t.g.play(4); t.g.start({ mode: 'two' });
  ok(!t.g.pending && t.ft.count === 0, 'changing mode (new start) cancels the pending timer'); t.ft.advance(2000);
  ok(t.g.state.moves === 0 && t.g.state.board.every(c => c === null), 'no stray computer move after changing mode');
  t = newGame({ mode: 'cpu', human: S, difficulty: 'easy' }, 8); t.g.play(4); t.g.destroy();
  t.ft.advance(2000); ok(t.ft.count === 0 && !t.g.pending, 'destroy cancels timers; nothing fires afterwards');
  ok(!t.g.play(0).ok, 'destroyed game rejects input');
  t = newGame({ mode: 'cpu', human: S, difficulty: 'easy' }, 8); t.g.play(4); t.g.stop(); t.ft.advance(2000);
  ok(t.g.state.moves === 1 && !t.g.state.thinking, 'stop() cancels the pending move');
}
{ // מחשב מתחיל בסיבובים שבהם הוא המתחיל גם אם המשתמש סופגנייה
  const { g, ft } = newGame({ mode: 'cpu', human: S, difficulty: 'hard' }, 6);
  g.play(0); ft.advance(600); // מהלך מחשב
  // ממשיכים עד סוף הסיבוב
  let guard = 0; while (g.state.status === 'playing' && guard++ < 10) { const f = T.emptyCells(g.state.board); g.play(f[0]); ft.advance(600); }
  ok(g.state.status !== 'playing', 'round finished against the computer');
  g.nextRound(); ok(g.state.starter === D && g.state.thinking, 'round 2: computer (Dreidel) starts automatically while the human is Sufganiyah');
  ft.advance(600); ok(g.state.moves === 1 && g.state.turn === S, 'computer made the opening move; the human is up');
}
{ // ניקוד פעם אחת בלבד גם מול המחשב, ולחיצות מהירות אחרי הסוף אינן משפיעות
  const { g, ft } = newGame({ mode: 'cpu', human: S, difficulty: 'easy' }, 12);
  let guard = 0; while (g.state.status === 'playing' && guard++ < 12) { const f = T.emptyCells(g.state.board); g.play(f[0]); g.play(f[0]); g.play(f[f.length - 1]); ft.advance(600); }
  const sc = g.state.scores; ok(sc.S + sc.D + sc.draw === 1, 'exactly one score increment per finished round (S ' + sc.S + ', D ' + sc.D + ', draw ' + sc.draw + ')');
  ft.advance(3000); const sc2 = g.state.scores; ok(sc2.S + sc2.D + sc2.draw === 1, 'score does not change afterwards');
}
{ // תצורה לא חוקית מנורמלת
  const { g } = newGame({ mode: 'weird', human: 'X', difficulty: 'impossible' });
  ok(g.state.mode === 'two' && g.state.human === S && g.state.difficulty === 'medium', 'invalid config falls back to safe defaults');
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
