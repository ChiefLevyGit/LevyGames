# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Levy Games — הנחיות פיתוח

פורטל משחקים משפחתי בעברית (RTL). **הפורטל עצמו ורוב המשחקים סטטיים טהורים:**
אין build, אין תלויות, אין שרת משלנו. הקוד מוגש כמו שהוא. **local-first:**
המשחקים עובדים רק מול האחסון המקומי. יש סנכרון **אופציונלי** לענן (Supabase)
לחשבון משפחתי, והוא מראה של המקומי ולא תחליף לו. ראו "חשבונות וסנכרון" למטה.

משחק שכן דורש build (React/Vite) מקבל טיפול נפרד — ראו "משחק עם build" למטה.

אתר חי: GitHub Pages (`chieflevygit.github.io/LevyGames/`) — נפרס מה-push, אין CI.

## פקודות

| מה | פקודה (מהשורש של הריפו, אלא אם צוין) |
|---|---|
| שרת מקומי לפורטל | `python -m http.server 8000` |
| התקנה למשחקי build | `cd src-games && npm install` (רק כאן) |
| build לכולם | `cd src-games && npm run build:all` |
| dev / build למשחק אחד | `cd src-games/<id> && npm run dev` / `npm run build` |
| פריסת cipher-rogue | `cd src-games/cipher-rogue && npm run build && npm run deploy` |
| lint | `npm run lint` (oxlint; קיים ב-`alfa-town`, `code-a-bot`) |
| ולידציית שלבים | `cd src-games/<id> && npm run validate` (בכל שלושת משחקי ה-build) |
| e2e | `npm run e2e` ב-`alfa-town`/`cipher-rogue`; `npm run e2e:portal` ב-`alfa-town` |
| ולידציית math-tower | `node scripts/validate-math-tower.mjs` (1000 seeds לכל קומה/מכונה) |
| בניית נתוני הפודקאסטים | `python scripts/podcasts/build_podcasts.py` → `podcasts/data/podcasts.json` |
| יצירת סאונד (ElevenLabs) | `node scripts/generate-sound.mjs --only a,b --out <dir>` — מפתח ב-`.env.local` |
| יצירת תמונה (Gemini) | `node scripts/gen-image.mjs --desc "..." --prompt "..." --ref a.png --out <path> [--dry-run]` — מפתח ב-`.env.local`, ledger ב-`Design.info/Design 2.0/_ledger.json`, לוח עלויות ב-`tools/cost-dashboard.html` |
| פרסום האווטרים לאתר | `python scripts/avatar-publish.py` → `assets/avatars/` (נכשל אם סט לא מסתכם ב-1,000) |
| ולידציית prophecy-maze | `node scripts/validate-prophecy-maze.mjs` (20 שלבים עד 7x7, כל שלב פתיר, כל המטבעות נגישים, טבלת המטבעות) |

אין framework בדיקות: "בדיקה" = סקריפט ולידציה או e2e של המשחק הרלוונטי.

### מודל לכל משימה (V2.0 דמויות ואביזרים)

- **Opus:** תכנון מבנה השכבות והעוגנים של האווטר.
- **Sonnet (ברירת מחדל):** כתיבת סקריפטים ועמודי ניסיון.
- **Haiku:** עבודה מכנית על תמונות (הסרת רקע, יישור, בדיקת גדלים) דרך ה-subagent `.claude/agents/asset-processor.md`.
- **תמונות:** `gemini-2.5-flash-image` ($0.039) לכל התמונות. Pro ($0.134) רק באישור של אלעד, לתמונה סופית מסוימת (`--allow-pro`).
- **תקציב קשיח 20 ש"ח** לכל ייצור התמונות. `gen-image.mjs` מסרב מעל 18 ש"ח ומזהיר מ-15.
`scripts/` בשורש = כלי נכסים אופליין (תמונות/סאונד/פודקאסטים), לא נטען באתר.

**math-tower** הוא משחק סטטי (בלי build) עם לוגיקה כבדה: `games/math-tower/js/floors.js`
מגדיר את הקומות לפי מסלול (`little`/`g3`), `generate.js` מחולל חידות מ-seed, ו-`machines/`
מצייר כל סוג מכונה. אחרי כל שינוי בקומות או במחולל — להריץ את הוולידציה. מפרט:
`Design.info/math-tower-gdd.md`.

