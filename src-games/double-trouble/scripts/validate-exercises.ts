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
import { CannonRun, DigRun, StageRun } from '../src/game/rules.ts';
import { coveredBy, factorCells } from '../src/game/bonusNumbers.ts';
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
    const run = new StageRun([table], rng);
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
    const run2 = new StageRun([table], rng);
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
    const run3 = new StageRun([table], rng);
    for (let c = 0; c < 5; c++) {
      run3.answer(run3.snapshot().exercise.answer);
      run3.next();
    }
    check(run3.stars() === 3, 'שלב מושלם בלי 3 כוכבים');
  }
}

// ── שלבים מעורבים ────────────────────────────────────────────────────────
let mixRuns = 0;
for (const st of STAGES.filter((x) => x.kind === 'run' && x.tables.length > 1)) {
  for (let r = 0; r < 3_000; r++) {
    mixRuns++;
    const run = new StageRun(st.tables, rng);
    const seen = new Set<string>();
    for (let c = 0; c < 5; c++) {
      const ex = run.snapshot().exercise;
      const k = `${ex.table}x${ex.multiplier}`;
      check(st.tables.includes(ex.table), `${st.id}: לוח ${ex.table} לא בשלב`);
      check(!seen.has(k), `${st.id}: תרגיל חוזר ${k}`);
      seen.add(k);
      run.answer(ex.answer);
      run.next();
    }
  }
}

// ── שלבי בונוס ───────────────────────────────────────────────────────────
let bonusRuns = 0;
const bonusStages = STAGES.filter((x) => x.kind === 'dig' || x.kind === 'cannon');
check(bonusStages.length === 4, `צפויים 4 בונוסים, יש ${bonusStages.length}`);
check(STAGES.length === 16, `צפויים 16 שלבים, יש ${STAGES.length}`);
check([4, 8, 12, 16].every((n) => ['dig', 'cannon'].includes(STAGES[n - 1].kind)), 'בונוסים לא בשלבים 4/8/12/16');
for (const st of bonusStages) {
  for (let r = 0; r < 2_000; r++) {
    bonusRuns++;
    if (st.kind === 'dig') {
      const d = new DigRun(st.learned, rng);
      const seen = new Set<number>();
      // טעות אחת: תא שמכפלתו שונה מהמטרה, ולא פתוח
      let snap = d.snapshot();
      const wrong = { row: 1, col: 1 };
      while (wrong.row * wrong.col === snap.target) wrong.col++;
      check(d.dig(wrong) === 'wrong', `${st.id}: חפירה שגויה לא נחשבה טעות`);
      check(d.snapshot().misses[0]?.value === wrong.row * wrong.col, `${st.id}: החטאה לא מראה את המכפלה האמיתית`);
      d.next();
      for (let round = 1; round <= 5; round++) {
        snap = d.snapshot();
        check(!seen.has(snap.target), `${st.id}: מספר חוזר ${snap.target}`);
        seen.add(snap.target);
        check(snap.target > 10, `${st.id}: מספר ${snap.target} קטן מ-11`);
        check(coveredBy(snap.target, st.learned), `${st.id}: ${snap.target} לא מכוסה בלוחות שנלמדו`);
        check(snap.need.length === factorCells(snap.target).length && snap.need.length >= 1, `${st.id}: מקומות חסרים ל-${snap.target}`);
        snap.need.forEach((cell, i) => {
          const out = d.dig(cell);
          const last = i === snap.need.length - 1;
          const want = !last ? 'found' : round === 5 ? 'complete' : 'round';
          check(out === want, `${st.id}: סבב ${round} תא ${i + 1}/${snap.need.length} → ${out} (צפוי ${want})`);
        });
        d.next();
      }
      check(d.stars() === 2, `${st.id}: טעות אחת → ${d.stars()} כוכבים`);
      check(d.snapshot().gold.length >= 5, `${st.id}: תאים זהובים לא נשמרו`);
      // 3 טעויות → איפוס
      const d2 = new DigRun(st.learned, rng);
      for (let w = 1; w <= 3; w++) {
        const t = d2.snapshot().target;
        let cell = { row: 1, col: w };
        while (cell.row * cell.col === t || d2.isOpen(cell)) cell = { row: cell.row + 1, col: cell.col };
        const out = d2.dig(cell);
        check(out === (w === 3 ? 'failed' : 'wrong'), `${st.id}: טעות ${w} → ${out}`);
        d2.next();
      }
      const s2 = d2.snapshot();
      check(s2.correct === 0 && s2.mistakes === 0 && s2.gold.length === 0 && s2.misses.length === 0, `${st.id}: איפוס חפירה לא מלא`);
    } else {
      const cr = new CannonRun(st.learned, rng);
      const seen = new Set<number>();
      let snap = cr.snapshot();
      const wrong = { row: 1, col: 1 };
      while (wrong.row * wrong.col === snap.target) wrong.col++;
      check(cr.fire(wrong) === 'wrong', `${st.id}: החטאה לא נחשבה טעות`);
      cr.next();
      check(cr.snapshot().misses.length === 1 && cr.snapshot().target === snap.target, `${st.id}: אחרי החטאה המטרה השתנתה`);
      for (let hit = 1; hit <= 5; hit++) {
        snap = cr.snapshot();
        check(!seen.has(snap.target), `${st.id}: מטרה חוזרת ${snap.target}`);
        seen.add(snap.target);
        check(snap.target > 10 && coveredBy(snap.target, st.learned), `${st.id}: מטרה ${snap.target} לא תקינה`);
        // כל תא נכון פוגע - כולל ההפוך. בוחרים אחד באקראי
        const cells = factorCells(snap.target);
        const cell = cells[Math.floor(rng() * cells.length)];
        const out = cr.fire(cell);
        check(out === (hit === 5 ? 'complete' : 'hit'), `${st.id}: פגיעה ${hit} → ${out}`);
        cr.next();
        if (hit < 5) check(cr.snapshot().misses.length === 0, `${st.id}: החטאות לא התאפסו במטרה חדשה`);
      }
      check(cr.stars() === 2, `${st.id}: טעות אחת → ${cr.stars()} כוכבים`);
      const c2 = new CannonRun(st.learned, rng);
      for (let w = 1; w <= 3; w++) {
        const t = c2.snapshot().target;
        let cell = { row: 1, col: w };
        while (cell.row * cell.col === t || c2.isOpen(cell)) cell = { row: cell.row + 1, col: cell.col };
        check(c2.fire(cell) === (w === 3 ? 'failed' : 'wrong'), `${st.id}: טעות ${w}`);
        c2.next();
      }
      const s2 = c2.snapshot();
      check(s2.correct === 0 && s2.mistakes === 0 && s2.hits.length === 0, `${st.id}: איפוס תותחים לא מלא`);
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

console.log(`תרגילים: ${exercises.toLocaleString()} | שלבים: ${runs.toLocaleString()} | מעורב: ${mixRuns.toLocaleString()} | בונוס: ${bonusRuns.toLocaleString()} | בחירות משבצת: ${slotChecks.toLocaleString()}`);
if (fails.length) {
  console.error(`\n✗ ${fails.length} כשלים:\n  ${fails.join('\n  ')}`);
  process.exit(1);
}
console.log('✓ הכל תקין');
