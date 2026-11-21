/**
 * ג'ויסטיק צף: נוגעים בכל מקום על הזירה, הבסיס מופיע מתחת לאצבע,
 * והגרירה קובעת כיוון ועוצמה. הרמת האצבע = עצירה רכה (ההאטה במשחק).
 *
 * פלט: וקטור (x, y) באורך 0..1. x ימינה במסך, y למטה במסך.
 * deadzone קטן מבטל רעד של אצבע שנחה במקום.
 */

const RADIUS = 58; // פיקסלים - טווח הגרירה המלא
const DEADZONE = 0.14;

export class Joystick {
  private vx = 0;
  private vy = 0;
  private pointerId: number | null = null;
  private ox = 0;
  private oy = 0;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly surface: HTMLElement;
  enabled = true;

  constructor(surface: HTMLElement) {
    this.surface = surface;
    this.base = document.createElement('div');
    this.base.className = 'joy-base';
    this.base.setAttribute('aria-hidden', 'true');
    this.knob = document.createElement('div');
    this.knob.className = 'joy-knob';
    this.base.appendChild(this.knob);
    surface.appendChild(this.base);

    surface.addEventListener('pointerdown', this.onDown);
    surface.addEventListener('pointermove', this.onMove);
    surface.addEventListener('pointerup', this.onUp);
    surface.addEventListener('pointercancel', this.onUp);
    surface.addEventListener('lostpointercapture', this.onUp);
  }

  /** כיוון נוכחי. y חיובי = למטה במסך. */
  get vector(): { x: number; y: number } {
    return { x: this.vx, y: this.vy };
  }

  get active(): boolean {
    return this.pointerId !== null;
  }

  release(): void {
    this.pointerId = null;
    this.vx = this.vy = 0;
    this.base.classList.remove('on');
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.enabled || this.pointerId !== null) return;
    this.pointerId = e.pointerId;
    this.surface.setPointerCapture(e.pointerId);
    const r = this.surface.getBoundingClientRect();
    this.ox = e.clientX - r.left;
    this.oy = e.clientY - r.top;
    this.base.style.transform = `translate(${this.ox}px, ${this.oy}px)`;
    this.knob.style.transform = 'translate(-50%, -50%)';
    this.base.classList.add('on');
    this.vx = this.vy = 0;
    e.preventDefault();
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const r = this.surface.getBoundingClientRect();
    let dx = e.clientX - r.left - this.ox;
    let dy = e.clientY - r.top - this.oy;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

    const mag = Math.min(1, len / RADIUS);
    if (mag < DEADZONE) {
      this.vx = this.vy = 0;
      return;
    }
    // מתיחה מחדש: מחוץ ל-deadzone מתחילים מ-0 ולא קופצים ל-0.14
    const scaled = (mag - DEADZONE) / (1 - DEADZONE);
    this.vx = (dx / (len || 1)) * scaled;
    this.vy = (dy / (len || 1)) * scaled;
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.release();
  };
}
