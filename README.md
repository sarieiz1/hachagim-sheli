# החגים שלי

אתר סטטי (HTML/CSS/JS בלבד, ללא שרת, ללא בסיס נתונים, ללא איסוף פרטים אישיים) המלווה את חוברות החג.
הכתובת הקבועה: https://sarieiz1.github.io/hachagim-sheli/
האתר מתפרסם מהענף `main`.

## מבנה
```
index.html                  עמוד הבית (חנוכה)
booklets/<חג-שנה>/          חוברת חג: booklet.pdf (הקובץ המקורי, ללא שינוי), cover*.webp, page-N.webp ועמוד העיון index.html
tools/add-booklet.py        יוצר תיקיית חוברת חדשה מקובץ PDF
tests/booklet.e2e.js        בדיקת דפדפן לכפתורי החוברת בנייד ובמחשב
assets/css/booklet.css      עיצוב מדור החוברות ועמוד העיון
assets/js/menorah.js        חישוב הנרות הדלוקים לפי זמן ישראל והתאריך העברי (menorah-ui.js מחבר אותו לחנוכייה)
tests/menorah.test.js, tests/menorah.e2e.js   בדיקות הלוגיקה והחנוכייה בדפדפן
stories/index.html          מדור "משחקים לחנוכה"
stories/story-order/        משחק סידור הסיפור (index.html + game.js)
stories/guardians-of-light/ משחק "מגיני האור – אתגר החשמונאים" (index.html + game.js)
assets/games/guardians/v4/  ששת הדמויות והסלע (WebP שקוף; בשימוש המשחק). v4/background.webp אינו בשימוש עוד
assets/games/guardians/v5/  רקע הלוח: background-landscape.webp ו-background-portrait.webp (נבחר ב-CSS לפי יחס הלוח). קובצי ה-SVG המקוריים בתיקייה שמעליה נשמרו כגיבוי
tests/guardians.e2e.js      בדיקות המשחק (Playwright): node tests/guardians.e2e.js
stories/catch-holiday/      משחק "תופסים את חנוכה!" (core.js: לוגיקה ללא DOM, נבדקת ב-Node; game.js: Canvas, שליטה, צליל ושיא מקומי; config-hanukkah.js: הגדרות החג – פריטים נכונים/שגויים, שלבים וקצבים). לחג חדש: config-<חג>.js + עמוד עם data-holiday, בלי לגעת בליבה
assets/games/catch/          basket.webp ו-items/ (12 איורי WebP שקופים משותפים לכל החגים) + <חג>/cover.webp (כרטיס כניסה) ו-<חג>/background.webp
tests/catch.test.js, tests/catch.e2e.js   בדיקות הליבה (node tests/catch.test.js) ובדיקות הדפדפן במחשב ובטלפון (node tests/catch.e2e.js [תיקיית צילומים])
stories/word-search/        משחק "תפזורת האוצרות של חנוכה" (core.js: מילים, הסברים ויצירת לוחות; game.js: ממשק)
stories/tic-tac-toe/        משחק "סופגנייה נגד סביבון – שלושה בשורה" (core.js: לוגיקה ומחשב, ניתנת לבדיקה ב-Node; game.js: ממשק, אנימציות וצליל)
assets/games/tictactoe/     נכסי המשחק (WebP בלבד: שער, דמויות, איורי ניצחון/תיקו, מסגרת הלוח, טקסטורת משבצת)
assets/css/tictactoe.css    עיצוב המשחק
tests/tictactoe.test.js     בדיקות לוגיקה: node tests/tictactoe.test.js
tests/tictactoe.e2e.js      בדיקות דפדפן (Playwright): node tests/tictactoe.e2e.js [תיקיית צילומי מסך]
tests/wordsearch.test.js    בדיקות אוטומטיות ליצירת הלוחות: node tests/wordsearch.test.js
craft/index.html            מדור "פינת היצירה": עמוד פעילויות (כרטיסים: דפי צביעה, מאפיית הסופגניות). common.js משותף לפעילויות היצירה
craft/coloring/            "דפי צביעה": הגלריה (index.html, gallery.js)
craft/coloring/color/       מסך הצביעה: index.html, app.js (ממשק, זום, כלים), core.js (מנוע המילוי והזום, ניתן לבדיקה ב-Node)
assets/coloring/            דפי הצביעה (PNG), תמונות מקדימות (thumbs/) וקובץ pages.json שמגדיר את הגלריה
assets/css/craft.css        עיצוב הגלריה, מסך הצביעה וההדפסה
craft/bakery/               "מאפיית הסופגניות": index.html + bakery.js (טוען את assets/bakery/manifest.json ובונה את כרטיסי הדפים ובורר הגרסה)
assets/bakery/              manifest.json (סדר הדפים), cover.webp (תמונת הכניסה), previews/{color,coloring}/ (WebP), print/ (bakery-color.pdf, bakery-coloring.pdf והדפים הבודדים)
assets/css/bakery.css       עיצוב המאפייה (נשען על site.css ו-craft.css)
craft/bakery/game/          המשחק "מעצבים סופגניות" (יצירה חופשית): index.html + core.js (ליבה טהורה: סכמה, פקודות, ביטול/שחזור, פריסות) + render.js (טעינת איורים, צביעה עם מטמון, ציור ותוצרים) + game.js (ממשק)
assets/bakery/game/         נכסי המשחק: art/ (assets.json, bases, coatings, decorations – PNG מקור + WebP מוגש, masks/ לפס הבצק בדונאטס, thumbs/), serving/ (serving.json + מגש/מעמד/קופסה), backgrounds/, print/ (תבנית A4 לתמונת המגש)
assets/css/bakery-game.css  עיצוב המשחק (מחשב: לוח בצד; טלפון: לוח בתחתית; גם לרוחב)
tools/bakery-game-assets.py מעתיק את חבילת הגרפיקה אל assets/bakery/game/ ומפיק ממנה WebP, מסכות ותמונות ממוזערות (Pillow + numpy + scipy)
tests/bakery-game.test.js   בדיקות הליבה (Node): node tests/bakery-game.test.js
tests/bakery-game.e2e.js    בדיקות דפדפן מלאות כולל תוצרים (PNG, תמונת מגש, PDF הדפסה וגזירה בקנה מידה): node tests/bakery-game.e2e.js [תיקיית צילומים ותוצרים]
tests/bakery-game.perf.js   מדידות ביצועים (מחשב + טלפון מדומה, האטת מעבד ×4 ורשת איטית): node tests/bakery-game.perf.js [קובץ JSON]
tests/bakery.e2e.js         בדיקת המאפייה: קבצים, 22 קישורי ה-PDF, עמודים וכיוון בכל PDF, כרטיס הכניסה, מחשב וטלפון: node tests/bakery.e2e.js [תיקיית צילומים]
tests/coloring.test.js      בדיקות המנוע: node tests/coloring.test.js
tests/coloring.e2e.js       בדיקות דפדפן מלאות (Playwright): node tests/coloring.e2e.js
assets/js/site-config.js    הגדרות משותפות: מבנה תפריט הניווט (HG.menu), קישורי יצירת קשר ואייקונים. המקום היחיד לעדכון
assets/js/site-nav.js       תפריט ניווט צדדי נשלף (המבורגר בראש העמוד). נבנה מ-HG.menu; מסמן את העמוד הנוכחי ופותח את הקבוצה שלו. לא נטען במסך הצביעה, מוסתר בזמן משחק ומודפס
tests/nav.e2e.js            בדיקת דפדפן לתפריט: node tests/nav.e2e.js
assets/js/site-footer.js    אזור "נשארים מחוברים / נשמח לשמוע מכם" המשותף (קישורי וואטסאפ, מייל ונוסח: עורכים רק שם). בכל עמוד תוכן: <div id="hg-connect"></div> לפני <footer class="site-foot"> ושלושה תגי defer בסדר: site-config.js, site-footer.js, site-nav.js. לא נכלל במסכי משחק/צביעה במסך מלא ולא מודפס
                             כולל גם את אזור "שתפו את האתר" (כפתור + חלונית חלופית: וואטסאפ / מייל / העתקת קישור). נתוני השיתוף (כותרת, נוסח, כתובת) ב-HG.share ב-assets/js/site-config.js
assets/img/share-hanukkah.jpg   תמונת התצוגה המקדימה לשיתוף (JPEG, 1200×630). מוגדרת ב-<head> של index.html (og:/twitter:); בעונה חדשה מחליפים את הקובץ ואת הערכים ב-index.html וב-HG.share
tests/share.e2e.js           בדיקת דפדפן לשיתוף (מטא-דאטה, כפתור, Web Share/Clipboard במוקים, חלונית): node tests/share.e2e.js [תיקיית צילומי מסך]
assets/css/site.css         העיצוב המשותף (כולל עיצוב אזור ה-footer המשותף)     assets/css/game.css, guardians.css, wordsearch.css  עיצוב המשחקים
assets/img/                 לוגו, איורים (SVG), תמונת שיתוף
treasures/hanukkah/         מדור "אוצרות החג" של חנוכה: index.html (מרכז תתי-המדורים, נטען מ-hub.json) + assets/ (האיור הראשי)
treasures/hanukkah/hub.json הגדרות המרכז: כותרת, כותרת משנה, איור ורשימת תתי-המדורים (sections)
treasures/hanukkah/hayadata/ תת-מדור "הידעת? – מגלים את חנוכה מחדש": index.html (עמוד דק) + data/ (facts.he.json והאיורים, כפי שסופקו)
assets/js/treasures.js, assets/css/treasures.css   מרכז "אוצרות החג" (כללי לכל חג)
assets/js/hayadata-core.js  לוגיקה טהורה של "הידעת?" (חיפוש, סדר מאוזן, אימות נתונים, שמירה): node tests/hayadata.test.js
assets/js/hayadata.js, assets/css/hayadata.css       ממשק "הידעת?" (כרטיסים, גילוי, חלון הרחבה), כללי לכל חג
tests/hayadata.test.js, tests/hayadata.e2e.js        בדיקות הנתונים והלוגיקה, ובדיקות דפדפן (Playwright)
kitchen/hanukkah/           מדור "חוויות במטבח" (עמוד ראשי; כרטיס אחד לכל תת-מדור קיים). creative-kitchen/ = תת-מדור "יוצרים במטבח" (כרטיס אחד לכל פעילות קיימת), ובתוכו תיקייה לכל פעילות: sweet-dreidels/ ("סביבונים מתוקים") ו-vegetable-menorah/ ("חנוכיית ירקות"), כל אחת עם index.html (עמוד דק) ו-activity-he.json (כל התוכן)
assets/js/kitchen-activity.js, assets/css/kitchen.css   עמוד פעילות כללי (מצרכים, בטיחות, שלבים, טיפ, הדפסה) ועיצוב המדור; כלליים לכל חג
assets/img/kitchen/         תמונות הכרטיסים (kitchen-experiences, creative-kitchen) ותיקייה לכל פעילות (hero, step-1..5, תמונות מצרכים, og.jpg לשיתוף)
assets/print/kitchen/       כרטיס ההדפסה של הפעילות (A4 לרוחב, עמוד אחד): <פעילות>-a4.pdf + תצוגה מקדימה PNG
tests/kitchen.e2e.js        בדיקת דפדפן למדור: node tests/kitchen.e2e.js [תיקיית צילומי מסך]
qr/hachagim-sheli-qr.png    קוד ה-QR (מפנה לכתובת הראשית)
```

