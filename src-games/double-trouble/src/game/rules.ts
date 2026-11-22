/**
 * מכונות המצבים של השלבים (PRD סעיפים 2-3). בלי Three.js ובלי DOM - נבדקות ב-node.
 *
 *   playing ──answer()──► resolving(correct | wrong | failed | complete)
 *   resolving ──next()──► playing (תרגיל חדש / אותו תרגיל / שלב מאופס)
 *
 * חוקים משותפים לכל סוגי השלבים:
 *   - 5 הצלחות משלימות שלב.
 *   - טעות: לב יורד, אותה שאלה חוזרת.
 *   - טעות שלישית: השלב מתאפס מההתחלה (0/5, 3 לבבות, שאלות חדשות).
 */
import { CHESTS_PER_EXERCISE, MAX_MISTAKES, STAGE_GOAL } from './constants.ts';
import { makeExercise, MULTIPLIERS, shuffle, type Exercise, type Rng } from './mathGenerator.ts';
import { factorCells, pickTargets, type Cell } from './bonusNumbers.ts';

export type { Cell };

export type Outcome = 'correct' | 'wrong' | 'failed' | 'complete';
export type Phase = 'playing' | 'resolving' | 'done';

// ── שלב ריצה ────────────────────────────────────────────────────────────────

export interface RunSnapshot {
  phase: Phase;
  correct: number;
  goal: number;
  mistakes: number;
  maxMistakes: number;
  exercise: Exercise;
  /** הערכים שעדיין על הלוח */
  active: number[];
  lastOutcome: Outcome | null;
}

/**
 * שלב ריצה. `tables` = לוח אחד ([5]) או כמה (שלב "מעורב": [2,3,4,5,10]).
 * השקית בנויה מזוגות (לוח, כופל) - בלי חזרה על תרגיל בתוך שלב.
 * תיבה שגויה נעלמת, והתשובה הנכונה אף פעם לא.
 */
export class StageRun {
  readonly tables: readonly number[];
  private readonly rng: Rng;
  private bag: Array<[number, number]> = [];
  private exercise!: Exercise;
  private active: number[] = [];
  private correct = 0;
  private mistakes = 0;
  private phase: Phase = 'playing';
  private lastOutcome: Outcome | null = null;

  constructor(tables: readonly number[], rng: Rng = Math.random) {
    if (!tables.length) throw new Error('StageRun בלי לוחות');
    this.tables = tables;
    this.rng = rng;
    this.restart();
  }

  /** התחלה מחדש של השלב (גם אחרי כישלון) */
  restart(): void {
    const pairs: Array<[number, number]> = [];
    for (const t of this.tables) for (const k of MULTIPLIERS) pairs.push([t, k]);
    this.bag = shuffle(pairs, this.rng);
    this.correct = 0;
    this.mistakes = 0;
    this.lastOutcome = null;
    this.phase = 'playing';
    this.newExercise();
  }

  private newExercise(): void {
    const pair = this.bag.shift();
    if (!pair) throw new Error('השקית התרוקנה');
    this.exercise = makeExercise(pair[0], pair[1], this.rng);
    this.active = this.exercise.options.slice(0, CHESTS_PER_EXERCISE);
  }

  answer(value: number): Outcome {
    if (this.phase !== 'playing') throw new Error(`answer() במצב ${this.phase}`);
    if (!this.active.includes(value)) throw new Error(`${value} לא על הלוח`);

    let outcome: Outcome;
    if (value === this.exercise.answer) {
      this.correct += 1;
      outcome = this.correct >= STAGE_GOAL ? 'complete' : 'correct';
    } else {
      this.mistakes += 1;
      this.active = this.active.filter((v) => v !== value);
      outcome = this.mistakes >= MAX_MISTAKES ? 'failed' : 'wrong';
    }
    this.lastOutcome = outcome;
    this.phase = outcome === 'complete' ? 'done' : 'resolving';
    return outcome;
  }

  /** אחרי השהיית הפידבק: ממשיכים למצב הבא */
  next(): void {
    if (this.phase !== 'resolving') return;
    if (this.lastOutcome === 'failed') {
      this.restart();
      return;
    }
    if (this.lastOutcome === 'correct') this.newExercise();
    // 'wrong': אותו תרגיל, active כבר קטן באחד
    this.phase = 'playing';
  }

  /** כוכבים לפי טעויות בשלב שהושלם: 0 → 3, 1 → 2, 2 → 1 */
  stars(): number {
    return Math.max(1, 3 - this.mistakes);
  }

