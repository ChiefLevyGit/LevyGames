# Levy Games

פורטל המשחקים המשפחתי של משפחת לוי. אתר סטטי, בעברית (RTL), בלי תלויות ובלי שלב build.

**חי כאן:** https://chieflevygit.github.io/LevyGames/

---

## המשחקים

| משחק | תיאור | נתיב |
|------|-------|------|
| ♞ ממלכת הקסמים - שחמט | מנוע שחמט מלא (הצרחה, אכילת דרך, הכתרה, שח/מט/פט ותיקו), נגד המחשב, או מצב חופשי בלי חוקים. עם ביטול מהלך, שמירת משחק ומשחק במקלדת. | `games/chess/` |
| 🃏 משחק המשימות | 54 משימות מצחיקות לגילאי 5-6. מצב הגרלה (לא צריך כלום) ומצב חפיסה (עם קלפים אמיתיים). | `games/tasks/` |
| 👾 פולשי החלל | קרב חלל קלאסי: מגנים, ניקוד ושיא אישי. | `games/spaceinvaders/` |
| 🕵️‍♀️ הבלשית הקטנה | 10 תיקי חידות היגיון לגילאי 6-10, עם ארגז כלים שנפתח לפי סוג התיק. | `games/Little-detective-new/` |
| 🏰 מבוך הטירה | חשיבה תכנותית: כותבים רצף צעדים, והדמות מחנות הדמויות מגשימה אותו. 20 שלבים. המשחק היחיד שמזכה כרגע במטבעות. החליף בפורטל את מבוך הפקודות (`games/code-a-bot/`, נשאר בריפו בלי קישור). | `games/prophecy-maze/` |
| 🐈‍⬛ פורצת הצללים הקטנה | חשבון לכיתות ב'-ד': עשר כספות, דורכים רק על אבנים שמתאימות לחוק (זוגיים, כפולות, מחלקים, השלמה ל-100). build של Vite. | `games/cipher-rogue/` |

---

## פרופילים והתקדמות

לאתר יש פרופיל אחד לכל מי שמשחקת במכשיר. בכניסה הראשונה בוחרים שם ודמות,
וכל שמירה מתויגת אליו (`levygames.<profileId>.<namespace>`). ההתקדמות מוצגת
על כרטיסי המשחקים ב-`games.html`.

```
js/local-store.js   הדרייבר היחיד שנוגע ב-localStorage
js/profiles.js      רג'יסטרי הפרופילים
js/storage.js       ה-API שכל המשחקים עובדים מולו (אסינכרוני)
js/page-players.js  מסך "איך קוראים לך?" + המיגרציה מהשמירות הישנות
js/levygames-bridge.js  אותה שכבה, ל-<script> קלאסי ול-bundle של Vite
```

**אין DB ואין backend** — הכל ב-`localStorage` של הדפדפן. כלומר: אותה ילדה
בטאבלט ובלפטופ = שתי התקדמויות נפרדות, וניקוי היסטוריה מוחק הכל.

---

## הוספת משחק חדש

1. צרו תיקייה תחת `games/<id>/` עם `index.html` ו-`instructions.html`.
2. הוסיפו אובייקט אחד ל-`js/games-data.js`:

```js
{
  id: 'my-game',                  // חייב להיות זהה ל-gameId בדיווח ההתקדמות
  card: { name: 'שם קצר', topic: 'חשבון', level: 1, colors: ['#F4C86A', '#B98A2F', '#FBE1A6'], hero: 'witch' },
  emoji: '🎯',
  name: 'שם המשחק',
  description: 'משפט אחד שמסביר מה עושים.',
  playUrl: 'games/my-game/index.html',
  instructionsUrl: 'games/my-game/instructions.html',
  playLabel: 'שחקי עכשיו!',       // אופציונלי
  tags: ['חד-שחקן', 'גילאי 6-10'], // אופציונלי
  gradient: ['#93C5FD', '#6EE7B7'],// אופציונלי - רקע פאנל האייקון
  progressUnit: 'תיקים',           // אופציונלי - ברירת מחדל 'שלבים'
  badge: 'חדש!',                   // אופציונלי
  video: 'assets/cards/x.mp4',     // אופציונלי - קליפ 2:1 במקום האמוג'י
  poster: 'assets/cards/x.webp',   // חובה אם יש video
}
```

