// ה-?v= בסוף כל ייבוא הוא cache-busting: GitHub Pages מגיש עם max-age=600,
// ובלי זה משתמשת שכבר שיחקה מקבלת קבצים ישנים אחרי עדכון.
// כשמשנים קובץ JS/CSS - מעלים את המספר בכל המקומות (ראו Design.info/tasks.md).
import {
  createInitialState, getLegalMoves, makeMove, getFreeMoves, makeFreeMove, isInCheck,
} from './chessEngine.js?v=3';
import { pieceSVG, PIECE_NAMES_HE } from './pieceArt.js?v=3';
import { unlockAudio, playSelect, playMove, playCapture, playIllegal, playCheck, playWin } from './sounds.js?v=3';
import { saveGame, loadGame, clearGame, saveLook, loadLook, recordWin } from './storage.js?v=7';
import { chooseAIMove } from './chessAI.js?v=3';
import { getActiveProfile } from '../../../js/profiles.js?v=2';
import { coinsPerWin } from '../../../js/coin-rules.js?v=5';

const startScreenEl = document.getElementById('startScreen');
const gameScreenEl = document.getElementById('gameScreen');
const boardEl = document.getElementById('board');
const piecesLayerEl = document.getElementById('piecesLayer');
const turnIndicatorEl = document.getElementById('turnIndicator');
const capturedTopEl = document.getElementById('capturedTop');
const capturedBottomEl = document.getElementById('capturedBottom');
const backBtn = document.getElementById('backBtn');
const resetBtn = document.getElementById('resetBtn');
const undoBtn = document.getElementById('undoBtn');
const resumeCardEl = document.getElementById('resumeCard');
const resumeModeEl = document.getElementById('resumeMode');
const liveRegionEl = document.getElementById('liveRegion');
const promotionModalEl = document.getElementById('promotionModal');
const promotionOptionsEl = document.getElementById('promotionOptions');
const endModalEl = document.getElementById('endModal');
const endEmojiEl = document.getElementById('endEmoji');
const endTitleEl = document.getElementById('endTitle');
const endSubtitleEl = document.getElementById('endSubtitle');
const endCoinsEl = document.getElementById('endCoins');
const playAgainBtn = document.getElementById('playAgainBtn');
const menuFromEndBtn = document.getElementById('menuFromEndBtn');
const stageEl = document.getElementById('stage3d');
const viewBtn = document.getElementById('viewBtn');
const themeBtn = document.getElementById('themeBtn');
const themePanelEl = document.getElementById('themePanel');

const FILES = 'abcdefgh';
const MAX_UNDO = 50;
const AI_COLOR = 'b';
const BOARD3D_VERSION = 1; // להעלות אחרי כל build של src-games/chess-board3d
const BOARD3D_WAIT_MS = 10000;
const BOARD3D_TRIES = 3;

let mode = null;
let gameState = null;
let selected = null;
let legalTargets = [];
let gameOver = false;
let capturedByWhite = [];
let capturedByBlack = [];
let undoStack = [];
let winPaid = false; // המשחק הזה כבר זיכה. נשמר איתו, כדי שביטול המט ומט חוזר לא יזכו שוב
let focusedSquare = { r: 7, c: 4 };

const squareEls = Array.from({ length: 8 }, () => Array(8).fill(null));
let pieceEls = [];

function kingdomName(color) {
  return color === 'w' ? 'ממלכת הזהב 👑' : 'ממלכת הליל 🌙';
}

// אותו שם בלי אמוג'י - לקוראי מסך ולהכרזות קוליות
function kingdomNamePlain(color) {
  return color === 'w' ? 'ממלכת הזהב' : 'ממלכת הליל';
}

function squareName(r, c) {
  return `${FILES[c]}${8 - r}`;
}

function deepCopy(value) {
  return JSON.parse(JSON.stringify(value));
}

function announce(text) {
  if (liveRegionEl) liveRegionEl.textContent = text;
}

/* ---------- הלוח התלת־ממדי ---------- */

// הלוח השטוח ממשיך להתעדכן תמיד. התלת־ממד מצויר מעליו כשהוא מוכן, וכשהוא
// לא זמין (מכשיר בלי WebGL, קובץ שלא ירד) פשוט רואים את השטוח.
let board3d = null;
let kit = null; // המודול שנטען: THEMES, VIEWS
let look = {};
let tries = 0;
let waiting = 0;

