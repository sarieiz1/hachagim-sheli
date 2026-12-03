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
assets/css/site.css         העיצוב המשותף     assets/css/game.css, guardians.css  עיצוב המשחקים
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
