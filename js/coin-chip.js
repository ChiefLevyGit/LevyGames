// מונה המטבעות בסרגל העליון, והודעת "הרווחת מטבעות!" כשחוזרים מהמשחקים.
// נטען בדפי הפורטל (לא בדפי המשחקים): המשחקים לא יודעים שיש מטבעות.
// התשלום עצמו קורה כאן, ב-collect() - ראו js/wallet.js.

import { getActiveProfile } from './profiles.js?v=2';
import { collect, balanceOf, WELCOME_GIFT } from './wallet.js?v=1';
import { playCelebrate } from './hub-sounds.js?v=3';

const tools = document.querySelector('.nav-tools');

function buildChip() {
  const chip = document.createElement('a');
  chip.className = 'coin-chip';
  chip.href = new URL('../store.html', import.meta.url).href;
  chip.setAttribute('aria-label', 'המטבעות שלי - לחנות');
  chip.innerHTML = '<span aria-hidden="true">🪙</span><span class="coin-chip-count">0</span>';
  tools?.prepend(chip);
  return chip;
}

function showToast(gained, levels, bests, fresh) {
  const parts = [];
  if (levels) parts.push(levels === 1 ? 'שלב חדש' : `${levels} שלבים חדשים`);
  if (bests) parts.push(bests === 1 ? 'שיא חדש' : `${bests} שיאים חדשים`);
  const toast = document.createElement('div');
  toast.className = 'coin-toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <span class="coin-toast-emoji" aria-hidden="true">🪙</span>
    <div><strong></strong><p></p></div>
    <a class="btn btn-primary coin-toast-btn">לחנות</a>
    <button type="button" class="coin-toast-close" aria-label="סגירה">✕</button>
  `;
  const total = gained + (fresh ? WELCOME_GIFT : 0);
  toast.querySelector('strong').textContent = fresh ? `קיבלת ${total} מטבעות!` : `הרווחת ${gained} מטבעות!`;
  const lines = [];
  if (fresh) lines.push(`${WELCOME_GIFT} מתנת פתיחה של החנות`);
  if (parts.length) lines.push(`${gained} על ${parts.join(' ו')}`);
  toast.querySelector('p').textContent = fresh ? `${lines.join(', ועוד ')}. כל הכבוד!` : `על ${parts.join(' ו')}. כל הכבוד!`;
  const storeBtn = toast.querySelector('.coin-toast-btn');
  if (/\/store\.html$/.test(location.pathname)) storeBtn.remove();
  else storeBtn.href = new URL('../store.html', import.meta.url).href;
  toast.querySelector('.coin-toast-close').addEventListener('click', () => toast.remove());
  document.body.appendChild(toast);
  playCelebrate();
  setTimeout(() => toast.remove(), 9000);
}

async function waitForProfile() {
  // בכניסה ראשונה המסך "איך קוראים לך" עוד פתוח - מחכים לו בשקט
  for (let i = 0; i < 400; i += 1) {
    if (await getActiveProfile()) return true;
    await new Promise((r) => { setTimeout(r, 1500); });
  }
  return false;
}

let chip = null;

export async function refreshCoins({ announce = true } = {}) {
  if (!(await getActiveProfile())) return null;
  const result = await collect();
  if (!chip) chip = buildChip();
  chip.querySelector('.coin-chip-count').textContent = String(balanceOf(result.wallet));
  document.dispatchEvent(new CustomEvent('levygames:coins', { detail: { balance: balanceOf(result.wallet) } }));
  if (announce && (result.gained > 0 || result.fresh)) showToast(result.gained, result.levels, result.bests, result.fresh);
  return result;
}

waitForProfile().then((ok) => { if (ok) refreshCoins(); }).catch((err) => console.warn('מטבעות לא נטענו', err));

// חשבון משפחתי: אחרי סנכרון ההתקדמות אולי השתנתה
document.addEventListener('levygames:sync', (e) => {
  if (e.detail?.changed) refreshCoins({ announce: false }).catch(() => {});
});
// החנות מודיעה כשקנו משהו
document.addEventListener('levygames:wallet-changed', (e) => {
  if (chip && e.detail) chip.querySelector('.coin-chip-count').textContent = String(e.detail.balance);
});
