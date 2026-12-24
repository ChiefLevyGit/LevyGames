// בדיקת השחמט בדפדפן אמיתי, דרך הנגיעה במסך: node scripts/smoke.mjs [תיקייה לצילומים]
// צריך Chrome מותקן. מרים שרת משלו מהשורש של הריפו.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' };
const server = http.createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${server.address().port}/games/chess/index.html`;

let bad = 0;
const errors = [];
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });

async function open({ w, h, touch = false, before, options = {} }) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, ...options });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !before) errors.push(m.text()); });
  if (before) await before(page);
  await page.goto(URL_);
  const tools = {
    ready: () => page.waitForSelector('.is-3d', { timeout: 15000 }),
    idle: () => page.waitForFunction(() => !document.getElementById('stage3d').board3d.inspect().busy, null, { timeout: 8000 }),
    tap: async (r, c, height = 0) => {
      const [x, y] = await page.evaluate(([r, c, h]) => document.getElementById('stage3d').board3d.screen(r, c, h), [r, c, height]);
      if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      await page.waitForTimeout(40);
    },
    label: (r, c) => page.getAttribute(`.square[data-r="${r}"][data-c="${c}"]`, 'aria-label'),
    chosen: () => page.evaluate(() => { const s = document.querySelector('.square.selected'); return s ? `${s.dataset.r},${s.dataset.c}` : ''; }),
    // הכלים בתלת־ממד מול הלוח של המשחק, כולל המקום שבו הם עומדים בפועל
    same: () => page.evaluate(() => {
      const { pieces, falling } = document.getElementById('stage3d').board3d.inspect();
      const names = { k: 'מלך', q: 'מלכה', r: 'מגדל', b: 'קוסם', n: 'אביר', p: 'שוליה' };
      const full = [...document.querySelectorAll('.square')].filter((s) => !s.getAttribute('aria-label').includes('ריקה'));
      return !falling && full.length === pieces.length && pieces.every((p) => {
        const label = document.querySelector(`.square[data-r="${p.r}"][data-c="${p.c}"]`).getAttribute('aria-label');
        return label.includes(names[p.type]) && label.includes(p.color === 'w' ? 'הזהב' : 'הליל') && Math.hypot(p.x - (p.c - 3.5) * 2.3, p.z - (p.r - 3.5) * 2.3) < 0.01;
      });
    }),
    shot: (name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) }),
    // משחק שמור שמתחיל מעמדה שבחרנו
    load: async (mode, list, turn = 'w') => {
      await page.evaluate(async ([mode, list, turn]) => {
        const { createInitialState } = await import('./js/chessEngine.js?v=3');
        const { saveGame } = await import('./js/storage.js?v=6');
        const state = createInitialState();
        for (const row of state.board) row.fill(null);
        for (const [r, c, type, color] of list) { state.board[r][c] = { type, color }; if (type === 'k') state.kings[color] = { r, c }; }
        state.turn = turn;
        for (const side of Object.keys(state.castling)) state.castling[side] = Object.fromEntries(Object.keys(state.castling[side]).map((k) => [k, side === 'w' && mode === 'rules']));
        await saveGame({ mode, state, capturedByWhite: [], capturedByBlack: [], undoStack: [] });
      }, [mode, list, turn]);
      await page.reload();
      await page.click('#resumeCard');
      await tools.ready();
      await page.waitForTimeout(150);
    },
  };
  return { page, ...tools };
}

const TOUCH_AT = { p: 1.42, r: 1.5, n: 1.7, b: 1.9, q: 2.2, k: 2.3 };
async function screen(name, w, h, touch) {
  const g = await open({ w, h, touch });
  const { page } = g;
  await page.click('[data-mode=rules]');
  await g.ready();
  await page.waitForTimeout(400);
  await g.shot(`${name}-start`);
  ok(await g.same(), `${name}: 32 pieces stand where the game says`);
  const width = await page.evaluate(() => { const b = document.getElementById('stage3d').board3d; return Math.round(Math.min(...[0, 7].map((r) => b.screen(r, 4)[0] - b.screen(r, 3)[0]))); });
  console.log(`     ${name}: smallest square ${width}px`);
  const covered = await page.evaluate(() => {
    const b = document.getElementById('stage3d').board3d;
    const out = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const [x, y] = b.screen(r, c); if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') out.push(`${r},${c}`); }
    return out;
  });
  ok(!covered.length, `${name}: no button covers a square ${covered.join(' ')}`);
  for (let v = 0; v < 3; v++) {
    const missed = [];
    const mine = await page.evaluate(() => document.getElementById('stage3d').board3d.inspect().pieces.filter((p) => p.color === 'w').map((p) => [p.r, p.c, p.type]));
    for (const [r, c, type] of mine) { await g.tap(r, c, TOUCH_AT[type]); if (await g.chosen() !== `${r},${c}`) missed.push(`${r},${c}`); }
    ok(!missed.length, `${name}: view ${v}, every piece can be picked by its head ${missed.join(' ')}`);
    await page.click('#viewBtn');
    await page.waitForTimeout(120);
  }
  await g.tap(6, 4, 1.42); await g.tap(4, 4); await g.idle();
  await g.tap(1, 3, 1); await g.tap(3, 3); await g.idle();
  await g.tap(4, 4, 1); await g.shot(`${name}-capture-hint`);
  await g.tap(3, 3); await g.idle();
  ok((await g.label(3, 3)).includes('הזהב') && await g.same(), `${name}: capture`);
  ok(await page.locator('#capturedBottom img').count() === 1, `${name}: the captured piece is on the tray`);
  await g.shot(`${name}-captured`);
  await page.click('#undoBtn');
  ok((await g.label(3, 3)).includes('הליל') && await g.same() && await page.locator('#capturedBottom img').count() === 0, `${name}: undo brings it back`);
  await page.click('#themeBtn');
  await page.waitForTimeout(250);
  await g.shot(`${name}-themes`);
  const inside = await page.evaluate(() => { const b = document.getElementById('themePanel').getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; });
  ok(inside && await page.locator('#themePanel button').count() === 6, `${name}: six backgrounds, all on screen`);
  await page.click('[data-theme=sea]');
  await page.waitForTimeout(150);
  await page.reload();
  await page.click('#resumeCard');
  await g.ready();
  ok(await page.evaluate(() => document.querySelector('.stage3d-sky').style.backgroundImage.includes('sea')), `${name}: background is remembered`);
  ok(await g.same(), `${name}: saved game comes back in 3D`);
  await page.waitForTimeout(200);
  await g.shot(`${name}-sea`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scroll`);
  // בלי תנועה לא מציירים
  await page.waitForTimeout(600);
  const frames = () => page.evaluate(() => document.getElementById('stage3d').board3d.inspect().frame);
  const a = await frames(); await page.waitForTimeout(400);
  ok(await frames() === a, `${name}: nothing is drawn while nothing moves`);
  await page.close();
}

