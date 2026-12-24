// מח טורבו: מפה, שאלה, הסבר, סוף פרק.
import { QUESTIONS } from './questions.js?v=3';
import { CHAPTERS } from './constellations.js?v=3';
import { draw } from './visuals/index.js?v=3';
import { s, stick, path } from './visuals/svg.js?v=3';
import { drawIn, writeText, write, eraseOut, skip, stop } from './lines.js?v=3';
import { SOLUTIONS } from './solutions.js?v=3';
import { loadSave, firstMiss, finishQuestion, GAME_ID } from './save.js?v=3';
import { sfx, initMute, toggleMute } from './sound.js?v=3';
import { coinsAtLevel } from '../../../js/coin-rules.js?v=4';
import { loadCatalog, mountAvatar } from '../../../js/avatar-view.js?v=2';
import { readAvatar, resolveAvatar } from '../../../js/avatar-state.js?v=1';

const TOTAL = QUESTIONS.length;
const COINS = coinsAtLevel(GAME_ID, 1).base;
const PER = 10;
// כל פרק בסגנון אחר: לוח מחיק, מחברת, גיר על מדרכה - ושוב מההתחלה
const STYLES = ['white', 'note', 'chalk'];
const styleOf = (c) => STYLES[c % STYLES.length];
// ציורים שהם חלק מהפתרון. בשאר, הלוח מתנקה ונכתב עליו רק התרגיל
const KEEP_ART = new Set(['column', 'polygon', 'tri-sides', 'numberline', 'digits']);

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

let save = null;
let q = null; // השאלה שעל המסך
let locked = true; // אחרי שליחה, עד שמותר לענות שוב
let explainedAt = 0; // Enter כפול לא מדלג על ההסבר
let justLit = null; // הכוכב שנפתר מאז הפעם האחרונה במפה - הקו ממנו מצטייר שם
let retrying = false; // תיקון מהמפה: בסוף חוזרים למפה

const chapterOpen = (c) => save.current > c * PER;
const chapterDone = (c) => save.current > (c + 1) * PER;
const solved = (x) => save.solved.includes(x.id);
const missed = (x) => save.missed.includes(x.id);

/* ---------- טקסט: תרגילים תמיד משמאל לימין בתוך עברית ---------- */

const ATOM = String.raw`\(*(?:\d+(?:,\d{3})*(?:☐\d*)?|_{2,}|☐|\?(?=\s*[+−×=:]))\)*`;
// "400 = 3 מאות" אינו תרגיל אחד: בלי פעולה, כל מספר עומד לבד
const OPERATOR = /[+−×:·]/;

// "שלב 1: 120" אינו חילוק: נקודתיים של חילוק תמיד עם רווח משני הצדדים
const SEP = String.raw`(?:\s+:\s+|\s*[+−×=·]\s*)`;
const RUN = new RegExp(`(?:\\d[\\d,]*,\\s+)+_{2,}|${ATOM}(?:${SEP}(?:${ATOM}|\\?))*`, 'g');

function rich(text) {
  const out = [];
  let at = 0;
  const push = (from, piece) => {
    out.push(text.slice(at, from), el('bdi', { dir: 'ltr', textContent: piece }));
    at = from + piece.length;
  };
  for (const m of String(text).matchAll(RUN)) {
    let [piece] = m;
    let from = m.index;
    // סוגר בלי בן זוג שייך למשפט בעברית, לא לתרגיל
    const count = (ch) => piece.split(ch).length - 1;
    while (count('(') > count(')') && piece.startsWith('(')) { piece = piece.slice(1); from += 1; }
    while (count(')') > count('(') && piece.endsWith(')')) piece = piece.slice(0, -1);
    if (piece.includes('=') && !OPERATOR.test(piece)) {
      for (const n of piece.matchAll(/[^\s=]+/g)) push(from + n.index, n[0]);
    } else push(from, piece);
  }
  out.push(text.slice(at));
  return out;
}

