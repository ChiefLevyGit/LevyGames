/**
 * תרגילים ומסיחים. פונקציות טהורות - ה-rng מוזרק, כדי שהבדיקות יהיו דטרמיניסטיות.
 *
 * מדיניות המסיחים (החלטת אלעד: "לא להקשות ממש"):
 *   - בדיוק מסיח קרוב אחד: N×(k±1) או (N±1)×k - הטעות האמיתית שילדה עושה.
 *   - שני מסיחים רחוקים ובולטים: תוצאה אחרת מאותו לוח במרחק 3 כופלים לפחות,
 *     או מספר מחוץ ללוח שרחוק מהתשובה.
 */

export type Rng = () => number;

export interface Exercise {
  table: number;
  multiplier: number;
  answer: number;
  /** התשובה + 3 מסיחים, מעורבבים */
  options: number[];
}

export const MULTIPLIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** מרחק מינימלי מהתשובה למסיח "רחוק" שאינו מהלוח */
const FAR_GAP = 5;

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

/** שקית כופלים מעורבבת. השלב שולף ממנה בלי חזרות. */
export function multiplierBag(rng: Rng): number[] {
  return shuffle(MULTIPLIERS, rng);
}

export function nearDistractors(table: number, k: number): number[] {
  const answer = table * k;
  const raw = [table * (k - 1), table * (k + 1), (table - 1) * k, (table + 1) * k];
  return [...new Set(raw)].filter((n) => n > 0 && n !== answer);
}

export function farDistractors(table: number, k: number, near: readonly number[]): number[] {
  const answer = table * k;
  const sameTable = MULTIPLIERS.filter((j) => Math.abs(j - k) >= 3).map((j) => table * j);
  // מספרים "מחוץ ללוח": באותו סדר גודל, אבל לא כפולה של הלוח ורחוקים מהתשובה
  const top = table * 10 + 5;
  const outside: number[] = [];
  for (let n = 1; n <= top; n++) {
    if (n % table !== 0 && Math.abs(n - answer) >= FAR_GAP) outside.push(n);
  }
  const blocked = new Set([answer, ...near]);
  return [...new Set([...sameTable, ...outside])].filter((n) => !blocked.has(n));
}

export function makeExercise(table: number, k: number, rng: Rng): Exercise {
  const answer = table * k;
  const nearAll = nearDistractors(table, k);
  const near = pick(nearAll, rng);

  // כל הקרובים חסומים, לא רק זה שנבחר - אחרת "רחוק" יכול להיות (N+1)×k
  const farPool = farDistractors(table, k, nearAll);
  // עדיפות לתוצאות מהלוח עצמו (מוכרות לילדה), ואחת מהן לפעמים מחוץ ללוח
  const sameTable = farPool.filter((n) => n % table === 0);
  const outside = farPool.filter((n) => n % table !== 0);
  const far: number[] = [];
  const first = pick(sameTable.length ? sameTable : farPool, rng);
  far.push(first);
  const secondPool = (rng() < 0.5 && outside.length ? outside : sameTable).filter((n) => n !== first);
  far.push(pick(secondPool.length ? secondPool : farPool.filter((n) => n !== first), rng));

  return { table, multiplier: k, answer, options: shuffle([answer, near, ...far], rng) };
}
