#!/usr/bin/env node
/**
 * בדיקת עשן בדפדפן אמיתי, במסך טלפון (390×844, מגע):
 *   npm run dev            (בטרמינל אחר; ברירת מחדל http://127.0.0.1:5173)
 *   node scripts/smoke.mjs [url]
 *
 * מוכיח:
 *   - המשחק עולה בלי שגיאות קונסול, מסך פתיחה → מפת אוצר → שלב
 *   - גרירה אמיתית במגע מזיזה את הדמות
 *   - דריכה על קובייה שגויה: 3 קוביות, לב ירד; שנייה: 2 קוביות
 *   - טעות שלישית: מסך "ננסה שוב", ואיפוס מלא
 *   - 5 נכונות: מסך סיום, כוכבים נשמרים ומוצגים בבחירת שלב
 * צילומי מסך: Design.info/shots/
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'Design.info', 'shots');
mkdirSync(SHOTS, { recursive: true });
const URL = process.argv[2] ?? 'http://127.0.0.1:5173/';
const EXE = process.env.CHROMIUM ?? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright', 'chromium-1243', 'chrome-win64', 'chrome.exe');

const pass = [];
const fail = [];
const ok = (name, cond, extra = '') => (cond ? pass : fail).push(`${name}${extra ? ` — ${extra}` : ''}`);

const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'he-IL' });
const page = await ctx.newPage();
const errors = [];
// בזמן dev אין גשר פורטל (../../js/levygames-bridge.js) - 404 צפוי, לא באג
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
page.on('response', (r) => r.status() >= 400 && !/levygames-bridge/.test(r.url()) && errors.push(`${r.status()} ${r.url()}`));
page.on('pageerror', (e) => errors.push(String(e)));
const shot = (n) => page.screenshot({ path: join(SHOTS, `${n}.png`) });
const pause = (ms) => page.waitForTimeout(ms);
const dt = (fn, ...a) => page.evaluate(([f, args]) => window.doubleTrouble[f](...args), [fn, a]);

await page.goto(URL, { waitUntil: 'commit' });
ok('מסך פתיחה מופיע לפני ה-JS', await page.locator('#splash').isVisible({ timeout: 5000 }));
// המספרים מתמלאים כשהשמירה נטענת; המסך נשאר עוד 650ms לפחות אחרי זה
const splashText = () => page.evaluate(() => document.querySelector('#splash.has-stats') && [document.getElementById('splash-islands').textContent, document.getElementById('splash-stars').textContent].join('|'));
await page.waitForFunction(() => !!document.querySelector('#splash.has-stats'), null, { timeout: 15000 });
const t0 = await splashText();
await shot('01-splash');
ok('מסך פתיחה: מספרי התקדמות', t0 === '0/16|0', t0);
await page.waitForFunction(() => !!window.doubleTrouble, null, { timeout: 15000 });
const splashGone = () => page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 30000 });
await splashGone();
const fps = await page.evaluate(
  () => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }),
);
console.log(`FPS בדפדפן הבדיקה (SwiftShader, לא מייצג טלפון): ${fps}`);
await pause(500);
await shot('02-map');
ok('מפה: 16 תחנות', (await page.locator('.tm-station').count()) === 16);
ok('כפתור השתקה על המפה', (await page.locator('.map-sound').count()) === 1);
ok('מפה: הפיראטית על שלב 1', (await page.locator('[data-stage="run-2"].current .tm-pirate').count()) === 1);
ok('מפה: 15 אפורים', (await page.locator('.tm-station.todo').count()) === 15);
const icons = await page.locator('.tm-station').evaluateAll((els) => els.map((e) => e.dataset.icon).join(','));
ok('מפה: אייקון לפי השלב', icons === 'beach,jungle,cave,dig,ship,lagoon,compass,cannon,harbor,volcano,compass,dig,village,skull,compass,cannon', icons);
// נעילה לפי התקדמות: בכניסה ראשונה רק שלב 1 פתוח
ok('נעילה: שלב 1 פתוח, שלב 2 נעול', !(await page.locator('[data-stage="run-2"]').isDisabled()) && (await page.locator('[data-stage="run-5"]').isDisabled()) && (await page.locator('.tm-station:disabled').count()) === 15);
// מכאן והלאה: ?all פותח הכול, כדי לבדוק את כל סוגי השלבים
await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'all', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.doubleTrouble, null, { timeout: 30000 });
await splashGone();
ok('?all פותח הכול', (await page.locator('.tm-station:disabled').count()) === 0);
await page.locator('[data-stage="run-2"]').click();
await pause(1000);
await shot('03-play');
await page.waitForFunction(() => window.doubleTrouble.sound().buffers === window.doubleTrouble.sound().total, null, { timeout: 15000 });
let snd = await dt('sound');
ok('סאונד: כל הקבצים נטענו ופוענחו', snd.buffers === 13 && snd.state === 'running', JSON.stringify({ b: snd.buffers, s: snd.state }));
ok('מצב play', (await dt('mode')) === 'play');
let snap = await dt('snapshot');
ok('4 קוביות', (await dt('cubes')).length === 4);
ok('הבועה מציגה תרגיל', /×/.test(await page.locator('.bubble-text').textContent()), await page.locator('.bubble-text').textContent());

// ── גרירה אמיתית במגע (CDP) ───────────────────────────────────────────────
const before = await dt('player');
const cdp = await ctx.newCDPSession(page);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
await touch('touchStart', 200, 600);
for (let i = 1; i <= 8; i++) {
  await touch('touchMove', 200 - i * 6, 600);
  await pause(16);
}
await shot('04-joystick');
await pause(500);
await touch('touchEnd', 0, 0);
await pause(300);
const after = await dt('player');
ok('גרירה שמאלה מזיזה את הדמות שמאלה', after.x < before.x - 0.5, `${before.x.toFixed(2)} → ${after.x.toFixed(2)}`);

// ── עזר: לדרוך על קובייה לפי ערך ─────────────────────────────────────────
async function stepOn(pickValue) {
  try {
    await page.waitForFunction(() => window.doubleTrouble.mode() === 'play' && window.doubleTrouble.cubes().every((c) => c.hittable), null, { timeout: 20000 });
  } catch (e) {
    console.error('stepOn timeout', await dt('mode'), JSON.stringify(await dt('cubes')), JSON.stringify(await dt('snapshot')));
    await shot('xx-timeout');
    throw e;
  }
  const value = await pickValue();
  const cubes = await dt('cubes');
  const c = cubes.find((q) => q.value === value);
  if (!c) throw new Error(`אין קובייה ${value} בלוח: ${JSON.stringify(cubes)} / ${JSON.stringify(await dt('snapshot'))}`);
  await dt('teleport', c.x, c.z);
  // ב-8 FPS הפגיעה נבדקת רק בפריים הבא - מחכים שהמשחק באמת קלט אותה
  await page.waitForFunction(() => window.doubleTrouble.mode() !== 'play', null, { timeout: 5000 });
}
/** מחכה שהפידבק ייגמר: חזרה למשחק (כל הקוביות במקום) או מסך */
const settle = () =>
  page.waitForFunction(
    () => {
      const d = window.doubleTrouble;
      return d.mode() === 'modal' || (d.mode() === 'play' && d.cubes().every((c) => c.hittable));
    },
    null,
    { timeout: 20000 },
  );
