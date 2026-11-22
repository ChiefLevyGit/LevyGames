/**
 * מסכי שכבת-על: מפת האוצר (בחירת שלב), סיום שלב, ונסיון חוזר.
 * כל מסך הוא אלמנט אחד שמוחלף ב-overlay. בלי ספריות.
 */
import { h } from './dom.ts';
import type { Stage } from '../game/stages.ts';
import { treasureMap } from './TreasureMap.ts';
import { sound } from '../audio/sound.ts';

export class Screens {
  readonly el: HTMLElement;

  constructor() {
    this.el = h('div', { class: 'overlay hidden' });
  }

  hide(): void {
    this.el.classList.add('hidden');
    this.el.replaceChildren();
  }

  private show(node: HTMLElement, kind: string): void {
    this.el.className = `overlay overlay-${kind}`;
    this.el.replaceChildren(node);
    node.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  /** בחירת שלב = מפת האוצר (TreasureMap.ts). אין מסך כותרת: מסך הפתיחה מוביל לכאן. */
  select(starsFor: (id: string) => number, onPick: (stage: Stage) => void): void {
    const map = treasureMap(starsFor, onPick);
    this.el.className = 'overlay overlay-map';
    this.el.replaceChildren(map.el, sound.button('map-sound'));
    map.mount(this.el);
  }

  complete(stars: number, newBest: boolean, hasNext: boolean, onNext: () => void, onAgain: () => void, onMenu: () => void): void {
    sound.play('stage_win');
    // כוכב לכל כוכב שהושג, בתזמון של אנימציית star-pop (style.css: i*0.18s + 0.15s)
    for (let i = 0; i < stars; i++) sound.play('star_pop', { delay: 0.15 + i * 0.18 + 0.12, rate: 1 + i * 0.12 });
    this.show(
      h(
        'section',
        { class: 'result-card' },
        h('div', { class: 'result-emoji', 'aria-hidden': 'true' }, '🏆'),
        h('h2', {}, 'כל הכבוד!'),
        h(
          'div',
          { class: 'result-stars', 'aria-label': `${stars} כוכבים` },
          ...[0, 1, 2].map((i) => h('span', { class: `rstar${i < stars ? ' on' : ''}`, style: `--i:${i}` }, '★')),
        ),
        newBest ? h('p', { class: 'result-best' }, 'שיא חדש!') : null,
        hasNext ? h('button', { class: 'btn btn-primary', type: 'button', onclick: onNext }, 'לשלב הבא') : null,
        h('button', { class: 'btn', type: 'button', onclick: onAgain }, 'עוד פעם'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: onMenu }, 'לבחירת שלב'),
      ),
      'result',
    );
  }

  failed(onRetry: () => void, onMenu: () => void): void {
    sound.play('stage_fail');
    this.show(
      h(
        'section',
        { class: 'result-card' },
        h('div', { class: 'result-emoji', 'aria-hidden': 'true' }, '🦜'),
        h('h2', {}, 'אופס! ננסה שוב'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: onRetry }, 'מתחילים מחדש'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: onMenu }, 'לבחירת שלב'),
      ),
      'result',
    );
  }
}
