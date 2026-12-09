/* החגים שלי — הגדרות משותפות לכל האתר: מבנה התפריט, קישורי יצירת קשר ואייקונים.
   זה המקום היחיד לעדכון. נטען בכל עמוד תוכן לפני site-footer.js ו-site-nav.js.

   להוספת חג: מוסיפים אובייקט ל-HG.menu עם children משלו (בלי ציון שנה בשם).
   להוספת מדור/תת-מדור: מוסיפים פריט ל-children של החג (או של מדור) עם href יחסי לשורש האתר.
   מוסיפים רק חגים ומדורים שיש להם תוכן פעיל. פריט עם children הופך לקבוצה שנפתחת ונסגרת; אם יש לו גם href הוא גם קישור.
   icon הוא שם מתוך HG.icons. */
(function () {
  'use strict';
  var s = document.currentScript;
  var ROOT = s && s.src ? new URL('../../', s.src).href : location.origin + '/';   // שורש האתר, בלי תלות בעומק העמוד

  function stroke(inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>'; }

  window.HG = {
    root: ROOT,
    contact: {
      group: 'https://chat.whatsapp.com/Hq4MWF9PfyI1gErUv2OjFJ?s=cl&p=a&mlu=3',
      whatsapp: 'https://wa.me/972547119447?text=' + encodeURIComponent('שלום שרי, הגעתי דרך האתר "החגים שלי" ורציתי לשתף אותך...'),
      mail: 'mailto:sarieiz18@gmail.com?subject=' + encodeURIComponent('משוב והצעות לאתר החגים שלי')
    },
    /* נתוני שיתוף האתר (כפתור "שתפו את האתר" ב-site-footer.js). תמיד דף הנחיתה, בלי query/hash.
       בעונה חדשה מעדכנים כאן וגם את תגי og/twitter ב-index.html (tests/share.e2e.js בודק שהם תואמים). */
    share: {
      title: 'החגים שלי – חנוכה לכל המשפחה',
      text: 'תוכן, משחקים ופעילויות לחנוכה לכל המשפחה. פתוח לכולם, ללא הרשמה וללא פרסומות.',
      url: 'https://sarieiz1.github.io/hachagim-sheli/'
    },
    menu: [
      { label: 'עמוד הבית', icon: 'home', href: '' },
      { label: 'חנוכה', icon: 'chanukiah', children: [
        { label: 'חוברת החג', icon: 'book', href: 'booklets/chanukah-5787/' },
        { label: 'משחקים וחידות', icon: 'games', href: 'stories/', children: [
          { label: 'סדרו את סיפור החנוכה', icon: 'order', href: 'stories/story-order/' },
          { label: 'מגיני האור', icon: 'shield', href: 'stories/guardians-of-light/' },
          { label: 'תפזורת האוצרות', icon: 'search', href: 'stories/word-search/' },
          { label: 'סופגנייה נגד סביבון', icon: 'grid', href: 'stories/tic-tac-toe/' },
          { label: 'תופסים את חנוכה', icon: 'games', href: 'stories/catch-holiday/' }
        ] },
        { label: 'פינת היצירה', icon: 'craft', href: 'craft/', children: [
          { label: 'דפי צביעה', icon: 'brush', href: 'craft/coloring/' },
          { label: 'מאפיית הסופגניות', icon: 'donut', href: 'craft/bakery/', children: [
            { label: 'מעצבים סופגניות', icon: 'brush', href: 'craft/bakery/game/' }
          ] }
        ] },
        { label: 'אוצרות החג', icon: 'book', href: 'treasures/hanukkah/', children: [
          { label: 'הידעת?', icon: 'search', href: 'treasures/hanukkah/hayadata/' }
        ] },
        { label: 'חוויות במטבח', icon: 'kitchen', href: 'kitchen/hanukkah/', children: [
          { label: 'יוצרים במטבח', icon: 'craft', href: 'kitchen/hanukkah/creative-kitchen/', children: [
            { label: 'סביבונים מתוקים', icon: 'dreidel', href: 'kitchen/hanukkah/creative-kitchen/sweet-dreidels/' },
            { label: 'חנוכיית ירקות', icon: 'chanukiah', href: 'kitchen/hanukkah/creative-kitchen/vegetable-menorah/' },
            { label: 'כדי שמן משוקולד', icon: 'craft', href: 'kitchen/hanukkah/creative-kitchen/chocolate-jugs/' }
          ] }
        ] }
      ] }
    ],
    icons: {
      whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>',
      mail: stroke('<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M3.5 7.5l8.5 6 8.5-6"/>'),
      share: stroke('<circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.3 10.8l7.4-4.2M8.3 13.2l7.4 4.2"/>'),
      link: stroke('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
      close: stroke('<path d="M6 6l12 12M18 6L6 18" stroke-width="2.6"/>'),
      menu: stroke('<path d="M4 6.5h16M4 12h16M4 17.5h16" stroke-width="2.6"/>'),
      chevron: stroke('<path d="M6 9l6 6 6-6" stroke-width="2.6"/>'),
      home: stroke('<path d="M3.5 11.5L12 4l8.5 7.5"/><path d="M6 10v9.5h12V10"/><path d="M10 19.5v-5h4v5"/>'),
      chanukiah: stroke('<path d="M4 8v2.5a8 8 0 0 0 16 0V8"/><path d="M8 8v2.5a4 4 0 0 0 8 0V8"/><path d="M12 5v15"/><path d="M8.5 20.5h7"/><path d="M4 5.2v.1M8 5.2v.1M12 2.5v.1M16 5.2v.1M20 5.2v.1" stroke-width="3"/>'),
      book: stroke('<path d="M12 6.5C10.5 5 8 4.5 4.5 4.5v13c3.5 0 6 .5 7.5 2 1.5-1.5 4-2 7.5-2v-13C16 4.5 13.5 5 12 6.5z"/><path d="M12 6.5v13"/>'),
      games: stroke('<path d="M10 4.5a2 2 0 0 1 4 0V6h3.5a1 1 0 0 1 1 1v3.5h-1.5a2 2 0 0 0 0 4h1.5V18a1 1 0 0 1-1 1H14v-1.5a2 2 0 0 0-4 0V19H6.5a1 1 0 0 1-1-1v-3.5H7a2 2 0 0 0 0-4H5.5V7a1 1 0 0 1 1-1H10z"/>'),
      craft: stroke('<path d="M12 3.5c-5 0-8.5 3.5-8.5 8 0 4.7 3.7 8.5 8.3 8.5 1.8 0 2.5-1 2.5-2 0-1.5-1.2-1.8-1.2-3 0-1.2 1-1.8 2.2-1.8H17c2.2 0 3.5-1.2 3.5-3.2C20.5 6.3 17 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1" fill="currentColor"/><circle cx="10.5" cy="7.5" r="1" fill="currentColor"/><circle cx="15" cy="7.8" r="1" fill="currentColor"/>'),
      order: stroke('<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M4.5 6.5v.01M4.5 12v.01M4.5 17.5v.01" stroke-width="3"/>'),
      shield: stroke('<path d="M12 3.5l7 2.5v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z"/>'),
      grid: stroke('<path d="M9 4v16M15 4v16M4 9h16M4 15h16"/>'),
      search: stroke('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
      donut: stroke('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.7"/><path d="M7.2 8.6l1.2 1M15.6 6.9l-.6 1.4M17.3 13.2l-1.4-.4M8.4 16.5l1-1.1M12.6 18.4l.1-1.4" stroke-width="1.7"/>'),
      kitchen: stroke('<path d="M7.5 14.5a3.6 3.6 0 0 1-.8-7 4.6 4.6 0 0 1 8.6-.5 3.6 3.6 0 0 1 1.2 7.5"/><path d="M7.5 14.5V20h9v-5.5"/><path d="M7.5 17.2h9"/>'),
      dreidel: stroke('<path d="M12 2.8v3.2"/><path d="M7 6.5h10v6l-5 8-5-8z"/><path d="M10 9.5h4"/>'),
      brush: stroke('<path d="M19.5 3.5l1 1a1.4 1.4 0 0 1 0 2l-8.2 8.2-3-3 8.2-8.2a1.4 1.4 0 0 1 2 0z"/><path d="M9.3 11.7c-2.6 0-4 1.6-4 3.4 0 1.6-.8 2.8-2.3 3.5 3.8 1.3 8.6.5 9.4-3.2"/>')
    }
  };
})();