## "אוצרות החג" ו"הידעת?"
הניווט: עמוד הבית ← אוצרות החג (`treasures/<חג>/`) ← תת-מדור (`treasures/<חג>/<תת-מדור>/`). בעמוד הבית יש כרטיס כניסה אחד בלבד, ל"אוצרות החג".

**הוספת תת-מדור:** תיקייה חדשה תחת `treasures/<חג>/` עם `index.html`, ורשומה אחת ב-`sections` של `hub.json` (`id`, `title`, `subtitle`, `description`, `meta`, `href`, `image`). הכרטיס יופיע במרכז בלי שינוי קוד. אין "בקרוב": מוצג רק מה שמופיע ב-`hub.json`.

**הוספת חג:** מעתיקים את `treasures/hanukkah/` לתיקייה חדשה, מחליפים את `hub.json`, את `assets/hero-*.webp` ואת `hayadata/data/` (קובץ `facts.he.json` + נכסים בנתיבים יחסיים אליו), ומעדכנים את הטקסטים הקבועים בעמודים. הרכיבים הכלליים (`hayadata*.js`, `hayadata.css`, `treasures.*`) אינם משתנים.

**עיצוב:** שני העמודים בנויים מהרכיבים המשותפים של `site.css`, בלי שפה עיצובית נפרדת. "אוצרות החג" הוא עמוד מדור רגיל (`hg-listing` + `.hg-section-banner--treasures` + `.crumbs` + `.cards/.card`, כמו "משחקים" ו"פינת היצירה"); תמונת הבאנר מוגדרת ב-`<style>` של העמוד ומתעדכנת מ-`hero` ב-`hub.json`. "הידעת?" הוא עמוד פעילות רגיל (`.page-title`, `.panel`, `.btn`), והכרטיסים, הצ'יפים והחלון משתמשים באותם צבעים, מסגרות, רדיוסים וצללים (`--card-bg`, `--card-line`, `--radius`, `--shadow`). `tests/hayadata.e2e.js` משווה את הערכים המחושבים לאלה של מדור קיים.

