/**
 * ולידציה של התרגילים, של מכונות המצבים ושל לוחות הבונוס. רץ ב-node ישירות:
 *   npm run validate
 *
 * מוכיח:
 *   - כל עובדה בכל סוג: אין 0, אין שלילי, תוצאה ≤ 20, מעבר עשרת רק בסוגים המותרים
 *   - כל תרגיל: 4 אפשרויות שונות בטווח, תשובה אחת, בדיוק מסיח אחד במרחק 1, שני רחוקים (≥4)
 *   - שלב: בלי חזרה על עובדה; טעות → בומבוקס אחד פחות, התשובה תמיד על הלוח; 3 טעויות = איפוס
 *   - שלב מעורב: השקית מגוונת מההתחלה
 *   - זוגות: 16 אריחים, בדיוק 5 זוגות זרים, כל סדר בחירה נכון מסיים בלי להיתקע
 *   - קו ריקוד: הציר רציף; התשובה על הציר ולא על נקודת ההתחלה; מספר שגוי ננעל
 *   - משבצות: אף פעם לא קרוב לדמות, אף פעם לא כפולה
 */
import { answerOf, factBag, factsFor, makeExercise, optionCeiling, type Fact, type FactKind, type Rng } from '../src/game/mathGenerator.ts';
import { LineRun, PairsRun, StageRun } from '../src/game/rules.ts';
import { LINE_COLS, LINE_MAX, lineCell, maxPairs, PAIR_GOAL, PAIR_TILES } from '../src/game/bonusBoards.ts';
import { STAGES } from '../src/game/stages.ts';
import { pickSlots } from '../src/game/collision.ts';
import { SLOT_KEEP_OUT, CHEST } from '../src/game/constants.ts';
import { inset, layoutSlots, startPoint, SLOT_INSET, START_INSET, type PlayBounds } from '../src/game/layout.ts';

const fails: string[] = [];
const check = (cond: boolean, msg: string) => {
  if (!cond && fails.length < 30) fails.push(msg);
};

// rng דטרמיניסטי (mulberry32)
function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = seeded(20261123);
let exercises = 0;
let runs = 0;
let bonusRuns = 0;
const keyOf = (f: Fact) => `${f.a}${f.op}${f.b}`;

// ── עובדות ───────────────────────────────────────────────────────────────
const KINDS: FactKind[] = ['add5', 'add10', 'sub10', 'ten-plus', 'add20', 'sub20', 'add-cross', 'sub-cross', 'doubles'];
const CROSS_OK = new Set<FactKind>(['add-cross', 'sub-cross', 'doubles']);
/** מעבר עשרת: ביחידות יוצא 10+ והסכום מעל 10 (5+5 הוא "השלמה ל-10", לא מעבר);
 *  בחיסור - מספר מעל 10 שהיחידות שלו קטנות מהמחסר (10−3 לא נחשב) */
function crosses(f: Fact): boolean {
  if (f.op === '+') return (f.a % 10) + (f.b % 10) >= 10 && f.a + f.b > 10;
  return f.a > 10 && f.a % 10 < f.b % 10;
}
for (const k of KINDS) {
  const facts = factsFor(k);
  check(facts.length >= 8, `${k}: רק ${facts.length} עובדות`);
  check(new Set(facts.map(keyOf)).size === facts.length, `${k}: עובדה כפולה`);
  for (const f of facts) {
    const r = answerOf(f);
    const s = `${k}: ${keyOf(f)}=${r}`;
    check(f.a >= 1 && f.b >= 1, `${s} - אפס`);
    check(r >= 1 && r <= 20, `${s} - מחוץ לטווח`);
    if (!CROSS_OK.has(k)) check(!crosses(f), `${s} - מעבר עשרת בשלב בלי מעבר`);
  }
  check(!CROSS_OK.has(k) || k === 'doubles' || facts.every(crosses), `${k}: יש תרגיל בלי מעבר`);
  const ceil = optionCeiling([k]);
  for (let rep = 0; rep < 400; rep++)
    for (const f of facts) {
      const ex = makeExercise(f, ceil, rng);
      exercises++;
      const s = `${k}: ${keyOf(f)} [${ex.options}]`;
      check(ex.options.length === 4 && new Set(ex.options).size === 4, `${s} - לא 4 שונות`);
      check(ex.options.every((o) => o >= 1 && o <= ceil), `${s} - מחוץ לטווח ${ceil}`);
      check(ex.options.filter((o) => o === ex.answer).length === 1, `${s} - תשובה`);
      const d = ex.options
        .filter((o) => o !== ex.answer)
        .map((o) => Math.abs(o - ex.answer))
        .sort((x, y) => x - y);
      check(d[0] === 1 && d[1] >= 4 && d[2] >= 4, `${s} - מסיחים ${d}`);
    }
}

