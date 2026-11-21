/**
 * נקודת הדריכה (PRD 5.3): ההיטל (x, z) מתחת לרגליים מול טביעת התיבה על הקרקע.
 * הראש שעובר "מעל" תיבה בפרספקטיבה לא נחשב פגיעה.
 */
import { CHEST, SLOT_KEEP_OUT } from './constants.ts';
import { shuffle, type Rng } from './mathGenerator.ts';
import type { Point } from './layout.ts';

export type { Point };

export function stepsOn(foot: Point, chest: Point): boolean {
  return (
    Math.abs(foot.x - chest.x) <= CHEST.width / 2 + CHEST.hitPadding &&
    Math.abs(foot.z - chest.z) <= CHEST.depth / 2 + CHEST.hitPadding
  );
}

/** בוחר `count` משבצות מתוך `slots`, בלי משבצת שקרובה לדמות. מחזיר אינדקסים. */
export function pickSlots(count: number, player: Point, rng: Rng, slots: readonly Point[]): number[] {
  const free = slots
    .map((_, i) => i)
    .filter((i) => Math.hypot(slots[i].x - player.x, slots[i].z - player.z) >= SLOT_KEEP_OUT);
  return shuffle(free, rng).slice(0, count);
}
