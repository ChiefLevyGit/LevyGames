/**
 * לוחות הבונוס. פונקציות טהורות.
 *
 * "רחבת הזוגות": 16 אריחים עם מספרים, ויעד (למשל 10). לוחצים על שני אריחים
 * שסכומם = היעד. כל זוג שסכומו היעד נחשב נכון - לא רק הזוג "שתוכנן".
 *
 * למה זה תמיד פתיר: הגרף "סכום = יעד" הוא איחוד של קבוצות ערך v מול T−v.
 * בכל קבוצה כזו הזיווג המקסימלי הוא min(#v, #T−v) (או ⌊#v/2⌋ כש-v = T/2),
 * וכל זוג נכון מוריד אותו בדיוק ב-1. לכן אם הזיווג המקסימלי של הלוח = 5,
 * כל סדר של 5 בחירות נכונות מסיים אותו, בלי להיתקע.
 */
import { pick, shuffle, type Rng } from './mathGenerator.ts';

export const PAIR_TILES = 16;
export const PAIR_GOAL = 5;

/** כמה זוגות זרים אפשר להוציא מהלוח (ראו ההסבר למעלה) */
export function maxPairs(tiles: readonly number[], target: number): number {
  const count = new Map<number, number>();
  for (const t of tiles) count.set(t, (count.get(t) ?? 0) + 1);
  let total = 0;
  for (const [v, n] of count) {
    const w = target - v;
    if (w < v) continue; // כל קבוצה פעם אחת
    if (w === v) total += Math.floor(n / 2);
    else total += Math.min(n, count.get(w) ?? 0);
  }
  return total;
}

/** כל הזוגות {a, T−a} עם שני מספרים 1..19 */
export function pairsOf(target: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let a = 1; a <= target - a; a++) if (target - a <= 19) out.push([a, target - a]);
  return out;
}

/**
 * לוח של 16 אריחים עם בדיוק PAIR_GOAL זוגות זרים.
 * 5 זוגות (זוג יכול לחזור פעמיים, כדי שיישארו מספרים קטנים פנויים למסיחים),
 * ו-6 מסיחים שאי אפשר לזווג עם שום אריח אחר.
 */
export function makePairsBoard(target: number, rng: Rng): number[] {
  const options = pairsOf(target);
  if (!options.length) throw new Error(`אין זוגות ל-${target}`);
  for (let attempt = 0; attempt < 200; attempt++) {
    const used = new Map<string, number>();
    const tiles: number[] = [];
    while (tiles.length < PAIR_GOAL * 2) {
      const p = pick(options, rng);
      const k = p.join('+');
      if ((used.get(k) ?? 0) >= 2) continue;
      used.set(k, (used.get(k) ?? 0) + 1);
      tiles.push(p[0], p[1]);
    }
    // מסיחים: עדיפות למספרים קטנים מהיעד (צריך לחשוב), ואם אין - מעליו
    const small = shuffle(range(1, target - 1), rng);
    const big = shuffle(range(target + 1, 19), rng);
    for (const d of [...small, ...big]) {
      if (tiles.length >= PAIR_TILES) break;
      if (maxPairs([...tiles, d], target) === PAIR_GOAL) tiles.push(d);
    }
    if (tiles.length === PAIR_TILES && maxPairs(tiles, target) === PAIR_GOAL) return shuffle(tiles, rng);
  }
  throw new Error(`לא נבנה לוח זוגות ל-${target}`);
}

function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let n = from; n <= to; n++) out.push(n);
  return out;
}

// ── קו הריקוד ────────────────────────────────────────────────────────────────

/** ציר המספרים 0..20: שלוש שורות של 7, בזיגזג (נחש) */
export const LINE_MAX = 20;
export const LINE_COLS = 7;

/** מיקום המספר n בלוח: שורה 0 = 0..6 משמאל לימין, שורה 1 = 7..13 מימין לשמאל, וכו' */
export function lineCell(n: number): { row: number; col: number } {
  const row = Math.floor(n / LINE_COLS);
  const i = n % LINE_COLS;
  return { row, col: row % 2 === 0 ? i : LINE_COLS - 1 - i };
}