/* ---------- מסכים ---------- */

function show(screen, chapter) {
  stop();
  document.body.dataset.style = chapter == null ? 'white' : styleOf(chapter);
  for (const id of ['map', 'play', 'done']) $(id).hidden = id !== screen;
  $('back').hidden = screen === 'map';
  $('home').hidden = screen !== 'map';
  scrollTo(0, 0);
}

function paintCoins() {
  $('coins').textContent = save.solved.length * COINS;
}

/* ---------- מפת הכוכבים ---------- */

function constellation(c, { full = false } = {}) {
  const { points, extra } = CHAPTERS[c];
  const questions = QUESTIONS.slice(c * PER, (c + 1) * PER);
  const svg = s('svg', { viewBox: '-8 -6 116 84', class: 'sky' });
  if (full) {
    svg.append(s('path', { d: `M${points.map((p) => p.join(' ')).join('L')}Z`, class: 'link' }), s('path', { d: extra, class: 'link pink' }));
  } else {
    for (let i = 0; i < PER - 1; i++) {
      if (!solved(questions[i])) continue;
      svg.append(s('line', { x1: points[i][0], y1: points[i][1], x2: points[i + 1][0], y2: points[i + 1][1], class: 'link', 'data-from': questions[i].id }));
    }
    if (chapterDone(c) && questions.every(solved)) svg.append(s('line', { x1: points[9][0], y1: points[9][1], x2: points[0][0], y2: points[0][1], class: 'link', 'data-from': questions[9].id }), s('path', { d: extra, class: 'link pink' }));
  }
  questions.forEach((question, i) => {
    const [x, y] = points[i];
    const next = question.level === save.current;
    const retry = !full && missed(question) && chapterDone(c);
    const state = solved(question) ? 'lit' : missed(question) ? 'hollow' : next ? 'next' : 'off';
    const star = s('g', { class: `star ${state}${retry ? ' retry' : ''}`, transform: `translate(${x} ${y})` },
      s('circle', { r: 6.5, class: 'hit' }),
      s('path', { d: 'M0-5L1.4-1.6L5-1.5L2.2 1L3.2 4.6L0 2.6L-3.2 4.6L-2.2 1L-5-1.5L-1.4-1.6Z' }));
    if (!full && (next || retry)) {
      star.setAttribute('role', 'button');
      star.setAttribute('tabindex', '0');
      star.setAttribute('aria-label', `שאלה ${question.level}${retry ? ', לתיקון' : ''}`);
      const go = () => { sfx('tap'); openQuestion(question); };
      star.addEventListener('click', go);
      star.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    }
    svg.append(star);
  });
  return svg;
}

function showMap() {
  q = null;
  paintCoins();
  $('title').textContent = 'מח טורבו';
  $('sub').textContent = `פתרת ${save.solved.length} מתוך ${TOTAL}`;
  $('chapters').replaceChildren(...CHAPTERS.map((chapter, c) => {
    const open = chapterOpen(c);
    const full = chapterDone(c);
    const card = el('section', { className: `chapter${open ? '' : ' locked'}${save.current > c * PER && !full ? ' here' : ''}` });
    card.dataset.style = styleOf(c);
    card.append(el('h2', { textContent: `פרק ${c + 1}${full ? ` · ${chapter.name}` : ''}` }), constellation(c));
    const toFix = full ? QUESTIONS.slice(c * PER, (c + 1) * PER).filter(missed).length : 0;
    if (toFix) card.append(el('p', { textContent: 'לוחצים על כוכב חלול ומתקנים' }));
    return card;
  }));
  show('map');
  ($('chapters').querySelector('.here') || $('chapters').lastElementChild).scrollIntoView({ block: 'nearest' });
  const link = justLit && $('chapters').querySelector(`[data-from="${justLit}"]`);
  if (link) drawIn(link, { duration: 900, delay: 200 });
  justLit = null;
}