const wrongValue = async () => {
  const s = await dt('snapshot');
  return s.active.find((v) => v !== s.exercise.answer);
};

// טעות 1
await stepOn(wrongValue);
await pause(250);
await shot('05-wrong');
ok('אחרי טעות: מצב feedback', (await dt('mode')) === 'feedback');
await settle();
ok('טעות 1 → 3 קוביות', (await dt('cubes')).length === 3);
ok('לב אחד ירד', (await page.locator('.heart.lost').count()) === 1);
// טעות 2
await stepOn(wrongValue);
await settle();
ok('טעות 2 → 2 קוביות', (await dt('cubes')).length === 2);
snap = await dt('snapshot');
ok('הנכונה עדיין על הלוח', snap.active.includes(snap.exercise.answer));
// טעות 3
await stepOn(wrongValue);
await settle();
await shot('06-failed');
ok('מסך ננסה שוב', await page.getByRole('heading', { name: /ננסה שוב/ }).isVisible());
await page.getByRole('button', { name: 'מתחילים מחדש' }).click();
await pause(900);
snap = await dt('snapshot');
ok('איפוס מלא', snap.correct === 0 && snap.mistakes === 0 && (await dt('cubes')).length === 4);

// ── 5 נכונות, אחת עם טעות ───────────────────────────────────────────────
await stepOn(wrongValue);
await settle();
for (let i = 0; i < 5; i++) {
  await stepOn(async () => (await dt('snapshot')).exercise.answer);
  if (i === 0) {
    await pause(200);
    await shot('07-correct');
  }
  await settle();
}
await pause(400);
await shot('08-complete');
ok('מסך סיום', await page.getByRole('heading', { name: 'כל הכבוד!' }).isVisible());
ok('2 כוכבים (טעות אחת)', (await page.locator('.rstar.on').count()) === 2);
snd = await dt('sound');
ok('סאונד: תיבות, ניצחון וכוכבים נוגנו', snd.played.chest_correct >= 5 && snd.played.chest_wrong >= 1 && snd.played.stage_win === 1 && snd.played.star_pop === 2 && snd.played.stage_fail === 1, JSON.stringify(snd.played));
await page.getByRole('button', { name: 'למפה', exact: true }).click();
await pause(400);
await shot('08b-map-progress');
const starsOn = () => page.locator('[data-stage="run-2"] .tm-stars .on').count();
ok('הכוכבים נשמרו במפה', (await starsOn()) === 2, String(await starsOn()));
ok('מפה: הפיראטית עברה לשלב 2', (await page.locator('[data-stage="run-5"].current').count()) === 1);
await page.reload({ waitUntil: 'commit' });
await page.waitForFunction(() => !!document.querySelector('#splash.has-stats'), null, { timeout: 15000 });
const t1 = await splashText();
ok('מסך פתיחה מראה התקדמות', t1 === '1/16|2', t1);
await page.waitForFunction(() => !!window.doubleTrouble);
await splashGone();
ok('הכוכבים שורדים רענון', (await starsOn()) === 2);
// השתקה: נשמרת אחרי רענון
await page.locator('.map-sound').click();
ok('השתקה: הכפתור מתחלף', (await page.locator('.map-sound').getAttribute('aria-pressed')) === 'true');
await page.reload({ waitUntil: 'commit' });
await page.waitForFunction(() => !!window.doubleTrouble);
await splashGone();
ok('השתקה נשמרת אחרי רענון', (await dt('sound')).muted === true && (await page.locator('.map-sound').textContent()) === '🔇');
await page.locator('.map-sound').click();
ok('ביטול השתקה', (await dt('sound')).muted === false);

