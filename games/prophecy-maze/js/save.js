// השמירה של המשחק + חוזה ההתקדמות. המטבעות עצמם: הארנק משלם לפי done (js/coin-rules.js בשורש).
import { read, write, reportProgress } from '../../../js/storage.js?v=2';

export const GAME_ID = 'prophecy-maze';
const NS = 'prophecyMaze.v1';

const empty = () => ({ v: 1, done: 0, stars: {} });

// done = כמה שלבים ברצף הושלמו. השלבים נעולים לפי הסדר, ולכן מספר אחד מספיק,
// ו"בונוס אחרי שלב 4" הוא באמת שלב 4.
export async function loadSave(levels) {
  const raw = await read(NS, null);
  if (raw?.v !== 1) return empty();
  const save = empty();
  save.done = Math.max(0, Math.min(levels.length, Math.floor(Number(raw.done) || 0)));
  for (const lv of levels) {
    const n = Math.floor(Number(raw.stars?.[lv.id]) || 0);
    if (n > 0) save.stars[lv.id] = Math.min(n, lv.stars.length);
  }
  return save;
}

// מחזיר true אם השלב הושלם בפעם הראשונה (רק אז מגיעים מטבעות)
export async function completeLevel(save, levels, levelId, starCount) {
  const first = levelId === save.done + 1;
  if (first) save.done = levelId;
  save.stars[levelId] = Math.max(save.stars[levelId] || 0, starCount);
  await write(NS, { v: 1, done: save.done, stars: save.stars });
  await reportProgress(GAME_ID, { kind: 'levels', done: save.done, total: levels.length });
  return first;
}
