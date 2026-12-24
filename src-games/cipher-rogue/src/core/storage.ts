import { createMuteStore, createSaveStore } from '@levygames/game-kit';
import type { SaveData } from '../types.ts';
import { LEVELS, MAIN_LEVELS, MAIN_TOTAL } from '../config/levels.ts';

/**
 * שכבת השמירה של המשחק. המתאם לפורטל (גשר, fallback ל-localStorage, דיווח
 * התקדמות) יושב ב-`@levygames/game-kit`; כאן נשארת רק הוולידציה והסכמה של המשחק.
 * המפתחות הם החוזה מול מה שכבר שמור אצל הילדות - לא משנים בלי מיגרציה.
 */

const STORE_NS = 'cipherRogue.v1';
export const GAME_ID = 'cipher-rogue'; // חייב להיות זהה ל-id ב-js/games-data.js
const FALLBACK_KEY = 'cipherrogue:v1';
const FALLBACK_MUTE = 'cipherrogue:muted';

export const EMPTY: SaveData = {
  v: 1,
  stars: {},
  tutorialSeen: false,
  finaleSeen: false,
  secretFinaleSeen: false,
};

const KNOWN = new Set(LEVELS.map((l) => String(l.id)));

/** הוולידציה היא של המשחק, לא של שכבת האחסון. */
function sane(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return structuredClone(EMPTY);
  const p = raw as Partial<SaveData>;
  if (p.v !== 1) return structuredClone(EMPTY);
  const stars: Record<string, number> = {};
  if (p.stars && typeof p.stars === 'object') {
    for (const [id, n] of Object.entries(p.stars)) {
      if (KNOWN.has(id) && (n === 1 || n === 2 || n === 3)) stars[id] = n;
    }
  }
  return {
    v: 1,
    stars,
    tutorialSeen: p.tutorialSeen === true,
    finaleSeen: p.finaleSeen === true,
    secretFinaleSeen: p.secretFinaleSeen === true,
  };
}

export const completedMain = (s: SaveData) =>
  MAIN_LEVELS.filter((l) => (s.stars[l.id] ?? 0) > 0).length;

export const mainStars = (s: SaveData) =>
  MAIN_LEVELS.reduce((sum, l) => sum + (s.stars[l.id] ?? 0), 0);

const saves = createSaveStore<SaveData>({
  gameId: GAME_ID,
  namespace: STORE_NS,
  fallbackKey: FALLBACK_KEY,
  sanitize: sane,
  paysCoins: true,
});
const mute = createMuteStore(FALLBACK_MUTE);

export const store = {
  load: (): Promise<SaveData> => saves.load(),

  // הכספת הסודית היא בונוס ולא נספרת בפס ההתקדמות של הכרטיס, ולכן גם לא מזכה במטבעות.
  // מחזיר כמה מטבעות השמירה הוסיפה (לתצוגה בלבד).
  save: (data: SaveData): Promise<number> =>
    saves.save(data, { kind: 'levels', done: completedMain(data), total: MAIN_TOTAL }),

  loadMuted: (): Promise<boolean> => mute.load(),
  saveMuted: (v: boolean): Promise<void> => mute.save(v),
};
