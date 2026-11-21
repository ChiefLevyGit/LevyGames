/**
 * מכונת המצבים של שלב (PRD סעיפים 2-3). בלי Three.js ובלי DOM - נבדקת ב-node.
 *
 *   playing ──answer()──► resolving(correct | wrong | failed | complete)
 *   resolving ──next()──► playing (תרגיל חדש / אותו תרגיל עם קובייה פחות / שלב מאופס)
 *
 * חוקים:
 *   - תשובה נכונה: +1. ב-STAGE_GOAL השלב הושלם. אחרת תרגיל חדש עם 4 קוביות.
 *   - תשובה שגויה: לב יורד, הקובייה השגויה נעלמת, אותו תרגיל חוזר.
 *   - טעות שלישית: השלב מתאפס מההתחלה (0/5, 3 לבבות, שקית חדשה).
 */
import { CHESTS_PER_EXERCISE, MAX_MISTAKES, STAGE_GOAL } from './constants.ts';
import { makeExercise, multiplierBag, type Exercise, type Rng } from './mathGenerator.ts';

export type Outcome = 'correct' | 'wrong' | 'failed' | 'complete';
export type Phase = 'playing' | 'resolving' | 'done';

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

export class StageRun {
  readonly table: number;
  private readonly rng: Rng;
  private bag: number[] = [];
  private exercise!: Exercise;
  private active: number[] = [];
  private correct = 0;
  private mistakes = 0;
  private phase: Phase = 'playing';
  private lastOutcome: Outcome | null = null;

  constructor(table: number, rng: Rng = Math.random) {
    this.table = table;
    this.rng = rng;
    this.restart();
  }

  /** התחלה מחדש של השלב (גם אחרי כישלון) */
  restart(): void {
    this.bag = multiplierBag(this.rng);
    this.correct = 0;
    this.mistakes = 0;
    this.lastOutcome = null;
    this.phase = 'playing';
    this.newExercise();
  }

  private newExercise(): void {
    const k = this.bag.shift();
    if (k === undefined) throw new Error('השקית התרוקנה - STAGE_GOAL גדול מ-10?');
    this.exercise = makeExercise(this.table, k, this.rng);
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
      // התשובה הנכונה אף פעם לא יוצאת; הקובייה השגויה כן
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