// ── שאר הזירות: צילום ─────────────────────────────────────────────────
for (const id of ['run-5', 'run-10', 'run-3', 'run-4']) {
  await page.locator(`[data-stage="${id}"]`).click();
  await pause(900);
  await shot(`09-${id}`);
  await page.getByRole('button', { name: 'חזרה למפה' }).click();
  await pause(300);
}

// ── שלב מעורב: התרגילים מכמה לוחות ───────────────────────────────────────
await page.locator('[data-stage="mix-1"]').click();
await page.waitForFunction(() => window.doubleTrouble.mode() === 'play', null, { timeout: 10000 });
const mixTables = new Set();
for (let i = 0; i < 5; i++) {
  const ex = (await dt('snapshot')).exercise;
  mixTables.add(ex.table);
  await stepOn(async () => (await dt('snapshot')).exercise.answer);
  await settle();
}
ok('מעורב: מסך סיום', await page.getByRole('heading', { name: 'כל הכבוד!' }).isVisible());
ok('מעורב: התרגילים מהלוחות של השלב', [...mixTables].every((t) => [2, 3, 4, 5, 10].includes(t)), [...mixTables].join(','));
await page.getByRole('button', { name: 'למפה', exact: true }).click();
await pause(500);

// ── בונוסים: עזרים ───────────────────────────────────────────────────────
const bonusSettle = () =>
  page.waitForFunction(() => ['bonus', 'modal'].includes(window.doubleTrouble.mode()), null, { timeout: 20000 });
/** בחירה אמיתית דרך הזכוכית המגדלת: נגיעה בתא אחר, גרירה לתא היעד, שחרור */
async function dragPick(row, col) {
  const box = async (r, c) => page.locator(`.b10-cell[data-row="${r}"][data-col="${c}"]`).boundingBox();
  const from = await box(row === 1 ? 2 : row - 1, col);
  const to = await box(row, col);
  const fx = from.x + from.width / 2, fy = from.y + from.height / 2;
  const tx = to.x + to.width / 2, ty = to.y + to.height / 2;
  await touch('touchStart', fx, fy);
  for (let i = 1; i <= 5; i++) { await touch('touchMove', fx + ((tx - fx) * i) / 5, fy + ((ty - fy) * i) / 5); await pause(20); }
  await pause(120);
  const lens = await page.evaluate(() => {
    const l = document.querySelector('.b10-lens');
    return { on: l?.classList.contains('on'), label: l?.querySelector('.b10-lens-label')?.textContent };
  });
  await shot(`bonus-lens-${row}x${col}`);
  await touch('touchEnd', 0, 0);
  return lens;
}
const wrongCellFor = (target, isOpen) => {
  for (let r = 1; r <= 10; r++) for (let c = 1; c <= 10; c++) if (r * c !== target && !isOpen(r, c)) return { r, c };
};