// השהיה אחרי מהלך: בתלת־ממד הכלי עף באוויר, ומחכים שינחת
const beat = (flatMs, deepMs) => (board3d ? deepMs : flatMs);

async function loadBoard3D() {
  tries += 1;
  try {
    const base = new URL('../board3d/', import.meta.url).href;
    kit = await import(`../board3d/board3d.js?v=${BOARD3D_VERSION}`);
    look = await loadLook();
    board3d = await kit.createBoard({
      host: stageEl,
      base,
      version: BOARD3D_VERSION,
      insets: stageInsets,
      calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onSquare: (r, c) => {
        closeThemes();
        focusedSquare = { r, c };
        updateRovingTabindex();
        onSquareClick(r, c);
      },
      onLost: () => {
        // הדפדפן לקח את הזיכרון הגרפי (קורה בטלפון ברקע): השטוח עכשיו, ומנסים להקים שוב
        board3d?.dispose();
        board3d = null;
        showBoard();
        updateCapturedTray();
        if (tries < BOARD3D_TRIES) loadBoard3D();
      },
    });
    look.theme = board3d.setTheme(look.theme);
    look.view = board3d.setView(look.view);
    if (gameState) sync3D();
  } catch (err) {
    console.warn('הלוח התלת־ממדי לא נטען, משחקים על הלוח השטוח', err);
    tries = BOARD3D_TRIES;
  }
  showBoard();
}

// שלושה מצבים: תלת־ממד, טוען, או שטוח
function showBoard() {
  clearTimeout(waiting);
  const loading = !board3d && tries < BOARD3D_TRIES;
  gameScreenEl.classList.toggle('is-3d', Boolean(board3d));
  gameScreenEl.classList.toggle('is-loading', loading);
  if (loading) waiting = setTimeout(() => gameScreenEl.classList.remove('is-loading'), BOARD3D_WAIT_MS);
  board3d?.refresh();
}

function sync3D() {
  board3d.setPosition(gameState.board);
  renderHighlights();
  updateCheckHighlight();
  updateCapturedTray();
}

// כמה מקום הכפתורים תופסים סביב הלוח (המבנה עצמו ב-style.css)
function stageInsets() {
  const h = gameScreenEl.clientHeight;
  const w = gameScreenEl.clientWidth;
  if (matchMedia('(min-aspect-ratio: 5/4)').matches) return { top: 8, bottom: 8, side: Math.min(170, w * 0.17) };
  return { top: capturedTopEl.offsetTop + capturedTopEl.offsetHeight + 4, bottom: h - capturedBottomEl.offsetTop + 4, side: 4 };
}

function closeThemes() {
  themePanelEl.hidden = true;
  themeBtn.setAttribute('aria-expanded', 'false');
}

function openThemes() {
  if (!themePanelEl.childElementCount) {
    kit.THEMES.forEach(({ id, name }) => {
      const btn = document.createElement('button');
      const img = document.createElement('img');
      btn.type = 'button';
      btn.dataset.theme = id;
      img.src = board3d.image(id);
      img.alt = '';
      btn.append(img, name);
      themePanelEl.appendChild(btn);
    });
  }
  markTheme();
  themePanelEl.hidden = false;
  themeBtn.setAttribute('aria-expanded', 'true');
}

function markTheme() {
  themePanelEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === look.theme)));
}

themeBtn.addEventListener('click', () => (themePanelEl.hidden ? openThemes() : closeThemes()));
themePanelEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn || !board3d) return;
  look.theme = board3d.setTheme(btn.dataset.theme);
  markTheme();
  saveLook(look);
  unlockAudio();
  playSelect();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || themePanelEl.hidden) return;
  closeThemes();
  themeBtn.focus();
});
viewBtn.addEventListener('click', () => {
  if (!board3d) return;
  const i = kit.VIEWS.findIndex((v) => v.id === look.view);
  const next = kit.VIEWS[(i + 1) % kit.VIEWS.length];
  look.view = board3d.setView(next.id);
  saveLook(look);
  announce(`מבט ${next.name}`);
});

/* ---------- בניית הלוח ---------- */

