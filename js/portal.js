// המעטפת של הפורטל: מי משחק עכשיו, מטבעות, השתקה, צלילים, וציור דמויות.
// כל דף טוען את המודול הזה, ומעליו מודול קטן משלו (js/page-*.js).
//
// שם שחקן הוא קלט משתמש -> textContent / esc() בלבד.

import { getActiveProfile } from './profiles.js?v=2';
import { loadCatalog, mountAvatar } from './avatar-view.js?v=2';
import { readAvatar, resolveAvatar, hasAvatar } from './avatar-state.js?v=2';
import { frameAvatar, PET_SLOTS } from './avatar-frame.js?v=1';
import { peek } from './avatar-wallet.js?v=5';
import { lookOf, THUMB_HEIGHT } from './heroes.js?v=3';
import { playSynth, isMuted, setMuted } from './synth.js?v=1';

export const $ = (id) => document.getElementById(id);
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((100 * a) / b)) : 0);
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// שורש הפורטל, גם מתוך podcasts/ ובכל תת-נתיב אירוח
const ROOT = new URL('../', import.meta.url).href;
export const url = (path) => new URL(path, ROOT).href;

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* ================= אייקונים ================= */

export const PLAY = '<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24"><path d="M18.5 3.5v17L4.5 12z" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>';
export const plate = (gold) => {
  const [a, b, c] = gold ? ['#8F6420', '#F4C152', '#FFE09A'] : ['#131D38', '#33457A', '#33457A'];
  return `<svg class="plate" aria-hidden="true" viewBox="0 0 300 70" preserveAspectRatio="none"><ellipse cx="150" cy="40" rx="148" ry="29" fill="${a}"/><ellipse cx="150" cy="31" rx="148" ry="29" fill="${b}"/><ellipse cx="150" cy="31" rx="120" ry="20" fill="${c}"/></svg>`;
};

/* ================= דמויות ================= */

const thumbOf = (id) => url(`assets/avatars/${id}/thumb.webp`);

// תמונה מתוך חלון: [cx, cy, d] = מרכז וקוטר בפיקסלים של המקור. הכל באחוזים, אז זה עובד בכל גודל.
const windowed = (src, height, [cx, cy, d], ratio = 1) => `<img src="${src}" alt="" style="height:${(height / d) * 100}%;left:${50 - (cx / (d * ratio)) * 100}%;top:${50 - (cy / d) * 100}%">`;

// תוכן של עיגול עם פנים. העיגול עצמו (.face) נותן את הגודל
export const heroFace = (id) => windowed(thumbOf(id), THUMB_HEIGHT, lookOf(id).face);
export function gameFace(game) {
  const { hero, face, colors } = game.card;
  let inner = `<b aria-hidden="true">${game.emoji}</b>`;
  if (hero) inner = heroFace(hero);
  else if (face) inner = windowed(url(game.poster), 320, face);
  return `<span class="face" style="--c:${hero ? lookOf(hero).l : colors[2]}">${inner}</span>`;
}

// מסגרת אליפסה 3:4, מהראש ועד הברכיים
export function heroOval(id) {
  const look = lookOf(id);
  return `<span class="oval" style="--l:${look.l}">${windowed(thumbOf(id), THUMB_HEIGHT, [look.body, 122, 300], 0.75)}</span>`;
}

// דמות מלאה עם מה שהיא לובשת, ממלאת את box. מחזיר פונקציה שמציירת שוב (אחרי שינוי גודל)
export function drawFigure(box, char, worn, { pets = true } = {}) {
  const host = el('span', 'canvas');
  box.replaceChildren(host);
  const view = mountAvatar(host, char);
  view.draw(worn, 'front', { hideSlots: pets ? [] : PET_SLOTS });
  const frame = () => frameAvatar({ host, box, stage: view.stage, char, current: () => host.isConnected });
  new ResizeObserver(frame).observe(box);
  return frame;
}

// הדמות על כן הזהב
export function drawStand(box, char, worn, { label = '', mini = false } = {}) {
  box.classList.add('stand');
  box.classList.toggle('mini', mini);
  box.innerHTML = plate(true);
  const figure = el('span', 'figure hero hop');
  figure.setAttribute('role', 'img');
  figure.setAttribute('aria-label', char.label);
  box.append(figure);
  if (label) box.append(el('span', 'label', label));
  drawFigure(figure, char, worn, { pets: !mini });
}