// ── בונוס חפירה ──────────────────────────────────────────────────────────
await page.locator('[data-stage="dig-1"]').click();
await page.waitForFunction(() => window.doubleTrouble.mode() === 'bonus', null, { timeout: 10000 });
await pause(600);
await shot('20-dig');
ok('חפירה: רשת 10×10', (await page.locator('.b10-cell').count()) === 100);
let b = await dt('bonus');
const w = wrongCellFor(b.target, () => false);
const lens = await dragPick(w.r, w.c);
ok('זכוכית מגדלת: מופיעה ומראה קואורדינטות', lens.on && lens.label === `${w.r} × ${w.c}`, JSON.stringify(lens));
await bonusSettle();
b = await dt('bonus');
ok('חפירה: טעות דרך גרירה אמיתית נקלטה', b.mistakes === 1 && b.misses.length === 1);
ok('חפירה: תא שגוי מראה את המכפלה האמיתית', (await page.locator(`.b10-cell[data-row="${w.r}"][data-col="${w.c}"]`).textContent()) === String(w.r * w.c));
for (let round = 0; round < 5; round++) {
  b = await dt('bonus');
  for (const cell of b.need) {
    await page.waitForFunction(() => window.doubleTrouble.mode() === 'bonus', null, { timeout: 20000 });
    await dt('pickCell', cell.row, cell.col);
    if (round === 1) { await pause(150); await shot(`21-dig-found-${cell.row}x${cell.col}`); }
  }
  await bonusSettle();
}
await pause(400);
ok('חפירה: 5 סבבים → מסך סיום', await page.getByRole('heading', { name: 'כל הכבוד!' }).isVisible());
await page.getByRole('button', { name: 'למפה', exact: true }).click();
await pause(500);
ok('חפירה: 2 כוכבים נשמרו', (await page.locator('[data-stage="dig-1"]').getAttribute('data-stars')) === '2');

// ── בונוס תותחים ─────────────────────────────────────────────────────────
await page.locator('[data-stage="cannon-1"]').click();
await page.waitForFunction(() => window.doubleTrouble.mode() === 'bonus', null, { timeout: 10000 });
await pause(600);
await shot('22-cannon');
ok('תותחים: צי של 3 ספינות', (await page.locator('.enemy-ship').count()) === 3);
b = await dt('bonus');
const cw = wrongCellFor(b.target, () => false);
await dragPick(cw.r, cw.c);
await pause(200);
await shot('23-cannon-miss');
await bonusSettle();
ok('תותחים: החטאה נקלטה ולב ירד', (await dt('bonus')).mistakes === 1);
for (let i = 0; i < 5; i++) {
  b = await dt('bonus');
  const cells = [];
  for (let r = 1; r <= 10; r++) if (b.target % r === 0 && b.target / r <= 10) cells.push({ r, c: b.target / r });
  const pick = cells[cells.length - 1]; // לפעמים ההפוך - גם הוא פוגע
  await dt('pickCell', pick.r, pick.c);
  if (i === 2) { await pause(560); await shot('24-cannon-hit'); }
  await bonusSettle();
}
await pause(400);
ok('תותחים: 5 פגיעות → מסך סיום', await page.getByRole('heading', { name: 'כל הכבוד!' }).isVisible());
ok('תותחים: הצי טבע', (await page.locator('.enemy-ship.sunk').count()) === 3);
snd = await dt('sound');
ok('סאונד: חפירה ותותחים', snd.played.dig_found > 0 && snd.played.dig_wrong > 0 && snd.played.cannon_fire >= 6 && snd.played.cannon_hit >= 5 && snd.played.cannon_miss >= 1 && snd.played.ship_sink === 3, JSON.stringify(snd.played));
await page.getByRole('button', { name: 'למפה', exact: true }).click();
await pause(500);

const hScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
ok('בלי גלילה אופקית', !hScroll);
ok('בלי שגיאות קונסול', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
console.log(`✓ ${pass.length}\n  ${pass.join('\n  ')}`);
if (fail.length) {
  console.error(`✗ ${fail.length}\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
