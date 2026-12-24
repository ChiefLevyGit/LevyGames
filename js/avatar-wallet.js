// הארנק של חנות הדמויות (wallet.v1). מטבעות הם נגזרת של חוזה ההתקדמות: paid זוכר עד איפה
// שולם ({ done } לשלבים, { wins } לניצחונות), ומשלמים רק על מה שנוסף, ורק על משחק שיש לו כלל ב-coin-rules.js.

import { read, write, readAllProgress } from './storage.js?v=2';
import { coinsForLevels, coinsPerWin, payFrom, WELCOME_GIFT } from './coin-rules.js?v=5';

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

function dueLevels(gameId, record, paid) {
  const from = Math.max(num(paid.done), payFrom(gameId, record)); // שלבים ישנים לא משלמים
  if (record.kind !== 'levels' || num(record.done) <= from) return null;
  const coins = coinsForLevels(gameId, record.done) - coinsForLevels(gameId, from);
  return { gameId, coins, reason: 'levels', count: num(record.done) - from, paid: { ...paid, done: num(record.done) } };
}

function dueWins(gameId, record, paid) {
  const wins = { ...paid.wins };
  let coins = 0;
  let count = 0;
  for (const [type, total] of Object.entries(record.wins || {})) {
    const added = num(total) - num(wins[type]);
    const each = coinsPerWin(gameId, type);
    if (added <= 0 || !each) continue;
    coins += added * each;
    count += added;
    wins[type] = num(total);
  }
  return { gameId, coins, reason: 'wins', count, paid: { ...paid, wins } };
}

// כמה מגיע על מה שעוד לא שולם: [{ gameId, coins, reason, count, paid }]. לא משנה כלום.
// paid = מה לרשום בארנק אחרי התשלום. משחק מדווח שלבים או ניצחונות, לא את שניהם.
const dueCoins = (wallet, progress) => Object.entries(progress)
  .map(([gameId, record]) => (record.wins ? dueWins : dueLevels)(gameId, record, wallet.paid[gameId] || {}))
  .filter((due) => due?.coins > 0);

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
    for (const { gameId, coins, reason, count, paid } of dueCoins(wallet, progress)) {
      wallet.log.push({ at: Date.now(), gameId, coins, reason, count });
      wallet.paid[gameId] = paid; // רק עולה: איפוס משחק לא משלם שוב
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
