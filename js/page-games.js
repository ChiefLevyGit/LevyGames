// דף המשחקים: כרטיסים עם הסרטון המקורי, סינון לפי נושא, והתקדמות.
// הדף לא מכיר אף משחק: הכל מ-js/games-data.js ומחוזה ההתקדמות (js/storage.js).
import { $, currentPlayer, paintPlayer, gameMedia, watchVideos, esc, pct } from './portal.js?v=2';
import { PORTAL_GAMES } from './games-data.js?v=22';
import { readAllProgress } from './storage.js?v=2';
import { playSynth } from './synth.js?v=1';

const ALL = 'הכל';
const MAX_STARS = 2;
const STAR = '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>';
const star = (on) => `<svg class="${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true">${STAR}</svg>`;

let progress = {};
let topic = ALL;

// שלושת סוגי ההתקדמות מהחוזה
function progressHTML(game, record) {
  if (record?.kind === 'levels' && record.total && record.done > 0) {
    const text = `${record.done}/${record.total} ${game.progressUnit || 'שלבים'}`;
    return `<span class="progress game-progress"><i style="width:${pct(record.done, record.total)}%"></i><span class="sr-only">${esc(text)}</span></span>`;
  }
  if (record?.kind === 'score' && record.best > 0) return `<span class="mark game-progress">שיא: ${Number(record.best)}</span>`;
  if (record?.kind === 'session' && record.hasSave) return '<span class="mark game-progress">ממשיכים מאיפה שעצרנו</span>';
  return '';
}

function cardHTML(game) {
  const { name, level, colors: [c, d, l] } = game.card;
  return `<article class="game tap" data-game-id="${game.id}" style="--c:${c};--d:${d};--l:${l}">
    <a class="tap" data-sound="launch" href="${game.playUrl}">${gameMedia(game)}
      <span class="game-info"><strong>${esc(name)}</strong>${progressHTML(game, progress[game.id])}
        <span class="game-row"><span class="tag">${esc(game.card.topic)}</span><span class="stars" role="img" aria-label="${level === 1 ? 'קל' : 'מאתגר'}">${Array.from({ length: MAX_STARS }, (_, i) => star(i < level)).join('')}</span></span>
      </span></a>
    <a class="how tap" href="${game.instructionsUrl}" data-sound="select" aria-label="איך משחקים: ${esc(name)}"><span aria-hidden="true">?</span></a>
  </article>`;
}

function draw() {
  const topics = [ALL, ...new Set(PORTAL_GAMES.map((g) => g.card.topic))];
  $('chips').innerHTML = topics.map((t) => `<button type="button" class="chip tap" data-topic="${t}" aria-pressed="${t === topic}">${t}</button>`).join('');
  $('games').innerHTML = PORTAL_GAMES.filter((g) => topic === ALL || g.card.topic === topic).map(cardHTML).join('');
  watchVideos($('games'));
}

$('chips').addEventListener('click', (e) => {
  const chip = e.target.closest('button');
  if (!chip) return;
  topic = chip.dataset.topic;
  playSynth('select');
  draw();
  $('chips').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
});

async function init() {
  const me = await currentPlayer();
  paintPlayer(me);
  progress = await readAllProgress();
  draw();
}

// כרטיסים בלי התקדמות עדיפים על דף ריק
init().catch((err) => { console.warn('ההתקדמות לא נטענה', err); draw(); });