/* ---------- שאלה ---------- */

async function openQuestion(question) {
  q = question;
  locked = false;
  retrying = missed(question);
  const chapter = Math.floor((q.level - 1) / PER);
  paintCoins();
  $('title').textContent = `שאלה ${q.level}`;
  $('sub').textContent = missed(q) ? `תיקון · פרק ${chapter + 1}` : `פרק ${chapter + 1}`;
  $('dots').replaceChildren(...QUESTIONS.slice(chapter * PER, (chapter + 1) * PER)
    .map((x) => el('i', { className: solved(x) ? 'lit' : missed(x) ? 'hollow' : x === q ? 'now' : '' })));
  $('prompt').replaceChildren(...rich(q.prompt));
  // כשהשאלה היא רק תרגיל, הציור כבר כותב אותו
  $('prompt').classList.toggle('sr', q.visual.kind === 'plain' && !/[א-ת]/.test(q.prompt));
  $('explain').hidden = true;
  $('note').textContent = '';
  $('answers').hidden = false;
  $('play').classList.remove('explaining');
  $('buddy').classList.remove('jump');
  const art = draw(q, false);
  art.setAttribute('aria-hidden', 'true');
  $('art').replaceChildren(art);
  $('art').hidden = false;
  $('solution').replaceChildren();
  show('play', chapter);

  const input = q.type === 'input';
  $('typing').hidden = !input;
  $('choices').hidden = input;
  $('field').value = '';
  $('field').disabled = false;
  $('check').disabled = false;
  $('field').classList.remove('right');
  $('choices').replaceChildren(...(input ? [] : q.choices.map((choice) => {
    const tile = el('button', { type: 'button', className: 'tile' });
    if (/[א-ת]/.test(choice)) tile.append(el('span', {}, ...rich(choice))); // בתוך span, אחרת כל חלק יורד לשורה
    else writeText(tile, choice.replace('___', '☐'), { duration: 0, size: 22 });
    tile.dataset.value = choice;
    tile.addEventListener('click', () => answer(choice, tile));
    return tile;
  })));
  // נשאר ניסיון אחד (יצאה וחזרה)
  if (save.tried?.id === q.id) {
    $('note').textContent = 'נשאר עוד ניסיון';
    fade([...$('choices').children].find((t) => t.dataset.value === save.tried.choice));
  }
  // במסך מגע לא פותחים מקלדת לבד, שלא תסתיר את התרגיל
  if (input && matchMedia('(pointer: fine)').matches) $('field').focus({ preventScroll: true });
}

function fade(tile) {
  if (!tile) return;
  tile.classList.add('out');
  tile.disabled = true;
}

const normalize = (v) => String(v).replace(/[,\s]/g, '');

async function answer(value, tile) {
  if (locked || !q) return;
  locked = true;
  const question = q;
  const correct = question.type === 'input' ? normalize(value) === question.answer : value === question.answer;

  if (!correct && save.tried?.id !== question.id) {
    await firstMiss(save, question, value, TOTAL);
    if (q !== question) return;
    sfx('again');
    $('note').textContent = 'כמעט! נסי שוב';
    shake($(question.type === 'input' ? 'typing' : 'choices'));
    if (tile) fade(tile);
    else { $('field').value = ''; $('field').focus({ preventScroll: true }); }
    locked = false;
    return;
  }

  // שומרים לפני החגיגה: אם סוגרים את הדף באמצע, ההתקדמות כבר שלה
  const first = await finishQuestion(save, question, correct, TOTAL);
  if (q !== question) return;
  $('field').disabled = true;
  $('check').disabled = true;
  $('field').blur();
  for (const t of $('choices').children) {
    t.disabled = true;
    if (t.dataset.value === question.answer) t.classList.add('right');
  }
  explain(question, correct, first);
}

function shake(node) {
  node.classList.remove('shake');
  void node.offsetWidth;
  node.classList.add('shake');
}

