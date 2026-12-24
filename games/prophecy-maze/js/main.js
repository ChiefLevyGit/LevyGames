// מבוך הטירה (המזהה נשאר prophecy-maze, כי לפיו נשמרת ההתקדמות): חיבור בין המנוע, הלוח, השמירה והמסך.

import { LEVELS } from './levels.js?v=3';
import { CommandMazeEngine } from './engine.js?v=1';
import { Board } from './board.js?v=5';
import { GAME_ID, loadSave, completeLevel } from './save.js?v=1';
import { sfx, initMute, toggleMute } from './sound.js?v=1';
import { coinsAtLevel } from '../../../js/coin-rules.js?v=5';
import { loadCatalog, mountAvatar } from '../../../js/avatar-view.js?v=2';
import { readAvatar, resolveAvatar } from '../../../js/avatar-state.js?v=2';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const icon = (cmd) => el('span', { className: 'ic', innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${cmd}"/></svg>` });
const starCoins = (got, total) => Array.from({ length: total }, (_, i) => el('i', { className: i < got ? 'star-coin' : 'star-coin empty' }));

const CMD = { F: 'קדימה', L: 'שמאלה', R: 'ימינה' };
const FAIL = {
  crash_wall: ['🏰', 'אופס, כאן נגמר המבוך!'],
  crash_rock: ['🧱', 'בום! חומה. הולכים מסביב?'],
  fall_pit: ['💦', 'פלאש! נפלת לבאר.'],
  incomplete: ['🚪', 'עוד קצת! השער מחכה.'],
};
const ANIMAL = {
  fox: ['🦊', 'ששש... השועל ישן!'],
  bear: ['🐻', 'הדוב לא זז מכאן.'],
  frog: ['🐸', 'לא דורכים על נסיך!'],
  hedgehog: ['🦔', 'אאוץ׳, קוצים!'],
  owl: ['🦉', 'הינשוף באמצע שיעור.'],
};

const engine = new CommandMazeEngine(LEVELS);
const board = new Board($('stage'));
let save = null;
let avatar = null;
let runToken = 0; // ריצה ישנה שנשארה באוויר (עברו שלב, איפסו) מפסיקה לבד
let activeStep = -1;
let failedStep = -1;

/* ---------- ציור ---------- */

function drawHeader(collected = 0) {
  const lv = engine.level;
  $('levelNo').textContent = lv.id;
  $('levelTotal').textContent = LEVELS.length;
  $('levelName').textContent = lv.name;
  $('hintText').textContent = lv.hint;
  $('stars').replaceChildren(...starCoins(collected, lv.stars.length));
  $('stars').setAttribute('aria-label', `${collected} מתוך ${lv.stars.length} מטבעות כוכב`);
}

function drawProgram() {
  const { program, level, status } = engine;
  const running = status === 'running';
  const full = program.length >= level.maxCommands;
  $('count').textContent = `${program.length}/${level.maxCommands}`;
  $('empty').hidden = program.length > 0;
  $('count').classList.toggle('full', full);
  $('program').replaceChildren(...program.map((cmd, i) => {
    const chip = el('button', { type: 'button', className: `chip c-${cmd}`, disabled: running }, el('small', { textContent: i + 1 }), icon(cmd));
    chip.classList.toggle('now', i === activeStep);
    chip.classList.toggle('oops', i === failedStep);
    chip.setAttribute('aria-label', `צעד ${i + 1}: ${CMD[cmd]}${i === failedStep ? ', כאן נתקענו' : ''}. לחיצה מוחקת`);
    chip.addEventListener('click', () => edit(() => engine.removeCommand(i), sfx.remove));
    return chip;
  }));
  const mark = activeStep >= 0 ? activeStep : failedStep;
  ($('program').children[mark] || $('program').lastElementChild)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.querySelectorAll('[data-cmd]').forEach((b) => { b.disabled = running || full; });
  $('run').disabled = running || !program.length;
  $('clear').disabled = running || !program.length;
}

function showFail(outcome, step) {
  const thing = step && engine.level.obstacles.find((o) => o.x === step.to.x && o.y === step.to.y);
  const [emoji, title] = outcome === 'crash_animal' ? ANIMAL[thing.variant] : FAIL[outcome];
  $('failEmoji').textContent = emoji;
  $('failTitle').textContent = title;
  $('hint').hidden = true;
  $('fail').hidden = false;
}

/* ---------- מהלך המשחק ---------- */

function openLevel(index) {
  runToken += 1;
  engine.loadLevel(index);
  activeStep = -1;
  failedStep = -1;
  $('fail').hidden = true;
  $('hint').hidden = true;
  board.load(engine.level);
  drawHeader();
  drawProgram();
}

function backToStart() {
  runToken += 1;
  engine.status = 'idle';
  activeStep = -1;
  $('fail').hidden = true;
  board.reset();
  drawHeader();
  drawProgram();
}

// כל שינוי בתוכנית מחזיר את הדמות להתחלה
function edit(change, sound) {
  if (!change()) return;
  sound();
  failedStep = -1;
  backToStart();
}

const add = (cmd) => edit(() => engine.addCommand(cmd), sfx.click);

async function run() {
  if (engine.status === 'running' || !engine.program.length) return;
  failedStep = -1;
  backToStart();
  $('hint').hidden = true;
  const token = runToken;
  engine.status = 'running';
  const sim = engine.simulateProgram();
  let collected = 0;

  for (const step of sim.steps) {
    activeStep = step.stepIndex;
    drawProgram();
    if (step.event === 'turn') sfx.turn();
    else if (step.event === 'move' || step.event === 'win') sfx.step();
    else if (step.event === 'fall_pit') setTimeout(sfx.fall, 350);
    else setTimeout(sfx.bump, 260);
    await board.step(step);
    if (token !== runToken) return;
    if (step.collectedStar) {
      collected += 1;
      sfx.star();
      drawHeader(collected);
    }
  }

  activeStep = -1;
  if (sim.outcome === 'win') {
    await finishLevel(sim, token);
    return;
  }
  engine.status = 'fail';
  const last = sim.outcome === 'incomplete' ? null : sim.steps.at(-1);
  if (last) failedStep = last.stepIndex;
  else sfx.hmm();
  drawProgram();
  showFail(sim.outcome, last);
}

async function finishLevel(sim, token) {
  const { level } = engine;
  // שומרים לפני החגיגה: אם סוגרים את הדף באמצע, המטבעות כבר שלה
  const first = await completeLevel(save, LEVELS, level.id, sim.starsCollected);
  if (token !== runToken) return;
  const coins = coinsAtLevel(GAME_ID, level.id);
  sfx.win();
  board.cheer();
  if (first) { sfx.star(); await board.prize(coins.base + coins.bonus); } else await new Promise((r) => { setTimeout(r, 700); });
  if (token !== runToken) return;
  engine.status = 'win';
  drawProgram();
  showWin(sim, first, coins);
}

/* ---------- חלונות ---------- */

function showWin(sim, first, coins) {
  const lastLevel = engine.level.id === LEVELS.length;
  $('winTitle').textContent = lastLevel ? 'ניצחת את הטירה!' : 'השער נפתח!';
  $('winStars').replaceChildren(...starCoins(sim.starsCollected, sim.totalStars));
  $('winStars').setAttribute('aria-label', `אספת ${sim.starsCollected} מתוך ${sim.totalStars} מטבעות`);
  const pay = (n, text) => el('p', { className: 'pay' }, el('b', { textContent: `+${n}` }), ` ${text}`);
  $('winPay').replaceChildren(...(first ? [
    pay(coins.base, 'מטבעות לחנות'),
    ...(coins.bonus ? [pay(coins.bonus, 'בונוס!')] : []),
  ] : [el('p', { className: 'pay-note', textContent: 'את המטבעות מכאן כבר קיבלת.' })]));
  $('next').hidden = lastLevel;
  if (avatar) mountAvatar($('winAvatar'), avatar.char).draw(avatar.worn, 'front');
  $('win').showModal();
}

function showLevels() {
  $('levelsDone').textContent = save.done === LEVELS.length ? 'סיימת הכול! 👑' : `${save.done} מתוך ${LEVELS.length}`;
  $('levelList').replaceChildren(...LEVELS.map((lv, i) => {
    const locked = lv.id > save.done + 1;
    const { bonus } = coinsAtLevel(GAME_ID, lv.id);
    const btn = el('button', { type: 'button', className: 'lv', disabled: locked },
      el('b', { textContent: locked ? '🔒' : lv.id }),
      el('span', { textContent: lv.name }),
      el('span', { className: 'dots' }, ...starCoins(save.stars[lv.id] || 0, lv.stars.length)));
    if (bonus) btn.append(el('em', { textContent: `בונוס ${bonus}+` }));
    btn.classList.toggle('done', lv.id <= save.done);
    btn.classList.toggle('here', i === engine.currentLevelIndex);
    btn.setAttribute('aria-label', `שלב ${lv.id}: ${lv.name}${locked ? ', נעול' : ''}${bonus ? `, בונוס ${bonus} מטבעות` : ''}`);
    btn.addEventListener('click', () => { sfx.click(); $('levels').close(); openLevel(i); });
    return btn;
  }));
  $('levels').showModal();
  $('levelList').querySelector('.here').scrollIntoView({ block: 'center' });
}

/* ---------- חיווט ---------- */

const onClick = (id, fn) => $(id).addEventListener('click', () => { sfx.click(); fn(); });
document.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => add(b.dataset.cmd)));
$('run').addEventListener('click', run);
$('clear').addEventListener('click', () => edit(() => engine.clearProgram(), sfx.remove));
onClick('fix', backToStart);
onClick('hintBtn', () => { $('fail').hidden = true; $('hint').hidden = !$('hint').hidden; });
onClick('hintOk', () => { $('hint').hidden = true; });
onClick('levelsBtn', showLevels);
onClick('levelsClose', () => $('levels').close());
board.onDrag = () => { $('swipe').hidden = true; };
onClick('next', () => { $('win').close(); openLevel(engine.currentLevelIndex + 1); });
onClick('again', () => { $('win').close(); backToStart(); });
$('win').addEventListener('cancel', backToStart);

const paintMute = (m) => { $('mute').textContent = m ? '🔇' : '🔊'; $('mute').setAttribute('aria-pressed', String(m)); };
$('mute').addEventListener('click', async () => paintMute(await toggleMute()));

addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const cmd = { ArrowUp: 'F', ArrowLeft: 'L', ArrowRight: 'R' }[e.key];
  if (cmd) { e.preventDefault(); add(cmd); } else if (e.key === 'Backspace') {
    e.preventDefault();
    edit(() => engine.removeCommand(engine.program.length - 1), sfx.remove);
  } else if (e.key === 'Enter' && e.target === document.body) run();
});

async function init() {
  paintMute(await initMute());
  save = await loadSave(LEVELS);
  try {
    avatar = resolveAvatar(await loadCatalog(), await readAvatar());
  } catch (err) {
    console.warn('הדמות לא נטענה, ממשיכים עם אמוג׳י', err);
  }
  board.setAvatar(avatar);
  openLevel(Math.min(save.done, LEVELS.length - 1)); // השלב הבא שעוד לא סיימה
  $('swipe').hidden = false; // נעלם בגרירה הראשונה, או לבד (maze.css)
}

init();