**פינת הפודקאסטים ("Big Ears")** — `podcasts/` בשורש, דף סטטי שקורא את
`podcasts/data/podcasts.json`. הבחירה והקטגוריות ב-`PODCASTS` בתוך `build_podcasts.py`;
עטיפה מקומית ב-`podcasts/img/<id>.webp` גוברת על זו של ה-RSS.

---

## חוק ראשון: אין נגיעה ישירה ב-localStorage

לאף קובץ חדש אסור לקרוא ל-`localStorage` ישירות. **כל** שמירה עוברת דרך
שכבת האחסון, כי היא זו שמתייגת את המידע לפרופיל של מי שמשחקת.

```
js/local-store.js   הדרייבר היחיד שנוגע ב-localStorage. נקודת ההחלפה לעתיד.
js/profiles.js      רג'יסטרי הפרופילים (מי משחקת עכשיו)
js/storage.js       ה-API שכולם עובדים מולו
```

### שני משטחי גישה — לפי סוג הסקריפט

| סוג הקוד | איך ניגשים |
|---|---|
| `<script type="module">` | `import { read, write } from '../../js/storage.js?v=1'` |
| `<script>` קלאסי / bundle | דרך `js/levygames-bridge.js` |

הגשר לקוד קלאסי:
```html
<script src="../../js/levygames-bridge.js?v=1"></script>
```
```js
const LG = await window.LevyGames.ready;   // null אם הטעינה נכשלה
if (LG) { const saved = await LG.storage.read('myGame.v1', null); }
```
המשחק חייב לעבוד גם כש-`LG` הוא `null` — בלי שמירה, אבל בלי לקרוס.

### כל קריאות האחסון אסינכרוניות

```js
const saved = await read('myGame.v1', null);
await write('myGame.v1', { v: 1, level: 3 });
```

`await` נדרש גם כשזה נראה מיותר. זה לא סרך עודף: מאחורי השכבה יושב היום
`localStorage` סינכרוני, אבל אם יום אחד יהיה סנכרון בין מכשירים (serverless
+ DB), מחליפים את `js/local-store.js` בלבד — ואף משחק לא ישתנה. API סינכרוני
היה מכריח refactor של כל משחק מחדש.

`await` ברמת המודול עובד ב-`type="module"`, ולכן בדרך כלל אין צורך במבנה
מיוחד. בסקריפט קלאסי — `(async function boot() { ... }())` בסוף הקובץ.

### מה מתוייג-פרופיל ומה גלובלי

| מתוייג-פרופיל (`read`/`write`) | גלובלי (`readGlobal`/`writeGlobal`) |
|---|---|
| התקדמות, שיאים, משחק שמור, משימת היום | השתקת סאונד, רשימת משאלות |

הכלל: **התקדמות שייכת לילדה, העדפה שייכת למכשיר.** מעבר בין פרופילים לא
אמור להפעיל צליל בספרייה.

### שמות namespace

`read`/`write` מקבלים namespace שכולל את גרסת הסכמה של המשחק:
`'chess.v1'`, `'littleDetective.v1'`. הגרסה בשם המפתח ולא בתוך המידע, כדי
שהוולידציה של המשחק תישאר שלו. `write` מוסיף `savedAt` לאובייקטים; שדות
שהמשחק שולח (כולל `v` משלו) נשמרים בלי שינוי.

**הוולידציה היא של המשחק, לא של השכבה.** ראו `games/chess/js/storage.js`.

---

## חוק שני: חוזה ההתקדמות

הפורטל מציג התקדמות על כרטיסי המשחקים בלי להכיר אף משחק ספציפית. הוא
מסתמך על רקורד אחיד שכל משחק מדווח:

```js
await reportProgress('my-game', { kind: 'levels',  done: 7, total: 15 });  // פס התקדמות
await reportProgress('my-game', { kind: 'score',   best: 1240 });          // שיא
await reportProgress('my-game', { kind: 'session', hasSave: true });       // "יש משחק שמור"
```