function explain(question, correct, first) {
  explainedAt = performance.now();
  $('note').textContent = '';
  $('play').classList.add('explaining');
  const verdict = $('verdict');
  verdict.replaceChildren();
  if (correct) {
    sfx('right');
    $('field').classList.add('right');
    const tick = el('span', { className: 'tick' });
    verdict.append(tick, el('strong', { textContent: 'נכון!' }));
    writeText(tick, '✓', { duration: 0, size: 26 });
    $('buddy').classList.add('jump');
    if (first) {
      justLit = question.id;
      sfx('coins');
      verdict.append(el('span', { className: 'pay', dir: 'ltr', textContent: `+${COINS}` }));
    }
  } else {
    sfx('explain');
    const right = el('span', {}, 'התשובה: ', el('strong', {}, ...rich(question.type === 'input' ? Number(question.answer).toLocaleString('en-US') : question.answer)));
    verdict.append(right);
  }
  paintCoins();
  $('solution').replaceChildren(...SOLUTIONS[question.id].map(solutionLine));
  $('explain').hidden = false;
  $('prompt').classList.remove('sr'); // כשהלוח מתנקה, התרגיל נשאר למעלה
  if (verdict.querySelector('.pay')) flyCoins(); // רק כשהמסך כבר מוצג, כדי שהמטבעות ייצאו ממנו
  const ring = circleRight();

  const keep = KEEP_ART.has(question.visual.kind);
  $('art').hidden = !keep;
  let steps = [];
  if (keep) {
    const art = draw(question, true);
    art.setAttribute('aria-hidden', 'true');
    $('art').replaceChildren(art);
    // תרגיל שכתוב בציור כבר מופיע בשורות הפתרון שמתחתיו
    for (const g of art.querySelectorAll('.sol > .num:only-child .glyphs')) if (/ [=+] /.test(g.dataset.text)) g.closest('.sol').remove();
    steps = [...art.querySelectorAll('.sol')];
  }
  // הבסיס כבר על הלוח; בטוש נכתבים רק צעדי הפתרון
  write([...(ring ? [ring] : []), ...(correct ? [verdict.querySelector('.tick')] : []), ...steps, ...$('solution').children]);
  $('next').focus({ preventScroll: true });
  $('explain').scrollIntoView({ block: 'nearest' });
}

// הטוש מקיף את הפתק הנכון
function circleRight() {
  const tile = !$('choices').hidden && $('choices').querySelector('.right');
  if (!tile) return null;
  const ring = s('svg', { viewBox: '0 0 150 70', preserveAspectRatio: 'none', class: 'ring', 'aria-hidden': 'true' },
    path('M12 40C10 8 120 0 138 24C156 52 70 70 30 60C2 52 14 18 70 10'));
  tile.append(ring);
  return ring;
}

// תרגיל נכתב בספרות בכתב יד; משפט בעברית נחשף מילה אחר מילה
function solutionLine(text) {
  const line = el('p', { className: 'line' });
  if (!/[א-ת]/.test(text)) {
    line.dir = 'ltr';
    writeText(line, text, { duration: 0, size: 24 });
    return line;
  }
  const word = () => el('span', { className: 'w' });
  let current = word();
  const flush = () => { if (current.hasChildNodes()) line.append(current); current = word(); };
  for (const part of rich(text)) {
    if (typeof part !== 'string') { current.append(part); continue; }
    part.split(' ').forEach((piece, i) => {
      if (i) { flush(); line.append(' '); }
      if (piece) current.append(piece);
    });
  }
  flush();
  return line;
}

function flyCoins() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = $('verdict').getBoundingClientRect();
  const to = $('coins').getBoundingClientRect();
  for (let i = 0; i < COINS; i++) {
    const coin = el('i', { className: 'fly' });
    coin.style.cssText = `left:${from.left + from.width / 2}px;top:${from.top}px;--dx:${to.left - from.left - from.width / 2}px;--dy:${to.top - from.top}px;animation-delay:${i * 120}ms`;
    coin.addEventListener('animationend', () => coin.remove());
    document.body.append(coin);
  }
}

