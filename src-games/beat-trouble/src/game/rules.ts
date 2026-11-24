/**
 * מכונות המצבים של השלבים. בלי Three.js ובלי DOM - נבדקות ב-node.
 *
 *   playing ──answer()──► resolving(correct | wrong | failed | complete)
 *   resolving ──next()──► playing (תרגיל חדש / אותו תרגיל / שלב מאופס)
 *
 * חוקים משותפים לכל סוגי השלבים (כמו Double Trouble, החלטת אלעד):
 *   - 5 הצלחות משלימות שלב.
 *   - טעות: לב יורד, אותה שאלה חוזרת.
 *   - טעות שלישית: השלב מתאפס מההתחלה (0/5, 3 לבבות, שאלות חדשות).
 */
import { CHESTS_PER_EXERCISE, MAX_MISTAKES, STAGE_GOAL } from './constants.ts';
import {
  answerOf,
  factBag,
  makeExercise,
  optionCeiling,
  pick,
  type Exercise,
  type Fact,
  type FactKind,
  type Rng,
} from './mathGenerator.ts';
import { LINE_MAX, makePairsBoard, PAIR_GOAL } from './bonusBoards.ts';

export type Outcome = 'correct' | 'wrong' | 'failed' | 'complete';
export type Phase = 'playing' | 'resolving' | 'done';

interface Counters {
  phase: Phase;
  correct: number;
  goal: number;
  mistakes: number;
  maxMistakes: number;
  lastOutcome: Outcome | null;
}

/** בסיס משותף: ספירת הצלחות/טעויות, מעבר בין מצבים, כוכבים */
abstract class RunBase {
  protected correct = 0;
  protected mistakes = 0;
  protected phase: Phase = 'playing';
  protected lastOutcome: Outcome | null = null;
  protected readonly goal: number;

  constructor(goal: number) {
    this.goal = goal;
  }

  abstract restart(): void;
  /** אחרי הצלחה שלא סוגרת את השלב */
  protected abstract advance(): void;

  protected resetCounters(): void {
    this.correct = 0;
    this.mistakes = 0;
    this.lastOutcome = null;
    this.phase = 'playing';
  }

  protected score(right: boolean): Outcome {
    let outcome: Outcome;
    if (right) {
      this.correct += 1;
      outcome = this.correct >= this.goal ? 'complete' : 'correct';
    } else {
      this.mistakes += 1;
      outcome = this.mistakes >= MAX_MISTAKES ? 'failed' : 'wrong';
    }
    this.lastOutcome = outcome;
    this.phase = outcome === 'complete' ? 'done' : 'resolving';
    return outcome;
  }

  protected assertPlaying(what: string): void {
    if (this.phase !== 'playing') throw new Error(`${what}() במצב ${this.phase}`);
  }

  /** אחרי השהיית הפידבק: ממשיכים למצב הבא */
  next(): void {
    if (this.phase !== 'resolving') return;
    if (this.lastOutcome === 'failed') {
      this.restart();
      return;
    }
    if (this.lastOutcome === 'correct') this.advance();
    this.phase = 'playing';
  }

  /** כוכבים לפי טעויות בשלב שהושלם: 0 → 3, 1 → 2, 2 → 1 */
  stars(): number {
    return Math.max(1, 3 - this.mistakes);
  }

  protected counters(): Counters {
    return {
      phase: this.phase,
      correct: this.correct,
      goal: this.goal,
      mistakes: this.mistakes,
      maxMistakes: MAX_MISTAKES,
      lastOutcome: this.lastOutcome,
    };
  }
}

// ── שלב ריצה ────────────────────────────────────────────────────────────────

export interface RunSnapshot extends Counters {
  exercise: Exercise;
  /** הערכים שעדיין על הלוח */
  active: number[];
}

/**
 * שלב ריצה: מובילים את הרקדנית לבומבוקס עם התשובה.
 * בומבוקס שגוי נעלם, והתשובה הנכונה אף פעם לא.
 */
export class StageRun extends RunBase {
  readonly kinds: readonly FactKind[];
  private readonly rng: Rng;
  private readonly ceil: number;
  private bag: Fact[] = [];
  private exercise!: Exercise;
  private active: number[] = [];

  constructor(kinds: readonly FactKind[], rng: Rng = Math.random) {
    super(STAGE_GOAL);
    if (!kinds.length) throw new Error('StageRun בלי סוגי תרגילים');
    this.kinds = kinds;
    this.rng = rng;
    this.ceil = optionCeiling(kinds);
    this.restart();
  }

  restart(): void {
    this.bag = factBag(this.kinds, this.rng);
    this.resetCounters();
    this.advance();
  }

