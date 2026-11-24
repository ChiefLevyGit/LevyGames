#!/usr/bin/env node
/**
 * בדיקת עשן בדפדפן אמיתי, במסך טלפון (390×844, מגע):
 *   npm run dev            (בטרמינל אחר; ברירת מחדל http://127.0.0.1:5173)
 *   node scripts/smoke.mjs [url]
 *
 * מוכיח:
 *   - המשחק עולה בלי שגיאות קונסול, מסך פתיחה → מפת אוצר → שלב
 *   - גרירה אמיתית במגע מזיזה את הדמות
 *   - דריכה על בומבוקס שגוי: 3 נשארים, לב ירד; שנייה: 2
 *   - בונוס זוגות וקו ריקוד: טעות ונכונה במגע אמיתי, ואז השלמה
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
const dt = (fn, ...a) => page.evaluate(([f, args]) => window.beatTrouble[f](...args), [fn, a]);

await page.goto(URL, { waitUntil: 'commit' });
ok('מסך פתיחה מופיע לפני ה-JS', await page.locator('#splash').isVisible({ timeout: 5000 }));
// המספרים מתמלאים כשהשמירה נטענת; המסך נשאר עוד 650ms לפחות אחרי זה
const splashText = () => page.evaluate(() => document.querySelector('#splash.has-stats') && [document.getElementById('splash-islands').textContent, document.getElementById('splash-stars').textContent].join('|'));
await page.waitForFunction(() => !!document.querySelector('#splash.has-stats'), null, { timeout: 15000 });
const t0 = await splashText();
await shot('01-splash');
ok('מסך פתיחה: מספרי התקדמות', t0 === '0/16|0', t0);
await page.waitForFunction(() => !!window.beatTrouble, null, { timeout: 15000 });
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
ok('מפה: הדמות על שלב 1', (await page.locator('[data-stage="add-5"].current .tm-pirate').count()) === 1);
ok('מפה: 15 אפורים', (await page.locator('.tm-station.todo').count()) === 15);
// נעילה לפי התקדמות: בכניסה ראשונה רק שלב 1 פתוח
ok('נעילה: שלב 1 פתוח, שלב 2 נעול', !(await page.locator('[data-stage="add-5"]').isDisabled()) && (await page.locator('[data-stage="add-10"]').isDisabled()) && (await page.locator('.tm-station:disabled').count()) === 15);
// מכאן והלאה: ?all פותח הכול, כדי לבדוק את כל סוגי השלבים
await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'all', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.beatTrouble, null, { timeout: 30000 });
await splashGone();
ok('?all פותח הכול', (await page.locator('.tm-station:disabled').count()) === 0);
await page.locator('[data-stage="add-5"]').click();
await pause(1000);
await shot('03-play');
await page.waitForFunction(() => window.beatTrouble.sound().buffers === window.beatTrouble.sound().total, null, { timeout: 15000 });
let snd = await dt('sound');
ok('סאונד: כל הקבצים נטענו ופוענחו', snd.buffers === snd.total && snd.state === 'running', JSON.stringify({ b: snd.buffers, s: snd.state }));
ok('מצב play', (await dt('mode')) === 'play');
let snap = await dt('snapshot');
ok('4 קוביות', (await dt('cubes')).length === 4);
ok('הבועה מציגה תרגיל', /^\d+ [+−] \d+ = \?$/.test(await page.locator('.bubble-text').textContent()), await page.locator('.bubble-text').textContent());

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
    await page.waitForFunction(() => window.beatTrouble.mode() === 'play' && window.beatTrouble.cubes().every((c) => c.hittable), null, { timeout: 20000 });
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
  await page.waitForFunction(() => window.beatTrouble.mode() !== 'play', null, { timeout: 5000 });
}
/** מחכה שהפידבק ייגמר: חזרה למשחק (כל הקוביות במקום) או מסך */
const settle = () =>
  page.waitForFunction(
    () => {
      const d = window.beatTrouble;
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
ok('סאונד: תיבות, ניצחון וכוכבים נוגנו', snd.played.boom_right >= 5 && snd.played.boom_wrong >= 1 && snd.played.stage_win === 1 && snd.played.star_pop === 2 && snd.played.stage_fail === 1, JSON.stringify(snd.played));
await page.getByRole('button', { name: 'למפה', exact: true }).click();
await pause(400);
await shot('08b-map-progress');
const starsOn = () => page.locator('[data-stage="add-5"] .tm-stars .on').count();
ok('הכוכבים נשמרו במפה', (await starsOn()) === 2, String(await starsOn()));
ok('מפה: הדמות עברה לשלב 2', (await page.locator('[data-stage="add-10"].current').count()) === 1);
await page.reload({ waitUntil: 'commit' });
await page.waitForFunction(() => !!document.querySelector('#splash.has-stats'), null, { timeout: 15000 });
const t1 = await splashText();
ok('מסך פתיחה מראה התקדמות', t1 === '1/16|2', t1);
await page.waitForFunction(() => !!window.beatTrouble);
await splashGone();
ok('הכוכבים שורדים רענון', (await starsOn()) === 2);
// השתקה: נשמרת אחרי רענון
await page.locator('.map-sound').click();
ok('השתקה: הכפתור מתחלף', (await page.locator('.map-sound').getAttribute('aria-pressed')) === 'true');
await page.reload({ waitUntil: 'commit' });
await page.waitForFunction(() => !!window.beatTrouble);
await splashGone();
ok('השתקה נשמרת אחרי רענון', (await dt('sound')).muted === true && (await page.locator('.map-sound').textContent()) === '🔇');
await page.locator('.map-sound').click();
ok('ביטול השתקה', (await dt('sound')).muted === false);

// ── שאר הזירות: צילום ─────────────────────────────────────────────────
for (const id of ['add-10', 'sub-10', 'ten-plus', 'add-20', 'sub-20', 'add-cross', 'sub-cross', 'mix-2']) {
  await page.locator(`[data-stage="${id}"]`).click();
  await pause(900);
  await shot(`09-${id}`);
  await page.getByRole('button', { name: 'חזרה למפה' }).click();
  await pause(300);
}

// ── שלב מעורב: התרגילים מכמה לוחות ───────────────────────────────────────
await page.locator('[data-stage="mix-1"]').click();
await page.waitForFunction(() => window.beatTrouble.mode() === 'play', null, { timeout: 10000 });
const mixTables = new Set();
for (let i = 0; i < 5; i++) {
  const ex = (await dt('snapshot')).exercise;
  mixTables.add(`${ex.a}${ex.op}${ex.b}`);
  await stepOn(async () => (await dt('snapshot')).exercise.answer);
  await settle();
}
ok('מעורב: מסך סיום', await page.getByRole('heading', { name: 'כל הכבוד!' }).isVisible());
ok('מעורב: 5 תרגילים שונים', mixTables.size === 5, [...mixTables].join(','));
await page.getByRole('button', { name: 'למפה', exact: true }).click();
await pause(500);

// ── בונוסים: עזרים ───────────────────────────────────────────────────────
const bonusSettle = () =>
  page.waitForFunction(() => ['bonus', 'modal'].includes(window.beatTrouble.mode()), null, { timeout: 20000 });
const tapEl = async (sel) => {
  const bx = await page.locator(sel).boundingBox();
  await page.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2);
};

// ── בונוס זוגות ──────────────────────────────────────────────────────────
await page.locator('[data-stage="pairs-1"]').click();
await page.waitForFunction(() => window.beatTrouble.mode() === 'bonus', null, { timeout: 10000 });
await pause(600);
await shot('20-pairs');
ok('זוגות: 16 אריחים', (await page.locator('.pair-tile').count()) === 16);
let b = await dt('bonus');
ok('זוגות: יעד 10', b.target === 10, String(b.target));
ok('זוגות: היעד מוצג', (await page.locator('.bonus-target-num').textContent()) === '10');
// זוג שגוי - במגע אמיתי, שני אריחים
let wrongPair = null;
for (let i = 0; i < 16 && !wrongPair; i++) for (let j = i + 1; j < 16; j++) if (b.tiles[i] + b.tiles[j] !== b.target) { wrongPair = [i, j]; break; }
await tapEl(`.pair-tile[data-index="${wrongPair[0]}"]`);
ok('זוגות: אריח ראשון נבחר', (await page.locator(`.pair-tile[data-index="${wrongPair[0]}"].picked`).count()) === 1);
await tapEl(`.pair-tile[data-index="${wrongPair[1]}"]`);
await pause(200);
await shot('21-pairs-wrong');
ok('זוגות: הסכום האמיתי מוצג', (await page.locator('.bonus-target-num').textContent()) === `${b.tiles[wrongPair[0]]} + ${b.tiles[wrongPair[1]]} = ${b.tiles[wrongPair[0]] + b.tiles[wrongPair[1]]}`, await page.locator('.bonus-target-num').textContent());
await bonusSettle();
b = await dt('bonus');
ok('זוגות: טעות במגע נקלטה', b.mistakes === 1 && b.matched.length === 0);
// זוג נכון במגע, ואז השאר דרך ה-API
const goodPair = () => {
  const open = b.tiles.map((_, i) => i).filter((i) => !b.matched.includes(i));
  for (const i of open) for (const j of open) if (i < j && b.tiles[i] + b.tiles[j] === b.target) return [i, j];
};
let gp = goodPair();
await tapEl(`.pair-tile[data-index="${gp[0]}"]`);
await tapEl(`.pair-tile[data-index="${gp[1]}"]`);
await pause(250);
await shot('22-pairs-right');
await bonusSettle();
b = await dt('bonus');
ok('זוגות: זוג נכון במגע נקלט ונשאר דולק', b.correct === 1 && (await page.locator('.pair-tile.lit').count()) === 2);
for (let k = 0; k < 4; k++) {
  b = await dt('bonus');
  gp = goodPair();
  await dt('pair', gp[0], gp[1]);
  await bonusSettle();
}
await pause(400);
await shot('23-pairs-complete');
ok('זוגות: 5 זוגות → מסך סיום', await page.getByRole('heading', { name: 'כל הכבוד!' }).isVisible());
await page.getByRole('button', { name: 'למפה', exact: true }).click();
await pause(500);
ok('זוגות: 2 כוכבים נשמרו', (await page.locator('[data-stage="pairs-1"]').getAttribute('data-stars')) === '2');

// ── בונוס קו ריקוד ───────────────────────────────────────────────────────
await page.locator('[data-stage="line-2"]').click();
await page.waitForFunction(() => window.beatTrouble.mode() === 'bonus', null, { timeout: 10000 });
await pause(600);
await shot('24-line');
ok('קו: 21 אריחים (0..20)', (await page.locator('.line-tile').count()) === 21);
b = await dt('bonus');
ok('קו: התרגיל מוצג', /^\d+ [+−] \d+ = \?$/.test(await page.locator('.bonus-target-num').textContent()), await page.locator('.bonus-target-num').textContent());
ok('קו: נקודת ההתחלה מסומנת', (await page.locator(`.line-tile[data-n="${b.fact.a}"].start`).count()) === 1);
// טעות במגע
const wrongN = [...Array(21).keys()].find((n) => n !== b.answer && n !== b.fact.a);
await tapEl(`.line-tile[data-n="${wrongN}"]`);
await pause(200);
await shot('25-line-wrong');
await bonusSettle();
b = await dt('bonus');
ok('קו: טעות במגע נקלטה והמספר ננעל', b.mistakes === 1 && b.misses.includes(wrongN) && (await page.locator(`.line-tile[data-n="${wrongN}"]`).isDisabled()));
// נכונה במגע: הרקדנית קופצת צעד-צעד
const startA = b.fact.a;
await tapEl(`.line-tile[data-n="${b.answer}"]`);
await pause(150 * Math.abs(b.answer - startA) + 200);
await shot('26-line-hop');
ok('קו: האריחים בדרך נדלקו', (await page.locator('.line-tile.path').count()) === Math.abs(b.answer - startA), String(await page.locator('.line-tile.path').count()));
await bonusSettle();
for (let k = 0; k < 4; k++) {
  b = await dt('bonus');
  await dt('step', b.answer);
  await bonusSettle();
}
await pause(400);
ok('קו: 5 נכונות → מסך סיום', await page.getByRole('heading', { name: 'כל הכבוד!' }).isVisible());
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