// ── שלבי ריצה ────────────────────────────────────────────────────────────
for (const st of STAGES.filter((x) => x.kind === 'run')) {
  for (let rep = 0; rep < 3000; rep++) {
    const run = new StageRun(st.kinds, rng);
    runs++;
    const seen = new Set<string>();
    let guard = 0;
    while (guard++ < 40) {
      const s = run.snapshot();
      const f = s.exercise;
      check(s.active.includes(f.answer), `${st.id}: התשובה לא על הלוח`);
      const wrongs = s.active.filter((v) => v !== f.answer);
      const goWrong = wrongs.length > 0 && rng() < 0.3;
      if (!goWrong && s.mistakes === 0 && !seen.has('w:' + keyOf(f))) {
        check(!seen.has(keyOf(f)), `${st.id}: חזרה על ${keyOf(f)}`);
        seen.add(keyOf(f));
      }
      if (goWrong) seen.add('w:' + keyOf(f));
      const before = s.active.length;
      const out = run.answer(goWrong ? wrongs[0] : f.answer);
      if (out === 'wrong') check(run.snapshot().active.length === before - 1, `${st.id}: בומבוקס שגוי לא נעלם`);
      if (out === 'complete') {
        check(run.snapshot().correct === 5, `${st.id}: complete בלי 5`);
        check(run.stars() === Math.max(1, 3 - run.snapshot().mistakes), 'כוכבים');
        break;
      }
      run.next();
      if (out === 'failed') {
        const r = run.snapshot();
        check(r.correct === 0 && r.mistakes === 0 && r.active.length === 4, `${st.id}: איפוס`);
        seen.clear();
      }
    }
  }
  if (st.kinds.length > 1) {
    // כל סוג מופיע בסיבוב הראשון (סוגים חופפים: מספיק שעובדה שייכת אליו)
    const sets = st.kinds.map((k) => new Set(factsFor(k).map(keyOf)));
    for (let rep = 0; rep < 500; rep++) {
      const bag = factBag(st.kinds, rng);
      check(new Set(bag.map(keyOf)).size === bag.length, `${st.id}: עובדה כפולה בשקית`);
      const first = bag.slice(0, st.kinds.length).map(keyOf);
      check(sets.every((s) => first.some((k) => s.has(k))), `${st.id}: הסיבוב הראשון של השקית לא כולל את כל הסוגים`);
    }
  }
}

// ── בונוס זוגות ──────────────────────────────────────────────────────────
for (const st of STAGES.filter((x) => x.kind === 'pairs')) {
  for (let rep = 0; rep < 5000; rep++) {
    const run = new PairsRun(st.targets!, rng);
    bonusRuns++;
    let s = run.snapshot();
    check(st.targets!.includes(s.target), `${st.id}: יעד ${s.target}`);
    check(s.tiles.length === PAIR_TILES, `${st.id}: ${s.tiles.length} אריחים`);
    check(maxPairs(s.tiles, s.target) === PAIR_GOAL, `${st.id}: ${maxPairs(s.tiles, s.target)} זוגות ב-[${s.tiles}]`);
    check(s.tiles.every((t) => t >= 1 && t <= 19), `${st.id}: מספר מחוץ לטווח`);
    // משחק אקראי: בכל צעד זוג נכון אקראי (לפעמים שגוי) - אסור להיתקע
    let guard = 0;
    while (guard++ < 60) {
      s = run.snapshot();
      const open = s.tiles.map((_, i) => i).filter((i) => run.isOpen(i));
      const good: Array<[number, number]> = [];
      const bad: Array<[number, number]> = [];
      for (let i = 0; i < open.length; i++)
        for (let j = i + 1; j < open.length; j++)
          (s.tiles[open[i]] + s.tiles[open[j]] === s.target ? good : bad).push([open[i], open[j]]);
      check(good.length > 0, `${st.id}: נתקע אחרי ${s.correct} זוגות [${s.tiles}]`);
      if (!good.length) break;
      const p = bad.length && rng() < 0.15 ? bad[Math.floor(rng() * bad.length)] : good[Math.floor(rng() * good.length)];
      const out = run.pair(p[0], p[1]);
      if (out === 'complete') break;
      run.next();
    }
  }
}

