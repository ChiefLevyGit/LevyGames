/**
 * כפתורים שקופצים במגע (game-feel על UI):
 *   pointerdown → מתכווץ (pressed)
 *   שחרור       → קופץ חזרה עם overshoot (popped), ומתייצב בדיוק ב-1
 * מאזין אחד לכל המסמך, כך שגם כפתורים שנוצרים אחר כך (מסכים חדשים) מקבלים את זה.
 */
const SELECTOR = '.btn, .icon-btn, .stage-card';

export function installPressFeedback(root: HTMLElement = document.body): void {
  let held: HTMLElement | null = null;

  const release = () => {
    if (!held) return;
    const el = held;
    held = null;
    el.classList.remove('pressed');
    el.classList.remove('popped');
    void el.offsetWidth; // מאתחל את האנימציה גם בלחיצה מהירה חוזרת
    el.classList.add('popped');
  };

  root.addEventListener('pointerdown', (e) => {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(SELECTOR);
    if (!el) return;
    held = el;
    el.classList.remove('popped');
    el.classList.add('pressed');
  });
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);
  root.addEventListener('animationend', (e) => {
    const el = e.target as HTMLElement;
    if (el.classList.contains('popped') && e.animationName === 'btn-pop') el.classList.remove('popped');
  });
}