async function rules() {
  const g = await open({ w: 1000, h: 760 });
  const { page } = g;
  const K = [[7, 4, 'k', 'w'], [0, 4, 'k', 'b']];
  await g.load('rules', [...K, [7, 7, 'r', 'w'], [7, 0, 'r', 'w'], [1, 0, 'p', 'b']]);
  await g.tap(7, 4, 1.5); await g.tap(7, 6); await g.idle();
  ok((await g.label(7, 5)).includes('מגדל') && await g.same(), 'castling moves the rook too');
  await g.load('rules', [...K, [3, 4, 'p', 'w'], [1, 3, 'p', 'b']], 'b');
  await g.tap(1, 3); await g.tap(3, 3); await g.idle(); await g.tap(3, 4); await g.tap(2, 3); await g.idle();
  ok((await g.label(3, 3)).includes('ריקה') && await g.same(), 'en passant removes the pawn that was passed');
  await g.load('rules', [...K, [1, 0, 'p', 'w'], [6, 7, 'p', 'b']]);
  await g.tap(1, 0); await g.tap(0, 0);
  ok(await page.locator('#promotionOptions img').count() === 4, 'promotion offers four pictures');
  await page.waitForTimeout(300); await g.shot('promotion');
  await page.click('#promotionOptions [aria-label^="אביר"]'); await g.idle();
  ok((await g.label(0, 0)).includes('אביר') && await g.same(), 'pawn becomes the chosen piece');
  await g.load('rules', [...K, [1, 0, 'r', 'w'], [7, 1, 'r', 'w']]);
  await g.tap(7, 1); await g.tap(0, 1);
  ok(!(await page.isVisible('#endModal')), 'the last move is seen before the end window');
  await page.waitForSelector('#endModal:not(.hidden)'); await page.waitForTimeout(300); await g.shot('mate');
  ok((await page.textContent('#endTitle')).includes('שח ומט'), 'checkmate');
  await page.click('#playAgainBtn'); await page.waitForTimeout(100);
  ok(await g.same(), 'play again: a full new board');
  await g.load('rules', [...K, [1, 0, 'r', 'w'], [7, 1, 'r', 'w']]);
  await g.tap(7, 1); await g.tap(0, 1); await page.click('#undoBtn'); await page.waitForTimeout(1400);
  ok(!(await page.isVisible('#endModal')) && await g.same(), 'undo right after mate: no late end window');
  await g.load('rules', [...K, [1, 0, 'r', 'w'], [7, 1, 'r', 'w']]);
  await g.tap(7, 1); await g.tap(0, 1); await page.click('#backBtn'); await page.waitForTimeout(1400);
  ok(!(await page.isVisible('#resumeCard')) && !(await page.isVisible('#endModal')), 'home right after mate: a finished game is not saved');
  await g.load('rules', [...K, [4, 0, 'r', 'w'], [4, 2, 'r', 'w'], [4, 6, 'r', 'w']]);
  for (const c of [0, 2, 6, 0, 2]) { const [x, y] = await page.evaluate((c) => document.getElementById('stage3d').board3d.screen(4, c, 1), c); await page.mouse.click(x, y); }
  await g.tap(3, 7); await g.idle();
  const up = await page.evaluate(() => document.getElementById('stage3d').board3d.inspect().pieces.filter((p) => Math.abs(p.y) > 0.001).length);
  ok(up === 0 && await g.chosen() === '', `quick taps leave no piece in the air (${up})`);
  await g.load('rules', [...K, [4, 0, 'r', 'w']]);
  await g.tap(4, 0); await g.tap(4, 4); await g.idle(); await page.waitForTimeout(100); await g.shot('check');
  ok(await page.locator('.square.in-check').count() === 1, 'check is marked');
  await page.close();
}

