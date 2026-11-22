/**
 * בונוס חפירה: "איפה מסתתר 36?" - מוצאים את כל המקומות במפת האוצר.
 *
 *   למעלה: המספר + נקודות (כמה מקומות יש, כמה נמצאו)
 *   חפירה נכונה: מטבע קופץ, התא נשאר זהוב עם המספר
 *   כל המקומות נמצאו: תיבת זהב קופצת מעל הלוח
 *   חפירה שגויה: סרטן, התא נשאר פתוח ומראה את המכפלה האמיתית שלו
 */
import { h } from './dom.ts';
import { sound } from '../audio/sound.ts';
import { Board10, sparkBurst } from './Board10.ts';
import type { Cell, DigOutcome, DigSnapshot } from '../game/rules.ts';

export class DigStage {
  readonly el: HTMLElement;
  readonly board: Board10;
  private readonly target: HTMLElement;
  private readonly dots: HTMLElement;
  private readonly prize: HTMLElement;

  constructor(onPick: (c: Cell) => void) {
    this.target = h('span', { class: 'bonus-target-num', dir: 'ltr' });
    this.dots = h('span', { class: 'bonus-dots', 'aria-hidden': 'true' });
    this.prize = h('div', { class: 'bonus-prize', 'aria-hidden': 'true' }, '🪙');
    this.board = new Board10('sand', onPick);
    this.el = h(
      'section',
      { class: 'bonus-stage' },
      h('div', { class: 'bonus-target', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'bonus-icon', 'aria-hidden': 'true' }, '⛏️'), this.target, this.dots),
      this.board.el,
      this.prize,
    );
  }

  set enabled(on: boolean) {
    this.board.enabled = on;
  }

  render(s: DigSnapshot): void {
    this.board.reset();
    for (const g of s.gold) this.board.set(g, 'gold', String(g.value));
    for (const f of s.found) this.board.set(f, 'gold', String(s.target));
    for (const m of s.misses) this.board.set(m, 'miss', String(m.value));
    this.target.textContent = String(s.target);
    this.target.parentElement!.dataset.mood = 'ask';
    this.renderDots(s.need.length, s.found.length);
  }

  private renderDots(total: number, found: number): void {
    this.dots.replaceChildren(...Array.from({ length: total }, (_, i) => h('span', { class: `bonus-dot${i < found ? ' on' : ''}` })));
  }

  /** משוב מיידי על חפירה */
  feedback(c: Cell, out: DigOutcome, s: DigSnapshot): void {
    const box = this.target.parentElement!;
    const p = this.board.centerOf(c, this.el);
    if (out === 'wrong' || out === 'failed') {
      sound.play('dig_wrong');
      this.board.set(c, 'miss', String(c.row * c.col));
      this.board.animate(c, 'dig-wrong');
      this.board.shake();
      sparkBurst(this.el, p.x, p.y, '🦀', 1, '#000');
      box.dataset.mood = 'wrong';
      return;
    }
    sound.playVaried('dig_found', 0.04);
    this.board.set(c, 'gold', String(s.target));
    this.board.animate(c, 'dig-right');
    sparkBurst(this.el, p.x, p.y, '✦', 10);
    this.renderDots(s.need.length, out === 'found' ? s.found.length : s.need.length);
    if (out === 'round' || out === 'complete') {
      box.dataset.mood = 'right';
      this.prize.textContent = out === 'complete' ? '🏆' : '💰';
      this.prize.classList.remove('show');
      void this.prize.offsetWidth;
      this.prize.classList.add('show');
    }
  }
}