/* ================= וידאו ותמונה של משחק ================= */

// הקובץ המקורי, שלם. וידאו יורד רק כשהוא נכנס למסך (watchVideos), ועד אז רואים את הפוסטר
export function gameMedia(game) {
  if (game.poster && game.video) {
    return `<span class="media filled"><video data-src="${url(game.video)}" poster="${url(game.poster)}" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video></span>`;
  }
  if (game.poster) return `<span class="media filled"><img src="${url(game.poster)}" alt="" loading="lazy"></span>`;
  const [from, to] = game.gradient;
  return `<span class="media emoji" style="--g1:${from};--g2:${to}" aria-hidden="true"><b>${game.emoji}</b></span>`;
}

let observer = null;
export function watchVideos(root) {
  observer?.disconnect();
  if (calm() || !('IntersectionObserver' in window)) return; // פוסטר בלבד, הווידאו כלל לא יורד
  observer = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) {
      if (!target.src) target.src = target.dataset.src;
      target.play().catch(() => {}); // autoplay נחסם - הפוסטר נשאר, וזה בסדר
    } else if (!target.paused) target.pause();
  }), { threshold: 0.4 });
  root.querySelectorAll('video[data-src]').forEach((v) => observer.observe(v));
}

/* ================= מי משחק ================= */

const HERE = location.pathname.split('/').pop() || 'index.html';

// השחקן, הדמות שלו והמטבעות. אין שחקן או שעוד לא בחר דמות -> למסך הבחירה, וההבטחה לא נפתרת.
export async function currentPlayer({ required = true } = {}) {
  const profile = await getActiveProfile();
  const chosen = Boolean(profile) && await hasAvatar();
  if (!chosen) {
    if (!required) return null;
    location.replace(url(`players.html?next=${encodeURIComponent(HERE)}${profile ? '#hero' : ''}`));
    return new Promise(() => {});
  }
  const [catalog, state, purse] = await Promise.all([loadCatalog(), readAvatar(), peek()]);
  const { char, worn } = resolveAvatar(catalog, state);
  return { profile, catalog, state, char, worn: new Set([...worn].filter((id) => purse.wallet.owned.includes(id))), ...purse };
}

export function paintCoins(balance) {
  document.querySelectorAll('[data-coins]').forEach((node) => { node.textContent = balance; });
}

export function paintChip(charId) {
  const chip = $('meChip');
  if (!chip) return;
  chip.style.setProperty('--c', lookOf(charId).c);
  chip.innerHTML = heroFace(charId);
}

export function paintPlayer(me) {
  paintCoins(me.balance);
  paintChip(me.char.id);
  document.querySelectorAll('[data-player]').forEach((node) => { node.textContent = me.profile.name; });
}

/* ================= צליל והשתקה ================= */

const NAV_DELAY_MS = 240; // שהצליל יספיק להישמע לפני שהדף מתחלף

async function wireMute() {
  const btn = $('muteToggle');
  if (!btn) return;
  const paint = (m) => btn.setAttribute('aria-pressed', String(m));
  paint(await isMuted());
  btn.addEventListener('click', async () => {
    const next = !(await isMuted());
    await setMuted(next);
    paint(next);
    if (!next) playSynth('unmute');
  });
}

// קישורי הפורטל: צליל ואז מעבר. data-sound בוחר צליל אחר (למשל launch לכניסה למשחק)
let muted = false;
function wireLinks() {
  document.addEventListener('click', async (e) => {
    const link = e.target.closest('a.tap, .tabs a');
    if (!link || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (new URL(link.href).pathname === location.pathname) return;
    if (muted) return;
    e.preventDefault();
    playSynth(link.dataset.sound || 'nav');
    setTimeout(() => { location.href = link.href; }, NAV_DELAY_MS);
  });
  const sync = () => isMuted().then((m) => { muted = m; });
  sync();
  $('muteToggle')?.addEventListener('click', () => setTimeout(sync, 60));
}

wireMute();
wireLinks();

// סנכרון ממכשיר אחר (כשיהיה חשבון משפחתי): טוענים מחדש פעם אחת, המשיכה הבאה כבר ריקה
document.addEventListener('levygames:sync', (e) => { if (e.detail?.changed) location.reload(); });
