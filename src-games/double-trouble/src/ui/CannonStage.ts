/**
 * בונוס תותחים: "ירי על 42!" - יורים על תא שמכפלתו 42 (6×7 או 7×6).
 *
 *   למעלה: המספר, ומעליו צי האויב: 3 ספינות, 5 חלקים (2+2+1)
 *   ירייה: כדור בקשת מתחתית המסך אל התא, ואז:
 *     פגיעה  - פיצוץ, התא מסומן, חלק בספינת אויב עולה באש; ספינה שכל חלקיה
 *              נפגעו טובעת
 *     החטאה - שפריץ מים, התא ננעל עד המטרה הבאה
 * כל ירייה נכונה פוגעת (החלטת אלעד) - הצי מייצג את ההתקדמות, לא מיקום אמיתי.
 */
import { h } from './dom.ts';
import { Board10, sparkBurst } from './Board10.ts';
import type { Cell, CannonOutcome, CannonSnapshot } from '../game/rules.ts';
import shipLeft from '../assets/sprites/ship-left.webp';
import { sound } from '../audio/sound.ts';

/** חלוקת 5 הפגיעות לספינות: [מספר חלקים] */
const FLEET = [2, 2, 1];
/** זמן מעוף הכדור (מילישניות) - הפגיעה מוצגת כשהוא נוחת */
export const SHOT_MS = 420;

export class CannonStage {
  readonly el: HTMLElement;
  readonly board: Board10;
  private readonly target: HTMLElement;
  private readonly ships: HTMLElement[] = [];
  private readonly segs: HTMLElement[] = [];

  constructor(onPick: (c: Cell) => void) {
    this.target = h('span', { class: 'bonus-target-num', dir: 'ltr' });
    const fleet = h('div', { class: 'enemy-fleet', 'aria-hidden': 'true' });
    for (const n of FLEET) {
      const segRow = h('span', { class: 'enemy-segs' });
      for (let i = 0; i < n; i++) {
        const seg = h('span', { class: 'enemy-seg' });
        this.segs.push(seg);
        segRow.append(seg);
      }
      const ship = h('span', { class: 'enemy-ship' }, h('img', { src: shipLeft, alt: '' }), segRow);
      this.ships.push(ship);
      fleet.append(ship);
    }
    this.board = new Board10('sea', onPick);
    this.el = h(
      'section',
      { class: 'bonus-stage' },
      fleet,
      h('div', { class: 'bonus-target', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'bonus-icon', 'aria-hidden': 'true' }, '💣'), this.target),
      this.board.el,
    );
  }

  set enabled(on: boolean) {
    this.board.enabled = on;
  }

  render(s: CannonSnapshot): void {
    this.board.reset();
    for (const hit of s.hits) this.board.set(hit, 'hit', String(hit.value));
    for (const m of s.misses) this.board.set(m, 'locked');
    this.target.textContent = String(s.target);
    this.target.parentElement!.dataset.mood = 'ask';
    this.renderFleet(s.correct);
  }

  private renderFleet(hits: number): void {
    this.segs.forEach((seg, i) => seg.classList.toggle('burning', i < hits));
    let start = 0;
    FLEET.forEach((n, i) => {
      this.ships[i].classList.toggle('sunk', hits >= start + n);
      start += n;
    });
  }

  /** ירייה: כדור בקשת אל התא, ובנחיתה - פיצוץ או שפריץ */
  feedback(c: Cell, out: CannonOutcome, s: CannonSnapshot): void {
    const box = this.target.parentElement!;
    const to = this.board.centerOf(c, this.el);
    const host = this.el.getBoundingClientRect();
    const ball = h('span', { class: 'cannonball', 'aria-hidden': 'true' });
    ball.style.setProperty('--x0', `${host.width / 2}px`);
    ball.style.setProperty('--y0', `${host.height - 10}px`);
    ball.style.setProperty('--x1', `${to.x}px`);
    ball.style.setProperty('--y1', `${to.y}px`);
    ball.style.animationDuration = `${SHOT_MS}ms`;
    this.el.append(ball);
    this.board.enabled = false;
    sound.playVaried('cannon_fire', 0.05);

    window.setTimeout(() => {
      ball.remove();
      const hit = out === 'hit' || out === 'complete';
      if (hit) {
        this.board.set(c, 'hit', String(s.target));
        this.board.animate(c, 'boom');
        sparkBurst(this.el, to.x, to.y, '✹', 12, '#ff8a3d');
        this.renderFleet(s.correct);
        box.dataset.mood = 'right';
        sound.playVaried('cannon_hit', 0.05);
        // ספינה שכל חלקיה נפגעו עכשיו טובעת
        let edge = 0;
        if (FLEET.some((n) => (edge += n) === s.correct)) sound.play('ship_sink', { delay: 0.35 });
      } else {
        this.board.set(c, 'locked');
        this.board.animate(c, 'splash');
        sparkBurst(this.el, to.x, to.y, '💧', 6, '#4fc3f7');
        this.board.shake();
        box.dataset.mood = 'wrong';
        sound.play('cannon_miss');
      }
    }, SHOT_MS);
  }
}
