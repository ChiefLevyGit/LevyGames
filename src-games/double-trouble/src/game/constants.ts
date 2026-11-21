/**
 * כל המספרים שמכוונים את התחושה במקום אחד.
 *
 * יחידות עולם: הזירה (= הרקע המצויר) היא 9:16 לאורך, 12.6 רוחב (x) על 22.4
 * עומק (z). המצלמה מסתכלת לכיוון -z: למעלה במסך = -z, ימינה במסך = +x.
 * הזירה ממלאת את המסך כולו; מה שבאמת רואים ומשחקים בו מחושב ב-layout.ts.
 */

export const ARENA = { width: 12.6, depth: 22.4 } as const;
export const HALF_W = ARENA.width / 2;
export const HALF_D = ARENA.depth / 2;

/**
 * משבצת קרובה לדמות יותר מזה לא נבחרת - כדי שלא תהיה פגיעה מיידית.
 * עם 8 משבצות תמיד נשארות לפחות 4 פנויות (validate-exercises בודק).
 */
export const SLOT_KEEP_OUT = 2.8;

export const PLAYER = {
  /** יחידות לשנייה. ה-PRD (0.18-0.25 מגובה הזירה) יצא איטי מדי בטלפון -
   *  אלעד ביקש פי 2 (22/11): 9.2 */
  maxSpeed: 9.2,
  /** הגדלת הדמות של PirateCharacter (גובה מקורי ~1.95) */
  scale: 1.5,
  /** כמה מהר מגיעים למהירות היעד. גבוה = חד, נמוך = מחליק */
  accel: 12,
  /** עצירה כשמרימים אצבע - קצת יותר מהירה מההאצה */
  decel: 16,
} as const;

/** תיבת אוצר. הטביעה על הקרקע = width × depth. */
export const CHEST = {
  width: 2.0,
  depth: 1.4,
  /** גובה הבסיס (בלי המכסה המעוגל) */
  baseHeight: 1.05,
  /** ריפוד סלחני סביב טביעת התיבה (PRD 5.3) */
  hitPadding: 0.3,
} as const;

export const TIMING = {
  /** השהיית פידבק אחרי פגיעה (PRD 5.2: 0.6-0.9). התיבה צריכה זמן להיפתח. */
  feedback: 0.95,
} as const;

export const STAGE_GOAL = 5;
export const MAX_MISTAKES = 3;
export const CHESTS_PER_EXERCISE = 4;
