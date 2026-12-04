# החגים שלי

אתר סטטי (HTML/CSS/JS בלבד, ללא שרת, ללא בסיס נתונים, ללא איסוף מידע) המלווה את חוברות החג.
הכתובת הקבועה: https://sarieiz1.github.io/hachagim-sheli/

## מבנה
```
index.html                  עמוד הבית (חנוכה תשפ״ז)
stories/index.html          מדור "תגליות וסיפורים לחנוכה"
stories/story-order/        משחק סידור הסיפור (index.html + game.js)
stories/guardians-of-light/ משחק "מגיני האור – אתגר החשמונאים" (index.html + game.js)
assets/games/guardians/     הדמויות, הסלעים והרקע של המשחק
stories/word-search/        משחק "תפזורת האוצרות של חנוכה" (core.js: מילים, הסברים ויצירת לוחות; game.js: ממשק)
tests/wordsearch.test.js    בדיקות אוטומטיות ליצירת הלוחות: node tests/wordsearch.test.js
craft/index.html            מדור "פינת היצירה": גלריית דפי הצביעה (gallery.js, common.js)
craft/color/                מסך הצביעה: index.html, app.js (ממשק, זום, כלים), core.js (מנוע המילוי והזום, ניתן לבדיקה ב-Node)
assets/coloring/            דפי הצביעה (PNG), תמונות מקדימות (thumbs/) וקובץ pages.json שמגדיר את הגלריה
assets/css/craft.css        עיצוב הגלריה, מסך הצביעה וההדפסה
tests/coloring.test.js      בדיקות המנוע: node tests/coloring.test.js
tests/coloring.e2e.js       בדיקות דפדפן מלאות (Playwright): node tests/coloring.e2e.js
assets/css/site.css         העיצוב המשותף     assets/css/game.css, guardians.css, wordsearch.css  עיצוב המשחקים
assets/img/                 לוגו, איורים (SVG), תמונת שיתוף
qr/hachagim-sheli-qr.png    קוד ה-QR (מפנה לכתובת הראשית)
```

## הוספת פעילות
1. תיקייה חדשה תחת תיקיית המדור, למשל `stories/<שם-הפעילות>/index.html` (מעתיקים עמוד פעילות קיים).
2. כרטיס חדש ב-`stories/index.html` שמפנה אליה.
3. דחיפה לענף שממנו מתפרסם האתר. הכתובת הראשית לא משתנה.

## הוספת מדור
תיקייה חדשה בשורש (`riddles/`, `lab/` וכו') עם `index.html`, ובעמוד הבית כרטיס חדש בתוך `<div class="cards">`.
מדורים שלא מוכנים אינם מופיעים באתר.

## עריכת מילים והסברים בתפזורת
המאגרים נמצאים בראש `stories/word-search/core.js`. כל מילה היא `W('מילה', 'הסבר קצר')`. מילה בלי הסבר מוצגת בלי הסבר.
אחרי שינוי מריצים `node tests/wordsearch.test.js`.

## הוספת דף צביעה
1. מעתיקים קובץ PNG שחור-לבן (קווים שחורים ורקע לבן) אל `assets/coloring/`. מומלץ גם תמונה מקדימה קטנה (WebP, רוחב כ-520px) אל `assets/coloring/thumbs/`.
2. מוסיפים רשומה ל-`assets/coloring/pages.json`:
   `{ "id": "my-page", "file": "my-page.png", "thumb": "thumbs/my-page.webp", "title_he": "שם הציור", "difficulty": "קל", "category": "hanukkah" }`
   רמות הקושי המוכרות: קל, קל-בינוני, בינוני, בינוני-מתקדם, מתקדם. אין צורך לשנות קוד.
3. אם ציור מסוים דולף צבע דרך פער גדול בקו, אפשר להוסיף לרשומה `"gapClose": 2` (סוגר פערים גדולים יותר).
הציורים שנצבעו נשמרים במכשיר של כל ילד/ה בלבד (IndexedDB), בלי שום שליחה החוצה.