function initBoardDOM() {
  boardEl.innerHTML = '';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const div = document.createElement('div');
      div.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
      div.dataset.r = r;
      div.dataset.c = c;
      div.setAttribute('role', 'button');
      div.setAttribute('tabindex', '-1');
      div.addEventListener('click', () => {
        focusedSquare = { r, c };
        updateRovingTabindex();
        onSquareClick(r, c);
      });
      div.addEventListener('keydown', (e) => onSquareKeydown(e, r, c));
      div.addEventListener('focus', () => {
        focusedSquare = { r, c };
        updateRovingTabindex();
        if (div.matches(':focus-visible')) board3d?.focus({ r, c });
      });
      div.addEventListener('blur', () => board3d?.focus(null));
      boardEl.appendChild(div);
      squareEls[r][c] = div;
    }
  }
  updateRovingTabindex();
}

// רק משבצת אחת נמצאת בסדר ה-Tab; החצים מזיזים את המיקוד בתוך הלוח.
function updateRovingTabindex() {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const isFocused = r === focusedSquare.r && c === focusedSquare.c;
      squareEls[r][c].setAttribute('tabindex', isFocused ? '0' : '-1');
    }
  }
}

function moveFocus(dr, dc) {
  const r = Math.min(7, Math.max(0, focusedSquare.r + dr));
  const c = Math.min(7, Math.max(0, focusedSquare.c + dc));
  focusedSquare = { r, c };
  updateRovingTabindex();
  squareEls[r][c].focus();
}

function onSquareKeydown(e, r, c) {
  // הלוח מוצג תמיד משמאל לימין (direction: ltr ב-CSS), גם בדף RTL
  const moves = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
  };
  if (moves[e.key]) {
    e.preventDefault();
    moveFocus(...moves[e.key]);
    return;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onSquareClick(r, c);
    return;
  }
  if (e.key === 'Escape' && selected) {
    e.preventDefault();
    deselect();
  }
}

/* ---------- ציור כלים ---------- */

function transformFor(r, c) {
  return `translate(${c * 100}%, ${r * 100}%)`;
}

function rebuildPiecesFromState(state) {
  board3d?.setPosition(state.board);
  piecesLayerEl.innerHTML = '';
  pieceEls = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p) createPieceEl(r, c, p.type, p.color);
    }
  }
}

// בתלת־ממד: תמונה קטנה שצולמה מאותו מודל
function pieceIcon(type, color) {
  return board3d ? `<img class="piece-icon" src="${board3d.icons[color + type]}" alt="">` : pieceSVG(type, color);
}

function createPieceEl(r, c, type, color) {
  const div = document.createElement('div');
  div.className = 'piece';
  div.innerHTML = pieceSVG(type, color);
  div.style.transform = transformFor(r, c);
  piecesLayerEl.appendChild(div);
  const entry = { r, c, type, color, el: div };
  pieceEls.push(entry);
  return entry;
}

function movePieceEl(fromR, fromC, toR, toC) {
  board3d?.move({ r: fromR, c: fromC }, { r: toR, c: toC });
  const pe = pieceEls.find((p) => p.r === fromR && p.c === fromC);
  if (!pe) return;
  pe.r = toR;
  pe.c = toC;
  pe.el.style.transform = transformFor(toR, toC);
}

function removePieceEl(r, c) {
  board3d?.remove(r, c);
  const idx = pieceEls.findIndex((p) => p.r === r && p.c === c);
  if (idx === -1) return;
  const pe = pieceEls[idx];
  pe.el.classList.add('captured-fx');
  setTimeout(() => pe.el.remove(), 380);
  pieceEls.splice(idx, 1);
}

function swapPieceType(r, c, type, color) {
  board3d?.promote(r, c, type);
  const pe = pieceEls.find((p) => p.r === r && p.c === c);
  if (!pe) return;
  pe.type = type;
  pe.color = color;
  pe.el.innerHTML = pieceSVG(type, color);
  pe.el.classList.add('promote-fx');
  setTimeout(() => pe.el.classList.remove('promote-fx'), 500);
}

/* ---------- הדגשות ותוויות ---------- */

function clearAllSquareClasses() {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      squareEls[r][c].className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
    }
  }
}

function describeSquare(r, c) {
  const piece = gameState ? gameState.board[r][c] : null;
  const base = piece
    ? `${squareName(r, c)}, ${PIECE_NAMES_HE[piece.type]} של ${kingdomNamePlain(piece.color)}`
    : `${squareName(r, c)}, משבצת ריקה`;

  const target = legalTargets.find((t) => t.r === r && t.c === c);
  if (target) return `${base} — ${target.capture ? 'אפשר לתפוס כאן' : 'אפשר לזוז לכאן'}`;
  if (selected && selected.r === r && selected.c === c) return `${base} — נבחר`;
  return base;
}

