/* תופסים את החג – הגדרות חנוכה. לחג חדש: קובץ config-<חג>.js דומה, עמוד משלו, ופריטים חדשים ב-assets/games/catch/items/ */
(function (g) {
  'use strict';
  var H = g.CatchHolidays = g.CatchHolidays || {};
  H.hanukkah = {
    id: 'hanukkah',
    title: 'תופסים את חנוכה!',
    holiday: 'חנוכה',
    assets: { items: '../../assets/games/catch/items/', basket: '../../assets/games/catch/basket.webp', background: '../../assets/games/catch/hanukkah/background.webp' } /* נתיבים יחסיים לעמוד המשחק */,
    good: [
      { id: 'hanukkiah', label: 'חנוכייה' }, { id: 'dreidel', label: 'סביבון' }, { id: 'sufganiya', label: 'סופגנייה' },
      { id: 'latkes', label: 'לביבות' }, { id: 'oil-jug', label: 'פך שמן' }, { id: 'gelt', label: 'דמי חנוכה' }
    ],
    bad: [
      { id: 'shofar', label: 'שופר' }, { id: 'apple-honey', label: 'תפוח בדבש' }, { id: 'matzah', label: 'מצה' },
      { id: 'lulav-etrog', label: 'לולב ואתרוג' }, { id: 'gragger', label: 'רעשן' }, { id: 'hamantasch', label: 'אוזן המן' }
    ],
    sample: ['hanukkiah', 'dreidel', 'sufganiya'],
    secondsPerLevel: 20,
    levels: [ /* spawn: שניות בין פריטים, fall: שניות נפילה, bad: חלק הפריטים השגויים */
      { spawn: 1.4, fall: 4.8, bad: 0.28 }, { spawn: 1.15, fall: 4.3, bad: 0.33 }, { spawn: 0.95, fall: 3.7, bad: 0.40 },
      { spawn: 0.8, fall: 3.3, bad: 0.44 }, { spawn: 0.68, fall: 2.9, bad: 0.48 }
    ],
    training: { spawn: 1.8, fall: 5.8, bad: 0.23 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