**מבנה `facts.he.json`:** `holidayId`, `categories[]`, `items[]` (שאלה, תשובה קצרה, `details[]` עם `sourceIds`, `sources[]`, `illustration`, `relatedIds`). הנתונים הם מקור האמת, והם מאומתים בעת הטעינה (`HayaDataCore.validateFacts`). שדות בקרת האיכות (`reviewStatus`, `publishReady` ועוד) אינם מוצגים למשתמשים.
**מקורות:** למשתמשים מוצג מראה מקום כטקסט בלבד, בלי קישורים חיצוניים. קובץ הנתונים הציבורי אינו כולל כתובות URL (`sources[]` כולל `id` ו-`label` בלבד). עותק התוכן המקורי עם הכתובות נשמר מחוץ לאתר, לצורכי אימות ותחזוקה.
**שמירת גילויים:** `localStorage`, במפתח `hachagim-sheli:hayadata:<holidayId>:v1` (מזהים בלבד, נפרד לכל חג).
**בדיקות:** `node tests/hayadata.test.js` ו-`node tests/hayadata.e2e.js [תיקיית צילומי מסך]`.

## "חוויות במטבח"
הניווט: עמוד הבית ← חוויות במטבח (`kitchen/<חג>/`) ← תת-מדור (`kitchen/<חג>/<תת-מדור>/`, כרגע `creative-kitchen/` = "יוצרים במטבח") ← פעילות (`.../<פעילות>/`). בעמוד הבית יש כרטיס כניסה אחד, ל"חוויות במטבח". מוצג רק מה שקיים: אין מדור מתכונים ריק ואין "בקרוב".

