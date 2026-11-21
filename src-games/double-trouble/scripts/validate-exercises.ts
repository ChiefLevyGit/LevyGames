/**
 * ולידציה של התרגילים ושל מכונת המצבים. רץ ב-node ישירות (type stripping):
 *   npm run validate
 *
 * מוכיח:
 *   - לכל לוח 1-10 וכל כופל: 4 אפשרויות שונות, חיוביות, תשובה אחת נכונה,
 *     בדיוק מסיח קרוב אחד (N×(k±1) / (N±1)×k), שני רחוקים
 *   - שלב: אין חזרה על כופל בתוך שלב
 *   - טעות 1 → 3 קוביות, טעות 2 → 2, התשובה הנכונה תמיד על הלוח, טעות 3 → איפוס
 *   - 5 נכונות → complete, כוכבים לפי טעויות
 *   - בחירת משבצות: אף פעם לא קרוב לדמות, אף פעם לא כפולה
 */
import { makeExercise, nearDistractors, type Rng } from '../src/game/mathGenerator.ts';
import { StageRun } from '../src/game/rules.ts';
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

const rng = seeded(20261122);
const N_PER = 10_000;
let exercises = 0;

// ── תרגילים ──────────────────────────────────────────────────────────────
for (let table = 2; table <= 10; table++) {
  for (let k = 1; k <= 10; k++) {
    const near = new Set(nearDistractors(table, k));
    for (let i = 0; i < N_PER; i++) {
      const ex = makeExercise(table, k, rng);
      exercises++;
      const tag = `${table}×${k} ${JSON.stringify(ex.options)}`;
      check(ex.answer === table * k, `תשובה שגויה ${tag}`);
      check(ex.options.length === 4, `לא 4 אפשרויות ${tag}`);
      check(new Set(ex.options).size === 4, `כפילות ${tag}`);
      check(ex.options.every((n) => Number.isInteger(n) && n > 0), `לא חיובי ${tag}`);
      check(ex.options.filter((n) => n === ex.answer).length === 1, `תשובה לא יחידה ${tag}`);
      const distractors = ex.options.filter((n) => n !== ex.answer);
      check(distractors.filter((n) => near.has(n)).length === 1, `לא בדיוק קרוב אחד ${tag}`);
    }
  }
}

// ── מכונת המצבים ─────────────────────────────────────────────────────────
let runs = 0;
for (let table = 2; table <= 10; table++) {
  for (let r = 0; r < 2_000; r++) {
    runs++;
    const run = new StageRun(table, rng);
    const seen = new Set<number>();
    let snap = run.snapshot();
    seen.add(snap.exercise.multiplier);

    // טעות ראשונה
    const wrong1 = snap.active.find((v) => v !== snap.exercise.answer)!;
    check(run.answer(wrong1) === 'wrong', 'טעות 1 לא wrong');
    run.next();
    snap = run.snapshot();
    check(snap.active.length === 3, `טעות 1 → ${snap.active.length} קוביות`);
    check(!snap.active.includes(wrong1), 'הקובייה השגויה לא נעלמה');
    check(snap.active.includes(snap.exercise.answer), 'הנכונה נעלמה אחרי טעות 1');

    // טעות שנייה
    const wrong2 = snap.active.find((v) => v !== snap.exercise.answer)!;
    check(run.answer(wrong2) === 'wrong', 'טעות 2 לא wrong');
    run.next();
    snap = run.snapshot();
    check(snap.active.length === 2, `טעות 2 → ${snap.active.length} קוביות`);
    check(snap.active.includes(snap.exercise.answer), 'הנכונה נעלמה אחרי טעות 2');

    // עכשיו נכונות עד הסוף - בודקים שאין חזרות
    for (let c = 1; c <= 5; c++) {
      snap = run.snapshot();
      const out = run.answer(snap.exercise.answer);
      check(out === (c === 5 ? 'complete' : 'correct'), `נכונה ${c} → ${out}`);
      run.next();
      if (c < 5) {
        const m = run.snapshot().exercise.multiplier;
        check(!seen.has(m), `כופל חוזר בשלב: ${table}×${m}`);
        seen.add(m);
        check(run.snapshot().active.length === 4, 'תרגיל חדש בלי 4 קוביות');
      }
    }
    check(run.stars() === 1, `2 טעויות → ${run.stars()} כוכבים`);

    // שלב שני: 3 טעויות → איפוס
    const run2 = new StageRun(table, rng);
    run2.answer(run2.snapshot().exercise.answer);
    run2.next();
    for (let w = 1; w <= 3; w++) {
      const s = run2.snapshot();
      const bad = s.active.find((v) => v !== s.exercise.answer)!;
      const out = run2.answer(bad);
      check(out === (w === 3 ? 'failed' : 'wrong'), `טעות ${w} → ${out}`);
      run2.next();
    }
    const s2 = run2.snapshot();
    check(s2.correct === 0 && s2.mistakes === 0 && s2.active.length === 4 && s2.phase === 'playing', 'איפוס לא מלא');

    // שלב מושלם → 3 כוכבים
    const run3 = new StageRun(table, rng);
    for (let c = 0; c < 5; c++) {
      run3.answer(run3.snapshot().exercise.answer);
      run3.next();
    }
    check(run3.stars() === 3, 'שלב מושלם בלי 3 כוכבים');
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

console.log(`תרגילים: ${exercises.toLocaleString()} | שלבים: ${runs.toLocaleString()} | בחירות משבצת: ${slotChecks.toLocaleString()}`);
if (fails.length) {
  console.error(`\n✗ ${fails.length} כשלים:\n  ${fails.join('\n  ')}`);
  process.exit(1);
}
console.log('✓ הכל תקין');
