/**
 * רשימת השלבים. הסדר כאן הוא הסדר במסך הבחירה, וה-`id` הוא מפתח השמירה -
 * לא משנים id של שלב קיים (הכוכבים של הילדות שמורים לפיו).
 *
 * 16 שלבים (החלטת אלעד, 22/11): בונוס בשלבים 4, 8, 12, 16 (חפירה / תותחים לסירוגין),
 * ולפני כל בונוס שלב "מעורב" שמערבב את הלוחות שכבר נלמדו (7, 11, 15).
 *
 *   1 ×2   2 ×5   3 ×10   4 ⭐חפירה
 *   5 ×3   6 ×4   7 מעורב  8 ⭐תותחים
 *   9 ×9  10 ×6  11 מעורב 12 ⭐חפירה
 *  13 ×8  14 ×7  15 מעורב 16 ⭐תותחים
 *
 * כל לוח כפל מקבל עולם משלו (22/11): ×9 נמל, ×6 הר געש, ×8 כפר דקלים, ×7 אי הגולגולת.
 * השלבים המעורבים והבונוסים חוזרים לעולמות שכבר ראו, עם גוון (שקיעה/ערב) להבדיל.
 */

export type StageKind = 'run' | 'dig' | 'cannon';
export type BgKey = 'beach' | 'jungle' | 'cave' | 'ship' | 'lagoon' | 'harbor' | 'volcano' | 'village' | 'skull';

export interface Stage {
  id: string;
  kind: StageKind;
  /** שלב ריצה: הלוחות (אחד, או כמה בשלב מעורב) */
  tables: readonly number[];
  /** שלב בונוס: הלוחות שכבר נלמדו - קובעים אילו מספרים מותר להציג */
  learned: readonly number[];
  /** שם הזירה */
  arena: string;
  /** הרקע המצויר (src/render/backgrounds.ts) */
  bg: BgKey;
  /** גוון על הרקע, כשאותו רקע משמש כמה שלבים (מעורבים ובונוסים) */
  tint?: number;
  /** צבע הכרטיס במסך הבחירה, ורצפה אם הרקע לא נטען */
  floor: number;
  /** צבע השוליים מחוץ לזירה */
  rim: number;
  /** צבע השמיים/רקע */
  sky: number;
  emoji: string;
  /** מי זזה בזירה: הפיראטית ברגל, או בספינה (לגונה - לא הולכים על המים) */
  vehicle?: 'walk' | 'ship';
}

const L4 = [2, 5, 10];
const L8 = [2, 3, 4, 5, 10];
const L12 = [2, 3, 4, 5, 6, 9, 10];
const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10];

const SUNSET = 0xffd2b0;
const DUSK = 0xc9c4ff;

const run = (
  id: string,
  t: number,
  arena: string,
  bg: BgKey,
  floor: number,
  rim: number,
  sky: number,
  emoji: string,
  extra: Partial<Stage> = {},
): Stage => ({ id, kind: 'run', tables: [t], learned: [], arena, bg, floor, rim, sky, emoji, ...extra });

export const STAGES: ReadonlyArray<Stage> = [
  run('run-2', 2, 'החוף', 'beach', 0xf1d9a6, 0x3fa9c9, 0x8fd8ea, '🏝️'),
  run('run-5', 5, 'הג׳ונגל', 'jungle', 0x9fcf72, 0x2c5e27, 0x9fd08a, '🌴'),
  run('run-10', 10, 'מערת האוצר', 'cave', 0xb08a66, 0x3a2a20, 0x2a1f19, '💎'),
  { id: 'dig-1', kind: 'dig', tables: [], learned: L4, arena: 'מפת האוצר', bg: 'beach', floor: 0xffd36b, rim: 0x3fa9c9, sky: 0x8fd8ea, emoji: '⛏️' },

  run('run-3', 3, 'סיפון הספינה', 'ship', 0xc39463, 0x2a7ba6, 0x9bd1ef, '⛵'),
  run('run-4', 4, 'הלגונה', 'lagoon', 0x8fdcd3, 0x3cc3cf, 0xbdeff0, '🐠', { vehicle: 'ship' }),
  { id: 'mix-1', kind: 'run', tables: L8, learned: [], arena: 'חזרה', bg: 'beach', tint: SUNSET, floor: 0xf6c99b, rim: 0x3fa9c9, sky: 0xffc9a0, emoji: '🔀' },
  { id: 'cannon-1', kind: 'cannon', tables: [], learned: L8, arena: 'קרב התותחים', bg: 'lagoon', floor: 0x7fd0e0, rim: 0x3cc3cf, sky: 0xbdeff0, emoji: '💣' },

  run('run-9', 9, 'הנמל', 'harbor', 0xc08a55, 0x2a6f99, 0x9bd1ef, '⚓'),
  run('run-6', 6, 'הר הגעש', 'volcano', 0xb3aaa6, 0x3a2420, 0x5a3a33, '🌋'),
  { id: 'mix-2', kind: 'run', tables: L12, learned: [], arena: 'חזרה', bg: 'ship', tint: SUNSET, floor: 0xd9a777, rim: 0x2a7ba6, sky: 0xffc9a0, emoji: '🔀' },
  { id: 'dig-2', kind: 'dig', tables: [], learned: L12, arena: 'מפת האוצר הגדולה', bg: 'beach', tint: SUNSET, floor: 0xffc06b, rim: 0x3fa9c9, sky: 0xffc9a0, emoji: '⛏️' },

  run('run-8', 8, 'כפר הדקלים', 'village', 0xf5c062, 0x3d7a2c, 0xffd98a, '🛖'),
  run('run-7', 7, 'אי הגולגולת', 'skull', 0x7f9488, 0x2f3a36, 0x56645e, '💀'),
  { id: 'mix-3', kind: 'run', tables: ALL, learned: [], arena: 'חזרה גדולה', bg: 'cave', tint: SUNSET, floor: 0xc79a6e, rim: 0x3a2a20, sky: 0x2a1f19, emoji: '🔀' },
  { id: 'cannon-2', kind: 'cannon', tables: [], learned: ALL, arena: 'הקרב הגדול', bg: 'lagoon', tint: DUSK, floor: 0x8fb0e0, rim: 0x2b4f8a, sky: 0x2f3d6b, emoji: '💣' },
];

/**
 * נעילה לפי התקדמות במפה: פתוחים רק השלבים שהושלמו והשלב הבא אחריהם.
 * הודלק אחרי הבדיקה הסופית של אלעד (23/11).
 * `?all` בכתובת פותח הכול - לבדיקות (smoke) ולהורים.
 */
// הקובץ נטען גם ב-Node (validate-exercises), ושם אין location
const search = (globalThis as { location?: { search: string } }).location?.search ?? '';
export const LOCK_BY_ORDER = !new URLSearchParams(search).has('all');

export function stageById(id: string): Stage | undefined {
  return STAGES.find((s) => s.id === id);
}

/** הטקסט הקצר של השלב (כותרת, כרטיס) */
export function stageLabel(s: Stage): string {
  if (s.kind === 'dig' || s.kind === 'cannon') return 'בונוס';
  return s.tables.length > 1 ? 'מעורב' : `כפולה ${s.tables[0]}`;
}