**הוספת פעילות לתת-מדור קיים:**
1. מעתיקים אחת מתיקיות הפעילות (`sweet-dreidels/` או `vegetable-menorah/`) לתיקייה חדשה ומחליפים את `activity-he.json`. כל הנתיבים בו (`hero`, `image`, `printPdf`, `printPreview`) יחסיים **לשורש האתר** (לא מתחילים ב-`/`). השדות `heroAlt`, `alt`, `width`, `height`, `printPreviewAlt` (טקסט חלופי ומידות התמונה) נדרשים לכל תמונה. `printDownloadName` (אופציונלי, אותיות לטיניות) קובע את שם קובץ ה-PDF להורדה; בלעדיו נקבע שם ה-PDF בפועל. `safety` ריק = אין תיבת בטיחות בעמוד. הכותרת "מצרכים ל..." נבנית מ-`yield` ("6 סביבונים" ← "ל-6 סביבונים", "חנוכייה אחת" ← "לחנוכייה אחת").
2. התמונות ל-`assets/img/kitchen/<פעילות>/` וכרטיס ההדפסה ל-`assets/print/kitchen/`. אם העומק של העמוד משתנה, מעדכנים את `data-root` ב-`index.html` ואת נתיבי `../`.
3. תגיות שיתוף (OG) בראש `index.html`: `og:url`, `og:title`, `og:description`, `og:image` (וכפילותם ב-`twitter:`) ייחודיים לפעילות, בכתובות מוחלטות של GitHub Pages. תמונת השיתוף היא `assets/img/kitchen/<פעילות>/og.jpg` (1200×630): תמונת ה-hero בלי חיתוך ובלי עיוות, על רקע מטושטש של אותה תמונה. תמונת השיתוף הכללית של האתר אינה משתנה.
4. כרטיס חדש ב-`creative-kitchen/index.html` (בפריסה `cards cards--pair`, לא `cards--solo`; עם יותר משני כרטיסים מתאימים את הפריסה לפי `site.css`) ופריט ב-`HG.menu` (`site-config.js`). לא מוסיפים תגיות "חדש" בכרטיסים. מעדכנים גם את תיאור ה-meta של `creative-kitchen/index.html`.
5. `node tests/kitchen.e2e.js` (מוסיפים את הפעילות למערך `ACTS` ולקבועים בראש הקובץ) ו-`node tests/nav.e2e.js` (עדכון רשימת העמודים ומספר קישורי התפריט).

