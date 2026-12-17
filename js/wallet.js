// ארנק המטבעות. מתוייג-פרופיל: לכל ילדה ארנק משלה (wallet.v1).
//
// איך מרוויחים - *נגזרת* של חוזה ההתקדמות (חוק שני ב-CLAUDE.md), לא מצב חדש:
//   כל שלב חדש שעוברים    = COINS_PER_LEVEL
//   כל שיא חדש             = COINS_PER_BEST
// הארנק זוכר עד איפה כבר שילם לכל משחק (paid), ומשלם רק על מה שנוסף מאז.
// לכן אף משחק לא צריך לדעת שיש מטבעות, ומשחק חדש שמדווח התקדמות משלם לבד.
//
// למה דווקא ככה: מטבעות על התקדמות אמיתית ולא על זמן או על סבב. לשחק שוב
// שלב קל לא מרוויח כלום, אז אין טעם "לטחון", ואין צורך במגבלה יומית.
// משחקים שמדווחים רק session (שחמט, משחק המשימות) לא משלמים כרגע.
//
// אין כאן כסף אמיתי, אין הגרלות, אין פריטים שנעלמים ואין "מבצע לזמן מוגבל".

import { read, write, readAllProgress } from './storage.js?v=2';
import { itemById } from './shop-catalog.js?v=1';

export const WALLET_NS = 'wallet.v1';
export const COINS_PER_LEVEL = 10;
export const COINS_PER_BEST = 15;
export const WELCOME_GIFT = 50;
const MAX_LOG = 60;

const SINGLE_SLOTS = ['hat', 'face', 'pet', 'theme'];

const emptyWallet = () => ({
  v: 1,
  earned: WELCOME_GIFT,
  spent: 0,
  paid: {},
  owned: [],
  equipped: {},
  hiddenDecor: [],
  log: [{ at: Date.now(), gameId: null, coins: WELCOME_GIFT, reason: 'welcome' }],
});

const asNumber = (x) => Number(x) || 0;

function normalize(raw) {
  if (!raw || raw.v !== 1) return emptyWallet();
  return {
    ...emptyWallet(),
    ...raw,
    paid: raw.paid || {},
    owned: Array.isArray(raw.owned) ? raw.owned : [],
    equipped: raw.equipped || {},
    hiddenDecor: Array.isArray(raw.hiddenDecor) ? raw.hiddenDecor : [],
    log: Array.isArray(raw.log) ? raw.log : [],
  };
}

export const balanceOf = (wallet) => Math.max(0, asNumber(wallet.earned) - asNumber(wallet.spent));

// כל השינויים בארנק בטור - כמו updateStats ב-storage.js. read-modify-write
// אסינכרוני בלי תור = קנייה ותשלום שקורים יחד דורסים זה את זה.
let queue = Promise.resolve();

function update(mutate) {
  const run = queue.then(async () => {
    const raw = await read(WALLET_NS, null);
    const wallet = normalize(raw);
    const result = mutate(wallet) || {};
    // בלי שינוי - לא כותבים, כדי לא לדחוף לענן בכל כניסה לדף
    const fresh = raw?.v !== 1; // ארנק חדש - כולל מתנת הפתיחה
    if (result.dirty === false && !fresh) return { wallet, fresh, ...result };
    wallet.log = wallet.log.slice(-MAX_LOG);
    await write(WALLET_NS, wallet);
    return { wallet, fresh, ...result };
  });
  queue = run.catch((err) => console.warn('עדכון הארנק נכשל', err));
  return run;
}

export async function readWallet() {
  return normalize(await read(WALLET_NS, null));
}

// משלם על כל התקדמות חדשה מאז הפעם הקודמת. נקרא בכל כניסה לפורטל.
// מחזיר { wallet, gained, levels, bests, fresh }. הפעם הראשונה משלמת גם על מה
// שכבר הושג לפני שהיו מטבעות - זו עבודה אמיתית שלהן.
export async function collect() {
  const progress = await readAllProgress();
  return update((wallet) => {
    let gained = 0;
    let levels = 0;
    let bests = 0;
    for (const [gameId, record] of Object.entries(progress)) {
      const paid = wallet.paid[gameId] || {};
      if (record.kind === 'levels') {
        const done = asNumber(record.done);
        const before = asNumber(paid.done);
        if (done > before) {
          const coins = (done - before) * COINS_PER_LEVEL;
          gained += coins;
          levels += done - before;
          wallet.log.push({ at: Date.now(), gameId, coins, reason: 'levels', count: done - before });
          // רק עולה: אם משחק אופס, לא משלמים שוב על אותם שלבים
          wallet.paid[gameId] = { ...paid, done };
        }
      } else if (record.kind === 'score') {
        const best = asNumber(record.best);
        if (best > asNumber(paid.best)) {
          gained += COINS_PER_BEST;
          bests += 1;
          wallet.log.push({ at: Date.now(), gameId, coins: COINS_PER_BEST, reason: 'best', value: best });
          wallet.paid[gameId] = { ...paid, best };
        }
      }
    }
    wallet.earned = asNumber(wallet.earned) + gained;
    return { gained, levels, bests, dirty: gained > 0 };
  });
}

export async function buy(itemId) {
  const item = itemById(itemId);
  if (!item) return { ok: false, reason: 'unknown' };
  return update((wallet) => {
    if (wallet.owned.includes(item.id)) return { ok: false, reason: 'owned', dirty: false };
    if (balanceOf(wallet) < item.price) return { ok: false, reason: 'poor', dirty: false };
    wallet.spent = asNumber(wallet.spent) + item.price;
    wallet.owned.push(item.id);
    if (SINGLE_SLOTS.includes(item.slot)) wallet.equipped[item.slot] = item.id; // לובשים מיד
    wallet.log.push({ at: Date.now(), gameId: null, coins: -item.price, reason: 'buy', itemId: item.id });
    return { ok: true, item };
  });
}

// לובשים/מורידים פריט שכבר שלה. קישוט: מציגים/מסתירים בחדר.
export async function toggleItem(itemId) {
  const item = itemById(itemId);
  if (!item) return { ok: false };
  return update((wallet) => {
    if (!wallet.owned.includes(item.id)) return { ok: false, dirty: false };
    if (item.slot === 'decor') {
      const hidden = new Set(wallet.hiddenDecor);
      if (hidden.has(item.id)) hidden.delete(item.id); else hidden.add(item.id);
      wallet.hiddenDecor = [...hidden];
    } else if (wallet.equipped[item.slot] === item.id) {
      delete wallet.equipped[item.slot];
    } else {
      wallet.equipped[item.slot] = item.id;
    }
    return { ok: true };
  });
}

export function isActive(wallet, item) {
  if (!wallet.owned.includes(item.id)) return false;
  if (item.slot === 'decor') return !wallet.hiddenDecor.includes(item.id);
  return wallet.equipped[item.slot] === item.id;
}
