// מי משחק היום: בחירת שחקן, שחקן חדש (שם + דמות), ובחירת דמות לשחקן ותיק שעוד אין לו.
//
//   players.html          יש שחקנים -> רשימה. אין -> ישר לשחקן חדש
//   players.html#hero     השחקן הפעיל בוחר דמות (הגיע מ-currentPlayer ב-portal.js)
//   ?next=games.html      לאן ממשיכים אחר כך
//
// הדמות נשמרת ב-avatar.v1 של השחקן, אותו מקום שהחנות והמשחקים קוראים.
import { $, esc, el, heroOval, drawFigure, drawStand } from './portal.js?v=1';
import { listProfiles, getActiveProfile, setActiveProfile, createProfile } from './profiles.js?v=2';
import { AVATAR_NS, readAvatar, writeAvatar, resolveAvatar, hasAvatar } from './avatar-state.js?v=2';
import { loadCatalog } from './avatar-view.js?v=2';
import { readFor, migrateLegacyData } from './storage.js?v=2';
import { heroesFor, lookOf } from './heroes.js?v=1';
import { WALLET_NS } from './avatar-wallet.js?v=5';
import { playSynth } from './synth.js?v=1';

const PAGES = ['index.html', 'games.html', 'stats.html', 'dashboard.html', 'avatar-store.html'];
const asked = new URLSearchParams(location.search).get('next');
const goOn = () => { location.href = PAGES.includes(asked) ? asked : 'index.html'; };

let catalog = null;
let players = [];
let mode = 'pick'; // pick | new | hero
let hero = null;

/* ---------- רשימת השחקנים ---------- */

async function drawPlayers() {
  const cards = await Promise.all(players.map(async (p) => {
    const [state, wallet] = await Promise.all([readFor(p.id, AVATAR_NS, null), readFor(p.id, WALLET_NS, null)]);
    const btn = el('button', 'player tap');
    btn.type = 'button';
    const name = el('strong', '', p.name);
    if (state?.v === 1 && state.character) {
      const { char, worn } = resolveAvatar(catalog, { character: state.character, worn: state.worn || {} });
      const look = lookOf(char.id);
      btn.style.cssText = `--c:${look.c};--d:${look.d};--l:${look.l}`;
      const figure = el('span', 'figure hop');
      btn.append(figure, name);
      const owned = wallet?.owned || [];
      btn.ready = () => drawFigure(figure, char, new Set([...worn].filter((id) => owned.includes(id))), { pets: false });
    } else { // שחקן מלפני הדמויות: האמוג׳י שלו, עד שיבחר דמות
      const look = lookOf('witch');
      btn.style.cssText = `--c:${look.c};--d:${look.d};--l:${look.l}`;
      btn.append(el('span', 'emoji', p.emoji), name);
    }
    btn.addEventListener('click', async () => {
      await setActiveProfile(p.id);
      playSynth('hello');
      if (await hasAvatar()) setTimeout(goOn, 260);
      else show('hero', p);
    });
    return btn;
  }));
  $('who').querySelectorAll('.player:not(.new)').forEach((n) => n.remove());
  $('who').prepend(...cards);
  cards.forEach((c) => c.ready?.());
}

/* ---------- בחירת דמות ---------- */

function drawHeroes() {
  const list = heroesFor(catalog);
  $('ovals').innerHTML = list.map((c) => `<button type="button" class="pick tap" data-id="${c.id}" aria-pressed="false">${heroOval(c.id)}<span>${esc(c.label)}</span></button>`).join('');
  $('ovals').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    playSynth('select');
    choose(btn.dataset.id);
  });
}

function choose(id) {
  hero = id;
  $('ovals').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  $('newStand').hidden = false;
  const char = catalog.characters.find((c) => c.id === id);
  drawStand($('newStand'), char, new Set(), { label: char.label });
}

function show(next, profile = null) {
  mode = next;
  $('pick').hidden = mode !== 'pick';
  $('create').hidden = mode === 'pick';
  if (mode === 'pick') return;
  const isNew = mode === 'new';
  $('nameRow').hidden = !isNew;
  $('nm').required = isNew;
  $('heroTitle').textContent = isNew ? 'ובוחרים דמות' : `${profile.name}, בוחרים דמות!`;
  $('heroTitle').classList.toggle('ask', !isNew);
  $('back').hidden = !players.length;
  if (!hero) choose(heroesFor(catalog)[0].id);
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
    }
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
  drawHeroes();
  $('addPlayer').addEventListener('click', () => { playSynth('select'); show('new'); });
  $('back').addEventListener('click', () => { playSynth('select'); show('pick'); });
  $('newForm').addEventListener('submit', save);
  const active = await getActiveProfile();
  if (!players.length) show('new');
  else {
    if (location.hash === '#hero' && active && !(await hasAvatar())) show('hero', active);
    else show('pick');
    await drawPlayers();
  }
}

init().catch((err) => console.error('מסך השחקנים לא נטען', err));
