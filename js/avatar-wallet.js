// הארנק של חנות הדמויות (wallet.v1). מטבעות הם נגזרת של חוזה ההתקדמות: paid זוכר עד איפה
// שולם, ומשלמים רק על מה שנוסף, ורק על משחק שיש לו כלל ב-coin-rules.js.

import { read, write, readAllProgress } from './storage.js?v=2';
import { coinsForLevels, payFrom, WELCOME_GIFT } from './coin-rules.js?v=4';

export const WALLET_NS = 'wallet.v1';
const MAX_LOG = 60;
const num = (x) => Number(x) || 0;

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

// כמה מגיע על התקדמות שעוד לא שולמה: [{ gameId, record, paid, from, coins }]. לא משנה כלום.
function dueCoins(wallet, progress) {
  const due = [];
  for (const [gameId, record] of Object.entries(progress)) {
    const paid = wallet.paid[gameId] || {};
    const from = Math.max(num(paid.done), payFrom(gameId, record)); // שלבים ישנים לא משלמים
    if (record.kind !== 'levels' || num(record.done) <= from) continue;
    const coins = coinsForLevels(gameId, record.done) - coinsForLevels(gameId, from);
    if (coins) due.push({ gameId, record, paid, from, coins });
  }
  return due;
}

// לתצוגה בפורטל: כולל מטבעות שהרוויחו במשחק ועוד לא נאספו בחנות. רק קורא, החנות היא שאוספת.
// balance = מה יש לבזבז. earned = כל מה שהרוויחו אי פעם (לדרגת הגיבור).
export async function peek() {
  const [wallet, progress] = await Promise.all([readWallet(), readAllProgress()]);
  const waiting = dueCoins(wallet, progress).reduce((sum, d) => sum + d.coins, 0);
  return { wallet, balance: balanceOf(wallet) + waiting, earned: num(wallet.earned) + waiting };
}

// משלם על התקדמות חדשה במשחקים שמזכים במטבעות. נקרא בכניסה לחנות. מחזיר { wallet, gained, fresh }
export async function collect() {
  const progress = await readAllProgress();
  return update((wallet) => {
    let gained = 0;
    for (const { gameId, record, paid, from, coins } of dueCoins(wallet, progress)) {
      wallet.log.push({ at: Date.now(), gameId, coins, reason: 'levels', count: num(record.done) - from });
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