  protected advance(): void {
    const f = this.bag.shift();
    if (!f) throw new Error('השקית התרוקנה');
    this.exercise = makeExercise(f, this.ceil, this.rng);
    this.active = this.exercise.options.slice(0, CHESTS_PER_EXERCISE);
  }

  answer(value: number): Outcome {
    this.assertPlaying('answer');
    if (!this.active.includes(value)) throw new Error(`${value} לא על הלוח`);
    const right = value === this.exercise.answer;
    if (!right) this.active = this.active.filter((v) => v !== value);
    return this.score(right);
  }

  snapshot(): RunSnapshot {
    return { ...this.counters(), exercise: this.exercise, active: this.active.slice() };
  }
}

// ── בונוס: רחבת הזוגות ──────────────────────────────────────────────────────

export interface PairsSnapshot extends Counters {
  target: number;
  tiles: number[];
  /** אינדקסים של אריחים שכבר זווגו (נשארים דולקים) */
  matched: number[];
}

/**
 * לוח אחד של 16 אריחים, 5 זוגות. כל זוג שסכומו היעד - נכון.
 * זוג שגוי: לב יורד, האריחים חוזרים להיות זמינים (אין "אותה שאלה" - הלוח הוא השאלה).
 * איפוס: לוח חדש (ובשלב עם כמה יעדים - גם יעד חדש).
 */
export class PairsRun extends RunBase {
  readonly targets: readonly number[];
  private readonly rng: Rng;
  private target = 0;
  private tiles: number[] = [];
  private matched = new Set<number>();

  constructor(targets: readonly number[], rng: Rng = Math.random) {
    super(PAIR_GOAL);
    if (!targets.length) throw new Error('PairsRun בלי יעד');
    this.targets = targets;
    this.rng = rng;
    this.restart();
  }

  restart(): void {
    this.target = pick(this.targets, this.rng);
    this.tiles = makePairsBoard(this.target, this.rng);
    this.matched = new Set();
    this.resetCounters();
  }

  protected advance(): void {
    // הלוח נשאר; הזוג שנמצא כבר סומן ב-pair()
  }

  isOpen(i: number): boolean {
    return i >= 0 && i < this.tiles.length && !this.matched.has(i);
  }

  pair(i: number, j: number): Outcome {
    this.assertPlaying('pair');
    if (i === j || !this.isOpen(i) || !this.isOpen(j)) throw new Error(`זוג לא חוקי ${i},${j}`);
    const right = this.tiles[i] + this.tiles[j] === this.target;
    if (right) {
      this.matched.add(i);
      this.matched.add(j);
    }
    return this.score(right);
  }

  snapshot(): PairsSnapshot {
    return { ...this.counters(), target: this.target, tiles: this.tiles.slice(), matched: [...this.matched] };
  }
}

// ── בונוס: קו הריקוד ────────────────────────────────────────────────────────

export interface LineSnapshot extends Counters {
  fact: Fact;
  answer: number;
  /** מספרים שכבר נלחצו בטעות על התרגיל הנוכחי (ננעלים) */
  misses: number[];
}

/**
 * ציר 0..20. הרקדנית עומדת על a, ולוחצים על המספר שאליו היא תגיע.
 * טעות: המספר ננעל, אותו תרגיל חוזר (כמו בומבוקס שגוי שנעלם).
 */
export class LineRun extends RunBase {
  readonly kinds: readonly FactKind[];
  private readonly rng: Rng;
  private bag: Fact[] = [];
  private fact!: Fact;
  private misses: number[] = [];

  constructor(kinds: readonly FactKind[], rng: Rng = Math.random) {
    super(STAGE_GOAL);
    this.kinds = kinds;
    this.rng = rng;
    this.restart();
  }

  restart(): void {
    this.bag = factBag(this.kinds, this.rng);
    this.resetCounters();
    this.advance();
  }

  protected advance(): void {
    const f = this.bag.shift();
    if (!f) throw new Error('השקית התרוקנה');
    this.fact = f;
    this.misses = [];
  }

  isOpen(n: number): boolean {
    return n >= 0 && n <= LINE_MAX && n !== this.fact.a && !this.misses.includes(n);
  }

  step(n: number): Outcome {
    this.assertPlaying('step');
    if (!this.isOpen(n)) throw new Error(`${n} נעול`);
    const right = n === answerOf(this.fact);
    if (!right) this.misses.push(n);
    return this.score(right);
  }

  snapshot(): LineSnapshot {
    return { ...this.counters(), fact: { ...this.fact }, answer: answerOf(this.fact), misses: this.misses.slice() };
  }
}
