/**
 * HUD עליון (PRD 4.3) ובועת התרגיל שמעל הדמות.
 * ב-RTL: מימין התקדמות ולבבות, במרכז כפתור הבית (לפורטל), משמאל השתקה וחזרה למפה.
 * שם השלב לא נכתב (בקשת אלעד) - הוא בבאנר הפתיחה, וב-aria-label של ה-HUD.
 */
import { h } from './dom.ts';
import { sound } from '../audio/sound.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** לב: אודם כשמלא, עץ בהיר כשאבד (מערכת העיצוב - לב שאבד לא נעלם) */
function heartSvg(full: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M12 21s-7.5-4.6-9.6-9.2C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.3C19.5 16.4 12 21 12 21z');
  path.setAttribute('fill', full ? '#d93c4e' : '#c99a5c');
  path.setAttribute('stroke', full ? '#3b2312' : '#6b3f1d');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

export class Hud {
  readonly el: HTMLElement;
  private readonly pips: HTMLElement;
  private readonly hearts: HTMLElement;
  private readonly count: HTMLElement;
  readonly bubble: HTMLElement;
  private readonly bubbleText: HTMLElement;

  constructor(onHome: () => void) {
    this.count = h('span', { class: 'hud-count' });
    this.pips = h('div', { class: 'hud-pips', 'aria-hidden': 'true' });
    this.hearts = h('div', { class: 'hud-hearts' });
    this.el = h(
      'header',
      { class: 'hud' },
      h('div', { class: 'hud-side hud-start' }, h('div', { class: 'hud-progress' }, this.pips, this.count), this.hearts),
      h('a', { class: 'icon-btn hud-home', href: '../../index.html', 'aria-label': 'לדף הבית של Levy Games' }, '🏠'),
      h(
        'div',
        { class: 'hud-side hud-end' },
        sound.button(),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'חזרה למפה', onclick: onHome }, '🗺️'),
      ),
    );

    this.bubbleText = h('span', { class: 'bubble-text', dir: 'ltr' });
    this.bubble = h('div', { class: 'bubble', role: 'status', 'aria-live': 'polite' }, this.bubbleText);
  }

  setStage(text: string): void {
    this.el.setAttribute('aria-label', text);
  }

  private lastDone = -1;
  private lastLeft = -1;

  setProgress(done: number, goal: number): void {
    this.count.textContent = `${done}/${goal}`;
    // רק הנקודה שהתמלאה עכשיו מקבלת "פופ" - לא כל השורה
    const fresh = done > this.lastDone && this.lastDone >= 0 ? done - 1 : -1;
    this.pips.replaceChildren(
      ...Array.from({ length: goal }, (_, i) =>
        h('span', { class: `pip${i < done ? ' on' : ''}${i === fresh ? ' fresh' : ''}` }),
      ),
    );
    this.lastDone = done;
  }

  setHearts(left: number, max: number): void {
    this.hearts.setAttribute('aria-label', `נשארו ${left} לבבות`);
    const lostNow = left < this.lastLeft ? left : -1; // הלב שאבד עכשיו
    this.hearts.replaceChildren(
      ...Array.from({ length: max }, (_, i) =>
        h('span', { class: `heart${i < left ? '' : ' lost'}${i === lostNow ? ' fresh' : ''}` }, heartSvg(i < left)),
      ),
    );
    this.lastLeft = left;
  }

  /** פופ לבועה (נכונה: קפיצה; שגויה: נענוע) */
  bump(mood: 'right' | 'wrong'): void {
    this.bubbleText.classList.remove('bump-right', 'bump-wrong');
    void this.bubbleText.offsetWidth;
    this.bubbleText.classList.add(mood === 'right' ? 'bump-right' : 'bump-wrong');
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

  /** בבונוס אין דמות, ולכן גם אין בועה (השאלה מעל הרשת) */
  private bubbleOn = true;
  showBubble(on: boolean): void {
    this.bubbleOn = on;
    this.bubble.classList.toggle('hidden', !on || this.el.classList.contains('hidden'));
  }

  show(on: boolean): void {
    this.el.classList.toggle('hidden', !on);
    this.bubble.classList.toggle('hidden', !on || !this.bubbleOn);
  }
}