function refreshSquareLabels() {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      squareEls[r][c].setAttribute('aria-label', describeSquare(r, c));
    }
  }
}

function renderHighlights() {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      squareEls[r][c].classList.remove('selected', 'move-hint', 'capture-hint');
    }
  }
  if (selected) squareEls[selected.r][selected.c].classList.add('selected');
  legalTargets.forEach((t) => {
    squareEls[t.r][t.c].classList.add(t.capture ? 'capture-hint' : 'move-hint');
  });
  board3d?.highlight(selected, legalTargets);
  refreshSquareLabels();
}

function updateCheckHighlight() {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) squareEls[r][c].classList.remove('in-check');
  }
  const inCheck = (mode === 'rules' || mode === 'ai') && !gameOver && isInCheck(gameState, gameState.turn);
  const kp = inCheck ? gameState.kings[gameState.turn] : null;
  if (kp) squareEls[kp.r][kp.c].classList.add('in-check');
  board3d?.check(kp);
}

function miniIcon(piece) {
  return `<span class="mini-piece">${pieceIcon(piece.type, piece.color)}</span>`;
}

function updateCapturedTray() {
  capturedTopEl.innerHTML = capturedByBlack.map(miniIcon).join('');
  capturedBottomEl.innerHTML = capturedByWhite.map(miniIcon).join('');
}

function updateTurnIndicator(endText) {
  if (endText) {
    turnIndicatorEl.innerHTML = `<span class="turn-dot done"></span> ${endText}`;
    return;
  }
  const isWhite = gameState.turn === 'w';
  turnIndicatorEl.innerHTML =
    `<span class="turn-dot ${isWhite ? 'gold' : 'twilight'}"></span> תור ${kingdomName(gameState.turn)}`;
}

function updateUndoBtn() {
  undoBtn.disabled = undoStack.length === 0;
}

/* ---------- שמירה, שחזור וביטול מהלך ---------- */

function persist() {
  if (!mode || !gameState) return;
  if (gameOver) {
    clearGame();
    return;
  }
  saveGame({
    mode,
    state: gameState,
    capturedByWhite,
    capturedByBlack,
    undoStack: undoStack.slice(-MAX_UNDO),
    winPaid,
  });
}

function pushUndoSnapshot() {
  undoStack.push({
    state: deepCopy(gameState),
    capturedByWhite: deepCopy(capturedByWhite),
    capturedByBlack: deepCopy(capturedByBlack),
  });
  if (undoStack.length > MAX_UNDO) undoStack.shift();
}

function undoMove() {
  if (!undoStack.length || !mode) return;
  const snapshot = undoStack.pop();
  gameState = snapshot.state;
  capturedByWhite = snapshot.capturedByWhite;
  capturedByBlack = snapshot.capturedByBlack;

  // במצב נגד המחשב מבטלים זוג מהלכים (שלה + תגובת המחשב) כדי לחזור לתור שלה, לא לתור המחשב
  if (mode === 'ai' && gameState.turn === AI_COLOR && undoStack.length) {
    const prevSnapshot = undoStack.pop();
    gameState = prevSnapshot.state;
    capturedByWhite = prevSnapshot.capturedByWhite;
    capturedByBlack = prevSnapshot.capturedByBlack;
  }

  gameOver = false;
  selected = null;
  legalTargets = [];

  endModalEl.classList.add('hidden');
  promotionModalEl.classList.add('hidden');
  clearAllSquareClasses();
  rebuildPiecesFromState(gameState);
  renderHighlights();
  updateCheckHighlight();
  updateCapturedTray();
  updateTurnIndicator();
  updateUndoBtn();
  persist();
  playSelect();
  announce(`המהלך בוטל. תור ${kingdomNamePlain(gameState.turn)}`);
}

async function refreshResumeCard() {
  if (!resumeCardEl) return;
  const saved = await loadGame();
  if (!saved) {
    resumeCardEl.classList.add('hidden');
    return;
  }
  const RESUME_MODE_LABELS = { rules: '2 משתתפים', ai: 'נגד המחשב', free: 'בלי חוקים' };
  resumeModeEl.textContent = RESUME_MODE_LABELS[saved.mode];
  resumeCardEl.classList.remove('hidden');
}

