// הארנק של חנות הדמויות. אותו רקורד ואותם כללים כמו js/wallet.js שב-PR #3 (wallet.v1):
// מטבעות הם נגזרת של חוזה ההתקדמות, paid זוכר עד איפה שולם, ומשלמים רק על מה שנוסף.
// מה ששונה: משלמים רק על משחק שיש לו כלל ב-coin-rules.js, והפריטים מקטלוג האווטרים.
//
// לפני מיזוג של PR #3: חייב להישאר collect() אחד. שני מימושים על אותו מפתח = ה-PR ישלם
// על כל המשחקים, ועל המבוך 10 לשלב במקום 3.

import { read, write, readAllProgress } from './storage.js?v=2';
import { coinsForLevels, WELCOME_GIFT } from './coin-rules.js?v=2';

export const WALLET_NS = 'wallet.v1';
const MAX_LOG = 60;
const num = (x) => Number(x) || 0;

// אותם שדות כמו ב-PR #3, כדי ששני הדפים יקראו את אותו ארנק
const emptyWallet = () => ({
  v: 1, earned: WELCOME_GIFT, spent: 0, paid: {}, owned: [], equipped: {}, hiddenDecor: [],
  log: [{ at: Date.now(), gameId: null, coins: WELCOME_GIFT, reason: 'welcome' }],
});

function normalize(raw) {
  if (raw?.v !== 1) return emptyWallet();
  return {
    ...emptyWallet(),
    ...raw,
    paid: raw.paid || {},
    owned: Array.isArray(raw.owned) ? raw.owned : [],
    log: Array.isArray(raw.log) ? raw.log : [],
  };
}

export const balanceOf = (wallet) => Math.max(0, num(wallet.earned) - num(wallet.spent));

// כל השינויים בטור: read-modify-write אסינכרוני בלי תור = קנייה ותשלום דורסים זה את זה
let queue = Promise.resolve();
function update(mutate) {
  const run = queue.then(async () => {
    const raw = await read(WALLET_NS, null);
    const wallet = normalize(raw);
    const fresh = raw?.v !== 1;
    const result = mutate(wallet);
    if (!result.dirty && !fresh) return { wallet, fresh, ...result };
    wallet.log = wallet.log.slice(-MAX_LOG);
    const saved = await write(WALLET_NS, wallet);
    return { wallet, fresh, saved, ...result };
  });
  queue = run.catch((err) => console.warn('עדכון הארנק נכשל', err));
  return run;
}

export const readWallet = async () => normalize(await read(WALLET_NS, null));

// משלם על התקדמות חדשה במשחקים שמזכים במטבעות. נקרא בכניסה לחנות. מחזיר { wallet, gained, fresh }
export async function collect() {
  const progress = await readAllProgress();
  return update((wallet) => {
    let gained = 0;
    for (const [gameId, record] of Object.entries(progress)) {
      const paid = wallet.paid[gameId] || {};
      if (record.kind !== 'levels' || num(record.done) <= num(paid.done)) continue;
      const coins = coinsForLevels(gameId, record.done) - coinsForLevels(gameId, paid.done);
      if (!coins) continue; // משחק בלי כלל: לא משלמים, וגם לא מסמנים ב-paid כאילו שולם
      wallet.log.push({ at: Date.now(), gameId, coins, reason: 'levels', count: num(record.done) - num(paid.done) });
      wallet.paid[gameId] = { ...paid, done: num(record.done) }; // רק עולה: איפוס משחק לא משלם שוב
      gained += coins;
    }
    wallet.earned = num(wallet.earned) + gained;
    return { gained, dirty: gained > 0 };
  });
}

// item = פריט מקטלוג האווטרים ({ id, price, parent }). אביזר לחיה דורש שהחיה כבר שלה.
export async function buyItem(item) {
  return update((wallet) => {
    if (wallet.owned.includes(item.id)) return { ok: false, reason: 'owned' };
    if (item.parent && !wallet.owned.includes(item.parent)) return { ok: false, reason: 'parent' };
    if (balanceOf(wallet) < item.price) return { ok: false, reason: 'poor' };
    wallet.spent = num(wallet.spent) + item.price;
    wallet.owned.push(item.id);
    wallet.log.push({ at: Date.now(), gameId: null, coins: -item.price, reason: 'buy', itemId: item.id });
    return { ok: true, dirty: true };
  });
}
