import { h } from './dom.ts';

/** פרץ ניצוצות מנקודה (x,y) בתוך host - משוב קטן על לחיצה בבונוס */
export function sparkBurst(host: HTMLElement, x: number, y: number, glyph = '✦', count = 10, color = '#ffd23f'): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const d = 34 + Math.random() * 34;
    const s = h('span', { class: 'bt-spark', 'aria-hidden': 'true' }, glyph);
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.color = color;
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    host.append(s);
    window.setTimeout(() => s.remove(), 700);
  }
}

/** מרכז אלמנט ביחס ל-host */
export function centerIn(el: HTMLElement, host: HTMLElement): { x: number; y: number } {
  const a = el.getBoundingClientRect();
  const b = host.getBoundingClientRect();
  return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top };
}

/** מפעיל מחדש אנימציית CSS על אלמנט */
export function retrigger(el: HTMLElement, cls: string): void {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
