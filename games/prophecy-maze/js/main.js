// מבוך הנבואה: חיבור בין המנוע, הלוח, השמירה והמסך.

import { LEVELS } from './levels.js?v=2';
import { CommandMazeEngine } from './engine.js?v=1';
import { Board } from './board.js?v=4';
import { GAME_ID, loadSave, completeLevel } from './save.js?v=1';
import { sfx, initMute, toggleMute } from './sound.js?v=1';
import { coinsAtLevel } from '../../../js/coin-rules.js?v=3';
import { loadCatalog, mountAvatar } from '../../../js/avatar-view.js?v=2';
import { readAvatar, resolveAvatar } from '../../../js/avatar-state.js?v=1';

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
  crash_wall: ['🧱', 'זה קצה המבוך', 'אי אפשר לצאת מכאן. בדקי את הצעד האדום.'],
  crash_rock: ['🧱', 'חומה בדרך!', 'אי אפשר לעבור דרך חומה. איך עוקפים אותה?'],
  fall_pit: ['💦', 'פלאש! נפלת לבאר', 'הכול בסדר, רק קצת רטוב. איך עוקפים את הבאר?'],
  incomplete: ['📜', 'הנבואה נגמרה מוקדם', 'התיבה עוד מחכה. הוסיפי צעדים.'],
};
const ANIMAL = {
  fox: ['🦊', 'ששש... השועל ישן', 'לא מעירים אותו. איך עוקפים?'],
  bear: ['🐻', 'הדוב שומר על המעבר', 'הוא לא זז מכאן. איך עוקפים?'],
  frog: ['🐸', 'נסיך הצפרדעים יושב כאן', 'לא דורכים על נסיך! איך עוקפים?'],
  hedgehog: ['🦔', 'אאוץ׳, קוצים!', 'הקיפוד קורא מגילה. איך עוקפים?'],
  owl: ['🦉', 'הינשוף באמצע שיעור', 'לא מפריעים לו. איך עוקפים?'],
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
  $('full').hidden = !full || running;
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
  const [emoji, title, text] = outcome === 'crash_animal' ? ANIMAL[thing.variant] : FAIL[outcome];
  $('failEmoji').textContent = emoji;
  $('failTitle').textContent = title;
  $('failText').textContent = text;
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
  await board.burst(first ? coins.base + coins.bonus : 0);
  if (token !== runToken) return;
  engine.status = 'win';
  drawProgram();
  showWin(sim, first, coins);
}

/* ---------- חלונות ---------- */

function showWin(sim, first, coins) {
  const lastLevel = engine.level.id === LEVELS.length;
  $('winTitle').textContent = lastLevel ? 'הנבואה הגדולה התגשמה!' : 'הנבואה התגשמה!';
  $('winStars').replaceChildren(...starCoins(sim.starsCollected, sim.totalStars));
  $('winStarsText').textContent = sim.starsCollected === sim.totalStars
    ? 'אספת את כל מטבעות הכוכב' : `אספת ${sim.starsCollected} מתוך ${sim.totalStars} מטבעות כוכב`;
  const pay = (n, text) => el('p', { className: 'pay' }, el('b', { textContent: `+${n}` }), ` ${text}`);
  const note = (text) => el('p', { className: 'pay-note', textContent: text });
  $('winPay').replaceChildren(...(first ? [
    pay(coins.base, 'מטבעות מהתיבה'),
    ...(coins.bonus ? [pay(coins.bonus, `בונוס על שלב ${engine.level.id}`)] : []),
    note('המטבעות מחכים לך בחנות הדמויות.'),
  ] : [note('את המטבעות של השלב הזה כבר קיבלת.')]));
  $('next').hidden = lastLevel;
  if (avatar) mountAvatar($('winAvatar'), avatar.char).draw(avatar.worn, 'front');
  $('win').showModal();
}

function showLevels() {
  $('levelsDone').textContent = save.done === LEVELS.length ? 'סיימת את כל המבוך!' : `סיימת ${save.done} מתוך ${LEVELS.length}`;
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
onClick('spinL', () => board.rotate(1));
onClick('spinR', () => board.rotate(-1));
onClick('tilt', () => board.tilt());
onClick('recenter', () => board.recenter());
board.onView = () => {
  $('recenter').hidden = !board.moved;
  $('tilt').setAttribute('aria-pressed', String(board.fromAbove));
};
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
    $('heroName').textContent = avatar.char.label;
  } catch (err) {
    console.warn('הדמות לא נטענה, ממשיכים עם אמוג׳י', err);
  }
  board.setAvatar(avatar);
  openLevel(Math.min(save.done, LEVELS.length - 1)); // השלב הבא שעוד לא סיימה
}

init();
