/* החגים שלי — אזור "נשארים מחוברים / נשמח לשמוע מכם" המשותף לכל עמודי התוכן.
   עדכון קישורים או נוסח נעשה כאן, במקום אחד. בכל עמוד: <div id="hg-connect"></div> לפני <footer class="site-foot">
   ו-<script> של site-config.js, site-footer.js (ואחריהם site-nav.js), כולם defer ובסדר הזה. עמודי משחק/צביעה במסך מלא אינם כוללים אותו. */
(function () {
  'use strict';
  var host = document.getElementById('hg-connect');
  if (!host) return;

  var HG = window.HG;
  if (!HG) return;   // site-config.js חייב להיטען לפני הקובץ הזה
  var GROUP_URL = HG.contact.group, WA_URL = HG.contact.whatsapp, MAIL_URL = HG.contact.mail;
  var WA_ICON = HG.icons.whatsapp.replace('<svg ', '<svg class="hg-ico" width="24" height="24" ');
  var MAIL_ICON = HG.icons.mail.replace('<svg ', '<svg class="hg-ico" width="24" height="24" ');

  host.className = 'hg-connect';
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', 'נשארים מחוברים ויצירת קשר');
  host.innerHTML =
    '<div class="hg-wrap">' +
      '<div class="hg-cols">' +
        '<section class="hg-card hg-card--join" aria-labelledby="hg-join-h">' +
          '<h2 id="hg-join-h">נשארים מחוברים</h2>' +
          '<p class="hg-sub">הפרשה שלי | החגים שלי</p>' +
          '<p class="hg-text">עלונים עשירים בתוכן, סיפורים, חידות, משחקים ופעילויות לכל המשפחה, לכבוד שבתות וחגי ישראל.</p>' +
          '<a class="hg-btn hg-btn--wa" href="' + GROUP_URL + '" target="_blank" rel="noopener noreferrer">' + WA_ICON + '<span>הצטרפו לקבוצת העלונים</span><span class="sr-only"> (נפתח בלשונית חדשה)</span></a>' +
        '</section>' +
        '<section class="hg-card hg-card--talk" aria-labelledby="hg-talk-h">' +
          '<h2 id="hg-talk-h">נשמח לשמוע מכם!</h2>' +
          '<p class="hg-text">נהניתם מהאתר? יש לכם רעיונות, הצעות, הערות או בקשות לפעילויות נוספות? מוזמנים לשתף אותי.</p>' +
          '<div class="hg-actions">' +
            '<a class="hg-btn hg-btn--gold" href="' + WA_URL + '" target="_blank" rel="noopener noreferrer">' + WA_ICON + '<span>כתבו לי בוואטסאפ</span><span class="sr-only"> (נפתח בלשונית חדשה)</span></a>' +
            '<a class="hg-btn hg-btn--teal" href="' + MAIL_URL + '">' + MAIL_ICON + '<span>שלחו לי מייל</span></a>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '<p class="hg-credit">נוצר באהבה על ידי שרי אייזנבך<span class="hg-credit-sub">הפרשה שלי • החגים שלי</span></p>' +
    '</div>';
})();