שלושה כללים מחייבים:

1. **ה-`gameId` חייב להיות זהה ל-`id` ב-`js/games-data.js`.** זה מה שמחבר
   את ההתקדמות לכרטיס. לא תואם = הכרטיס פשוט לא יציג כלום, בשקט.
2. **הדיווח הוא נגזרת של מה שהמשחק כבר שומר — לא מצב חדש.** לקרוא ל-
   `reportProgress()` בדיוק באותה פונקציה שבה המשחק שומר, ומאותם נתונים.
   כל דיווח ממקום אחר יוצר מקור אמת שני, והוא יתנתק.
3. **`total` מגיע מהמשחק**, לא מקובץ הגדרות. אם נוסף שלב — הטוטאל מתעדכן
   לבד.

ב-`js/games-data.js` אפשר להוסיף `progressUnit: 'תיקים'` כדי לשנות את מה
שנכתב ליד הפס (ברירת מחדל: `'שלבים'`).

---

## וידאו על כרטיס

כרטיס יכול להציג קליפ קצר במקום האמוג'י. שני שדות ב-`js/games-data.js`
(`poster` לבד = תמונה קבועה; `video` תמיד יחד עם `poster`):

```js
video: 'assets/cards/<id>.mp4',
poster: 'assets/cards/<id>.webp',
```

מה קורה אז: הפאנל גדל מרצועה של 96px לבאנר **2:1** (רק בכרטיסים כאלה —
השאר לא זזים), והאמוג'י מוחלף בוידאו.

### כללים לא ניתנים לוויתור

- **מושתק, בלולאה, `playsinline`.** בלי שלושתם הדפדפן לא יפעיל autoplay,
  וב-iOS הסרטון ייפתח במסך מלא.
- **`preload="none"` + `data-src`.** הקובץ יורד רק כשהכרטיס נכנס למסך
  (`IntersectionObserver` ב-`js/hub.js`), ונעצר כשהוא יוצא. חצי מגה שלא
  נטען סתם בדף הבית, ובלי לשרוף סוללה על כרטיס שאף אחד לא רואה.
- **פוסטר חובה.** הוא מה שרואים לפני שהוידאו יורד, אם autoplay נחסם, בדפדפן
  בלי `IntersectionObserver`, וכשהמשתמשת ביקשה **צמצום תנועה** במערכת
  ההפעלה — במקרה הזה הוידאו כלל לא יורד.
- **דקורטיבי:** `aria-hidden="true"` ו-`tabindex="-1"`. שם המשחק כבר
  בכותרת; הוידאו לא מוסיף מידע ולא צריך להיות בסדר ה-Tab.
- **בלי פס אודיו.** הוא חייב להיות מושתק ממילא, והוא ~150KB מבוזבזים.

### איך מייצרים

מאסטרים חדשים נכנסים ל-`assets/Intros/<id>.mp4`, **מוחרג מגיט** (מגובה
מקומית). המאסטר הישן של אלפא־טאון נשאר ב-`src-games/alfa-town/art-src/`
כי כבר היה בהיסטוריה. בדקו תמיד את פריים הכותרת: בסוף המאסטר של הבלשית
כתוב "ALFA DETECTIVE", ולכן הפוסטר שלה נלקח מ-t=1s. הקובץ שנפרס הוא גזירה מוקטנת
ב-`assets/cards/` (הפורטל צורך אותו — לכן `assets/` בשורש, לפי חוק הנכסים).

```bash
SRC=src-games/alfa-town/art-src/Intro_for_alfatown.mp4
# crop ל-2:1 (חותך שמיים מלמעלה ומדרכה מלמטה), 640px, בלי אודיו
ffmpeg -i "$SRC" -an -vf "crop=1280:640:0:40,scale=640:320" \
  -c:v libx264 -profile:v main -pix_fmt yuv420p -crf 30 -preset slow \
  -movflags +faststart assets/cards/alfa-town.mp4
# פוסטר = הפריים האחרון (בדרך כלל כרטיס הכותרת)
ffmpeg -sseof -0.15 -i "$SRC" -vframes 1 \
  -vf "crop=1280:640:0:40,scale=640:320" -q:v 78 assets/cards/alfa-town.webp
```

