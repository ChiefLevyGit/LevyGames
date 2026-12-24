// הישגים: זמן מסך ב-14 הימים האחרונים, איפה הזמן הולך, וטבלה של כל הילדים.
import { $, currentPlayer, paintPlayer, el } from './portal.js?v=1';
import { listProfiles } from './profiles.js?v=2';
import { loadStats, fmtTime, fmtAgo, fmtDays, lastDays, gameName, WEEKDAYS } from './player-stats.js?v=1';
import { playSynth } from './synth.js?v=1';

const CHART_DAYS = 14;
const BAR_PX = 125;
const TOP_GAMES = 5;

let all = [];
let viewed = null;

const byTime = (stats) => Object.entries(stats.games).filter(([, g]) => g.ms > 0).sort((a, b) => b[1].ms - a[1].ms);

function drawBars({ profile, stats }) {
  const days = lastDays(CHART_DAYS).map(({ key, date }) => {
    const ms = stats.days[key]?.ms || 0;
    return { date, min: ms > 0 ? Math.max(1, Math.round(ms / 60_000)) : 0 };
  });
  const peak = Math.max(1, ...days.map((d) => d.min));
  $('barsWho').textContent = `${profile.name} · ${CHART_DAYS} ימים`;
  $('bars').setAttribute('aria-label', `דקות משחק ביום: ${days.map((d) => `${d.date.getDate()}/${d.date.getMonth() + 1} ${d.min}`).join(', ')}`);
  $('bars').innerHTML = days.map(({ date, min }) => `<div><b>${min || ''}</b><i class="${min ? '' : 'zero'}" style="height:${Math.max(4, (min / peak) * BAR_PX)}px"></i><small>${WEEKDAYS[date.getDay()]}</small></div>`).join('');
}

function drawShare({ stats }) {
  const rows = byTime(stats).slice(0, TOP_GAMES);
  const box = $('share');
  if (!rows.length) { box.replaceChildren(el('p', 'empty', 'עוד לא שיחקו. הזמן יופיע כאן.')); return; }
  box.replaceChildren(...rows.map(([id, g]) => {
    const head = el('div', 'topic', gameName(id));
    head.append(el('span', '', fmtTime(g.ms)));
    const track = el('div', 'track');
    const fill = el('i');
    fill.style.width = `${Math.max(3, (g.ms / rows[0][1].ms) * 100)}%`;
    track.append(fill);
    const row = el('div');
    row.append(head, track);
    return row;
  }));
}

function drawKids() {
  const week = lastDays(7).map((d) => d.key);
  $('kids').replaceChildren(...all.map(({ profile, stats, summary }) => {
    const weekMs = week.reduce((sum, k) => sum + (stats.days[k]?.ms || 0), 0);
    const last = Math.max(0, ...Object.values(stats.games).map((g) => g.lastPlayed || 0));
    const fav = byTime(stats)[0];
    const name = el('th', '', profile.name);
    name.scope = 'row';
    const tr = el('tr');
    tr.append(name, ...[weekMs ? fmtTime(weekMs) : '—', summary.current ? fmtDays(summary.current) : '—', fav ? gameName(fav[0]) : '—', fmtAgo(last)].map((t) => el('td', '', t)));
    return tr;
  }));
}

function drawWho() {
  const box = $('whoChips');
  box.hidden = all.length < 2;
  box.replaceChildren(...all.map(({ profile }) => {
    const chip = el('button', 'chip tap', profile.name);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(profile.id === viewed));
    chip.addEventListener('click', () => {
      playSynth('select');
      show(profile.id);
      box.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    return chip;
  }));
}

function show(id) {
  const data = all.find((d) => d.profile.id === id) || all[0];
  viewed = data.profile.id;
  drawWho();
  drawBars(data);
  drawShare(data);
}

async function init() {
  const me = await currentPlayer();
  paintPlayer(me);
  all = await Promise.all((await listProfiles()).map(loadStats));
  show(me.profile.id);
  drawKids();
}

init().catch((err) => console.warn('דף ההישגים לא נטען', err));
