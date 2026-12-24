// השמירה + חוזה ההתקדמות. המשחק לא כותב לארנק: הארנק משלם לפי done (js/coin-rules.js).
import { read, write, reportProgress } from '../../../js/storage.js?v=2';

export const GAME_ID = 'math-quiz';
const NS = 'mathQuiz.v1';

// solved = נפתרו נכון, missed = שתי טעויות ומחכות לתיקון, current = השלב הבא בתור,
// tried = שאלה שכבר טעתה בה פעם אחת (כדי שרענון לא ייתן ניסיונות בלי סוף)
export async function loadSave(questions) {
  const raw = await read(NS, null);
  const save = { v: 1, solved: [], missed: [], current: 1, tried: null };
  if (raw?.v !== 1) return save;
  const ids = new Set(questions.map((q) => q.id));
  const clean = (list) => [...new Set(Array.isArray(list) ? list.filter((id) => ids.has(id)) : [])];
  save.solved = clean(raw.solved);
  save.missed = clean(raw.missed).filter((id) => !save.solved.includes(id));
  save.current = Math.max(1, Math.min(questions.length + 1, Math.floor(Number(raw.current) || 1)));
  if (ids.has(raw.tried?.id)) save.tried = { id: raw.tried.id, choice: String(raw.tried.choice ?? '') };
  return save;
}

async function persist(save, total) {
  await write(NS, { v: 1, solved: save.solved, missed: save.missed, current: save.current, tried: save.tried });
  await reportProgress(GAME_ID, { kind: 'levels', done: save.solved.length, total });
}

export async function firstMiss(save, q, choice, total) {
  save.tried = { id: q.id, choice };
  await persist(save, total);
}

// סוף שאלה (נפתרה או הוחמצה). מחזיר true אם נפתרה עכשיו לראשונה - רק אז יש מטבעות.
export async function finishQuestion(save, q, correct, total) {
  const first = correct && !save.solved.includes(q.id);
  if (first) {
    save.solved.push(q.id);
    save.missed = save.missed.filter((id) => id !== q.id);
  } else if (!correct && !save.missed.includes(q.id)) {
    save.missed.push(q.id);
  }
  if (q.level === save.current) save.current += 1;
  save.tried = null;
  await persist(save, total);
  return first;
}