// הרבה כלים שנתפסו: המגשים לא מכסים משבצות או כפתורים
async function trays(name, w, h) {
  const g = await open({ w, h, touch: true });
  const { page } = g;
  await g.load('rules', [[7, 4, 'k', 'w'], [0, 4, 'k', 'b']]);
  await page.evaluate(async () => {
    const { loadGame, saveGame } = await import('./js/storage.js?v=6');
    const saved = await loadGame();
    const all = (color) => [...'pppppppprrnnbbq'].map((type) => ({ type, color }));
    await saveGame({ ...saved, capturedByWhite: all('b'), capturedByBlack: all('w') });
  });
  await page.reload(); await page.click('#resumeCard'); await g.ready(); await page.waitForTimeout(300);
  await g.shot(`trays-${name}`);
  const hidden = await page.evaluate(() => {
    const b = document.getElementById('stage3d').board3d;
    const out = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const [x, y] = b.screen(r, c); if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') out.push(`${r},${c}`); }
    for (const id of ['backBtn', 'undoBtn', 'resetBtn', 'viewBtn', 'themeBtn']) { const q = document.getElementById(id).getBoundingClientRect(); if (!document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.closest(`#${id}`)) out.push(id); }
    return out;
  });
  ok(!hidden.length, `${name}: 15 captured pieces a side cover nothing ${hidden.join(' ')}`);
  await page.close();
}

async function free() {
  const g = await open({ w: 390, h: 844, touch: true });
  const { page } = g;
  await page.click('[data-mode=free]'); await g.ready(); await page.waitForTimeout(300);
  await g.tap(7, 0, 1); await page.waitForTimeout(200); await g.shot('free-hints');
  await g.tap(7, 1, 1.7); ok(await g.chosen() === '7,1', 'no rules: picking another piece instead');
  await g.tap(0, 4); await page.waitForSelector('#endModal:not(.hidden)');
  ok((await page.textContent('#endTitle')).includes('המלך נתפס'), 'no rules: a knight takes the king from anywhere');
  await page.click('#playAgainBtn'); await page.waitForTimeout(150);
  await g.tap(7, 1, 1.7); await g.tap(0, 4); await g.tap(1, 0, 1); await g.tap(4, 4);
  await page.waitForSelector('#endModal:not(.hidden)', { timeout: 3000 }).catch(() => {});
  ok(await page.isVisible('#endModal') && (await g.label(1, 0)).includes('הליל'), 'no rules: nobody can move after the king was taken');
  await page.close();
}