**לבדוק את הקרופ בעיניים לפני שמקבעים.** 1280×720 שנדחס לרצועה של 96px
חותך את הלוגו לשניים — זו הסיבה שהפאנל גדל ל-2:1 מלכתחילה.

יעד משקל: **מתחת ל-600KB לקליפ.** דף הבית הוא הדבר הראשון שנטען.

---

## חוק שלישי: נתיבים

- **בתוך תיקיית משחק — נתיבים יחסיים בלבד:** `../../assets/og.png`,
  `../../js/storage.js`. אף פעם לא נתיב מוחלט. זה מה שמאפשר לאתר לרוץ גם
  בתת-נתיב (GitHub Pages) וגם בשורש דומיין (Vercel/Netlify) בלי שינוי.
- **היוצא מן הכלל היחיד: `404.html`.** הוא מוגש מכל כתובת שגויה שהוקלדה,
  ולכן נתיב יחסי בו ייפתר מול תיקייה שגויה. שם — ורק שם — נתיב מוחלט.
- **תגיות `og:url` / `canonical`** חייבות להיות מוחלטות (דרישת Open Graph).
  להעתיק מדף קיים ולעדכן את הנתיב.
- **case-sensitivity:** שם קובץ/תיקייה בהפניה חייב להתאים בדיוק לאותיות
  הגדולות והקטנות שבדיסק. Windows סולח, שרת האירוח לא. `Images/ship.png`
  ו-`images/ship.png` הם שני דברים שונים בייצור.

### צליל

`js/sfx.js` הוא המקום היחיד שמכיר איפה קבצי הצליל יושבים ואיך הם נקראים.
הוא פותר נתיבים מול עצמו (`import.meta.url`), ולכן עובד מכל עומק:

```js
import { jdSound, localSound, play } from '../../js/sfx.js?v=1';
const tap = jdSound('Cursor - 1', 0.45);   // מחבילת JDSherbert
const win = localSound('level-up.mp3', 0.6); // קובץ בודד ב-assets/
play(tap);
```
בסקריפט קלאסי — `LG.sfx.jdSound(...)` דרך הגשר.

**לא לבנות נתיב לקובץ צליל ביד.** שחמט ו-Space Invaders מוחרגים — לשניהם
מערכת סאונד ייעודית משלהם (ראו `Design.info/sound-mapping.md`).

---

## משחק עם build (React/Vite)

**המקור חייב לשבת בריפו, תחת `src-games/<id>/`.** לא בתיקייה אחות, לא
בתיקיית אב, לא "בצד". מי שמשאיר מקור בחוץ ומעתיק רק את ה-`dist` פנימה
משיג פריסה שעובדת ומקור שלא מגובה בשום מקום.

```
src-games/<id>/     המקור (React + Vite) — עולה לגיט
games/<id>/         תוצר ה-build — עולה לגיט, זה מה שמוגש
```

כרגע שלושה כאלה: `code-a-bot`, `alfa-town` ו-`cipher-rogue` (לאחרון יש `npm run deploy`
שמבצע את המחיקה וההעתקה בפקודה אחת).

### workspace אחד + `game-kit`

`src-games/` הוא שורש npm workspace. **התקנה אחת בלבד, מתוך `src-games/`:**
```bash
cd src-games && npm install      # לא בתוך תת-פרויקט - שם זה יוצר node_modules כפול
```
יש `node_modules` ו-`package-lock.json` יחידים ב-`src-games/`. כל משחק עדיין נבנה
ונפרס בנפרד (`cd src-games/<id> && npm run build`), ו-`npm run build:all` בונה את כולם.
משחק חדש נוצר כתיקייה ב-`src-games/<id>/` ונקלט אוטומטית (הגלוב `*`).

