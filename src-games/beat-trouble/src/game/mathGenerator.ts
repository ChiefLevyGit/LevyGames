/**
 * תרגילי חיבור וחיסור עד 20, ומסיחים. פונקציות טהורות - ה-rng מוזרק.
 *
 * כל "סוג" (FactKind) הוא מאגר סגור של עובדות. שלב בוחר סוג אחד או כמה
 * (שלב מעורב), ושולף מהשקית בלי חזרות.
 *
 * כללים קבועים לכל המאגרים:
 *   - אין 0 כמחובר/מחסר, אין תוצאה 0 או שלילית, התוצאה ≤ 20.
 *   - מעבר עשרת (8+5, 13−5) רק בסוגים 'add-cross' / 'sub-cross' / 'doubles' -
 *     השלבים המאוחרים (החלטת אלעד, 23/11).
 *
 * מדיניות המסיחים (מ-Double Trouble, החלטת אלעד: "לא להקשות ממש"):
 *   - בדיוק מסיח קרוב אחד: התשובה ±1 (טעות הספירה הקלאסית).
 *   - שני מסיחים רחוקים: במרחק 4 לפחות מהתשובה.
 *   - כל האפשרויות שונות, בטווח 1..10 (שלב שכל התשובות בו עד 10) או 1..20.
 */

export type Rng = () => number;
export type Op = '+' | '-';

export interface Fact {
  a: number;
  op: Op;
  b: number;
}

export interface Exercise extends Fact {
  answer: number;
  /** התשובה + 3 מסיחים, מעורבבים */
  options: number[];
}

export type FactKind =
  | 'add5' // חיבור עד 5
  | 'add10' // חיבור עד 10
  | 'sub10' // חיסור עד 10
  | 'ten-plus' // 10 + 4, 4 + 10
  | 'add20' // 12 + 5 (בלי מעבר עשרת)
  | 'sub20' // 17 − 5, 15 − 10 (בלי מעבר עשרת)
  | 'add-cross' // 8 + 5
  | 'sub-cross' // 13 − 5
  | 'doubles'; // 6 + 6, 6 + 7, 14 − 7

export const MAX_VALUE = 20;
const NEAR = 1;
const FAR_GAP = 4;

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

export const answerOf = (f: Fact): number => (f.op === '+' ? f.a + f.b : f.a - f.b);

/** הסימן לתצוגה: מינוס אמיתי (U+2212), לא מקף */
export const opSign = (op: Op): string => (op === '+' ? '+' : '−');

export function formatFact(f: Fact, rhs: string | number = '?', rel: '=' | '≠' = '='): string {
  return `${f.a} ${opSign(f.op)} ${f.b} ${rel} ${rhs}`;
}

const add = (a: number, b: number): Fact => ({ a, op: '+', b });
const sub = (a: number, b: number): Fact => ({ a, op: '-', b });

/** כל העובדות של סוג. התוצאה דטרמיניסטית (בלי rng) - הוולידציה סופרת אותן. */
export function factsFor(kind: FactKind): Fact[] {
  const out: Fact[] = [];
  switch (kind) {
    case 'add5':
      for (let a = 1; a <= 4; a++) for (let b = 1; a + b <= 5; b++) out.push(add(a, b));
      break;
    case 'add10':
      // סכום 4-10: הקטנים כבר היו בשלב הקודם
      for (let a = 1; a <= 9; a++) for (let b = 1; a + b <= 10; b++) if (a + b >= 4) out.push(add(a, b));
      break;
    case 'sub10':
      for (let a = 2; a <= 10; a++) for (let b = 1; b < a; b++) out.push(sub(a, b));
      break;
    case 'ten-plus':
      for (let b = 1; b <= 10; b++) {
        out.push(add(10, b));
        if (b !== 10) out.push(add(b, 10));
      }
      break;
    case 'add20':
      // 10+u ועוד b, כשהיחידות לא עוברות 9 (12+5, 5+12). בלי 10+b (שלב קודם)
      for (let u = 1; u <= 8; u++)
        for (let b = 1; u + b <= 9; b++) {
          out.push(add(10 + u, b));
          out.push(add(b, 10 + u));
        }
      break;
    case 'sub20':
      // 10+u פחות b ≤ u (17−5), ופחות 10 (15−10)
      for (let u = 1; u <= 9; u++) {
        for (let b = 1; b <= u; b++) out.push(sub(10 + u, b));
        out.push(sub(10 + u, 10));
      }
      break;
    case 'add-cross':
      for (let a = 2; a <= 9; a++) for (let b = 2; b <= 9; b++) if (a + b > 10) out.push(add(a, b));
      break;
    case 'sub-cross':
      // 10+u פחות b > u, תוצאה חד-ספרתית (13−5, 15−8)
      for (let u = 1; u <= 8; u++) for (let b = u + 1; b <= 9; b++) out.push(sub(10 + u, b));
      break;
    case 'doubles':
      for (let a = 2; a <= 10; a++) {
        out.push(add(a, a));
        out.push(sub(2 * a, a));
      }
      for (let a = 2; a <= 9; a++) {
        out.push(add(a, a + 1));
        out.push(add(a + 1, a));
      }
      break;
  }
  return out;
}

/** טווח המסיחים: אם כל התשובות של השלב עד 10, גם המסיחים עד 10 */
export function optionCeiling(kinds: readonly FactKind[]): number {
  const max = Math.max(...kinds.flatMap((k) => factsFor(k).map(answerOf)));
  return max <= 10 ? 10 : MAX_VALUE;
}

export function nearDistractors(answer: number, ceil: number): number[] {
  return [answer - NEAR, answer + NEAR].filter((n) => n >= 1 && n <= ceil);
}

export function farDistractors(answer: number, ceil: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= ceil; n++) if (Math.abs(n - answer) >= FAR_GAP) out.push(n);
  return out;
}

export function makeExercise(f: Fact, ceil: number, rng: Rng): Exercise {
  const answer = answerOf(f);
  const near = pick(nearDistractors(answer, ceil), rng);
  const farPool = shuffle(farDistractors(answer, ceil), rng);
  return { ...f, answer, options: shuffle([answer, near, farPool[0], farPool[1]], rng) };
}

/**
 * שקית לשלב: בשלב מעורב לוקחים סוגים לסירוגין (מהשקית של כל סוג), כדי שסוג
 * עם הרבה עובדות (חיבור עם מעבר: 36) לא ישתלט על סוג קטן (חיבור עד 5: 10).
 * יש סוגים חופפים (4+1 גם ב-add5 וגם ב-add10; 6+6 גם בכפולים) - עובדה
 * שכבר נשלפה מדולגת, והסוג שולף את הבאה שלו.
 */
export function factBag(kinds: readonly FactKind[], rng: Rng): Fact[] {
  const bags = kinds.map((k) => shuffle(factsFor(k), rng));
  const order = shuffle(kinds.map((_, i) => i), rng);
  const used = new Set<string>();
  const out: Fact[] = [];
  while (bags.some((b) => b.length)) {
    for (const i of order) {
      let f = bags[i].shift();
      while (f && used.has(factKey(f))) f = bags[i].shift();
      if (!f) continue;
      used.add(factKey(f));
      out.push(f);
    }
  }
  return out;
}

export const factKey = (f: Fact): string => `${f.a}${f.op}${f.b}`;
