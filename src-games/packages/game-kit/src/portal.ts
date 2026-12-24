/**
 * מתאם הפורטל: הדרך היחידה של משחק-build לשמור התקדמות ולדווח עליה.
 *
 * בתוך הפורטל השמירה עוברת דרך `js/storage.js` (בגשר `js/levygames-bridge.js`)
 * ומתויגת לפרופיל שמשחקת כרגע - חוק ראשון ב-CLAUDE.md של הפורטל. כשהמשחק רץ
 * לבד (`npm run dev`) אין גשר, ואז נופלים ל-localStorage כדי שאפשר יהיה לפתח.
 *
 * הוולידציה של המידע היא של המשחק, לא של החבילה: כל משחק מעביר `sanitize`.
 * הכול אסינכרוני בכוונה, כך שהחלפת המימוש לסנכרון בענן לא תיגע באף משחק.
 *
 * אזהרה: מפתחות האחסון (`namespace`, `fallbackKey`) הם החוזה מול מה שכבר שמור
 * אצל הילדות. לא משנים אותם בלי מיגרציה.
 */

export type LevyStorage = {
  read: (ns: string, fallback?: unknown) => Promise<unknown>;
  write: (ns: string, data: unknown) => Promise<unknown>;
  readGlobal: (key: string, fallback?: unknown) => Promise<unknown>;
  writeGlobal: (key: string, data: unknown) => Promise<unknown>;
  reportProgress: (gameId: string, record: Record<string, unknown>) => Promise<unknown>;
  readProgress: (gameId: string) => Promise<unknown>;
};

type BridgeWindow = {
  LevyGames?: { ready?: Promise<{ storage?: LevyStorage } | null> };
};

/** העדפת השתקה: גלובלית (שייכת למכשיר ולא לפרופיל), משותפת לפורטל ולכל המשחקים. */
export const MUTE_KEY = 'sound.muted';

/** שכבת האחסון של הפורטל, או null כשהמשחק רץ לבד או שהטעינה נכשלה. */
export async function getPortalStorage(): Promise<LevyStorage | null> {
  const bridge = (window as unknown as BridgeWindow).LevyGames;
  if (!bridge?.ready) return null;
  try {
    return (await bridge.ready)?.storage ?? null;
  } catch {
    return null;
  }
}

/** מה שמדווחים לכרטיס המשחק בפורטל. ראו "חוק שני" ב-CLAUDE.md. */
export type ProgressRecord = { kind: 'levels'; done: number; total: number } | Record<string, unknown>;

export interface SaveStoreOptions<T> {
  /** חייב להיות זהה ל-id ב-js/games-data.js */
  gameId: string;
  /** מפתח הפורטל, כולל גרסת סכמה: 'alfaTown.v2' */
  namespace: string;
  /** מפתח ה-localStorage כשאין פורטל: 'alfatown:v2' */
  fallbackKey: string;
  /** ממיר מידע גולמי (או null) למצב תקין. כאן יושבת הוולידציה של המשחק. */
  sanitize: (raw: unknown) => T;
  /** המשחק מזכה במטבעות (יש לו שורה ב-LEVEL_RULES ב-js/coin-rules.js). להדליק רק יחד עם השורה. */
  paysCoins?: boolean;
}

export interface SaveStore<T> {
  load(): Promise<T>;
  /**
   * `progress` (אופציונלי) מדווח לכרטיס בפורטל. הוא נגזרת של השמירה ולכן באותה קריאה.
   * מחזיר כמה מטבעות השמירה הזו הוסיפה, רק להצגה: מי שמשלם הוא הארנק של הפורטל.
   */
  save(data: T, progress?: ProgressRecord): Promise<number>;
}

const num = (x: unknown): number => Number(x) || 0;

type CoinRules = { coinsForLevels: (gameId: string, done: number) => number };

/**
 * טבלת המטבעות של הפורטל, נטענת בזמן ריצה כדי שלא יהיה כאן עותק שלה. null = לא נטענה:
 * רק התצוגה נפגעת, הארנק ישלם כרגיל.
 */
async function loadCoinRules(): Promise<CoinRules | null> {
  try {
    const url = new URL('../../js/coin-rules.js?v=5', document.baseURI).href;
    return (await import(/* @vite-ignore */ url)) as CoinRules;
  } catch {
    return null;
  }
}

/** התקדמות המשחק: טעינה, שמירה ודיווח. */
export function createSaveStore<T>(opts: SaveStoreOptions<T>): SaveStore<T> {
  const { gameId, namespace, fallbackKey, sanitize, paysCoins } = opts;
  let rules: Promise<CoinRules | null> | null = null;
  return {
    async load() {
      const s = await getPortalStorage();
      // כבר בפתיחה, כדי שמסך הניצחון לא יחכה לרשת
      if (s && paysCoins) rules = loadCoinRules();
      if (s) return sanitize(await s.read(namespace, null));
      try {
        return sanitize(JSON.parse(localStorage.getItem(fallbackKey) ?? 'null'));
      } catch {
        return sanitize(null);
      }
    },

    async save(data, progress) {
      const s = await getPortalStorage();
      if (s) {
        await s.write(namespace, data);
        if (!progress) return 0;
        if (!paysCoins) {
          await s.reportProgress(gameId, progress);
          return 0;
        }
        // payFrom = כמה שלבים כבר היו גמורים כשהמשחק התחיל לזכות. נקבע פעם אחת ועובר הלאה.
        const prev = (await s.readProgress(gameId)) as { done?: unknown; payFrom?: unknown } | null;
        const payFrom = num(prev?.payFrom ?? prev?.done);
        await s.reportProgress(gameId, { ...progress, payFrom });
        const from = Math.max(num(prev?.done), payFrom);
        const done = num(progress.done);
        const table = done > from ? await rules : null;
        return table ? table.coinsForLevels(gameId, done) - table.coinsForLevels(gameId, from) : 0;
      }
      try {
        localStorage.setItem(fallbackKey, JSON.stringify(data));
      } catch {
        /* מצב פרטי / אחסון מלא - המשחק ממשיך, פשוט בלי שמירה */
      }
      return 0;
    },
  };
}

export interface MuteStore {
  load(): Promise<boolean>;
  save(muted: boolean): Promise<void>;
}

/** השתקה: מפתח גלובלי בפורטל; מחוץ לפורטל - localStorage של המשחק. */
export function createMuteStore(fallbackKey: string): MuteStore {
  return {
    async load() {
      const s = await getPortalStorage();
      if (s) return (await s.readGlobal(MUTE_KEY, false)) === true;
      try {
        return localStorage.getItem(fallbackKey) === '1';
      } catch {
        return false;
      }
    },

    async save(muted) {
      const s = await getPortalStorage();
      if (s) {
        await s.writeGlobal(MUTE_KEY, muted);
        return;
      }
      try {
        localStorage.setItem(fallbackKey, muted ? '1' : '0');
      } catch {
        /* ראו למעלה */
      }
    },
  };
}
