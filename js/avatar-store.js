// חנות הדמויות: בוחרים דמות, קונים לה אביזרים, ורואים אותם עליה מיד.
// מה קנוי ובכמה: js/avatar-wallet.js. מי הדמות ומה היא לובשת: js/avatar-state.js.
// המחירים והפריטים: assets/avatars/catalog.json (נבנה ב-scripts/avatar-publish.py).

import { ensureProfile } from './profile-gate.js?v=2';
import { CANVAS, loadCatalog, mountAvatar, wearItem, takeOffItem } from './avatar-view.js?v=2';
import { readAvatar, writeAvatar, resolveAvatar } from './avatar-state.js?v=1';
import { collect, buyItem, balanceOf } from './avatar-wallet.js?v=4';
import { playSynth, isMuted, setMuted } from './synth.js?v=1';

const $ = (id) => document.getElementById(id);
const CONFIRM_MS = 5000;
const PET_SLOTS = ['pet', 'petHead', 'petNeck'];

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

// הגבולות (0..1 של הקנבס) של מה שבאמת מצויר בתמונה בגודל הקנבס
const inkCache = new Map();
async function inkOf(img) {
  if (!inkCache.has(img.src)) {
    await img.decode();
    const n = 128;
    const g = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data;
    let [l, t, r, b] = [n, n, 0, 0];
    for (let i = 3; i < px.length; i += 4) {
      if (px[i] < 40) continue;
      const x = ((i - 3) / 4) % n;
      const y = Math.floor((i - 3) / 4 / n);
      l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1);
    }
    inkCache.set(img.src, [l / n, t / n, r / n, b / n]);
  }
  return inkCache.get(img.src);
}

// הגבולות של אביזר, מהמקום שהמנוע נתן לו. לא מודדים על המסך: הבמה מתכווצת רק פריים אחד אחר כך
function boxOf(style) {
  const [left, top, w, h] = [style.left, style.top, style.width, style.height].map(parseFloat);
  const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
  const m = new DOMMatrix(style.transform);
  const pts = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => m.transformPoint(new DOMPoint(x - ox, y - oy)));
  const xs = pts.map((q) => left + ox + q.x);
  const ys = pts.map((q) => top + oy + q.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => v / CANVAS);
}

// ממלא את הבמה: הדמות וכל מה שהיא לובשת, הכי גדול שנכנס, עומדת על הכן
async function frameHero() {
  const now = view;
  const host = $('avatar');
  const { width: W, height: H } = $('stage').getBoundingClientRect();
  if (!W || !H) return;
  const canvas = now.stage.stage;
  const nodes = [...canvas.children];
  const pets = new Set(now.char.items.filter((i) => PET_SLOTS.includes(i.slot)).flatMap((i) => Object.values(i.images).map((im) => im.src)));
  nodes.forEach((img) => { img.style.translate = ''; });
  const all = await Promise.all(nodes.map(async (img) => {
    if (!img.style.width) return inkOf(img); // בסיס, בגד או שכבה: בגודל הקנבס
    return boxOf(img.style); // אביזר: לפי המקום והסיבוב שלו
  })).catch(() => null);
  if (!all?.length || now !== view || canvas.firstChild !== nodes[0]) return;
  const around = (list) => [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...list.map((x) => x[k])));
  const isPet = nodes.map((img) => pets.has(img.src));
  let [l, t, r, b] = around(all);
  if (W < H * 0.75 && isPet.includes(true)) { // במה צרה (טלפון): החיה יושבת צמוד, לפני הרגליים, והדמות נשארת גדולה
    const pet = around(all.filter((_, i) => isPet[i]));
    [l, t, r, b] = around(all.filter((_, i) => !isPet[i]));
    const move = pet[0] < (l + r) / 2 && pet[2] < (l + r) / 2 ? Math.max(0, l - pet[0]) : Math.min(0, r - pet[2]);
    nodes.forEach((img, i) => { if (isPet[i]) img.style.translate = `${move * CANVAS}px 0`; });
    b = Math.max(b, pet[3]);
  }
  const foot = Math.min(H * 0.05, 26);
  const size = Math.min((W * 0.96) / (r - l), (H - foot - 8) / (b - t));
  Object.assign(host.style, { width: `${size}px`, height: `${size}px`, left: `${W / 2 - size * (l + r) / 2}px`, top: `${H - foot - size * b}px` });
}

function drawHero() {
  view.stage.draw(view.worn, dir);
  frameHero();
  $('charName').textContent = view.char.label;
  const mine = view.char.items.filter((i) => wallet.owned.includes(i.id)).length;
  $('setCount').textContent = mine === view.char.items.length ? 'הסט שלם! 👑' : `${mine} מתוך ${view.char.items.length}`;
}

function drawPicker() {
  $('picker').replaceChildren(...catalog.characters.map((ch) => {
    const btn = el('button', { type: 'button', className: 'pick' }, el('img', { src: ch.thumb, alt: '' }), el('span', { textContent: ch.label }));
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
    ? { text: 'בטוחה? כן!', kind: 'sure', act: () => purchase(item) }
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
  $('balance').textContent = balanceOf(wallet);
  drawHero();
  drawPicker();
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

async function paintMute() {
  const m = await isMuted();
  $('muteToggle').textContent = m ? '🔇' : '🔊';
  $('muteToggle').setAttribute('aria-pressed', String(m));
}
$('muteToggle').addEventListener('click', async () => { await setMuted(!(await isMuted())); await paintMute(); });

/* ---------- התחלה ---------- */

async function init() {
  [catalog] = await Promise.all([loadCatalog(), ensureProfile(), paintMute()]);
  const paid = await collect(); // משלמים על התקדמות חדשה לפני שמציגים מחירים
  wallet = paid.wallet;
  state = await readAvatar();
  const start = resolveAvatar(catalog, state);
  // לובשים רק מה ששלה (למשל אחרי סנכרון חלקי בין מכשירים)
  show(start.char, new Set([...start.worn].filter((id) => wallet.owned.includes(id))));
  drawAll();
  if (paid.fresh) say(`מתנה! ${balanceOf(wallet)} מטבעות 🎁`);
  else if (paid.gained) say(`+${paid.gained} מטבעות!`);
}

init().catch((err) => { console.error(err); say('החנות לא נטענה. אפשר לרענן את הדף.'); });
