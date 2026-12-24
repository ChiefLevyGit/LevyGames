// בית: ברכה, שתי דלתות, "ממשיכים" למשחק האחרון, חנות ואוצרות.
import { $, currentPlayer, paintPlayer, drawStand, gameFace, gameMedia, watchVideos, esc, PLAY } from './portal.js?v=1';
import { PORTAL_GAMES } from './games-data.js?v=20';
import { readAllProgress } from './storage.js?v=2';

const DOOR_GAME = 'double-trouble'; // הקליפ שבדלת "לשחק"
const MAX_STEPS = 12;

const doors = $('doorGames');
doors.innerHTML = gameMedia(PORTAL_GAMES.find((g) => g.id === DOOR_GAME));
watchVideos(doors);

// המשחק האחרון שעוד יש מה להמשיך בו. סיימו את כולו = לא מציעים
function gameToContinue(progress) {
  const open = (r) => (r.kind === 'levels' ? r.done > 0 && r.done < r.total : r.kind === 'session' && r.hasSave);
  return PORTAL_GAMES
    .map((game) => ({ game, record: progress[game.id] }))
    .filter(({ record }) => record && open(record))
    .sort((a, b) => (b.record.lastPlayed || 0) - (a.record.lastPlayed || 0))[0];
}

function drawContinue(found) {
  if (!found) return;
  const { game, record } = found;
  let steps = '';
  if (record.kind === 'levels') {
    const n = Math.min(record.total, MAX_STEPS);
    const on = Math.max(1, Math.floor((record.done / record.total) * n));
    steps = `<span class="steps" role="img" aria-label="${record.done} מתוך ${record.total}">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'done' : ''}"></i>`).join('')}</span>`;
  }
  const tile = $('continue');
  tile.href = game.playUrl;
  tile.innerHTML = `${gameFace(game)}<span>ממשיכים: ${esc(game.card.name)}${steps}</span>${PLAY}`;
  tile.hidden = false;
}

async function init() {
  const me = await currentPlayer();
  paintPlayer(me);
  drawStand($('avatar'), me.char, me.worn, { mini: true });
  drawContinue(gameToContinue(await readAllProgress()));
  document.body.classList.add('ready');
}

init().catch((err) => { console.warn('דף הבית לא נטען עד הסוף', err); document.body.classList.add('ready'); });
