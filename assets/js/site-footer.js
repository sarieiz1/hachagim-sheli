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

  var SH = HG.share || null;
  var SHARE_ICON = HG.icons.share.replace('<svg ', '<svg class="hg-ico" width="22" height="22" ');

  host.className = 'hg-connect';
  host.setAttribute('role', 'region');
  host.setAttribute('aria-labelledby', 'hg-join-h');
  host.innerHTML =
    '<div class="hg-wrap">' +
      '<div class="hg-strip">' +
        '<div class="hg-strip-text">' +
          '<h2 id="hg-join-h">נשארים מחוברים <span class="hg-sub">הפרשה שלי | החגים שלי</span></h2>' +
          '<p class="hg-text">עלונים עשירים בתוכן, סיפורים, חידות, משחקים ופעילויות לכל המשפחה, לכבוד שבתות וחגי ישראל.</p>' +
          '<p class="hg-text hg-text--talk"><strong>נשמח לשמוע מכם!</strong> נהניתם מהאתר? יש לכם רעיונות, הצעות, הערות או בקשות לפעילויות נוספות? מוזמנים לשתף אותי.</p>' +
        '</div>' +
        '<div class="hg-actions">' +
          '<a class="hg-btn hg-btn--wa" href="' + GROUP_URL + '" target="_blank" rel="noopener noreferrer">' + WA_ICON + '<span>הצטרפו לקבוצת העלונים</span><span class="sr-only"> (נפתח בלשונית חדשה)</span></a>' +
          '<a class="hg-btn hg-btn--gold" href="' + WA_URL + '" target="_blank" rel="noopener noreferrer">' + WA_ICON + '<span>כתבו לי בוואטסאפ</span><span class="sr-only"> (נפתח בלשונית חדשה)</span></a>' +
          '<a class="hg-btn hg-btn--teal" href="' + MAIL_URL + '">' + MAIL_ICON + '<span>שלחו לי מייל</span></a>' +
        '</div>' +
      '</div>' +
      (SH ? '<div class="hg-share"><h3 class="hg-share-h">נהניתם? שתפו גם חברים!</h3>' +
        '<button type="button" class="hg-share-btn" id="hg-share-btn" aria-haspopup="dialog">' + SHARE_ICON + '<span>שתפו את האתר</span></button></div>' : '') +
      '<p class="hg-credit">נוצר על ידי שרי אייזנבך<span class="hg-credit-sub">הפרשה שלי • החגים שלי</span></p>' +
    '</div>';

  /* ---- שיתוף האתר: חלון השיתוף המובנה כשהוא זמין, אחרת חלונית קטנה (וואטסאפ / מייל / העתקת קישור). בלי מעקב ובלי שליחה אוטומטית ---- */
  var shareBtn = document.getElementById('hg-share-btn');
  if (!shareBtn || !SH) return;
  var dlg = null, copyStatus = null, manual = null;

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function icon(name) { return HG.icons[name].replace('<svg ', '<svg class="hg-ico" width="22" height="22" '); }

  function buildDialog() {
    var msg = SH.title + '\n' + SH.text + '\n' + SH.url;
    var d = el('dialog', 'hg-dlg');
    d.setAttribute('aria-labelledby', 'hg-dlg-h');
    d.innerHTML =
      '<div class="hg-dlg-head"><h2 id="hg-dlg-h">שיתוף האתר</h2>' +
        '<button type="button" class="hg-dlg-x" aria-label="סגירה">' + icon('close') + '</button></div>' +
      '<div class="hg-dlg-list"></div>' +
      '<p class="hg-dlg-status" role="status" aria-live="polite"></p>' +
      '<div class="hg-dlg-manual" hidden><label for="hg-dlg-url">אפשר לסמן ולהעתיק את הכתובת:</label>' +
        '<input id="hg-dlg-url" type="text" readonly dir="ltr" value="' + SH.url + '"></div>';
    var list = d.querySelector('.hg-dlg-list');
    var wa = el('a', 'hg-dlg-opt', icon('whatsapp') + '<span>שיתוף בוואטסאפ</span><span class="sr-only"> (נפתח בלשונית חדשה)</span>');
    wa.href = 'https://wa.me/?text=' + encodeURIComponent(msg);
    wa.target = '_blank'; wa.rel = 'noopener noreferrer';
    var mail = el('a', 'hg-dlg-opt', icon('mail') + '<span>שליחה במייל</span>');
    mail.href = 'mailto:?subject=' + encodeURIComponent(SH.title) + '&body=' + encodeURIComponent(SH.text + '\r\n\r\n' + SH.url);
    var copy = el('button', 'hg-dlg-opt', icon('link') + '<span>העתקת קישור</span>');
    copy.type = 'button';
    list.appendChild(wa); list.appendChild(mail); list.appendChild(copy);
    copyStatus = d.querySelector('.hg-dlg-status'); manual = d.querySelector('.hg-dlg-manual');

    copy.addEventListener('click', function () { copyLink(); });
    d.querySelector('.hg-dlg-x').addEventListener('click', function () { closeDialog(); });
    d.addEventListener('click', function (e) { if (e.target === d) closeDialog(); });   // לחיצה על הרקע
    d.addEventListener('close', function () { try { shareBtn.focus(); } catch (e) {} });
    document.body.appendChild(d);
    return d;
  }

  function showManual(note) {
    copyStatus.textContent = note;
    manual.hidden = false;
    var inp = manual.querySelector('input'); inp.focus(); inp.select();
  }

  function copyLink() {
    copyStatus.textContent = ''; manual.hidden = true;
    var done = function () { copyStatus.textContent = 'הקישור הועתק – אפשר להדביק ולשתף'; };   // מוצג רק אחרי הצלחה
    var fail = function () { showManual('לא הצלחנו להעתיק אוטומטית.'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(SH.url).then(done, fail);
      else fail();
    } catch (e) { fail(); }
  }

  function openDialog() {
    if (!dlg) dlg = buildDialog();
    copyStatus.textContent = ''; manual.hidden = true;
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
    dlg.querySelector('.hg-dlg-opt').focus();
  }
  function closeDialog() {
    if (!dlg) return;
    if (typeof dlg.close === 'function') dlg.close();
    else { dlg.removeAttribute('open'); shareBtn.focus(); }
  }

  shareBtn.addEventListener('click', function () {
    var data = { title: SH.title, text: SH.text, url: SH.url };
    // הקריאה ל-navigator.share חייבת לצאת ישירות מפעולת המשתמש, בלי await לפניה
    if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
      try {
        navigator.share(data).catch(function (err) {
          if (err && err.name === 'AbortError') return;   // המשתמש ביטל: בלי שגיאה ובלי העתקה
          openDialog();
        });
      } catch (e) { openDialog(); }
    } else openDialog();
  });
})();
