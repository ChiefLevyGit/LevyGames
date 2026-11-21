/**
 * HUD עליון (PRD 4.3) ובועת התרגיל שמעל הדמות.
 * ב-RTL: מימין התקדמות ולבבות, במרכז שם השלב, משמאל כפתור הבית.
 */
import { h } from './dom.ts';

export class Hud {
  readonly el: HTMLElement;
  private readonly label: HTMLElement;
  private readonly pips: HTMLElement;
  private readonly hearts: HTMLElement;
  private readonly count: HTMLElement;
  readonly bubble: HTMLElement;
  private readonly bubbleText: HTMLElement;

  constructor(onHome: () => void) {
    this.label = h('div', { class: 'hud-label' });
    this.count = h('span', { class: 'hud-count' });
    this.pips = h('div', { class: 'hud-pips', 'aria-hidden': 'true' });
    this.hearts = h('div', { class: 'hud-hearts' });
    this.el = h(
      'header',
      { class: 'hud' },
      h('div', { class: 'hud-side hud-start' }, h('div', { class: 'hud-progress' }, this.pips, this.count), this.hearts),
      this.label,
      h(
        'div',
        { class: 'hud-side hud-end' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'חזרה לבחירת שלב', onclick: onHome }, '🏠'),
      ),
    );

    this.bubbleText = h('span', { class: 'bubble-text', dir: 'ltr' });
    this.bubble = h('div', { class: 'bubble', role: 'status', 'aria-live': 'polite' }, this.bubbleText);
  }

  setStage(text: string): void {
    this.label.textContent = text;
  }

  setProgress(done: number, goal: number): void {
    this.count.textContent = `${done}/${goal}`;
    this.pips.replaceChildren(
      ...Array.from({ length: goal }, (_, i) => h('span', { class: `pip${i < done ? ' on' : ''}` })),
    );
  }

  setHearts(left: number, max: number): void {
    this.hearts.setAttribute('aria-label', `נשארו ${left} לבבות`);
    this.hearts.replaceChildren(
      ...Array.from({ length: max }, (_, i) => h('span', { class: `heart${i < left ? '' : ' lost'}` }, i < left ? '❤️' : '🤍')),
    );
  }

  setEquation(text: string, mood: 'ask' | 'right' | 'wrong' = 'ask'): void {
    this.bubbleText.textContent = text;
    this.bubble.dataset.mood = mood;
  }

  /**
   * התרגיל מתחת לרגליים (בקשת אלעד). אם אין מקום מתחת - כשהדמות ליד תחתית
   * המסך - הבועה עוברת מעל הראש, והחץ מתהפך.
   */
  placeBubble(foot: { x: number; y: number }, head: { x: number; y: number }, maxW: number, maxH: number): void {
    const w = this.bubble.offsetWidth;
    const hgt = this.bubble.offsetHeight;
    const cx = Math.max(w / 2 + 8, Math.min(maxW - w / 2 - 8, foot.x));
    const below = foot.y + 14 + hgt < maxH - 8;
    this.bubble.dataset.side = below ? 'below' : 'above';
    const y = below ? foot.y + 14 : head.y - 14 - hgt;
    this.bubble.style.transform = `translate(${cx}px, ${y}px) translateX(-50%)`;
  }

  show(on: boolean): void {
    this.el.classList.toggle('hidden', !on);
    this.bubble.classList.toggle('hidden', !on);
  }
}
