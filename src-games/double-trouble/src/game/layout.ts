/**
 * פריסת המשחק בתוך האזור שרואים בפועל.
 *
 * הזירה ממלאת את כל המסך (cover), ולכן האזור הגלוי תלוי בצורת הטלפון:
 * טלפון ארוך רואה פחות מהצדדים. המצלמה מוטה, אז האזור הגלוי על הקרקע הוא
 * טרפז: רחב למעלה (רחוק - המסך מכסה יותר קרקע) וצר למטה (קרוב). כל המיקומים מוגדרים יחסית לטרפז
 * הזה (u: 0 שמאל → 1 ימין, v: 0 למעלה → 1 למטה) ומחושבים מחדש בכל שינוי גודל.
 *
 * טהור (בלי Three.js) - נבדק ב-validate-exercises.
 */

export interface PlayBounds {
  /** z של הקצה העליון של אזור המשחק (מתחת ל-HUD) */
  zTop: number;
  /** z של הקצה התחתון */
  zBottom: number;
  /** גבולות x בקצה העליון */
  xlTop: number;
  xrTop: number;
  /** גבולות x בקצה התחתון */
  xlBottom: number;
  xrBottom: number;
}

export interface Point {
  x: number;
  z: number;
}

/**
 * 8 משבצות (בקשת אלעד), זיגזג 2-1-2-1-2. u=0.2/0.8 משאיר מקום לתיבה
 * בתוך הטרפז גם בקצה התחתון הצר.
 */
export const SLOT_UV: ReadonlyArray<readonly [number, number]> = [
  [0.2, 0],
  [0.8, 0],
  [0.5, 0.25],
  [0.2, 0.5],
  [0.8, 0.5],
  [0.5, 0.75],
  [0.2, 1],
  [0.8, 1],
];

export const START_UV = [0.5, 1] as const;

/** שוליים [x, למעלה, למטה]. לתיבות: מקום ל-HUD מעל, ולמטה רצועה פנויה לנקודת ההתחלה, לבועה ולאגודל */
export const SLOT_INSET = [0.2, 1.7, 4.0] as const;
export const START_INSET = [0.2, 1.7, 2.0] as const;
/** לדמות - כמעט עד הקצה, בלי לצאת מהמסך */
export const WALK_INSET = [0.6, 0.2, 0.35] as const;

export function xRange(b: PlayBounds, z: number): [number, number] {
  const t = b.zBottom === b.zTop ? 0 : (z - b.zTop) / (b.zBottom - b.zTop);
  const k = Math.min(1, Math.max(0, t));
  return [b.xlTop + (b.xlBottom - b.xlTop) * k, b.xrTop + (b.xrBottom - b.xrTop) * k];
}

export function fromUV(b: PlayBounds, u: number, v: number): Point {
  const z = b.zTop + (b.zBottom - b.zTop) * v;
  const [l, r] = xRange(b, z);
  return { x: l + (r - l) * u, z };
}

/** אזור המשחק פחות שוליים, כדי שתיבה/דמות לא ייחתכו בקצה המסך */
export function inset(b: PlayBounds, mx: number, mzTop: number, mzBottom: number): PlayBounds {
  return {
    zTop: b.zTop + mzTop,
    zBottom: b.zBottom - mzBottom,
    xlTop: b.xlTop + mx,
    xrTop: b.xrTop - mx,
    xlBottom: b.xlBottom + mx,
    xrBottom: b.xrBottom - mx,
  };
}

export function layoutSlots(b: PlayBounds): Point[] {
  return SLOT_UV.map(([u, v]) => fromUV(b, u, v));
}

export function startPoint(b: PlayBounds): Point {
  return fromUV(b, START_UV[0], START_UV[1]);
}

export function clampTo(b: PlayBounds, p: Point): Point {
  const z = Math.min(b.zBottom, Math.max(b.zTop, p.z));
  const [l, r] = xRange(b, z);
  return { x: Math.min(r, Math.max(l, p.x)), z };
}
