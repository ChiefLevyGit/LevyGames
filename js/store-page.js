// דף החנות: החדר של הילדה (הדמות + מה שקנתה) והמדפים.
// כל המצב בארנק (js/wallet.js); הדף רק מציג אותו ושולח קנייה/לבישה.

import { ensureProfile } from './profile-gate.js?v=2';
import { CATEGORIES, ITEMS, DEFAULT_THEME_BG, itemById } from './shop-catalog.js?v=1';
import { readWallet, buy, toggleItem, balanceOf, isActive } from './wallet.js?v=1';
import { refreshCoins } from './coin-chip.js?v=1';
import { playSynth } from './synth.js?v=1';
import { playCelebrate } from './hub-sounds.js?v=3';

const $ = (id) => document.getElementById(id);
let profile = null;
let wallet = null;
let pendingBuy = null; // קנייה בשתי לחיצות: "לקנות" ואז "בטוחה? כן"
let pendingTimer = 0;

function renderRoom() {
  const room = $('room');
  const theme = itemById(wallet.equipped.theme);
  room.style.background = theme?.bg || DEFAULT_THEME_BG;
  room.classList.toggle('room-dark', !!theme?.dark);

  const hat = itemById(wallet.equipped.hat);
  const face = itemById(wallet.equipped.face);
  const pet = itemById(wallet.equipped.pet);

  const avatar = $('roomAvatar');
  avatar.innerHTML = `
    <div class="avatar-figure" style="background: ${profile.color || '#FBCFE8'};">
      <span class="avatar-base" aria-hidden="true"></span>
      ${hat ? '<span class="avatar-hat" aria-hidden="true"></span>' : ''}
      ${face ? '<span class="avatar-face" aria-hidden="true"></span>' : ''}
    </div>
    ${pet ? '<span class="avatar-pet" aria-hidden="true"></span>' : ''}
    <p class="avatar-name"></p>
  `;
  avatar.querySelector('.avatar-base').textContent = profile.emoji;
  if (hat) avatar.querySelector('.avatar-hat').textContent = hat.emoji;
  if (face) avatar.querySelector('.avatar-face').textContent = face.emoji;
  if (pet) avatar.querySelector('.avatar-pet').textContent = pet.emoji;
  // textContent - השם הוא קלט של המשתמשת
  avatar.querySelector('.avatar-name').textContent = pet ? `${profile.name} ו${pet.name}` : profile.name;

  const decor = ITEMS.filter((item) => item.slot === 'decor' && isActive(wallet, item));
  $('roomDecor').innerHTML = decor.length
    ? decor.map((item) => `<span class="decor-item" title="${item.name}">${item.emoji}</span>`).join('')
    : '<p class="room-empty">החדר עוד ריק. מה נשים בו?</p>';
}

function buttonFor(item, balance) {
  const owned = wallet.owned.includes(item.id);
  if (owned) {
    const active = isActive(wallet, item);
    const label = item.slot === 'decor'
      ? (active ? '✓ בחדר' : 'לשים בחדר')
      : (active ? '✓ בשימוש' : (item.slot === 'pet' ? 'לקחת איתי' : 'לבחור'));
    return `<button type="button" class="btn ${active ? 'btn-ghost' : 'btn-secondary'} shop-btn" data-action="toggle" data-id="${item.id}" aria-pressed="${active}">${label}</button>`;
  }
  if (pendingBuy === item.id) {
    return `<button type="button" class="btn btn-primary shop-btn confirm" data-action="buy" data-id="${item.id}">בטוחה? כן, לקנות</button>`;
  }
  if (balance >= item.price) {
    return `<button type="button" class="btn btn-primary shop-btn" data-action="ask" data-id="${item.id}">לקנות · 🪙 ${item.price}</button>`;
  }
  return `<button type="button" class="btn btn-ghost shop-btn" disabled>🪙 ${item.price} · חסרים ${item.price - balance}</button>`;
}

function renderShelves() {
  const balance = balanceOf(wallet);
  $('shelves').innerHTML = CATEGORIES.map((cat) => {
    const items = ITEMS.filter((item) => item.slot === cat.id);
    return `
      <section class="shelf" aria-labelledby="shelf-${cat.id}">
        <h2 class="shelf-title" id="shelf-${cat.id}"><span aria-hidden="true">${cat.emoji}</span> ${cat.name}</h2>
        <p class="shelf-hint">${cat.hint}</p>
        <div class="shelf-grid">
          ${items.map((item) => `
            <article class="shop-item${wallet.owned.includes(item.id) ? ' owned' : ''}">
              <span class="shop-emoji" aria-hidden="true" ${item.bg ? `style="background: ${item.bg};"` : ''}>${item.emoji}</span>
              <h3 class="shop-name">${item.name}</h3>
              ${buttonFor(item, balance)}
            </article>
          `).join('')}
        </div>
      </section>
    `;
  }).join('');
}

function render() {
  $('storeBalance').textContent = String(balanceOf(wallet));
  renderRoom();
  renderShelves();
}

function announce() {
  document.dispatchEvent(new CustomEvent('levygames:wallet-changed', { detail: { balance: balanceOf(wallet) } }));
}

$('shelves').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  clearTimeout(pendingTimer);

  if (action === 'ask') {
    pendingBuy = id;
    playSynth('select');
    renderShelves();
    // לא אישרה תוך כמה שניות - חוזרים למצב רגיל, בלי לחץ
    pendingTimer = setTimeout(() => { pendingBuy = null; renderShelves(); }, 5000);
    return;
  }

  pendingBuy = null;
  if (action === 'buy') {
    const result = await buy(id);
    wallet = result.wallet;
    if (result.ok) playCelebrate();
  } else if (action === 'toggle') {
    const result = await toggleItem(id);
    wallet = result.wallet;
    playSynth('select');
  }
  render();
  announce();
});

async function init() {
  profile = await ensureProfile();
  $('storeTitle').textContent = `${profile.emoji} החנות של ${profile.name}`;
  // משלמים על התקדמות חדשה לפני שמציגים את המדפים
  const result = await refreshCoins({ announce: true });
  wallet = result?.wallet || await readWallet();
  render();
}

init().catch((err) => console.warn('החנות לא נטענה', err));

document.addEventListener('levygames:sync', async (e) => {
  if (!e.detail?.changed) return;
  wallet = await readWallet();
  render();
});