**הוספת תת-מדור או חג:** תיקייה חדשה לצד `creative-kitchen/` (או `kitchen/<חג חדש>/`), העתקה של `index.html` של תת-המדור, כרטיס בעמוד הראשי של המדור ופריט בתפריט. תוכן הפעילות נשאר ב-JSON; הניסוחים בו הם המקור, והעמוד אינו מכיל עותק שלהם.
**בטיחות:** השדה `safety` ב-JSON מוצג בתיבה קטנה לפני השלבים. כותבים בו הנחיה ענינית ותמציתית (משפט או שניים), בלי הסתייגויות מיותרות.
**סימונים:** סימון מצרכים ושלבים הוא למעקב בלבד: לא נשמר (נאפס ברענון), לא נשלח ולא מונע התקדמות. השלבים אף פעם לא מוסתרים.
**הדפסה:** הכפתור פותח את ה-PDF המצורף כמות שהוא בלשונית חדשה (ומשם מדפיסים), ולצידו כפתור הורדה (שם קובץ לטיני). אין צילום מסך של העמוד.

## תפריט הניווט והוספת חג או מדור
התפריט נבנה מ-`HG.menu` בראש `assets/js/site-config.js`, בלי שנה בשמות. חג חדש: אובייקט חדש ב-`HG.menu` עם `children` משלו. מדור או תת-מדור: פריט ב-`children` עם `href` יחסי לשורש האתר ו-`icon` מתוך `HG.icons`.
מוסיפים רק מה שיש לו תוכן פעיל. אין צורך לגעת בעמודים: תפריט, סימון העמוד הנוכחי ופתיחת הקבוצה מתעדכנים אוטומטית. עמוד תוכן חדש צריך את שלושת תגי הסקריפט (ראו למעלה).

## הוספת פעילות
1. תיקייה חדשה תחת תיקיית המדור, למשל `stories/<שם-הפעילות>/index.html` (מעתיקים עמוד פעילות קיים).
2. כרטיס חדש ב-`stories/index.html` שמפנה אליה.
3. דחיפה/מיזוג לענף `main`, שממנו מתפרסם האתר. הכתובת הראשית לא משתנה.