**`src-games/packages/game-kit`** (`@levygames/game-kit`) - קוד משותף למשחקי ה-build.
מקור TS בלבד, בלי build משלו; כל משחק מקמפל אותו עם ה-tsconfig שלו, ולכן הקוד שם
חייב לעבור `strict`, בלי `enum`, עם `import type`, ובלי סיומות בייבוא יחסי.
כרגע בפנים: **מתאם הפורטל** (`createSaveStore`, `createMuteStore`) - הגשר, ה-fallback
ל-localStorage, דיווח ההתקדמות והשתקה. הוולידציה (`sanitize`) נשארת של כל משחק.
```ts
import { createSaveStore } from '@levygames/game-kit';
```
ב-`package.json` של המשחק: `"dependencies": { "@levygames/game-kit": "*" }` (בלי
`workspace:*` - npm לא תומך). אל תוסיפו לקיט משהו עד שהכפילות הופיעה בפועל בשני
משחקים. **מפתחות האחסון (`namespace`, `fallbackKey`) הם חוזה מול מה שכבר שמור אצל
הילדות - לא משנים בלי מיגרציה.**

בדיקות e2e של המשחקים מצפות ל-`chromium-1243`; אם חסר, `CHROMIUM=<path-to-chrome.exe>`.
הכרטיסים בפורטל נמצאים ב-`games.html` ולא ב-`index.html`.

`node_modules/` ו-`dist/` של תת-הפרויקט מוחרגים ב-`.gitignore`.
**התוצר שנפרס ל-`games/<id>/` כן עולה לגיט** — הוא מה שהאתר מגיש.

תהליך עדכון:
```bash
cd src-games/<id>
npm run build
rm -rf ../../games/<id>/assets     # שם הבנדל כולל hash - למחוק את הישן
cp -r dist/. ../../games/<id>/
```
בלי המחיקה נשארים בנדלים מתים ב-`games/<id>/assets/` לנצח.

### מלכודת: Vite "מאמץ" קבצים משותפים עם הפורטל

מכיוון שהמקור יושב בתוך הריפו, `../../` בתוך `index.html` נפתר לקבצים
אמיתיים — ו-Vite מעתיק אותם לתיקיית ה-`assets` של המשחק. זה משכפל נכסים,
וגרוע מזה: עותק של `manifest.webmanifest` בתוך `games/<id>/assets/` מקבל
`scope` של התיקייה ההיא (ה-manifest של הפורטל יחסי), ושובר את ה-PWA.

**הפתרון הקיים:** התוסף `portalSharedLinks` ב-`vite.config.ts` מזריק את
תגי ה-`manifest` וה-`apple-touch-icon` ב-`order: 'post'`, אחרי שלב פתרון
הנכסים, כך ש-Vite לא נוגע בהם. כל קישור חדש לקובץ משותף עם הפורטל צריך
לעבור באותה דרך.

תג ה-`<script>` של הגשר (`../../js/levygames-bridge.js`) דווקא עובר בשלום —
Vite רק מזהיר שהוא לא יכול לארוז סקריפט קלאסי, ומשאיר אותו כמו שהוא.

### קוד ב-`Design.info/` — לא

`Design.info/` מוחרג מגיט, ולכן כל קובץ קוד שם **לא מגובה**. סקריפטים
שימושיים (ולידציה, חיתוך נכסים, e2e) הולכים ל-`scripts/` בתוך תת-הפרויקט
ומחווטים ל-`package.json`. ב-`Design.info/` נשארים רק tasks והערות.

---

## חוק רביעי: נכסים — היברידי

| איפה | מה |
|---|---|
| `assets/` בשורש | מה שהפורטל צורך, או שיותר ממשחק אחד צורך: צלילי UI, אייקונים, `og.png` |
| `games/<id>/` | מה שרק המשחק הזה צורך: תמונות, ספרייטים, נתונים |

**אין לרכז נכסי משחקים לתיקייה מרכזית.** תיקיית המשחק היא יחידת הניידות —
אפשר למחוק, להעתיק או לבנות משחק מחדש בלי לגעת בכלום. ריכוז יוצר namespace
גלובלי שדורש תיאום, ומחיקת משחק הופכת לניחוש אילו קבצים נשארו יתומים.

---

## חוק חמישי: Cache-busting

לכל קובץ CSS/JS מצורף `?v=N` — גם בתגיות `<link>`/`<script>` וגם בשורות
ה-`import` בתוך המודולים. **כשמשנים קובץ — מעלים את המספר בכל מקום שמייבא
אותו:**