// ── בונוס קו ריקוד ───────────────────────────────────────────────────────
const cells = new Set<string>();
for (let n = 0; n <= LINE_MAX; n++) {
  const c = lineCell(n);
  cells.add(`${c.row},${c.col}`);
  check(c.col >= 0 && c.col < LINE_COLS && c.row >= 0 && c.row < 3, `קו: ${n} מחוץ לרשת`);
  if (n > 0) {
    const p = lineCell(n - 1);
    check(Math.abs(p.row - c.row) + Math.abs(p.col - c.col) === 1, `קו: ${n - 1}→${n} לא צמודים`);
  }
}
check(cells.size === LINE_MAX + 1, 'קו: תאים כפולים');
for (const st of STAGES.filter((x) => x.kind === 'line')) {
  for (let rep = 0; rep < 3000; rep++) {
    const run = new LineRun(st.kinds, rng);
    bonusRuns++;
    let guard = 0;
    while (guard++ < 40) {
      const s = run.snapshot();
      check(s.answer >= 0 && s.answer <= LINE_MAX && s.answer !== s.fact.a, `${st.id}: תשובה ${s.answer}`);
      check(run.isOpen(s.answer), `${st.id}: התשובה נעולה`);
      if (rng() < 0.25) {
        let w = Math.floor(rng() * (LINE_MAX + 1));
        while (!run.isOpen(w) || w === s.answer) w = (w + 1) % (LINE_MAX + 1);
        const out = run.step(w);
        if (out !== 'failed') check(!run.isOpen(w), `${st.id}: מספר שגוי לא ננעל`);
        run.next();
        continue;
      }
      if (run.step(s.answer) === 'complete') break;
      run.next();
    }
  }
}

// ── משבצות ───────────────────────────────────────────────────────────────
// אזורי משחק אמיתיים - נמדדו מהמשחק (window.doubleTrouble.bounds()) ב-22/11/2026.
// אם משנים מצלמה (TILT/FOV/PLAY_NDC ב-Scene.ts) - למדוד מחדש.
const BOUNDS: Record<string, PlayBounds> = {
  '390×844': { zTop: -6.82, zBottom: 10.87, xlTop: -4.95, xrTop: 4.95, xlBottom: -3.82, xrBottom: 3.82 },
  '412×915': { zTop: -6.82, zBottom: 10.87, xlTop: -4.82, xrTop: 4.82, xlBottom: -3.72, xrBottom: 3.72 },
  '360×640': { zTop: -6.55, zBottom: 10.44, xlTop: -5.78, xrTop: 5.78, xlBottom: -4.46, xrBottom: 4.46 },
};
let slotChecks = 0;
for (const [name, raw] of Object.entries(BOUNDS)) {
  const b = inset(raw, ...SLOT_INSET);
  const slots = layoutSlots(b);
  // מרחק מינימלי בין תיבות: שתי טביעות + מעבר לדמות
  let minGap = Infinity;
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++) {
      const dx = Math.abs(slots[i].x - slots[j].x) - CHEST.width;
      const dz = Math.abs(slots[i].z - slots[j].z) - CHEST.depth;
      minGap = Math.min(minGap, Math.max(dx, dz));
    }
  check(minGap >= 1.2, `${name}: תיבות צפופות מדי (רווח ${minGap.toFixed(2)})`);
  const st = startPoint(inset(raw, ...START_INSET));
  check(slots.every((s) => Math.hypot(s.x - st.x, s.z - st.z) >= SLOT_KEEP_OUT), `${name}: נקודת ההתחלה על משבצת`);
  for (let i = 0; i < 30_000; i++) {
    const z = b.zTop + rng() * (b.zBottom - b.zTop);
    const player = { x: (rng() - 0.5) * 2 * Math.max(b.xrTop, b.xrBottom), z };
    for (const count of [4, 3, 2]) {
      const picked = pickSlots(count, player, rng, slots);
      slotChecks++;
      check(picked.length === count, `${name}: נבחרו ${picked.length}/${count} ליד ${JSON.stringify(player)}`);
      check(new Set(picked).size === picked.length, 'משבצת כפולה');
      check(
        picked.every((s) => Math.hypot(slots[s].x - player.x, slots[s].z - player.z) >= SLOT_KEEP_OUT),
        'משבצת מתחת לרגליים',
      );
    }
  }
}

console.log(`תרגילים: ${exercises.toLocaleString()} | שלבים: ${runs.toLocaleString()} | בונוס: ${bonusRuns.toLocaleString()} | בחירות משבצת: ${slotChecks.toLocaleString()}`);
if (fails.length) {
  console.error(`\n✗ ${fails.length} כשלים:\n  ${fails.join('\n  ')}`);
  process.exit(1);
}
console.log('✓ הכל תקין');