3. ההב בונה את הכרטיס לבד.

### צ'קליסט לפני שמסיימים

- [ ] אפס קריאות ישירות ל-`localStorage` — הכל דרך `js/storage.js` או הגשר
- [ ] כל קריאות האחסון עם `await`
- [ ] `reportProgress()` נקרא באותו מקום שבו המשחק שומר, עם אותו `id`
- [ ] נתיבים יחסיים בלבד (`../../assets/...`), והאותיות הגדולות/קטנות מדויקות
- [ ] בלוק `<meta>`/Open Graph, `manifest` ו-`apple-touch-icon` הועתקו מדף קיים
- [ ] `?v=` הועלה בכל מקום שמייבא קובץ שנגעתם בו

**הפירוט המלא והמחייב: [`CLAUDE.md`](CLAUDE.md).**

---

## מבנה

```
index.html                 ההב
404.html                   דף שגיאה (מוגש אוטומטית; הנתיבים בו מוחלטים בכוונה)
manifest.webmanifest       הוספה למסך הבית
shell.css, portal.css      העיצוב: מעטפת משותפת, ודפי הפורטל
CLAUDE.md                  הנחיות הפיתוח המחייבות
assets/                    צלילי UI, אייקונים, תמונת שיתוף (og.png)
js/games-data.js           רשימת המשחקים - המקום היחיד שצריך לערוך
js/portal.js               המעטפת המשותפת; js/page-*.js - מודול לכל דף
js/storage.js              שכבת האחסון - כל שמירה באתר עוברת דרכה
js/sfx.js                  שכבת נכסי הצליל (נתיבים מול import.meta.url)
games/<id>/                משחק עצמאי, כולל הנכסים הייחודיים שלו
src-games/<id>/            מקור של משחק שדורש build (Vite); התוצר נפרס ל-games/<id>/
```

### משחק עם build

שלושה משחקים הם פרויקטי Vite. `games/<id>/` שלהם הוא **תוצר build, לא מקור**:

| מקור | נפרס ל |
|---|---|
| `src-games/code-a-bot/` | `games/code-a-bot/` |
| `src-games/alfa-town/` | `games/alfa-town/` |
| `src-games/cipher-rogue/` | `games/cipher-rogue/` (`npm run deploy`) |

```bash
cd src-games/<id>
npm run build
rm -rf ../../games/<id>/assets     # שם הבנדל כולל hash - למחוק את הישן
cp -r dist/. ../../games/<id>/
```

`node_modules/` ו-`dist/` של תת-הפרויקט לא עולים לגיט; המקור והתוצר הנפרס כן.
פרטים ומלכודות: [`CLAUDE.md`](CLAUDE.md).

---

## Cache-busting

GitHub Pages מגיש עם `Cache-Control: max-age=600`, כך שמשתמשת שכבר ביקרה עלולה לקבל CSS/JS ישנים אחרי עדכון. לכן לכל קובץ CSS/JS מצורף `?v=N` - גם בתגיות `<link>`/`<script>` וגם בשורות ה-`import` בתוך המודולים.

**כשמשנים CSS או JS - מעלים את המספר בכל המקומות:**

```bash
grep -rn "?v=" --include=*.html --include=*.js .
```

---

## פיתוח מקומי

צריך שרת מקומי - מודולי ES לא נטענים מ-`file://`:

```bash
python -m http.server 8000
# ואז: http://localhost:8000/
```

---

## אייקונים ותמונת שיתוף

`assets/` נוצר מסקריפט Python (Pillow) שמצייר את הרקע הניאוני ואת הכיתוב.
כדי לייצר מחדש - ראו `Design.info/` (לא עולה לגיט).
