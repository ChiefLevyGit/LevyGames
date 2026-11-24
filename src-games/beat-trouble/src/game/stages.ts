/**
 * רשימת השלבים. הסדר כאן הוא הסדר במפה, וה-`id` הוא מפתח השמירה -
 * לא משנים id של שלב קיים (הכוכבים של הילדות שמורים לפיו).
 *
 * 16 שלבים, אותו שלד כמו Double Trouble: בונוס בשלבים 4/8/12/16 (זוגות / קו
 * ריקוד לסירוגין), ושלב מעורב לפני הבונוסים השני והשלישי.
 * מעבר עשרת רק בסוף (החלטת אלעד, 23/11).
 *
 *   1 חיבור עד 5        2 חיבור עד 10      3 חיסור עד 10       4 ⭐ זוגות ל-10
 *   5 עשר ועוד           6 חיבור עד 20      7 מעורב              8 ⭐ קו הריקוד
 *   9 חיסור עד 20       10 חיבור עם מעבר   11 מעורב             12 ⭐ זוגות 11-13
 *  13 חיסור עם מעבר     14 כפולים          15 חזרה גדולה        16 ⭐ קו הריקוד הגדול
 *
 * 8 עולמות (רקע לכל אחד), והשלבים המעורבים והבונוסים חוזרים לעולמות שכבר
 * ראו, עם גוון (שקיעה/לילה) להבדיל - כמו ב-Double Trouble.
 */
import type { FactKind } from './mathGenerator.ts';

export type StageKind = 'run' | 'pairs' | 'line';
export type BgKey = 'street' | 'studio' | 'rooftop' | 'skatepark' | 'subway' | 'court' | 'disco' | 'stage';

export interface Stage {
  id: string;
  kind: StageKind;
  /** שלב ריצה / קו ריקוד: סוגי התרגילים (אחד, או כמה בשלב מעורב) */
  kinds: readonly FactKind[];
  /** בונוס זוגות: היעדים האפשריים (נבחר אחד לכל לוח) */
  targets?: readonly number[];
  /** שם הזירה */
  arena: string;
  /** תווית קצרה (באנר, כותרת) */
  label: string;
  /** הרקע המצויר (src/render/backgrounds.ts) */
  bg: BgKey;
  /** גוון על הרקע, כשאותו רקע משמש כמה שלבים */
  tint?: number;
  /** צבע הכרטיס, ורצפה אם הרקע לא נטען */
  floor: number;
  /** צבע השוליים מחוץ לזירה */
  rim: number;
  /** צבע השמיים/רקע */
  sky: number;
  emoji: string;
}

const SUNSET = 0xffd2b0;
const NIGHT = 0xc9c4ff;

const MIX_A: FactKind[] = ['add5', 'add10', 'sub10', 'ten-plus', 'add20'];
const MIX_B: FactKind[] = ['add10', 'sub10', 'add20', 'sub20', 'add-cross'];
const ALL: FactKind[] = ['add10', 'sub10', 'add20', 'sub20', 'add-cross', 'sub-cross', 'doubles'];

type Look = Pick<Stage, 'bg' | 'floor' | 'rim' | 'sky' | 'tint'>;
const LOOK: Record<BgKey, Look> = {
  street: { bg: 'street', floor: 0xb9b3c4, rim: 0x5b6a7a, sky: 0xbfd9ef },
  studio: { bg: 'studio', floor: 0xe8c79a, rim: 0x8a6a4a, sky: 0xf4e6d4 },
  rooftop: { bg: 'rooftop', floor: 0xb7a3b8, rim: 0x5c4a66, sky: 0xffc9a0 },
  skatepark: { bg: 'skatepark', floor: 0xd9d4cc, rim: 0x6a7a8a, sky: 0xbfe3f2 },
  subway: { bg: 'subway', floor: 0xe0a07a, rim: 0x7a4a3a, sky: 0xf2d0b8 },
  court: { bg: 'court', floor: 0xe6b27a, rim: 0x3a6a8a, sky: 0xbfe3f2 },
  // הדיסקו עמוס: מעומעם מעט (tint), כדי שהבומבוקסים והמספרים יבלטו
  disco: { bg: 'disco', floor: 0xd98ad9, rim: 0x3a2a5a, sky: 0x2a1f3f, tint: 0xb8b0c8 },
  stage: { bg: 'stage', floor: 0xe0a070, rim: 0x3a2a40, sky: 0x2a1f30 },
};

