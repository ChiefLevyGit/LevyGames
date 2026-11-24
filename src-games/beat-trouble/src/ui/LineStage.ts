/**
 * בונוס "קו הריקוד": ציר המספרים 0..20 כרחבת ריקוד בזיגזג (3 שורות של 7).
 *
 *   למעלה: התרגיל (8 + 5 = ?)
 *   הרקדנית עומדת על 8. לוחצים על המספר שאליו היא תגיע.
 *   נכון → היא קופצת צעד-צעד עד 13 (רואים את הספירה), האריחים בדרך נדלקים.
 *   טעות → האריח מהבהב באדום וננעל, ואותו תרגיל חוזר.
 *
 * הרשת תמיד משמאל לימין. אריח ~46px ב-360px.
 */
import { h } from './dom.ts';
import { sound } from '../audio/sound.ts';
import { centerIn, retrigger, sparkBurst } from './sparks.ts';
import { LINE_MAX, lineCell } from '../game/bonusBoards.ts';
import { formatFact, answerOf } from '../game/mathGenerator.ts';
import type { LineSnapshot, Outcome } from '../game/rules.ts';
import dancerImg from '../assets/sprites/dancer-stand.webp';

/** זמן לצעד אחד בקפיצה */
export const HOP_MS = 150;

export class LineStage {
  readonly el: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly eqBox: HTMLElement;
  private readonly eqText: HTMLElement;
  private readonly dancer: HTMLElement;
  private readonly tiles: HTMLButtonElement[] = [];
  private hopTimer = 0;
  enabled = false;

  constructor(onStep: (n: number) => void) {
    this.eqText = h('span', { class: 'bonus-target-num', dir: 'ltr' });
    this.eqBox = h('div', { class: 'bonus-target', role: 'status', 'aria-live': 'polite' }, this.eqText);
    this.grid = h('div', { class: 'line-grid', dir: 'ltr' });
    for (let n = 0; n <= LINE_MAX; n++) {
      const c = lineCell(n);
      const b = h(
        'button',
        {
          class: 'line-tile',
          type: 'button',
          'data-n': String(n),
          style: `grid-row:${c.row + 1};grid-column:${c.col + 1}`,
          onclick: () => {
            if (this.enabled && !b.disabled) onStep(n);
          },
        },
        String(n),
      ) as HTMLButtonElement;
      this.tiles.push(b);
      this.grid.append(b);
    }
    // הרקדנית יושבת בתוך האריח שהיא עומדת עליו (לא פריט נפרד ברשת - אחרת היא מותחת את השורה)
    this.dancer = h('div', { class: 'line-dancer', 'aria-hidden': 'true' }, h('img', { src: dancerImg, alt: '', draggable: 'false' }));
    this.el = h('section', { class: 'bonus-stage' }, this.eqBox, this.grid);
  }

  private place(n: number): void {
    for (const t of this.tiles) t.classList.remove('has-dancer');
    this.tiles[n].classList.add('has-dancer');
    this.tiles[n].append(this.dancer);
  }

  render(s: LineSnapshot): void {
    window.clearInterval(this.hopTimer);
    const misses = new Set(s.misses);
    this.tiles.forEach((b, n) => {
      b.classList.remove('path', 'goal', 'wrong');
      b.classList.toggle('start', n === s.fact.a);
      b.classList.toggle('miss', misses.has(n));
      b.disabled = n === s.fact.a || misses.has(n);
    });
    this.place(s.fact.a);
    this.eqText.textContent = formatFact(s.fact);
    this.eqBox.dataset.mood = 'ask';
  }

  /** משוב על לחיצה. מחזיר כמה זמן (ms) האנימציה צריכה לפני שממשיכים. */
  feedback(n: number, out: Outcome, s: LineSnapshot): number {
    const right = out === 'correct' || out === 'complete';
    const f = s.fact;
    retrigger(this.eqBox, 'bump');
    if (!right) {
      sound.play('pair_wrong');
      this.tiles[n].classList.add('miss');
      retrigger(this.tiles[n], 'wrong');
      this.tiles[n].disabled = true;
      this.eqText.textContent = formatFact(f, n, '≠');
      this.eqBox.dataset.mood = 'wrong';
      return 0;
    }
    const goal = answerOf(f);
    this.eqText.textContent = formatFact(f, goal);
    this.eqBox.dataset.mood = 'right';
    this.tiles[goal].classList.add('goal');
    // קפיצות צעד-צעד: קדימה בחיבור, אחורה בחיסור
    const dir = goal > f.a ? 1 : -1;
    let at = f.a;
    window.clearInterval(this.hopTimer);
    this.hopTimer = window.setInterval(() => {
      at += dir;
      this.tiles[at].classList.add('path');
      this.place(at);
      retrigger(this.dancer, 'hop');
      if (at !== goal) sound.play('hop', { rate: 0.9 + (Math.abs(at - f.a) % 4) * 0.08 });
      if (at === goal) {
        window.clearInterval(this.hopTimer);
        sound.playVaried('pair_found', 0.04);
        const p = centerIn(this.tiles[goal], this.el);
        sparkBurst(this.el, p.x, p.y, '✦', 14, '#7ff6ff');
      }
    }, HOP_MS);
    return Math.abs(goal - f.a) * HOP_MS;
  }
}