async function resumeGame() {
  const saved = await loadGame();
  if (!saved) {
    refreshResumeCard();
    return;
  }
  mode = saved.mode;
  gameState = saved.state;
  capturedByWhite = saved.capturedByWhite || [];
  capturedByBlack = saved.capturedByBlack || [];
  undoStack = Array.isArray(saved.undoStack) ? saved.undoStack : [];
  winPaid = saved.winPaid === true;
  gameOver = false;
  selected = null;
  legalTargets = [];
  focusedSquare = { r: 7, c: 4 };

  clearAllSquareClasses();
  rebuildPiecesFromState(gameState);
  renderHighlights();
  updateCheckHighlight();
  updateCapturedTray();
  updateTurnIndicator();
  updateUndoBtn();
  updateRovingTabindex();

  startScreenEl.classList.add('hidden');
  gameScreenEl.classList.remove('hidden');
  closeThemes();
  showBoard();
  endModalEl.classList.add('hidden');
  unlockAudio();
  announce(`המשחק הקודם נטען. תור ${kingdomNamePlain(gameState.turn)}`);

  if (mode === 'ai' && !gameOver && gameState.turn === AI_COLOR) {
    triggerAIMove();
  }
}

/* ---------- מהלכים ---------- */

function deselect() {
  selected = null;
  legalTargets = [];
  renderHighlights();
}

function selectSquare(r, c) {
  selected = { r, c };
  legalTargets = (mode === 'rules' || mode === 'ai') ? getLegalMoves(gameState, r, c) : getFreeMoves(gameState, r, c);
  renderHighlights();
  playSelect();
  const piece = gameState.board[r][c];
  announce(`נבחר ${PIECE_NAMES_HE[piece.type]} ב-${squareName(r, c)}. ${legalTargets.length} מהלכים אפשריים`);
}

function onSquareClick(r, c) {
  if (gameOver || !mode) return;
  if (mode === 'ai' && gameState.turn === AI_COLOR) return; // תור המחשב - אין מגע
  unlockAudio();
  const piece = gameState.board[r][c];

  if (selected) {
    const target = legalTargets.find((m) => m.r === r && m.c === c);
    if (target) {
      const from = selected;
      if ((mode === 'rules' || mode === 'ai') && target.isPromotion) {
        openPromotionModal(gameState.turn, (chosenType) => {
          performRulesMove(from, { r, c }, chosenType);
        });
      } else if (mode === 'rules' || mode === 'ai') {
        performRulesMove(from, { r, c }, null);
      } else {
        performFreeMove(from, { r, c });
      }
      return;
    }
    if (piece && piece.color === gameState.turn) {
      selectSquare(r, c);
    } else {
      deselect();
      playIllegal();
    }
    return;
  }

  if (piece && piece.color === gameState.turn) {
    selectSquare(r, c);
  }
}

const DRAW_REASONS = {
  stalemate: {
    title: 'פט - תיקו!',
    subtitle: 'אף אחת לא יכולה לזוז בלי להיכנס לשח - זה תיקו הוגן לשתיכן.',
  },
  drawMaterial: {
    title: 'תיקו - לא נשארו מספיק כלים',
    subtitle: 'עם הכלים שנשארו על הלוח אי אפשר לעשות מט לאף אחת. תיקו!',
  },
  drawRepetition: {
    title: 'תיקו - חזרנו לאותה עמדה 3 פעמים',
    subtitle: 'הלוח נראה בדיוק אותו דבר בפעם השלישית, אז המשחק נגמר בתיקו.',
  },
  drawFiftyMove: {
    title: 'תיקו - 50 מהלכים בלי כלום',
    subtitle: 'עברו 50 מהלכים בלי לתפוס כלי ובלי להזיז חיילת. תיקו!',
  },
};

function playLanding(captured) {
  setTimeout(captured ? playCapture : playMove, beat(0, 330));
}

// חלון הסיום מחכה שהמהלך האחרון ייראה. אם בינתיים ביטלו או יצאו, הוא לא נפתח.
// המשחק עצמו נגמר כבר עכשיו: אין עוד מהלכים, ו-persist() שאחרי זה מוחק את השמירה
function endSoon(show) {
  gameOver = true;
  const final = gameState;
  setTimeout(() => { if (gameState === final && mode) show(); }, beat(260, 1100));
}