```bash
grep -rn "?v=" --include=*.html --include=*.js .
```

---

## עברית ו-RTL

- `<html lang="he" dir="rtl">`.
- בעיצוב: `inset-inline-start` ולא `left`, `margin-inline` ולא
  `margin-left/right`.
- **כל הצגה של קלט משתמש — `textContent`, לא `innerHTML`.** שם פרופיל,
  רעיון מרשימת המשאלות. ראו `js/wishlist.js`.
- לוח משחק שחייב להיות משמאל לימין (שחמט) — `direction: ltr` על המכל שלו.

---

## להוסיף משחק חדש

1. תיקייה `games/<id>/` עם `index.html` ו-`instructions.html`.
2. להעתיק מדף משחק קיים: בלוק ה-`<meta>`/Open Graph,
   `<link rel="manifest">`, `apple-touch-icon`.
3. אובייקט אחד ל-`js/games-data.js` — ה-`id` שם הוא ה-`gameId` בדיווח.
4. אחסון דרך `js/storage.js` (או הגשר), ו-`reportProgress()` באותו מקום
   שבו המשחק שומר.
5. להעלות `?v=` בכל מה שנגעת בו.

בדיקה שהכל התחבר: לשחק שלב אחד, לחזור לפורטל, ולראות שההתקדמות מופיעה על
הכרטיס. אם לא — כמעט תמיד ה-`id` לא תואם.

---

## פיתוח מקומי

מודולי ES לא נטענים מ-`file://`, צריך שרת:

```bash
python -m http.server 8000     # מהשורש של LevyGames/
```

זו גם סימולציה של אירוח בשורש דומיין (Vercel/Netlify).

---

## סטטיסטיקות והישגים

`stats.v1` (מתוייג-פרופיל) הוא **נגזרת**, ואף משחק לא כותב אליו:
- **זמן ומספר כניסות:** `js/playtime.js`. `storage.js` טוען אותו אוטומטית בכל
  דף תחת `games/<x>/`, ולכן משחק חדש נספר בלי קוד. נספר רק זמן שבו הטאב גלוי
  והיה קלט בשתי הדקות האחרונות. זיהוי המשחק לפי תיקייה מול `playUrl` ב-`games-data.js`.
- **שיאים ("רגעים גדולים"):** בתוך `reportProgress()`. כש-`best` או `done` עולים,
  נרשמת רשומה. זה עוד סיבה לדווח רק מהמקום שבו המשחק שומר (חוק שני).
- **כל עדכון עובר דרך `updateStats()`** ב-`storage.js`: זה תור, כי השעון והדיווח
  כותבים לאותו מפתח. לא לכתוב ל-`stats.v1` עם `write` ישיר.

הישגים (`js/achievements.js`) הם **פונקציה טהורה** מעל התקדמות + stats. אין להם
מצב שמור, חוץ מ-`achievements.seen.v1` (מה כבר חגגנו). להוסיף הישג = שורה ב-`DEFS`.
הדף עצמו: `stats.html` + `js/stats-page.js`.

צלילי הפורטל מסונתזים (`js/synth.js`) ולא קבצים. ההשתקה נשמרת במפתח הגלובלי
`sound.muted`, משותף עם אלפא־טאון.

---

## אווטרים וחנות הדמויות (V2.0)

```
js/avatar-view.js     מנוע השכבות (ציור בלבד). החנות, המבוך ועמוד הניסיון - כולם דרכו
js/avatar-state.js    avatar.v1: מי הדמות ומה היא לובשת. משחקים קוראים, רק החנות כותבת
js/avatar-wallet.js   wallet.v1: מטבעות ומה קנוי
js/coin-rules.js      כמה שווה כל שלב. פונקציות טהורות
```

- **אסור למשחק לכתוב לארנק.** הוא מדווח `reportProgress()`, והארנק משלם בכניסה לחנות.
- **רק משחק שעבר לעיצוב של הדמויות מזכה במטבעות** (החלטת אלעד). משחק מזכה = שורה
  ב-`LEVEL_RULES`. בלי שורה: 0. כרגע רק `prophecy-maze` (102 על כל 20 השלבים).
