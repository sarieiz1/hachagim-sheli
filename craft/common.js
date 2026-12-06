/* פינת היצירה – חלקים משותפים לגלריה ולמסך הצביעה: טעינת הרשימה, שמירה מקומית, הורדה והדפסה.
   הכול בצד הלקוח בלבד: אין שרת, אין שירותים חיצוניים, והציורים נשארים במכשיר. */
(function () {
  'use strict';
  var here = document.currentScript && document.currentScript.src ? document.currentScript.src : location.href;
  var CRAFT_URL = new URL('./', here);                         // .../craft/
  var MANIFEST_URL = new URL('../assets/coloring/pages.json', CRAFT_URL).href;
  var LEVELS = { 'קל מאוד': 1, 'קל': 1, 'קל-בינוני': 2, 'בינוני': 3, 'בינוני-מתקדם': 4, 'מתקדם': 5 };

  /* ---------- רשימת הדפים (pages.json) ---------- */
  function loadPages() {
    return fetch(MANIFEST_URL, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('manifest ' + r.status);
      return r.json();
    }).then(function (j) {
      var list = Array.isArray(j) ? j : j.pages;
      if (!Array.isArray(list)) throw new Error('manifest format');
      var ver = Array.isArray(j) ? '' : String(j.version || '');   // גרסת הנכסים: מחליפה את המטמון של הדפדפן כשמעדכנים תמונות
      function abs(f) { var u = new URL(f, MANIFEST_URL); if (ver) u.searchParams.set('v', ver); return u.href; }
      return list.filter(function (p) { return p && p.id && p.file; }).map(function (p) {
        return {
          id: String(p.id), title: p.title_he || p.title || p.id, difficulty: p.difficulty || '', bonus: !!p.bonus,
          category: p.category || '', gapClose: p.gapClose,
          file: p.file, url: abs(p.file), thumb: abs(p.thumb || p.file),
          mask: p.mask_file ? abs(p.mask_file) : null          // מסכת גבולות (שחור = מחסום, לבן = שטח למילוי), לא מוצגת לילד
        };
      });
    });
  }
  function levelOf(d) { return LEVELS[d] || 0; }

  /* ---------- שמירה מקומית (IndexedDB) ---------- */
  var DB = 'hachagim-craft', STORE = 'paintings', dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var rq;
      try { rq = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE, { keyPath: 'id' }); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
      rq.onblocked = function () { rej(new Error('blocked')); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(STORE, mode), st = t.objectStore(STORE), out = fn(st);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : undefined); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('tx')); };
      });
    });
  }
  var Store = {
    available: function () { return db().then(function () { return true; }, function () { return false; }); },
    get: function (id) { return tx('readonly', function (s) { return s.get(id); }).catch(function () { return null; }); },
    put: function (rec) { return tx('readwrite', function (s) { return s.put(rec); }); },
    del: function (id) { return tx('readwrite', function (s) { return s.delete(id); }).catch(function () {}); },
    all: function () { return tx('readonly', function (s) { return s.getAll(); }).catch(function () { return []; }); }
  };

  /* ---------- הורדה ---------- */
  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function downloadURL(url, name) {
    var a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
  /* שמירת קובץ תמונה: ב-iPhone/iPad נפתח חלון השיתוף (שם אפשר "שמירת תמונה"), בשאר המכשירים יורד קובץ */
  function saveBlob(blob, name) {
    if (isIOS && window.File && navigator.canShare && navigator.share) {
      var f = new File([blob], name, { type: blob.type });
      if (navigator.canShare({ files: [f] })) {
        return navigator.share({ files: [f] }).catch(function (e) { if (e && e.name !== 'AbortError') downloadBlob(blob, name); });
      }
    }
    downloadBlob(blob, name); return Promise.resolve();
  }
  function downloadBlob(blob, name) {
    var u = URL.createObjectURL(blob); downloadURL(u, name); setTimeout(function () { URL.revokeObjectURL(u); }, 20000);
  }

  /* ---------- הדפסה נקייה ב-A4 ----------
     נבנה "דף הדפסה" נסתר שמוצג רק בזמן הדפסה (ראו craft.css), כך שאין כפתורים ואין אלמנטים מיותרים. */
  var printCleanup = null;
  function printImage(src) {
    return new Promise(function (resolve, reject) {
      if (printCleanup) printCleanup();
      var sheet = document.createElement('div'); sheet.id = 'print-sheet';
      var img = new Image(); img.alt = 'דף צביעה להדפסה'; img.decoding = 'sync';
      img.onerror = function () { reject(new Error('print image')); };
      img.onload = function () {
        sheet.appendChild(img); document.body.appendChild(sheet); document.body.classList.add('craft-printing');
        var done = false;
        printCleanup = function () {
          if (done) return; done = true; printCleanup = null;
          window.removeEventListener('afterprint', printCleanup_);
          document.body.classList.remove('craft-printing'); sheet.remove();
          if (/^blob:/.test(src)) URL.revokeObjectURL(src);
        };
        var printCleanup_ = function () { printCleanup && printCleanup(); };
        window.addEventListener('afterprint', printCleanup_);
        setTimeout(function () { window.print(); resolve(); }, 60);
      };
      img.src = src;
    });
  }

  /* ---------- הודעה קצרה ---------- */
  var toastT = 0;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'cr-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  window.Craft = { MANIFEST_URL: MANIFEST_URL, CRAFT_URL: CRAFT_URL, loadPages: loadPages, levelOf: levelOf, Store: Store,
    saveBlob: saveBlob, downloadURL: downloadURL, printImage: printImage, toast: toast, isIOS: isIOS };
})();