// ניצחון שמזכה במטבעות: מט על המחשב, או מט במשחק של שניים (לא משנה מי ניצח, זה אותו שחקן בפורטל).
// תיקו, הפסד למחשב ומשחק בלי חוקים לא מזכים. מחזיר כמה מטבעות להציג.
function rewardWin(winner) {
  if (winPaid || (mode === 'ai' && winner === AI_COLOR)) return 0;
  const type = mode === 'ai' ? 'ai' : 'duo';
  winPaid = true;
  recordWin(type);
  return coinsPerWin('chess', type);
}

function performRulesMove(from, to, promotionType) {
  const moverColor = gameState.turn;
  pushUndoSnapshot();
  const result = makeMove(gameState, from, to, promotionType);
  if (!result) {
    undoStack.pop();
    return;
  }
  const { state, capturedPiece, status, move } = result;

  if (move.isEnPassant) removePieceEl(from.r, to.c);
  else if (capturedPiece) removePieceEl(to.r, to.c);

  if (move.isCastle) {
    const rank = from.r;
    if (move.isCastle === 'K') movePieceEl(rank, 7, rank, 5);
    else movePieceEl(rank, 0, rank, 3);
  }

  movePieceEl(from.r, from.c, to.r, to.c);
  if (move.isPromotion) swapPieceType(to.r, to.c, promotionType || 'q', moverColor);

  if (capturedPiece) (moverColor === 'w' ? capturedByWhite : capturedByBlack).push(capturedPiece);

  gameState = state;
  selected = null;
  legalTargets = [];
  renderHighlights();
  updateCheckHighlight();
  updateCapturedTray();
  updateTurnIndicator();
  updateUndoBtn();

  playLanding(capturedPiece);

  if (status === 'checkmate') {
    const coins = rewardWin(moverColor);
    endSoon(() => { playWin(); showEndModal('checkmate', moverColor, coins); });
  } else if (DRAW_REASONS[status]) {
    endSoon(() => showEndModal(status));
  } else if (status === 'check') {
    setTimeout(() => playCheck(), beat(200, 560));
    announce(`שח! תור ${kingdomNamePlain(gameState.turn)}`);
  } else {
    announce(`תור ${kingdomNamePlain(gameState.turn)}`);
  }

  persist();

  const gameContinues = status !== 'checkmate' && !DRAW_REASONS[status];
  if (mode === 'ai' && gameContinues && gameState.turn === AI_COLOR) {
    triggerAIMove();
  }
}

function triggerAIMove() {
  turnIndicatorEl.innerHTML = '<span class="turn-dot twilight"></span> המחשב חושב... 🤔';
  setTimeout(() => {
    if (mode !== 'ai' || gameOver || gameState.turn !== AI_COLOR) return;
    const aiMove = chooseAIMove(gameState, AI_COLOR);
    if (!aiMove) return;
    performRulesMove(aiMove.from, aiMove.to, aiMove.promotionType);
  }, beat(550, 1000));
}

function performFreeMove(from, to) {
  const moverColor = gameState.turn;
  pushUndoSnapshot();
  const result = makeFreeMove(gameState, from, to);
  if (!result) {
    undoStack.pop();
    return;
  }
  const { state, capturedPiece, status } = result;

  if (capturedPiece) {
    removePieceEl(to.r, to.c);
    (moverColor === 'w' ? capturedByWhite : capturedByBlack).push(capturedPiece);
  }
  movePieceEl(from.r, from.c, to.r, to.c);

  gameState = state;
  selected = null;
  legalTargets = [];
  renderHighlights();
  updateCapturedTray();
  updateTurnIndicator();
  updateUndoBtn();

  playLanding(capturedPiece);

  if (status === 'kingCaptured') {
    endSoon(() => { playWin(); showEndModal('kingCaptured', moverColor); });
  } else {
    announce(`תור ${kingdomNamePlain(gameState.turn)}`);
  }

  persist();
}

/* ---------- מודלים ---------- */

function openPromotionModal(color, callback) {
  promotionOptionsEl.innerHTML = '';
  ['q', 'r', 'b', 'n'].forEach((type) => {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.setAttribute('aria-label', PIECE_NAMES_HE[type]);
    btn.innerHTML = pieceIcon(type, color);
    btn.addEventListener('click', () => {
      promotionModalEl.classList.add('hidden');
      callback(type);
    });
    promotionOptionsEl.appendChild(btn);
  });
  promotionModalEl.classList.remove('hidden');
  promotionOptionsEl.firstElementChild?.focus();
}

