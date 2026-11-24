/**
 * בונוס "רחבת הזוגות": רשת 4×4 של אריחי LED עם מספרים, ויעד למעלה (🎯 10).
 *
 *   נגיעה באריח   → נבחר (מסגרת זוהרת). נגיעה שנייה בו → ביטול.
 *   נגיעה בשני    → נבדק: סכום = יעד → שניהם נדלקים ונשארים דולקים.
 *                    אחרת → שניהם מהבהבים באדום, והיעד מראה את הסכום האמיתי (6 + 3 = 9).
 *
 * האריחים ~80px ב-390px: אין צורך בזכוכית מגדלת כמו ברשת 10×10 של Double Trouble.
 * הרשת תמיד משמאל לימין (מספרים).
 */
import { h } from './dom.ts';
import { sound } from '../audio/sound.ts';
import { centerIn, retrigger, sparkBurst } from './sparks.ts';
import type { Outcome, PairsSnapshot } from '../game/rules.ts';

export class PairsStage {
  readonly el: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly targetBox: HTMLElement;
  private readonly targetText: HTMLElement;
  private tiles: HTMLButtonElement[] = [];
  private selected: number | null = null;
  enabled = false;

  private readonly onPair: (i: number, j: number) => void;

  constructor(onPair: (i: number, j: number) => void) {
    this.onPair = onPair;
    this.targetText = h('span', { class: 'bonus-target-num', dir: 'ltr' });
    this.targetBox = h('div', { class: 'bonus-target', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'bonus-icon', 'aria-hidden': 'true' }, '🎯'), this.targetText);
    this.grid = h('div', { class: 'pairs-grid', dir: 'ltr' });
    this.el = h('section', { class: 'bonus-stage' }, this.targetBox, this.grid);
  }

  render(s: PairsSnapshot): void {
    this.selected = null;
    if (this.tiles.length !== s.tiles.length || this.tiles.some((b, i) => b.dataset.value !== String(s.tiles[i]))) {
      this.tiles = s.tiles.map((v, i) =>
        h(
          'button',
          {
            class: 'pair-tile',
            type: 'button',
            'data-index': String(i),
            'data-value': String(v),
            onclick: () => this.tap(i),
          },
          String(v),
        ) as HTMLButtonElement,
      );
      this.grid.replaceChildren(...this.tiles);
    }
    const matched = new Set(s.matched);
    this.tiles.forEach((b, i) => {
      b.classList.toggle('lit', matched.has(i));
      b.classList.remove('picked', 'wrong');
      b.disabled = matched.has(i);
    });
    this.targetText.textContent = String(s.target);
    this.targetBox.dataset.mood = 'ask';
  }

  private tap(i: number): void {
    if (!this.enabled || this.tiles[i].disabled) return;
    if (this.selected === i) {
      this.selected = null;
      this.tiles[i].classList.remove('picked');
      return;
    }
    if (this.selected === null) {
      this.selected = i;
      retrigger(this.tiles[i], 'picked');
      return;
    }
    const j = this.selected;
    this.selected = null;
    this.onPair(j, i);
  }

  feedback(i: number, j: number, out: Outcome, s: PairsSnapshot): void {
    const a = s.tiles[i];
    const b = s.tiles[j];
    const right = out === 'correct' || out === 'complete';
    for (const k of [i, j]) {
      this.tiles[k].classList.remove('picked');
      retrigger(this.tiles[k], right ? 'lit' : 'wrong');
      if (right) this.tiles[k].disabled = true;
    }
    this.targetText.textContent = `${a} + ${b} = ${a + b}`;
    retrigger(this.targetBox, 'bump');
    this.targetBox.dataset.mood = right ? 'right' : 'wrong';
    if (right) {
      sound.playVaried('pair_found', 0.04);
      for (const k of [i, j]) {
        const p = centerIn(this.tiles[k], this.el);
        sparkBurst(this.el, p.x, p.y, '✦', 10, '#7ff6ff');
      }
    } else {
      sound.play('pair_wrong');
    }
  }
}
