// האוצרות שלי: הדמות והדרגה, רצף ימים, מדף האוצרות והמסע בין המשחקים.
// אוצר = הישג מ-js/achievements.js עם תמונה. אין לו מצב שמור, חוץ מ"אילו כבר חגגנו".
import { $, currentPlayer, paintPlayer, drawStand, gameFace, plate, url, esc, el, pct, calm } from './portal.js?v=4';
import { PORTAL_GAMES } from './games-data.js?v=22';
import { read, write } from './storage.js?v=2';
import { loadStats, fmtDays } from './player-stats.js?v=2';
import { heroRank } from './hero-rank.js?v=1';
import { playSynth } from './synth.js?v=1';

const SEEN_NS = 'achievements.seen.v1';

// הסדר = הסדר על המדף. id מ-js/achievements.js
const TREASURES = [
  { id: 'first', name: 'צעד ראשון', img: 'boot' },
  { id: 'record', name: 'שיא חדש', img: 'crown' },
  { id: 'hour', name: 'שעה של כיף', img: 'goggles' },
  { id: 'days10', name: '10 ימי משחק', img: 'backpack' },
  { id: 'streak3', name: '3 ימים ברצף', img: 'potion' },
  { id: 'streak7', name: 'שבוע ברצף', img: 'gauntlet' },
  { id: 'levels10', name: '10 שלבים', img: 'key' },
  { id: 'explorer', name: 'כל המשחקים', img: 'compass' },
  { id: 'levels50', name: '50 שלבים', img: 'shield' },
  { id: 'finisher', name: 'סוף משחק', img: 'chest' },
];
const art = (t) => url(`assets/treasures/${t.img}.webp`);

const flame = (on) => `<svg class="${on ? 'on' : ''}" viewBox="0 0 24 28" aria-hidden="true"><path d="M12 1.5c1 5 7.5 8 7.5 15.5a7.5 7.5 0 0 1-15 0c0-3.500 2-5.500 3-7.500 1 1.500 1.500 2 2.500 2.500C10 8 10.500 4.500 12 1.500z"/>${on ? '<path d="M12 14c.6 2 3.200 3 3.200 5.800a3.200 3.200 0 0 1-6.400 0C8.800 17.500 11 16.500 12 14z" fill="#FFE09A"/>' : ''}</svg>`;

function drawStreak(days) {
  const box = $('streak');
  box.setAttribute('aria-label', days ? fmtDays(days) : 'עוד לא התחיל');
  const many = days > 3;
  box.classList.toggle('many', many);
  box.innerHTML = many ? `${days}${flame(true)}` : [1, 2, 3].map((n) => flame(n <= days)).join('');
}

function drawShelf(achievements, fresh = new Set()) {
  const byId = Object.fromEntries(achievements.map((a) => [a.id, a]));
  $('shelf').innerHTML = TREASURES.map((t) => {
    const { cur, max, unlocked } = byId[t.id];
    return `<li class="${unlocked ? 'won' : ''}${fresh.has(t.id) ? ' fresh' : ''}">${plate(unlocked)}<img src="${art(t)}" alt=""><strong>${t.name}</strong>${unlocked ? '<em>שלי!</em>' : `<span class="meter" role="img" aria-label="${cur} מתוך ${max}">${cur ? `<i style="width:${pct(cur, max)}%"></i>` : ''}</span>`}</li>`;
  }).join('');
}

function drawTrip(progress) {
  const C = 2 * Math.PI * 39;
  $('trip').innerHTML = PORTAL_GAMES.map((game) => {
    const r = progress[game.id];
    const levels = r?.kind === 'levels' && r.total > 0 && r.done > 0;
    const text = levels ? `${r.done}/${r.total}` : r?.kind === 'score' && r.best > 0 ? String(Number(r.best)) : '';
    const part = levels ? Math.min(1, r.done / r.total) : text ? 1 : 0;
    const said = levels ? `, ${r.done} מתוך ${r.total}` : text ? `, שיא ${text}` : '';
    return `<a class="tap" data-sound="launch" href="${game.playUrl}" aria-label="${esc(game.card.name)}${said}"><span class="ring"><svg viewBox="0 0 86 86" aria-hidden="true"><circle cx="43" cy="43" r="39"/>${part ? `<circle class="fill" cx="43" cy="43" r="39" stroke-dasharray="${C * part} ${C}" transform="rotate(-90 43 43)"/>` : ''}</svg>${gameFace(game)}</span><b dir="ltr">${text}</b></a>`;
  }).join('');
}

function confetti() {
  if (calm()) return;
  const bits = ['⭐', '✨', '🌟', '💛'];
  for (let i = 0; i < 26; i += 1) {
    const s = el('span', 'confetti', bits[i % bits.length]);
    s.style.setProperty('--x', `${Math.random() * 100}vw`);
    s.style.setProperty('--dx', `${(Math.random() - 0.5) * 30}vw`);
    s.style.setProperty('--d', `${1.2 + Math.random()}s`);
    s.style.setProperty('--r', `${(Math.random() - 0.5) * 720}deg`);
    document.body.append(s);
    s.addEventListener('animationend', () => s.remove());
  }
}

// הדפדפן לא ינגן צליל בטעינה בלי לחיצה, ולכן כפתור
async function celebrate(achievements) {
  const won = achievements.filter((a) => a.unlocked).map((a) => a.id);
  const seen = await read(SEEN_NS, null);
  const known = new Set(Array.isArray(seen?.ids) ? seen.ids : []);
  const fresh = TREASURES.filter((t) => won.includes(t.id) && !known.has(t.id));
  if (!fresh.length) return;
  $('toastArt').src = art(fresh[0]);
  $('toastTitle').textContent = fresh.length === 1 ? 'אוצר חדש!' : `${fresh.length} אוצרות חדשים!`;
  $('toastText').textContent = fresh.map((t) => t.name).join(' · ');
  $('toast').hidden = false;
  $('toastBtn').addEventListener('click', async () => {
    playSynth('unlock');
    confetti();
    drawShelf(achievements, new Set(fresh.map((t) => t.id)));
    $('toast').hidden = true;
    await write(SEEN_NS, { v: 1, ids: won });
  }, { once: true });
}

async function init() {
  const me = await currentPlayer();
  paintPlayer(me);
  drawStand($('stand'), me.char, me.worn, { label: `דרגת גיבור ${heroRank(me.earned)}` });
  const data = await loadStats(me.profile);
  drawStreak(data.summary.current);
  drawShelf(data.achievements);
  drawTrip(data.progress);
  await celebrate(data.achievements);
}

init().catch((err) => console.warn('האוצרות לא נטענו', err));