  snapshot(): RunSnapshot {
    return {
      phase: this.phase,
      correct: this.correct,
      goal: STAGE_GOAL,
      mistakes: this.mistakes,
      maxMistakes: MAX_MISTAKES,
      exercise: this.exercise,
      active: this.active.slice(),
      lastOutcome: this.lastOutcome,
    };
  }
}

// ── שלבי בונוס: "איפה מסתתר המספר?" על רשת 10×10 ───────────────────────────
// בשניהם השאלה הפוכה: מוצג מספר, ומחפשים תא שמכפלת השורה והעמודה שלו שווה לו.

const sameCell = (a: Cell, b: Cell) => a.row === b.row && a.col === b.col;
type Valued = Cell & { value: number };

export type DigOutcome = 'found' | 'round' | 'complete' | 'wrong' | 'failed';

export interface DigSnapshot {
  phase: Phase;
  /** סבבים שהושלמו (מספרים שכל המקומות שלהם נמצאו) */
  correct: number;
  goal: number;
  mistakes: number;
  maxMistakes: number;
  target: number;
  /** כל המקומות של המספר הנוכחי ברשת */
  need: Cell[];
  found: Cell[];
  /** תאים זהובים מסבבים קודמים - נשארים גלויים, המפה מתמלאת */
  gold: Valued[];
  /** חפירות שגויות בסבב הנוכחי: מראות את המכפלה האמיתית שלהן, ננעלות */
  misses: Valued[];
  lastOutcome: DigOutcome | null;
}

/**
 * חפירה במפת האוצר: מוצאים את **כל** המקומות של המספר (36 = 4×9, 6×6, 9×4).
 * מקום נכון לא נועל את הקלט (ממשיכים לחפש את השאר); הסבב נגמר כשכולם נמצאו.
 * חפירה שגויה חושפת את המכפלה האמיתית של התא - כך הטעות מלמדת.
 * החטאות נמחקות בתחילת כל סבב (אחרת החטאה ישנה יכולה להיות מקום של המספר הבא).
 */
export class DigRun {
  readonly learned: readonly number[];
  private readonly rng: Rng;
  private targets: number[] = [];
  private target = 0;
  private need: Cell[] = [];
  private found: Cell[] = [];
  private gold: Valued[] = [];
  private misses: Valued[] = [];
  private correct = 0;
  private mistakes = 0;
  private phase: Phase = 'playing';
  private lastOutcome: DigOutcome | null = null;

  constructor(learned: readonly number[], rng: Rng = Math.random) {
    this.learned = learned;
    this.rng = rng;
    this.restart();
  }

  restart(): void {
    this.targets = pickTargets(this.learned, STAGE_GOAL, this.rng, { minCells: 2, maxCells: 4 });
    this.gold = [];
    this.correct = 0;
    this.mistakes = 0;
    this.lastOutcome = null;
    this.phase = 'playing';
    this.newRound();
  }

  private newRound(): void {
    const t = this.targets.shift();
    if (t === undefined) throw new Error('אין עוד מספרים לחפירה');
    this.target = t;
    this.need = factorCells(t);
    this.found = [];
    this.misses = [];
  }

  /** האם כבר חפרו כאן (זהב / נמצא / החטאה) - ה-UI נועל תאים כאלה */
  isOpen(c: Cell): boolean {
    return [...this.gold, ...this.found, ...this.misses].some((x) => sameCell(x, c));
  }

  dig(c: Cell): DigOutcome {
    if (this.phase !== 'playing') throw new Error(`dig() במצב ${this.phase}`);
    if (this.isOpen(c)) throw new Error(`כבר חפרו ב-${c.row}×${c.col}`);
    let out: DigOutcome;
    if (c.row * c.col === this.target) {
      this.found.push({ row: c.row, col: c.col });
      if (this.found.length < this.need.length) {
        this.lastOutcome = 'found';
        return 'found'; // ממשיכים לחפש - בלי השהיה
      }
      this.gold.push(...this.found.map((f) => ({ ...f, value: this.target })));
      this.correct += 1;
      out = this.correct >= STAGE_GOAL ? 'complete' : 'round';
    } else {
      this.mistakes += 1;
      this.misses.push({ row: c.row, col: c.col, value: c.row * c.col });
      out = this.mistakes >= MAX_MISTAKES ? 'failed' : 'wrong';
    }
    this.lastOutcome = out;
    this.phase = out === 'complete' ? 'done' : 'resolving';
    return out;
  }

