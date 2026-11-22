/**
 * מספרי המטרה של שלבי הבונוס ("איפה מסתתר 36?"). פונקציות טהורות.
 *
 * הכלל: מספר מוצג רק אם כל המקומות שלו ברשת 10×10 "ידועים" - לכל זוג (a,b)
 * עם a·b = n, לפחות אחד מ-a ו-b הוא לוח שכבר נלמד. אחרת הילדה מתבקשת למצוא
 * מקום שעוד לא למדה (12 = 3×4 כשרק ×2, ×5, ×10 נלמדו).
 */
import { shuffle, type Rng } from './mathGenerator.ts';

export interface Cell {
  /** שורה (1-10) */
  row: number;
  /** עמודה (1-10) */
  col: number;
}

/** כל התאים ברשת 10×10 שמכפלתם n (כולל הפוכים: 6×7 וגם 7×6) */
export function factorCells(n: number): Cell[] {
  const out: Cell[] = [];
  for (let row = 1; row <= 10; row++) {
    if (n % row === 0) {
      const col = n / row;
      if (col >= 1 && col <= 10) out.push({ row, col });
    }
  }
  return out;
}

export function coveredBy(n: number, learned: readonly number[]): boolean {
  const cells = factorCells(n);
  // ×1 תמיד ידוע (n×1 = n), גם כשהוא לא ברשימת הלוחות שנלמדו
  const known = (x: number) => x === 1 || learned.includes(x);
  return cells.length > 0 && cells.every((c) => known(c.row) || known(c.col));
}

/** כל המספרים (2..100) שמותר להציג בבונוס עם הלוחות האלה */
export function eligible(learned: readonly number[]): number[] {
  const out: number[] = [];
  for (let n = 2; n <= 100; n++) if (coveredBy(n, learned)) out.push(n);
  return out;
}

export interface PickOptions {
  /** מספר מקומות מינימלי/מקסימלי ברשת (בחפירה: 2-4, שיהיה מה לחפש) */
  minCells?: number;
  maxCells?: number;
  /** מעל 10 אין תאים בשורה/עמודה 1 (1×7 טריוויאלי ומשעמם לחפש). ברירת מחדל: 11 */
  minValue?: number;
}

/**
 * בוחר `count` מספרים שונים. אם אין מספיק בטווח המקומות המבוקש, משלים
 * מכל המספרים המותרים (כדי שבונוס מוקדם עם מעט לוחות לא ייתקע).
 */
export function pickTargets(learned: readonly number[], count: number, rng: Rng, opts: PickOptions = {}): number[] {
  const { minCells = 1, maxCells = 100, minValue = 11 } = opts;
  const all = eligible(learned).filter((n) => n >= minValue);
  const preferred = all.filter((n) => {
    const k = factorCells(n).length;
    return k >= minCells && k <= maxCells;
  });
  const picked = shuffle(preferred, rng).slice(0, count);
  if (picked.length < count) {
    const rest = shuffle(all.filter((n) => !picked.includes(n)), rng);
    picked.push(...rest.slice(0, count - picked.length));
  }
  return picked;
}
