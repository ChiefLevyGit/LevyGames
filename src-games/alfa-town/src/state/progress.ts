import { createMuteStore, createSaveStore } from '@levygames/game-kit';
import type { SavedProgress, Tier } from '../types';
import { LEVELS } from '../data/levels';

/**
 * שכבת השמירה של המשחק. המתאם לפורטל (גשר, fallback ל-localStorage, דיווח
 * התקדמות) יושב ב-`@levygames/game-kit`; כאן נשארת רק הוולידציה והסכמה של המשחק.
 * המפתחות הם החוזה מול מה שכבר שמור אצל הילדות - לא משנים בלי מיגרציה.
 */

// v2: השדה `decor` של הצמיחה-לפי-אות ירד, ורשימת המילים הצטמצמה ל-45.
// שמירת v1 לא נטענת — היא מכילה מזהי מילים שכבר לא קיימים.
const STORE_NS = 'alfaTown.v2';
export const GAME_ID = 'alfa-town'; // חייב להיות זהה ל-id ב-js/games-data.js
const FALLBACK_KEY = 'alfatown:v2';
const FALLBACK_MUTE = 'alfatown:muted';

export const EMPTY: SavedProgress = {
  v: 2,
  tier: 1,
  solved: [],
  stars: {},
};

const KNOWN_IDS = new Set(LEVELS.map((l) => l.id));

/** הוולידציה היא של המשחק, לא של שכבת האחסון. */
function sane(raw: unknown): SavedProgress {
  if (!raw || typeof raw !== 'object') return { ...EMPTY };
  const p = raw as Partial<SavedProgress>;
  if (p.v !== 2) return { ...EMPTY };
  const tier = ([1, 2, 3] as Tier[]).includes(p.tier as Tier) ? (p.tier as Tier) : 1;
  // סינון מזהים שלא קיימים: מילה שהוסרה ממאגר לא תשאיר אובייקט רפאים בעיר.
  const solved = Array.isArray(p.solved)
    ? p.solved.filter((x): x is string => typeof x === 'string' && KNOWN_IDS.has(x))
    : [];
  const stars: SavedProgress['stars'] = {};
  if (p.stars && typeof p.stars === 'object') {
    for (const [id, n] of Object.entries(p.stars)) {
      if (KNOWN_IDS.has(id) && (n === 1 || n === 2 || n === 3)) stars[id] = n;
    }
  }
  return { v: 2, tier, solved, stars };
}

export interface ProgressStore {
  load(): Promise<SavedProgress>;
  save(p: SavedProgress, total: number): Promise<number>;
  loadMuted(): Promise<boolean>;
  saveMuted(v: boolean): Promise<void>;
}

const saves = createSaveStore<SavedProgress>({
  gameId: GAME_ID,
  namespace: STORE_NS,
  fallbackKey: FALLBACK_KEY,
  sanitize: sane,
});
const mute = createMuteStore(FALLBACK_MUTE);

export const store: ProgressStore = {
  load: () => saves.load(),
  save: (p, total) => saves.save(p, { kind: 'levels', done: p.solved.length, total }),
  loadMuted: () => mute.load(),
  saveMuted: (v) => mute.save(v),
};
