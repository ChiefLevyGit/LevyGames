// חנות הדמויות: בוחרים דמות, קונים לה אביזרים, ורואים אותם עליה מיד.
// מה קנוי ובכמה: js/avatar-wallet.js. מי הדמות ומה היא לובשת: js/avatar-state.js.
// המחירים והפריטים: assets/avatars/catalog.json (נבנה ב-scripts/avatar-publish.py).

import { mountAvatar, wearItem, takeOffItem } from './avatar-view.js?v=2';
import { frameAvatar } from './avatar-frame.js?v=1';
import { writeAvatar, resolveAvatar } from './avatar-state.js?v=2';
import { collect, buyItem, balanceOf } from './avatar-wallet.js?v=5';
import { heroesFor } from './heroes.js?v=1';
import { currentPlayer, paintCoins, paintChip, heroOval } from './portal.js?v=1';
import { playSynth } from './synth.js?v=1';

const $ = (id) => document.getElementById(id);
const CONFIRM_MS = 5000;

let catalog = null;
let wallet = null;
let state = null;
let view = null; // { char, worn, stage }
let dir = 'front';
let asking = null; // קנייה בשתי לחיצות, כדי שלא יקנו בטעות
let askTimer = 0;

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const coin = () => el('i', { className: 'coin', ariaHidden: 'true' });
const say = (text) => { $('status').textContent = text; };

/* ---------- ציור ---------- */

// ממלא את הבמה: הדמות וכל מה שהיא לובשת, הכי גדול שנכנס, עומדת על הכן
function frameHero() {
  const now = view;
  const box = $('stage');
  return frameAvatar({ host: $('avatar'), box, stage: now.stage.stage, char: now.char, foot: Math.min(box.clientHeight * 0.05, 26), current: () => now === view });
}

function drawHero() {
  view.stage.draw(view.worn, dir);
  frameHero();
  $('charName').textContent = view.char.label;
  const mine = view.char.items.filter((i) => wallet.owned.includes(i.id)).length;
  $('setCount').textContent = mine === view.char.items.length ? 'הסט שלם! 👑' : `${mine} מתוך ${view.char.items.length}`;
}

function drawPicker() {
  $('picker').replaceChildren(...heroesFor(catalog, { character: state.character, owned: wallet.owned }).map((ch) => {
    const btn = el('button', { type: 'button', className: 'pick tap' });
    btn.innerHTML = heroOval(ch.id);
    btn.append(el('span', { textContent: ch.label }));
    btn.dataset.hero = ch.id;
    btn.setAttribute('aria-pressed', String(ch.id === view.char.id));
    btn.addEventListener('click', () => chooseCharacter(ch.id));
    return btn;
  }));
}

// המצב של כפתור אחד: מה כתוב, מה קורה בלחיצה, ואיך הוא נראה
function buttonState(item) {
  if (wallet.owned.includes(item.id)) {
    return view.worn.has(item.id)
      ? { text: 'להוריד', kind: 'on', act: () => dress(item, false) }
      : { text: 'להלביש', kind: 'own', act: () => dress(item, true) };
  }
  const parent = item.parent && view.char.items.find((i) => i.id === item.parent);
  if (parent && !wallet.owned.includes(parent.id)) return { text: `קודם ${parent.label}`, kind: 'off' };
  const missing = item.price - balanceOf(wallet);
  if (missing > 0) return { text: `חסרים ${missing}`, kind: 'off' };
  return asking === item.id
    ? { text: 'בטוח? כן!', kind: 'sure', act: () => purchase(item) }
    : { text: 'רכישה', kind: 'can', act: () => ask(item) };
}