function spawnConfetti(container) {
  const emojis = ['✨', '⭐', '🎉', '💫', '🌟'];
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span');
    s.className = 'confetti-piece';
    s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    s.style.left = `${Math.random() * 100}%`;
    s.style.animationDelay = `${Math.random() * 0.6}s`;
    s.style.fontSize = `${14 + Math.random() * 14}px`;
    container.appendChild(s);
    setTimeout(() => s.remove(), 2300);
  }
}

function showEndModal(reason, winnerColorOverride, coins = 0) {
  gameOver = true;
  let title = '';
  let subtitle = '';
  let emoji = '🎉';
  let celebrate = false;

  if (reason === 'checkmate') {
    const winner = gameState.turn === 'w' ? 'b' : 'w';
    title = `שח ומט! ניצחה ${kingdomName(winner)}`;
    subtitle = 'איזה מהלך מדהים! המלך השני לא הצליח לברוח.';
    emoji = '👑';
    celebrate = true;
  } else if (DRAW_REASONS[reason]) {
    title = DRAW_REASONS[reason].title;
    subtitle = DRAW_REASONS[reason].subtitle;
    emoji = '🤝';
  } else if (reason === 'kingCaptured') {
    title = `המלך נתפס! ניצחה ${kingdomName(winnerColorOverride)}`;
    subtitle = 'בלי חוקים הכל מותר... והפעם זה עבד מצוין!';
    emoji = '🏆';
    celebrate = true;
  }

  // המחוון מאחורי המודל הציג עד עכשיו את התור של המפסידה
  updateTurnIndicator(title);
  updateCheckHighlight();
  clearGame();

  endEmojiEl.textContent = emoji;
  endTitleEl.textContent = title;
  endSubtitleEl.textContent = subtitle;
  endCoinsEl.hidden = !coins;
  endCoinsEl.querySelector('b').textContent = `+${coins}`;
  endModalEl.querySelectorAll('.confetti-piece').forEach((e) => e.remove());
  endModalEl.classList.remove('hidden');
  announce(coins ? `${title} הרווחתם ${coins} מטבעות` : title);
  if (celebrate) spawnConfetti(endModalEl.querySelector('.modal-card'));
  playAgainBtn.focus();
}

/* ---------- מחזור חיי המשחק ---------- */

function startGame(chosenMode) {
  mode = chosenMode;
  gameState = createInitialState();
  selected = null;
  legalTargets = [];
  gameOver = false;
  capturedByWhite = [];
  capturedByBlack = [];
  undoStack = [];
  winPaid = false;
  focusedSquare = { r: 7, c: 4 };

  clearAllSquareClasses();
  rebuildPiecesFromState(gameState);
  renderHighlights();
  updateCheckHighlight();
  updateCapturedTray();
  updateTurnIndicator();
  updateUndoBtn();
  updateRovingTabindex();

  startScreenEl.classList.add('hidden');
  gameScreenEl.classList.remove('hidden');
  closeThemes();
  showBoard();
  endModalEl.classList.add('hidden');
  promotionModalEl.classList.add('hidden');
  unlockAudio();
  persist();
  announce(`משחק חדש התחיל. תור ${kingdomNamePlain(gameState.turn)}`);
}

function backToMenu() {
  mode = null;
  gameScreenEl.classList.add('hidden');
  startScreenEl.classList.remove('hidden');
  endModalEl.classList.add('hidden');
  promotionModalEl.classList.add('hidden');
  refreshResumeCard();
}

document.querySelectorAll('.mode-card[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => startGame(btn.dataset.mode));
});
backBtn.addEventListener('click', backToMenu);
resetBtn.addEventListener('click', () => startGame(mode));
undoBtn.addEventListener('click', undoMove);
playAgainBtn.addEventListener('click', () => startGame(mode));
menuFromEndBtn.addEventListener('click', backToMenu);
resumeCardEl?.addEventListener('click', resumeGame);

// השם שהשחקן הזין בפורטל. בלי פרופיל נשאר הנוסח הכללי מה-HTML
async function greetPlayer() {
  const name = (await getActiveProfile())?.name;
  if (!name) return;
  const hebrew = /^[\u05d0-\u05ea]/.test(name);
  document.getElementById('logoSub').textContent = `שחמט ל${hebrew ? '' : '-'}${name}`;
}

initBoardDOM();
refreshResumeCard();
greetPlayer();
loadBoard3D(); // כבר בדף הכניסה, כדי שהלוח יהיה מוכן כשבוחרים משחק
