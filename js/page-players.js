// מי משחק היום: בחירת שחקן, שחקן חדש (שם + דמות), ובחירה או החלפה של דמות לשחקן קיים.
//
//   players.html          יש שחקנים -> רשימה. אין -> ישר לשחקן חדש
//   players.html#hero     השחקן הפעיל בוחר דמות (הגיע מ-currentPlayer ב-portal.js)
//   ?next=games.html      לאן ממשיכים אחר כך
//
// הדמות נשמרת ב-avatar.v1 של השחקן, אותו מקום שהחנות והמשחקים קוראים.
import { $, esc, el, heroOval, drawFigure, drawStand } from './portal.js?v=3';
import { listProfiles, getActiveProfile, setActiveProfile, createProfile } from './profiles.js?v=2';
import { AVATAR_NS, readAvatar, writeAvatar, resolveAvatar, hasAvatar } from './avatar-state.js?v=2';
import { loadCatalog } from './avatar-view.js?v=2';
import { readFor, migrateLegacyData } from './storage.js?v=2';
import { heroesFor, lookOf } from './heroes.js?v=4';
import { WALLET_NS } from './avatar-wallet.js?v=5';
import { playSynth } from './synth.js?v=1';

const LONG_NAME = 8; // מעל זה הכתב קטן יותר, כדי שהשם לא ייגע בשולי הכרטיס
const PAGES = ['index.html', 'games.html', 'stats.html', 'dashboard.html', 'avatar-store.html'];
const asked = new URLSearchParams(location.search).get('next');
const goOn = () => { location.href = PAGES.includes(asked) ? asked : 'index.html'; };

let catalog = null;
let players = [];
let mode = 'pick'; // pick | new | hero
let hero = null;
let target = null; // לשחקן קיים: { id, state, owned }. נהיה הפעיל רק בשמירה, כדי ש"חזרה" לא תשנה כלום

/* ---------- רשימת השחקנים ---------- */

async function drawPlayers() {
  const cards = await Promise.all(players.map(async (p) => {
    const [state, wallet] = await Promise.all([readFor(p.id, AVATAR_NS, null), readFor(p.id, WALLET_NS, null)]);
    const cell = el('div', 'cell');
    const who = { id: p.id, state: state?.v === 1 ? state : null, owned: wallet?.owned || [] };
    const btn = el('button', 'player tap');
    cell.append(btn);
    btn.type = 'button';
    const name = el('strong', p.name.length > LONG_NAME ? 'long' : '', p.name);
    if (state?.v === 1 && state.character) {
      const { char, worn } = resolveAvatar(catalog, { character: state.character, worn: state.worn || {} });
      const look = lookOf(char.id);
      btn.style.cssText = `--c:${look.c};--d:${look.d};--l:${look.l}`;
      const figure = el('span', 'figure hop');
      btn.append(figure, name);
      cell.ready = () => drawFigure(figure, char, new Set([...worn].filter((id) => who.owned.includes(id))), { pets: false });
      const swap = el('button', 'swap tap', 'להחליף דמות');
      swap.type = 'button';
      swap.setAttribute('aria-label', `להחליף דמות: ${p.name}`);
      swap.addEventListener('click', () => { playSynth('select'); show('hero', who); });
      cell.append(swap);
    } else { // שחקן מלפני הדמויות: האמוג׳י שלו, עד שיבחר דמות
      const look = lookOf('witch');
      btn.style.cssText = `--c:${look.c};--d:${look.d};--l:${look.l}`;
      btn.append(el('span', 'emoji', p.emoji), name);
    }
    btn.addEventListener('click', async () => {
      await setActiveProfile(p.id);
      playSynth('hello');
      if (await hasAvatar()) setTimeout(goOn, 260);
      else show('hero', who);
    });
    return cell;
  }));
  $('who').querySelectorAll('.cell').forEach((n) => n.remove());
  $('who').prepend(...cards);
  cards.forEach((c) => c.ready?.());
}

/* ---------- בחירת דמות ---------- */

function drawHeroes() {
  const list = heroesFor(catalog, { character: target?.state?.character, owned: target?.owned });
  $('ovals').style.setProperty('--n', list.length);
  $('ovals').innerHTML = list.map((c) => `<button type="button" class="pick tap" data-id="${c.id}" aria-pressed="false">${heroOval(c.id)}<span>${esc(c.label)}</span></button>`).join('');
  const now = target?.state?.character;
  choose(list.some((c) => c.id === now) ? now : list[0].id);
}

function choose(id) {
  hero = id;
  $('ovals').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  $('newStand').hidden = false;
  const { char, worn } = resolveAvatar(catalog, { character: id, worn: target?.state?.worn || {} });
  drawStand($('newStand'), char, new Set([...worn].filter((i) => target?.owned.includes(i))), { label: char.label });
}

function show(next, who = null) {
  mode = next;
  target = who;
  $('pick').hidden = mode !== 'pick';
  $('create').hidden = mode === 'pick';
  if (mode === 'pick') return;
  const isNew = mode === 'new';
  $('nameRow').hidden = !isNew;
  $('nm').required = isNew;
  $('heroTitle').classList.toggle('ask', !isNew);
  $('back').hidden = !players.length;
  drawHeroes();
  if (isNew) $('nm').focus({ preventScroll: true });
}

async function save(e) {
  e.preventDefault();
  const button = $('start');
  if (button.disabled) return;
  const name = $('nm').value.trim();
  if (mode === 'new' && !name) { $('nm').focus(); return; }
  button.disabled = true; // לחיצה כפולה לא יוצרת שני שחקנים
  try {
    if (mode === 'new') {
      const profile = await createProfile({ name });
      await setActiveProfile(profile.id);
      await migrateLegacyData(profile.id); // רצה פעם אחת במכשיר: שמירות מלפני הפרופילים
    } else await setActiveProfile(target.id);
    const state = await readAvatar();
    await writeAvatar({ ...state, character: hero });
    playSynth('fanfare');
    setTimeout(goOn, 420);
  } catch (err) {
    console.warn('השחקן לא נשמר', err);
    button.disabled = false;
  }
}

// מכשיר חדש עם חשבון משפחתי מחובר: השחקנים כבר בענן. מחכים לסנכרון (עד 5 שניות) לפני
// ששואלים "איך קוראים לך", אחרת ייווצר שחקן כפול. בלי חשבון זה חוזר מיד.
async function playersFromCloud() {
  const synced = await Promise.race([
    import('./cloud-sync.js?v=1').then((m) => m.start()).catch(() => false),
    new Promise((resolve) => { setTimeout(() => resolve(false), 5000); }),
  ]);
  return synced ? listProfiles() : [];
}

async function init() {
  [catalog, players] = await Promise.all([loadCatalog(), listProfiles()]);
  if (!players.length) players = await playersFromCloud();
  $('ovals').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    playSynth('select');
    choose(btn.dataset.id);
  });
  $('addPlayer').addEventListener('click', () => { playSynth('select'); show('new'); });
  $('back').addEventListener('click', () => { playSynth('select'); show('pick'); });
  $('newForm').addEventListener('submit', save);
  const active = await getActiveProfile();
  if (!players.length) show('new');
  else {
    if (location.hash === '#hero' && active && !(await hasAvatar())) show('hero', { id: active.id, state: null, owned: [] });
    else show('pick');
    await drawPlayers();
  }
}

init().catch((err) => console.error('מסך השחקנים לא נטען', err));
