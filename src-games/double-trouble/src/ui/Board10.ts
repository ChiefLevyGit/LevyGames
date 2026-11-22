/**
 * רשת לוח הכפל 10×10 עם זכוכית מגדלת - משותפת לשני משחקי הבונוס.
 *
 * למה זכוכית מגדלת: 11 עמודות במסך של 390px = תא של ~33px, קטן מאצבע של ילדה
 * (המינימום המקובל 44px). אז הבחירה היא "לחץ-גרור-שחרר":
 *   נגיעה    → מעל האצבע מופיעה זכוכית עם התא המוגדל והקואורדינטות (6 × 7),
 *              והשורה והעמודה שלו נדלקות (גם מלמד לקרוא את הלוח)
 *   גרירה    → הזכוכית עוקבת אחרי התא שמתחת לאצבע
 *   שחרור    → בוחרים את התא. שחרור מחוץ לרשת / על תא נעול = ביטול
 * מקלדת: כל תא הוא כפתור; Enter/רווח בוחרים (click עם detail === 0).
 *
 * הרשת תמיד משמאל לימין, כמו לוח כפל מודפס. שורות = 1..10 (בצד), עמודות = 1..10 (למעלה).
 */
import { h } from './dom.ts';
import type { Cell } from '../game/rules.ts';

export type CellState = 'cover' | 'gold' | 'miss' | 'locked' | 'hit';

const key = (c: Cell) => `${c.row}x${c.col}`;

export class Board10 {
  readonly el: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly lens: HTMLElement;
  private readonly lensCell: HTMLElement;
  private readonly lensLabel: HTMLElement;
  private readonly cells = new Map<string, HTMLButtonElement>();
  private readonly rowHeads: HTMLElement[] = [];
  private readonly colHeads: HTMLElement[] = [];
  private readonly states = new Map<string, CellState>();
  private pointerId: number | null = null;
  private hover: Cell | null = null;
  enabled = false;

