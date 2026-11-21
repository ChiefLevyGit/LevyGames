/**
 * רשימת השלבים. הסדר כאן הוא הסדר במסך הבחירה, וה-`id` הוא מפתח השמירה -
 * לא משנים id של שלב קיים (הכוכבים של הילדות שמורים לפיו).
 *
 * סבב ראשון: 5 שלבי ריצה. בהמשך: ×9, ×6, ×8, ×7 ו-3 שלבי בונוס (רשת).
 */

export type StageKind = 'run' | 'grid';

export interface Stage {
  id: string;
  kind: StageKind;
  /** לוח הכפל של השלב */
  table: number;
  /** שם הזירה */
  arena: string;
  /** הרקע המצויר (src/render/backgrounds.ts) */
  bg: 'beach' | 'jungle' | 'cave' | 'ship' | 'lagoon';
  /** צבע הכרטיס במסך הבחירה, ורצפה אם הרקע לא נטען */
  floor: number;
  /** צבע השוליים מחוץ לזירה */
  rim: number;
  /** צבע השמיים/רקע */
  sky: number;
  emoji: string;
}

export const STAGES: ReadonlyArray<Stage> = [
  { id: 'run-2', kind: 'run', table: 2, arena: 'החוף', bg: 'beach', floor: 0xf1d9a6, rim: 0x3fa9c9, sky: 0x8fd8ea, emoji: '🏝️' },
  { id: 'run-5', kind: 'run', table: 5, arena: 'הג׳ונגל', bg: 'jungle', floor: 0x9fcf72, rim: 0x2c5e27, sky: 0x9fd08a, emoji: '🌴' },
  { id: 'run-10', kind: 'run', table: 10, arena: 'מערת האוצר', bg: 'cave', floor: 0xb08a66, rim: 0x3a2a20, sky: 0x2a1f19, emoji: '💎' },
  { id: 'run-3', kind: 'run', table: 3, arena: 'סיפון הספינה', bg: 'ship', floor: 0xc39463, rim: 0x2a7ba6, sky: 0x9bd1ef, emoji: '⛵' },
  { id: 'run-4', kind: 'run', table: 4, arena: 'הלגונה', bg: 'lagoon', floor: 0x8fdcd3, rim: 0x3cc3cf, sky: 0xbdeff0, emoji: '🐠' },
];

export function stageById(id: string): Stage | undefined {
  return STAGES.find((s) => s.id === id);
}
