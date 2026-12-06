(function () {
  'use strict';
  // סדר הרשימה כאן הוא הסדר הנכון של הסיפור.
  var STEPS = [
    { img: 'story-01', title: 'הגזרות', text: 'מלכות יוון גזרה גזרות על עם ישראל, ונכנסה להיכל וטימאה את השמנים.' },
    { img: 'story-02', title: 'הניצחון', text: 'החשמונאים נלחמו, ובעזרת ה׳ ניצחו: ״רבים ביד מעטים״.' },
    { img: 'story-03', title: 'טיהור ההיכל', text: 'נכנסו להיכל וטיהרו אותו.' },
    { img: 'story-04', title: 'פך השמן', text: 'חיפשו שמן טהור ומצאו פך אחד, חתום בחותמו של כהן גדול, ובו שמן ליום אחד.' },
    { img: 'story-05', title: 'הנס', text: 'הדליקו את המנורה, ונעשה נס: השמן דלק שמונה ימים.' },
    { img: 'story-06', title: 'הלל והודאה', text: 'בשנה שלאחר מכן קבעו חכמים את הימים האלה להלל ולהודאה.' }
  ];
  var N = STEPS.length;
  var IMG = '../../assets/img/redesign-v2/';
  function src(c) { return IMG + STEPS[c].img + '.webp'; }   // תמונות הסיפור story-01..06 (webp)
  var stripEl = document.getElementById('strip'), trayEl = document.getElementById('tray'),
      msgEl = document.getElementById('msg'), doneEl = document.getElementById('done'),
      listEl = document.getElementById('story-list');
  var tray, slots, locked, lastPlaced, busy;

  function shuffle() {
    var a = STEPS.map(function (_, i) { return i; });
    do {
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    } while (a.every(function (v, i) { return v === i; }));
    return a;
  }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function say(t, cls) { msgEl.textContent = t; msgEl.className = 'msg' + (cls ? ' ' + cls : ''); }

  function start() {
    tray = shuffle(); slots = new Array(N).fill(null); locked = new Array(N).fill(false); lastPlaced = -1; busy = false;
    doneEl.hidden = true; trayEl.hidden = false;
    say('מה קרה קודם? בחרו את התמונה הראשונה.');
    render();
  }

  function render() {
    stripEl.innerHTML = '';
    slots.forEach(function (card, i) {
      var b = el('button', 'slot' + (card !== null ? ' filled' : '') + (locked[i] ? ' locked' : '') + (i === lastPlaced ? ' pop' : ''));
      b.type = 'button'; b.setAttribute('role', 'listitem');
      if (card === null) {
        b.textContent = i + 1; b.setAttribute('aria-label', 'מקום ' + (i + 1) + ': ריק');
      } else {
        b.innerHTML = '<img src="' + src(card) + '" alt=""><span class="n">' + (i + 1) + '</span>';
        b.setAttribute('aria-label', 'מקום ' + (i + 1) + ': ' + STEPS[card].title + (locked[i] ? ' (במקום הנכון)' : ' – הקישו כדי להחזיר'));
      }
      b.dataset.i = i;
      b.addEventListener('click', function () { onSlot(i); });
      stripEl.appendChild(b);
    });
    trayEl.innerHTML = '';
    tray.forEach(function (c) {
      var b = el('button', 'tcard');
      b.type = 'button';
      b.innerHTML = '<img src="' + src(c) + '" alt=""><b>' + STEPS[c].title + '</b><span>' + STEPS[c].text + '</span>';
      b.addEventListener('click', function () { onCard(c); });
      trayEl.appendChild(b);
    });
    if (!tray.length) trayEl.hidden = true; else trayEl.hidden = false;
    lastPlaced = -1;
  }

  function onCard(c) {
    if (busy) return;
    var i = slots.indexOf(null);
    if (i < 0) return;
    slots[i] = c; tray.splice(tray.indexOf(c), 1); lastPlaced = i;
    var filled = slots.filter(function (s) { return s !== null; }).length;
    if (filled < N) {
      say('מה קרה אחר כך? בחרו את התמונה הבאה.');
      render();
    } else {
      render(); busy = true; say('בודקים…');
      setTimeout(check, 650);
    }
  }

  function onSlot(i) {
    if (busy || locked[i] || slots[i] === null) return;
    tray.push(slots[i]); slots[i] = null;
    say('הוחזרה. בחרו תמונה כדי להמשיך.');
    render();
  }

  function check() {
    var wrong = [];
    slots.forEach(function (c, i) { if (c === i) locked[i] = true; else wrong.push(i); });
    if (!wrong.length) return win();
    render();
    wrong.forEach(function (i) { var s = stripEl.children[i]; s.classList.add('wrong'); });
    var right = N - wrong.length;
    say(right ? 'כמעט! ' + right + ' תמונות כבר במקום. נסו שוב את האחרות.' : 'עוד לא. נסו לחשוב מה קרה קודם.', 'warn');
    setTimeout(function () {
      wrong.forEach(function (i) { tray.push(slots[i]); slots[i] = null; });
      busy = false; render();
    }, 1100);
  }

  function win() {
    render(); busy = false;
    say('מעולה! כל התמונות במקום.', 'ok');
    listEl.innerHTML = '';
    STEPS.forEach(function (s) {
      listEl.appendChild(el('li', '', '<img src="' + IMG + s.img + '.webp" alt=""><div><b>' + s.title + '</b><span>' + s.text + '</span></div>'));
    });
    doneEl.hidden = false;
    setTimeout(function () { doneEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 350);
    confetti();
  }

  function confetti() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var box = el('div', 'confetti'); box.setAttribute('aria-hidden', 'true');
    var cols = ['#f2b730', '#ffe38a', '#e2456f', '#2fb3a8', '#fff'];
    for (var i = 0; i < 36; i++) {
      var s = el('i'); var sz = 12 + Math.random() * 18;
      s.style.cssText = 'left:' + Math.random() * 100 + '%;width:' + sz + 'px;height:' + sz + 'px;background:' + cols[i % cols.length] +
        ';animation-duration:' + (2.4 + Math.random() * 2.2) + 's;animation-delay:' + Math.random() * .8 + 's';
      box.appendChild(s);
    }
    document.body.appendChild(box); setTimeout(function () { box.remove(); }, 5600);
  }

  document.getElementById('again').addEventListener('click', function () { start(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  start();
})();