  /** @param theme 'sand' (חפירה) או 'sea' (תותחים) */
  constructor(theme: 'sand' | 'sea', onPick: (c: Cell) => void) {
    this.grid = h('div', { class: 'b10-grid', dir: 'ltr' });
    this.grid.append(h('span', { class: 'b10-head b10-corner', 'aria-hidden': 'true' }, '×'));
    for (let col = 1; col <= 10; col++) {
      const head = h('span', { class: 'b10-head' }, String(col));
      this.colHeads.push(head);
      this.grid.append(head);
    }
    for (let row = 1; row <= 10; row++) {
      const head = h('span', { class: 'b10-head b10-row-head' }, String(row));
      this.rowHeads.push(head);
      this.grid.append(head);
      for (let col = 1; col <= 10; col++) {
        const c: Cell = { row, col };
        const btn = h('button', {
          class: 'b10-cell',
          type: 'button',
          'aria-label': `${row} כפול ${col}`,
          'data-row': String(row),
          'data-col': String(col),
          // מקלדת בלבד (detail === 0); מגע ועכבר עוברים דרך הזכוכית
          onclick: (e: Event) => {
            if ((e as MouseEvent).detail === 0 && this.canPick(c)) onPick(c);
          },
        });
        this.cells.set(key(c), btn);
        this.states.set(key(c), 'cover');
        this.grid.append(btn);
      }
    }

    this.lensCell = h('span', { class: 'b10-lens-cell' });
    this.lensLabel = h('span', { class: 'b10-lens-label', dir: 'ltr' });
    this.lens = h('div', { class: 'b10-lens', 'aria-hidden': 'true' }, this.lensCell, this.lensLabel);
    this.el = h('div', { class: `b10 b10-${theme}` }, h('div', { class: 'b10-frame' }, this.grid), this.lens);

    this.grid.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.pointerId !== null) return;
      this.pointerId = e.pointerId;
      this.grid.setPointerCapture(e.pointerId);
      this.track(e);
      e.preventDefault();
    });
    this.grid.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.pointerId) this.track(e);
    });
    this.grid.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.track(e);
      const picked = this.hover;
      this.endTrack();
      if (picked && this.canPick(picked)) onPick(picked);
    });
    this.grid.addEventListener('pointercancel', () => this.endTrack());
  }

  private canPick(c: Cell): boolean {
    const s = this.states.get(key(c));
    return this.enabled && s === 'cover';
  }

  private cellAt(x: number, y: number): Cell | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('.b10-cell');
    if (!el || !this.grid.contains(el)) return null;
    return { row: Number(el.dataset.row), col: Number(el.dataset.col) };
  }

  private track(e: PointerEvent): void {
    const c = this.cellAt(e.clientX, e.clientY);
    this.setHover(c);
    if (!c) {
      this.lens.classList.remove('on');
      return;
    }
    const btn = this.cells.get(key(c))!;
    this.lensCell.className = `b10-lens-cell ${btn.className.replace('b10-cell', '')}`;
    this.lensCell.textContent = btn.textContent;
    this.lensLabel.textContent = `${c.row} × ${c.col}`;
    // הזכוכית מעל האצבע (ולא מתחתיה - שם האצבע מסתירה)
    const host = this.el.getBoundingClientRect();
    const r = btn.getBoundingClientRect();
    const x = Math.max(56, Math.min(host.width - 56, r.left - host.left + r.width / 2));
    this.lens.style.transform = `translate(${x}px, ${r.top - host.top - 18}px) translate(-50%, -100%)`;
    this.lens.classList.add('on');
  }

  private setHover(c: Cell | null): void {
    if (this.hover && c && this.hover.row === c.row && this.hover.col === c.col) return;
    if (this.hover) {
      this.cells.get(key(this.hover))?.classList.remove('aim');
      this.rowHeads[this.hover.row - 1].classList.remove('aim');
      this.colHeads[this.hover.col - 1].classList.remove('aim');
      this.grid.classList.remove(`aim-r${this.hover.row}`, `aim-c${this.hover.col}`);
    }
    this.hover = c;
    if (c) {
      this.cells.get(key(c))?.classList.add('aim');
      this.rowHeads[c.row - 1].classList.add('aim');
      this.colHeads[c.col - 1].classList.add('aim');
      this.grid.classList.add(`aim-r${c.row}`, `aim-c${c.col}`);
    }
  }

  private endTrack(): void {
    if (this.pointerId !== null && this.grid.hasPointerCapture(this.pointerId)) {
      this.grid.releasePointerCapture(this.pointerId);
    }
    this.pointerId = null;
    this.setHover(null);
    this.lens.classList.remove('on');
  }

  /** מצב תא + טקסט (מספר) */
  set(c: Cell, state: CellState, text = ''): void {
    const btn = this.cells.get(key(c));
    if (!btn) return;
    this.states.set(key(c), state);
    btn.classList.remove('cover', 'gold', 'miss', 'locked', 'hit');
    btn.classList.add(state);
    btn.textContent = text;
    btn.disabled = state !== 'cover';
  }

  /** כל התאים חזרה למכוסים */
  reset(): void {
    for (const k of this.cells.keys()) {
      const [row, col] = k.split('x').map(Number);
      this.set({ row, col }, 'cover');
    }
  }

  /** אנימציה חד-פעמית על תא (class שנמחק אחרי ~0.7 שנייה) */
  animate(c: Cell, cls: string): void {
    const btn = this.cells.get(key(c));
    if (!btn) return;
    btn.classList.remove(cls);
    void btn.offsetWidth;
    btn.classList.add(cls);
    window.setTimeout(() => btn.classList.remove(cls), 750);
  }

  /** מרכז התא ביחס לרכיב שמכיל את הלוח (לחלקיקים, כדור תותח) */
  centerOf(c: Cell, host: HTMLElement): { x: number; y: number } {
    const btn = this.cells.get(key(c))!;
    const r = btn.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    return { x: r.left - hr.left + r.width / 2, y: r.top - hr.top + r.height / 2 };
  }

  /** לבדיקות */
  cellFor(c: Cell): HTMLButtonElement | undefined {
    return this.cells.get(key(c));
  }

  shake(): void {
    this.grid.classList.remove('shake');
    void this.grid.offsetWidth;
    this.grid.classList.add('shake');
  }
}

/** ניצוצות DOM מנקודה (game-feel: פרץ קצר שמאט ונעלם) */
export function sparkBurst(host: HTMLElement, x: number, y: number, glyph = '✦', count = 10, color = '#ffd23f'): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const d = 34 + Math.random() * 34;
    const s = h('span', { class: 'b10-spark', 'aria-hidden': 'true' }, glyph);
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.color = color;
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    host.append(s);
    window.setTimeout(() => s.remove(), 700);
  }
}
