/**
 * מסכי שכבת-על: כותרת, בחירת שלב, סיום שלב, ונסיון חוזר.
 * כל מסך הוא אלמנט אחד שמוחלף ב-overlay. בלי ספריות.
 */
import { h } from './dom.ts';
import { STAGES, type Stage } from '../game/stages.ts';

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

  title(onStart: () => void): void {
    this.show(
      h(
        'section',
        { class: 'title-card' },
        h('div', { class: 'title-flag', 'aria-hidden': 'true' }, '🏴‍☠️'),
        h('h1', { class: 'title-name', dir: 'ltr' }, 'Double Trouble'),
        h('p', { class: 'title-sub' }, 'הפיראטית של לוח הכפל'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: onStart }, 'יוצאים להרפתקה'),
        h('p', { class: 'title-hint' }, 'גוררים אצבע על המסך כדי ללכת אל הקובייה עם התשובה'),
      ),
      'title',
    );
  }

  select(starsFor: (id: string) => number, onPick: (stage: Stage) => void, onBack: () => void): void {
    const list = h(
      'ol',
      { class: 'stage-list' },
      ...STAGES.map((s, i) => {
        const stars = starsFor(s.id);
        return h(
          'li',
          {},
          h(
            'button',
            {
              class: 'stage-card',
              type: 'button',
              'data-stage': s.id,
              style: `--floor:#${s.floor.toString(16).padStart(6, '0')}`,
              onclick: () => onPick(s),
            },
            h('span', { class: 'stage-emoji', 'aria-hidden': 'true' }, s.emoji),
            h(
              'span',
              { class: 'stage-text' },
              h('span', { class: 'stage-name' }, `שלב ${i + 1} • ${s.arena}`),
              h('span', { class: 'stage-table', dir: 'ltr' }, `×${s.table}`),
            ),
            h('span', { class: 'stage-stars', 'aria-label': `${stars} כוכבים` }, '★'.repeat(stars) + '☆'.repeat(3 - stars)),
          ),
        );
      }),
    );
    this.show(
      h(
        'section',
        { class: 'select-card' },
        h(
          'div',
          { class: 'select-head' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'חזרה', onclick: onBack }, '→'),
          h('h2', {}, 'לאן מפליגים?'),
        ),
        list,
      ),
      'select',
    );
  }

  complete(stars: number, newBest: boolean, hasNext: boolean, onNext: () => void, onAgain: () => void, onMenu: () => void): void {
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
    this.show(
      h(
        'section',
        { class: 'result-card' },
        h('div', { class: 'result-emoji', 'aria-hidden': 'true' }, '🦜'),
        h('h2', {}, 'אופס! ננסה שוב'),
        h('p', { class: 'result-sub' }, 'הלבבות נגמרו. מתחילים את השלב מההתחלה, ואת כבר מכירה את התרגילים.'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: onRetry }, 'מתחילים מחדש'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: onMenu }, 'לבחירת שלב'),
      ),
      'result',
    );
  }
}