  next(): void {
    if (this.phase !== 'resolving') return;
    if (this.lastOutcome === 'failed') {
      this.restart();
      return;
    }
    if (this.lastOutcome === 'round') this.newRound();
    this.phase = 'playing';
  }

  stars(): number {
    return Math.max(1, 3 - this.mistakes);
  }

  snapshot(): DigSnapshot {
    return {
      phase: this.phase,
      correct: this.correct,
      goal: STAGE_GOAL,
      mistakes: this.mistakes,
      maxMistakes: MAX_MISTAKES,
      target: this.target,
      need: this.need.map((c) => ({ ...c })),
      found: this.found.map((c) => ({ ...c })),
      gold: this.gold.map((c) => ({ ...c })),
      misses: this.misses.map((c) => ({ ...c })),
      lastOutcome: this.lastOutcome,
    };
  }
}

export type CannonOutcome = 'hit' | 'complete' | 'wrong' | 'failed';

export interface CannonSnapshot {
  phase: Phase;
  /** פגיעות */
  correct: number;
  goal: number;
  mistakes: number;
  maxMistakes: number;
  target: number;
  /** תאים שנפגעו (עם המכפלה) - נשארים מסומנים */
  hits: Valued[];
  /** החטאות על המטרה הנוכחית - ננעלות עד המטרה הבאה */
  misses: Cell[];
  lastOutcome: CannonOutcome | null;
}

/**
 * קרב תותחים: יורים על תא שמכפלתו = המספר. כל ירייה נכונה פוגעת (החלטת
 * אלעד: ההצלחה תלויה רק בידיעת הכפל, בלי מזל). 6×7 וגם 7×6 נכונים.
 */
export class CannonRun {
  readonly learned: readonly number[];
  private readonly rng: Rng;
  private targets: number[] = [];
  private target = 0;
  private hits: Valued[] = [];
  private misses: Cell[] = [];
  private correct = 0;
  private mistakes = 0;
  private phase: Phase = 'playing';
  private lastOutcome: CannonOutcome | null = null;

  constructor(learned: readonly number[], rng: Rng = Math.random) {
    this.learned = learned;
    this.rng = rng;
    this.restart();
  }

  restart(): void {
    this.targets = pickTargets(this.learned, STAGE_GOAL, this.rng);
    this.hits = [];
    this.correct = 0;
    this.mistakes = 0;
    this.lastOutcome = null;
    this.phase = 'playing';
    this.newTarget();
  }

  private newTarget(): void {
    const t = this.targets.shift();
    if (t === undefined) throw new Error('אין עוד מטרות');
    this.target = t;
    this.misses = [];
  }

  isOpen(c: Cell): boolean {
    return this.hits.some((x) => sameCell(x, c)) || this.misses.some((x) => sameCell(x, c));
  }

  fire(c: Cell): CannonOutcome {
    if (this.phase !== 'playing') throw new Error(`fire() במצב ${this.phase}`);
    if (this.isOpen(c)) throw new Error(`כבר ירו על ${c.row}×${c.col}`);
    let out: CannonOutcome;
    if (c.row * c.col === this.target) {
      this.hits.push({ row: c.row, col: c.col, value: this.target });
      this.correct += 1;
      out = this.correct >= STAGE_GOAL ? 'complete' : 'hit';
    } else {
      this.mistakes += 1;
      this.misses.push({ row: c.row, col: c.col });
      out = this.mistakes >= MAX_MISTAKES ? 'failed' : 'wrong';
    }
    this.lastOutcome = out;
    this.phase = out === 'complete' ? 'done' : 'resolving';
    return out;
  }

  next(): void {
    if (this.phase !== 'resolving') return;
    if (this.lastOutcome === 'failed') {
      this.restart();
      return;
    }
    if (this.lastOutcome === 'hit') this.newTarget();
    this.phase = 'playing';
  }

  stars(): number {
    return Math.max(1, 3 - this.mistakes);
  }

  snapshot(): CannonSnapshot {
    return {
      phase: this.phase,
      correct: this.correct,
      goal: STAGE_GOAL,
      mistakes: this.mistakes,
      maxMistakes: MAX_MISTAKES,
      target: this.target,
      hits: this.hits.map((c) => ({ ...c })),
      misses: this.misses.map((c) => ({ ...c })),
      lastOutcome: this.lastOutcome,
    };
  }
}