function drawItems() {
  const focused = document.activeElement?.dataset?.id;
  $('items').replaceChildren(...view.char.items.map((item) => {
    const st = buttonState(item);
    const owned = wallet.owned.includes(item.id);
    const btn = el('button', { type: 'button', className: `buy ${st.kind}`, textContent: st.text, disabled: st.kind === 'off' });
    btn.dataset.id = item.id;
    btn.setAttribute('aria-label', `${item.label}: ${st.text}`);
    if (st.act) btn.addEventListener('click', st.act);
    const price = owned ? el('p', { className: 'price owned', textContent: 'שלך ✓' }) : el('p', { className: 'price' }, coin(), el('b', { textContent: item.price }));
    return el('article', { className: `item${item.price === 180 ? ' flag' : ''}${owned ? ' mine' : ''}` },
      el('h2', { textContent: item.label }),
      el('div', { className: 'pic' }, el('img', { src: item.icon, alt: '', loading: 'lazy' })),
      price, btn);
  }));
  if (focused) $('items').querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

function drawAll() {
  const focused = document.activeElement?.dataset?.hero;
  paintCoins(balanceOf(wallet));
  paintChip(view.char.id);
  drawHero();
  drawPicker();
  if (focused) $('picker').querySelector(`[data-hero="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  drawItems();
}

/* ---------- פעולות ---------- */

function show(char, worn) {
  if (view?.char.id !== char.id) view = { char, stage: mountAvatar($('avatar'), char) };
  view.worn = worn;
}

async function saveWorn() {
  state.worn[view.char.id] = [...view.worn];
  await writeAvatar(state);
}

async function chooseCharacter(id) {
  if (id === view.char.id) return;
  clearAsk();
  state.character = id;
  const next = resolveAvatar(catalog, state);
  show(next.char, next.worn);
  playSynth('select');
  say('');
  drawAll();
  await writeAvatar(state);
}

function clearAsk() { clearTimeout(askTimer); asking = null; }

function ask(item) {
  clearAsk();
  asking = item.id;
  askTimer = setTimeout(() => { clearAsk(); drawItems(); }, CONFIRM_MS);
  playSynth('select');
  drawItems();
}

async function purchase(item) {
  clearAsk();
  const result = await buyItem(item);
  wallet = result.wallet;
  if (result.ok && result.saved === false) { say('הקנייה לא נשמרה במכשיר הזה. אולי הדפדפן במצב פרטי.'); drawAll(); return; }
  if (!result.ok) { drawAll(); return; }
  view.worn = wearItem(view.char, view.worn, item.id);
  drawAll();
  say('איזה יופי! ✨');
  playSynth('fanfare');
  $('stage').classList.remove('cheer');
  void $('stage').offsetWidth; // מתחיל את האנימציה מחדש גם בקנייה שנייה ברצף
  $('stage').classList.add('cheer');
  await saveWorn();
}

async function dress(item, on) {
  clearAsk();
  view.worn = on ? wearItem(view.char, view.worn, item.id) : takeOffItem(view.char, view.worn, item.id);
  playSynth('select');
  say('');
  drawAll();
  await saveWorn();
}

$('turn').addEventListener('click', () => {
  dir = dir === 'front' ? 'back' : 'front';
  playSynth('select');
  drawHero();
});

new ResizeObserver(() => { if (view && wallet) frameHero(); }).observe($('stage'));

/* ---------- התחלה ---------- */

async function init() {
  const me = await currentPlayer();
  ({ catalog, state } = me);
  const paid = await collect(); // משלמים על התקדמות חדשה לפני שמציגים מחירים
  wallet = paid.wallet;
  const start = resolveAvatar(catalog, state);
  // לובשים רק מה ששלה (למשל אחרי סנכרון חלקי בין מכשירים)
  show(start.char, new Set([...start.worn].filter((id) => wallet.owned.includes(id))));
  drawAll();
  if (paid.fresh) say(`מתנה! ${balanceOf(wallet)} מטבעות 🎁`);
  else if (paid.gained) say(`+${paid.gained} מטבעות!`);
}

init().catch((err) => { console.error(err); say('החנות לא נטענה. אפשר לרענן את הדף.'); });