const run = (id: string, kinds: FactKind[], arena: string, label: string, bg: BgKey, emoji: string, extra: Partial<Stage> = {}): Stage => ({
  id,
  kind: 'run',
  kinds,
  arena,
  label,
  emoji,
  ...LOOK[bg],
  ...extra,
});

export const STAGES: ReadonlyArray<Stage> = [
  run('add-5', ['add5'], 'רחוב הגרפיטי', '+ עד 5', 'street', '🎨'),
  run('add-10', ['add10'], 'סטודיו המחול', '+ עד 10', 'studio', '🩰'),
  run('sub-10', ['sub10'], 'הגג בשקיעה', '− עד 10', 'rooftop', '🌇'),
  { id: 'pairs-1', kind: 'pairs', kinds: [], targets: [10], arena: 'רחבת הזוגות', label: 'בונוס', emoji: '✨', ...LOOK.disco },

  run('ten-plus', ['ten-plus'], 'הסקייטפארק', '10 +', 'skatepark', '🛹'),
  run('add-20', ['add20'], 'הרכבת התחתית', '+ עד 20', 'subway', '🚇'),
  run('mix-1', MIX_A, 'חזרה', 'מעורב', 'street', '🔀', { tint: SUNSET }),
  { id: 'line-1', kind: 'line', kinds: ['add10', 'ten-plus', 'add20'], arena: 'קו הריקוד', label: 'בונוס', emoji: '👟', ...LOOK.studio, tint: SUNSET },

  run('sub-20', ['sub20'], 'מגרש הכדורסל', '− עד 20', 'court', '🏀'),
  run('add-cross', ['add-cross'], 'הדיסקו', '+ עם מעבר', 'disco', '🪩'),
  run('mix-2', MIX_B, 'חזרה', 'מעורב', 'rooftop', '🔀', { tint: NIGHT }),
  { id: 'pairs-2', kind: 'pairs', kinds: [], targets: [11, 12, 13], arena: 'רחבת הזוגות הגדולה', label: 'בונוס', emoji: '✨', ...LOOK.disco, tint: SUNSET },

  run('sub-cross', ['sub-cross'], 'הבמה הגדולה', '− עם מעבר', 'stage', '🎤'),
  run('doubles', ['doubles'], 'הסקייטפארק בלילה', 'כפולים', 'skatepark', '👯', { tint: NIGHT }),
  run('mix-3', ALL, 'חזרה גדולה', 'מעורב', 'court', '🔀', { tint: SUNSET }),
  { id: 'line-2', kind: 'line', kinds: ['add-cross', 'sub-cross', 'sub20'], arena: 'קו הריקוד הגדול', label: 'בונוס', emoji: '👟', ...LOOK.stage },
];

/**
 * נעילה לפי סדר: שלב נפתח רק אחרי שהקודם הושלם. `?all` בכתובת פותח הכל
 * (לבדיקות ולהורים).
 */
// הקובץ נטען גם ב-Node (validate-exercises), ושם אין location
const search = (globalThis as { location?: { search: string } }).location?.search ?? '';
export const LOCK_BY_ORDER = !new URLSearchParams(search).has('all');

export function stageById(id: string): Stage | undefined {
  return STAGES.find((s) => s.id === id);
}

export const isBonus = (s: Stage): boolean => s.kind !== 'run';

/** הטקסט הקצר של השלב (כותרת, כרטיס) */
export function stageLabel(s: Stage): string {
  return s.label;
}