async function goOn() {
  if (!q || performance.now() - explainedAt < 700) return;
  const { level } = q;
  q = null; // לחיצה כפולה לא עוברת שתי שאלות
  stop();
  sfx('tap');
  await eraseOut($('art').firstElementChild, { duration: 200 });
  if (q) return; // בינתיים נפתחה שאלה אחרת מהמפה
  if (retrying) showMap();
  else if (level % PER === 0) showChapterEnd(level / PER - 1);
  else openQuestion(QUESTIONS[level]);
}

/* ---------- סוף פרק ---------- */

function showChapterEnd(c) {
  q = null;
  const got = QUESTIONS.slice(c * PER, (c + 1) * PER).filter(solved).length;
  $('title').textContent = `פרק ${c + 1} הושלם`;
  $('sub').textContent = CHAPTERS[c].name;
  const figure = constellation(c, { full: true });
  const dancer = s('svg', { viewBox: '0 0 120 60', class: 'art dancers', 'aria-hidden': 'true' },
    stick(30, 55, 'cheer', 1, 'gold'), stick(60, 55, 'cheer', 1.15, 'pink'), stick(90, 55, 'cheer', 1, 'teal'),
    path('M8 57H112', 'teal'));
  $('doneArt').replaceChildren(figure, dancer);
  $('doneName').textContent = CHAPTERS[c].name;
  $('doneScore').textContent = `פתרת ${got} מתוך ${PER}`;
  $('doneCoins').replaceChildren('אספת בפרק ', el('b', { textContent: got * COINS }), ' מטבעות. בסך הכול ', el('b', { textContent: save.solved.length * COINS }));
  $('doneFix').hidden = got === PER;
  $('doneNext').textContent = c === CHAPTERS.length - 1 ? 'למפה' : 'לפרק הבא';
  $('doneNext').onclick = () => { sfx('tap'); if (c === CHAPTERS.length - 1) showMap(); else openQuestion(QUESTIONS[(c + 1) * PER]); };
  $('doneMap').hidden = c === CHAPTERS.length - 1;
  show('done', c);
  sfx('chapter');
  drawIn(figure, { duration: 2200, stagger: 900 });
  drawIn(dancer, { duration: 800, stagger: 60, delay: 900 });
}

/* ---------- חיווט ---------- */

$('typing').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('field').value) answer($('field').value);
});
$('field').addEventListener('input', () => {
  $('field').value = $('field').value.replace(/\D/g, '').slice(0, 5);
});
$('next').addEventListener('click', goOn);
// נגיעה בלוח או בפתרון מדלגת לסוף הכתיבה
for (const id of ['art', 'explain']) $(id).addEventListener('click', (e) => { if (!e.target.closest('button')) skip($(id)); });
$('doneArt').addEventListener('click', () => skip($('doneArt')));
$('back').addEventListener('click', () => { sfx('tap'); showMap(); });
$('doneMap').addEventListener('click', () => { sfx('tap'); showMap(); });

const paintMute = (m) => { $('mute').textContent = m ? '🔇' : '🔊'; $('mute').setAttribute('aria-pressed', String(m)); };
$('mute').addEventListener('click', async () => paintMute(await toggleMute()));

// הדמות מהחנות בפינה. אם הקטלוג לא נטען - פשוט בלי דמות
async function loadBuddy() {
  try {
    const avatar = resolveAvatar(await loadCatalog(), await readAvatar());
    mountAvatar($('avatar'), avatar.char).draw(avatar.worn, 'front');
  } catch (err) {
    console.warn('הדמות לא נטענה', err);
  }
}

async function init() {
  paintMute(await initMute());
  save = await loadSave(QUESTIONS);
  showMap();
  loadBuddy();
}

init();
