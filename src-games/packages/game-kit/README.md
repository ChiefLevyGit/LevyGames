# @levygames/game-kit

קוד משותף למשחקי ה-build (`src-games/*`). מקור TS בלבד, בלי build משלו: כל משחק
מקמפל אותו עם ה-`tsconfig` שלו. לכן הקוד כאן חייב לעבור `strict`, בלי `enum`,
עם `import type`, ובלי סיומות בייבוא יחסי.

## מה בפנים
- `portal.ts` - מתאם הפורטל: `createSaveStore` (התקדמות + דיווח), `createMuteStore`.

## שימוש במשחק חדש
ב-`package.json` של המשחק: `"dependencies": { "@levygames/game-kit": "*" }`, ואז
`npm install` מ-`src-games/`.

```ts
import { createSaveStore, createMuteStore } from '@levygames/game-kit';

export const saves = createSaveStore<MySave>({
  gameId: 'my-game',            // = id ב-js/games-data.js
  namespace: 'myGame.v1',
  fallbackKey: 'mygame:v1',
  sanitize: (raw) => /* הוולידציה של המשחק */ raw as MySave,
});
await saves.save(data, { kind: 'levels', done: 3, total: 10 });
```

## מה לא כאן (בכוונה)
מנוע צלילים, אנימציה, UI: עדיין לא הוכח שמשחק שני צריך את אותו הדבר. מוסיפים
לכאן רק אחרי שהכפילות הופיעה בפועל בשני משחקים.