## הוספת מדור
תיקייה חדשה בשורש (`riddles/`, `lab/` וכו') עם `index.html`, ובעמוד הבית כרטיס חדש בתוך `<div class="cards">`.
מדורים שלא מוכנים אינם מופיעים באתר.

## עריכת מילים והסברים בתפזורת
המאגרים נמצאים בראש `stories/word-search/core.js`. כל מילה היא `W('מילה', 'הסבר קצר')`. מילה בלי הסבר מוצגת בלי הסבר.
אחרי שינוי מריצים `node tests/wordsearch.test.js`.

## הוספת חוברת חג
1. מריצים: `python3 tools/add-booklet.py קובץ.pdf --slug sukkot-5788 --title "חוברת סוכות לכל המשפחה" --holiday "סוכות תשפ״ח" --credit "שרי אייזנבך" --desc "תיאור קצר"`
   (דורש `pdftoppm` ו-Pillow). הסקריפט מעתיק את ה-PDF כמות שהוא, מפיק תמונות עמודים ושער, ובונה את עמוד העיון.
2. הסקריפט מדפיס קטע `<article class="booklet">`. מדביקים אותו בתוך `<div class="booklets">` בעמוד הבית (חוברות נוספות מוצגות זו מתחת לזו).
3. מריצים `node tests/booklet.e2e.js` (משנים בו את נתיב ה-PDF אם צריך). שם הקובץ להורדה צריך להיות באותיות לטיניות, כי שמות בעברית נשברים בהורדה.

## החנוכייה בעמוד הבית
הנרות נקבעים אוטומטית לפי התאריך העברי בישראל: לפני חנוכה רק השמש, בכל יום מספר הנרות כמספר היום (היום מתחלף בשקיעה), ואחרי חנוכה כולם דולקים.
החישוב דינמי (Intl עברי + שקיעה בירושלים), בלי תאריכים קבועים. תצוגה מקדימה: `/?date=2026-12-07` או `/?date=2026-12-07T18:00` (שעון ישראל).

## הוספת דף צביעה
1. מעתיקים קובץ PNG שחור-לבן (קווים שחורים ורקע לבן) אל `assets/coloring/`. מומלץ גם תמונה מקדימה קטנה (WebP, רוחב כ-520px) אל `assets/coloring/thumbs/`.
2. מוסיפים רשומה ל-`assets/coloring/pages.json`:
   `{ "id": "my-page", "file": "my-page.png", "thumb": "thumbs/my-page.webp", "title_he": "שם הציור", "difficulty": "קל", "category": "hanukkah" }`
   רמות הקושי המוכרות: קל, קל-בינוני, בינוני, בינוני-מתקדם, מתקדם. אין צורך לשנות קוד.
3. אם ציור מסוים דולף צבע דרך פער גדול בקו, יש שתי דרכים:
   - להוסיף לרשומה `"gapClose": 2` (סוגר פערים גדולים יותר מהציור עצמו), או
   - לצרף **מסכת גבולות** נפרדת ולהוסיף `"mask_file": "masks/שם.png"` (שחור 0 = מחסום, לבן 255 = שטח למילוי, באותן מידות כמו הציור). אז האיור מוצג ומודפס ללא שינוי (כולל החלקת קצוות), ואזורי המילוי נקבעים רק מהמסכה, בלי עיבוד נוסף. המסכה לא מוצגת לילד.
   הציור המקורי מוצג בשכבת multiply מעל הצבע, כך שהקווים תמיד מעל ולא נמחקים.
4. כשמחליפים תמונות קיימות, מעלים את `"version"` בראש `pages.json` כדי שהדפדפנים יטענו את הנכסים החדשים.
הציורים שנצבעו נשמרים במכשיר של כל ילד/ה בלבד (IndexedDB), בלי שום שליחה החוצה.

## מאפיית הסופגניות
העמוד `craft/bakery/index.html` בנוי ממודולים: כל פעילות היא `<section class="bk-module" data-module="...">`. יש מודול `game` (כרטיסי כניסה: המשחק ודפי ההדפסה) ומודול `print` (`id="print"`, דפים להדפסה).
הדפים הבודדים מוגדרים רק ב-`assets/bakery/manifest.json` (סדר, כיוון, נתיבי PDF ותצוגה מקדימה לשתי הגרסאות); הוספת דף נעשית שם, בלי שינוי קוד. אין לשנות את קובצי ה-PDF ב-`assets/bakery/print/`.

### בוחר צבע אישי משותף (`assets/js/color-picker.js` + `assets/css/color-picker.css`)
- משמש את "צבע שלי" במשחק המאפייה ואת "צבע משלי" בדפי הצביעה, במקום `<input type="color">`: בכרום לאנדרואיד בשפת מערכת עברית החלון המובנה מציג את הידיות הפוכות לפסי הצבע.
- חלונית `<dialog>` עם שלושה מחוונים (צבע, בהירות, עוצמה) שתמיד משמאל לימין, ותוויות קצה קבועות (כהה/בהיר, עדין/חזק). עדכון חי בזמן הזזה; "בחירה" מאשרת ו"ביטול"/Esc מחזירים את הצבע הקודם.
- שימוש: `HG.colorPicker.open({ value, title, onInput, onChange, onCancel })`. עמוד חדש שמשתמש בו צריך לטעון את שני הקבצים.

### המשחק "מעצבים סופגניות" (`craft/bakery/game/`)
- **שלוש שכבות קוד:** `core.js` – ליבה ללא DOM (סכמת הסופגנייה והמגש מתועדת בראש הקובץ, פקודות עריכה, ביטול/שחזור שבו גרירה שלמה = צעד אחד, פיזור, פריסת כלי ההגשה ודף הגזירה); `render.js` – טעינת איורים (WebP), צביעה דינמית לפי מיפוי בהירות עם מטמון LRU (שכבות, קישוטים צבועים, תמונות גדולות; מוגבל בכמות ובבתים), ציור, ותוצרים (PNG, תמונת מגש על התבנית, PDF); `game.js` – הממשק.
- **נכסים:** המקור הוא חבילת הגרפיקה (PNG). `python3 tools/bakery-game-assets.py <תיקיית game-assets>` מעתיק אותה ומפיק: WebP לכל שכבה (זה מה שנטען בדפדפן), מסכות `art/masks/ring-*.png` (פס הבצק המוזהב בציפויי הדונאטס, כדי שייצבע בצבע הבצק) ותמונות ממוזערות לבוררים. בסיסים וציפויים חולקים קנבס 600×600 – לא חותכים אותם. קישוט חדש = רשומה ב-`assets.json` (+ קובץ) והרצת הכלי.
- **צבעים:** צבעי בצק (`doughColors` ב-assets.json) וצבעי ציפוי (`COATING_COLORS` ב-core.js; צבע שיש לו איור מקורי משתמש בו, האחרים נצבעים מחדש). קישוטים שמותר לצבוע: `TINTABLE` ב-core.js.
- **פרטיות:** אין שמירה בשרת ואין שליחה. השם שמוקלד לתמונת המגש לא נשמר בשום מקום.
- **מסך העריכה:** הסופגנייה עומדת על "צלחת עבודה": החלק העליון של איור המעמד (`stand.png`) נחתך ונמוג (`PLATE` ב-core.js), בלי גרפיקה חדשה. גודל הסופגנייה מחושב לפי `STAGE_FIT` (core.js) כך שהבצק, הצלחת וכפתורי הפעולה נכנסים בבמה; בבמה רחבה (מחשב) כפתורי הפעולה עוברים לפינה. כשהמשחק נכנס בחלון הוא ממלא את גובהו, ואחרת הדף מיושר אליו בטעינה (רק אם לא גללו ואין `#`) ובנגיעה הראשונה. סרגל הקישוט (עם תוויות טקסט לכל כפתור) יושב נמוך, ועולה למעלה כשהוא עלול להסתיר את הקישוט הנבחר.
- **ביצועי גרירה:** בזמן גרירה או סיבוב של קישוט, כל מה שלא זז (צלחת, בצק, ציפוי ושאר הקישוטים) מצויר פעם אחת לשתי שכבות מוכנות (מתחת לקישוט ומעליו), ובכל פריים מציירים רק את הקישוט שזז (`paintDrag` ב-game.js, הפרמטר `part` של `drawDonut`). בדיקת ה-e2e מוודאת שהפריים זהה לציור הרגיל.
- **סידור בכלי ההגשה:** מתחת לכל סופגנייה מצויר צל מגע. בקופסה, סופגנייה מורמת רק כל עוד התחתית שלה נשארת מוסתרת: לכל היותר 25% ממנה מאחורי הדופן הקדמית (קו הדופן נקרא מהשקיפות של `box-front.png`), ולכל היותר 45% מאחורי סופגנייה שלפניה (`occlusionLift` ב-core.js). הקטנה כדי להיכנס לתא מוגבלת ל-15%, כדי לשמור על היחס בין הסוגים.
- **גודל פיזי בדף הגזירה:** רוחבי הבצק במ"מ (`GEOM` ב-core.js: עגולה 53, לב 46, דונאטס 53, מיני 31) נמדדו מדפי ההדפסה. ההדפסה צריכה להיות ב-100% (מופיע סרגל 5 ס"מ לבדיקה).
- **הרחבה עתידית – משחק ההזמנות:** לא מומש. נקודות החיבור: אותו `Editor` ואותה סכמה; `summarize(cat, state)` ב-core.js מחזיר תיאור יציב (צורה, בצק, ציפוי, ספירת קישוטים לפי מזהה וקטגוריה) לבדיקת התאמה להזמנה; בממשק אפשר להוסיף "מצב" נוסף לצד `editor`/`tray` (`setView`) ומודול נוסף בעמוד המאפייה, בלי לשנות את מבנה הסופגנייה.
- **בדיקות:** `node tests/bakery-game.test.js`, `node tests/bakery-game.e2e.js`, `node tests/bakery-game.perf.js`.