- **משחק ותיק שמתחיל לזכות לא משלם על שלבים ישנים** (החלטת אלעד). הגרסה המזכה שומרת
  פעם אחת, בפתיחה הראשונה, כמה שלבים כבר היו גמורים, ומדווחת את זה בכל
  `reportProgress` בשדה `payFrom`. בלי השדה המשחק לא משלם כלום. משחק חדש לגמרי: `isNew: true`.
- **במבוך, כל מה שתלוי בכיוון על המסך עובר דרך `ground()` / `depth()` / `onScreen()`** ב-`board.js`,
  כי הלוח מסתובב. לא לחשב מקום או סדר הסתרה מ-`x + y` ישירות. ציורי `*-top.webp` הם
  האבן במבט מלמעלה, נבנים ב-`Design.info/Design 2.0/maze/topview.py`.
- **משחק שיורד מהפורטל** עובר מ-`GAMES` ל-`RETIRED_GAMES`, כדי שדף השיאים ימשיך להציג את שמו.
- **`assets/avatars/` נבנה, לא נערך ביד.** המקור ב-`Design.info/Design 2.0/<דמות>/`.
- **אסור לשנות `id` של פריט** - הוא שמור בארנקים.

---

## חשבונות וסנכרון

אופציונלי. כשהקובץ `js/supabase-config.js` ריק, אין כפתור התחברות והכל מקומי.
ההגדרה: `supabase/README.md`.

```
js/auth.js         התחברות (Google / אימייל+סיסמה). ה-SDK נטען מ-CDN רק כשצריך
js/cloud-sync.js   מאזין ל-onChange של local-store, דוחף ומושך טבלת kv אחת
js/account-ui.js   הכפתור 👤 והחלון: התחברות, מי משחקת, הוספת פרופיל
supabase/schema.sql  הטבלה + RLS
```

כללים:
- **חשבון = ההורה. פרופילים = הבנות, בתוכו.** חשבון לא מחליף פרופיל.
- **משחקים לא יודעים שיש ענן.** הם כותבים דרך `storage.js`, ומשם ל-`local-store.js`,
  וזה מודיע לסנכרון. אסור לייבא את `cloud-sync` ממשחק.
- **מה מסתנכרן:** כל `levygames.*`, חוץ מ-`sound.muted`, `ldMuted`,
  `migrated.v1` ודלי ה-`guest`. `activeId` ברג'יסטרי נשאר של המכשיר.
  העדפת מכשיר חדשה? להוסיף אותה ל-`LOCAL_ONLY` ב-`cloud-sync.js`.
- **המפתחות של הסנכרון עצמו** (`lgauth.session`, `lgsync.meta`) נמצאים בכוונה
  מחוץ ל-`levygames.`, כדי שלא יסתנכרנו בעצמם.
- **קונפליקט:** `*.stats.v1` ו-`*.progress.*` ממוזגים (max/union). בכל השאר
  מנצחת הכתיבה האחרונה. מפתח חדש שצריך מיזוג חכם: פונקציה ב-`resolve()`.
- **מזהה פרופיל חדש הוא `p_<random>`**, כדי ששני מכשירים לא ייצרו את אותו `p1`.
  פרופילים עם אותו שם בשני מכשירים ממוזגים לאחד.

---

## מה שאין כאן, ולמה זה חשוב

בלי התחברות הכל ב-`localStorage` של הדפדפן. כלומר:
- אותה ילדה בטאבלט ובלפטופ = שתי התקדמויות נפרדות
- ניקוי היסטוריה מוחק הכל
- Safari ב-iOS מוחק `localStorage` של אתר שלא ביקרו בו 7 ימים

החשבון המשפחתי פותר את שלושתם.

**פרופילים עדיין לא חשבונות.** אין סיסמה, וכל אחת יכולה לבחור כל פרופיל.
גם לשונית "להורים" בדף ההישגים היא "דלת סגורה" (דורשת חשבון מחובר), לא גבול
הרשאות: הנתונים יושבים במכשיר ממילא.