async function computer() {
  const g = await open({ w: 1000, h: 760 });
  const { page } = g;
  await page.click('[data-mode=ai]'); await g.ready();
  let played = 0;
  for (let i = 0; i < 9; i++) {
    const mine = (await page.evaluate(() => document.getElementById('stage3d').board3d.inspect().pieces.filter((p) => p.color === 'w').map((p) => [p.r, p.c]))).sort(() => Math.random() - 0.5);
    for (const [r, c] of mine) {
      await g.tap(r, c, 1);
      const to = await page.evaluate(() => { const s = document.querySelector('.capture-hint') || document.querySelector('.move-hint'); return s && [Number(s.dataset.r), Number(s.dataset.c)]; });
      if (!to) continue;
      await g.tap(...to); played++; break;
    }
    if (await page.locator('#promotionModal:not(.hidden)').count()) await page.click('#promotionOptions button');
    await page.waitForFunction(() => document.getElementById('turnIndicator').textContent.includes('הזהב') || !document.getElementById('endModal').classList.contains('hidden'), null, { timeout: 8000 });
    await g.idle();
    if (await page.isVisible('#endModal')) break;
  }
  ok(played >= 5 && await g.same(), `against the computer: ${played} rounds, board and game agree`);
  await page.close();
}

async function fallback() {
  // בלי WebGL, ועם מודל שלא יורד: משחקים על הלוח השטוח
  for (const [name, before] of [
    ['no WebGL', (p) => p.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); }; })],
    ['model missing', (p) => p.route('**/set.glb*', (r) => r.abort())],
  ]) {
    const { page } = await open({ w: 390, h: 844, before });
    await page.click('[data-mode=rules]'); await page.waitForTimeout(900);
    await page.click('.square[data-r="6"][data-c="4"]'); await page.click('.square[data-r="4"][data-c="4"]'); await page.waitForTimeout(400);
    ok(await page.isVisible('#board') && !(await page.isVisible('#stage3d')) && !(await page.isVisible('#stageLoading')) && (await page.getAttribute('.square[data-r="4"][data-c="4"]', 'aria-label')).includes('שוליה'), `${name}: the flat board still works`);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, 'flat.png') });
    await page.close();
  }
  // הדפדפן לקח את הזיכרון הגרפי באמצע משחק
  const g = await open({ w: 800, h: 700 });
  await g.page.click('[data-mode=rules]'); await g.ready();
  await g.tap(6, 4, 1.42); await g.tap(4, 4); await g.idle();
  await g.page.evaluate(() => { document.querySelector('#stage3d canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
  await g.page.waitForTimeout(200); await g.ready(); await g.page.waitForTimeout(300);
  ok(await g.same() && (await g.label(4, 4)).includes('שוליה'), 'graphics memory lost: the board comes back in place');
  await g.page.close();
}

async function keyboard() {
  const g = await open({ w: 1000, h: 760, options: { reducedMotion: 'reduce' } });
  const { page } = g;
  await page.focus('[data-mode=rules]'); await page.keyboard.press('Enter'); await g.ready();
  await page.focus('.square[tabindex="0"]');
  for (const k of ['ArrowUp', 'Enter']) await page.keyboard.press(k);
  await page.waitForTimeout(150); await g.shot('keyboard');
  for (const k of ['ArrowUp', 'ArrowUp', 'Enter']) await page.keyboard.press(k);
  await page.waitForTimeout(200);
  ok((await g.label(4, 4)).includes('שוליה') && await g.same(), 'keyboard only, with reduced motion');
  await page.close();
}

const jobs = [
  [() => screen('desk', 1280, 800, false), () => rules()],
  [() => free(), () => trays('small', 360, 640), () => trays('side', 844, 390), () => trays('desk', 1280, 800)],
  [() => screen('phone', 390, 844, true), () => computer()],
  [() => screen('phone-side', 844, 390, true), () => screen('tablet', 1024, 768, true), () => fallback(), () => keyboard()],
];
await Promise.all(jobs.map(async (list) => {
  for (const job of list) await job().catch((e) => ok(false, `${e.message.split('\n')[0]} @ ${e.stack.split('\n').find((l) => l.includes('smoke.mjs'))}`));
}));
ok(!errors.length, `console clean ${errors.join(' | ')}`);
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
