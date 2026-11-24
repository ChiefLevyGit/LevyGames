/**
 * מפת השכונה: מסך בחירת השלב. המבנה ממפת האוצר של Double Trouble (עיצוב
 * Claude Design, 22/11), בעיצוב לילה עירוני: שביל ניאון, כוכב הבמה בסוף.
 *
 * מגילה אנכית של 390×2520 פיקסלים לוגיים, שגוללים בה מלמטה (שלב 1) למעלה
 * (ה-X). המגילה מצוירת בגודל קבוע ומוקטנת/מוגדלת לרוחב המסך ב-transform,
 * כך שהמיקומים מהעיצוב נשמרים בכל גודל טלפון.
 *
 * מצבים: הושלם = צבע + כוכבים · נוכחי = טבעת זהב פועמת והפיראטית עליו ·
 * עוד לא = אפור. הנעילה עצמה מאחורי LOCK_BY_ORDER (stages.ts).
 */
import { h } from './dom.ts';
import { isBonus, LOCK_BY_ORDER, STAGES, type Stage } from '../game/stages.ts';
import pirateStand from '../assets/sprites/dancer-stand.webp';

const W = 390;
const H = 2520;
/** מעבר לרוחב הזה (טאבלט) המגילה לא גדלה, אלא ממורכזת */
const MAX_W = 520;
const XNS = 'http://www.w3.org/2000/svg';

// בסבב הראשון: אמוג'י של השלב במקום אייקוני SVG (סבב הגרפיקה יחליף)

// מיקום התחנה ה-i (1..16) על המגילה - כמו בעיצוב
const LEVEL_Y = (i: number) => H - 160 - (i - 1) * 140;
const LEVEL_X = (i: number) => 195 + 96 * Math.sin(i * 1.22 + 0.4) + 12 * Math.sin(i * 0.5);

/** Catmull-Rom → בזייה: מסלול חלק שעובר בכל הנקודות */
function smoothPath(pts: [number, number][]): string {
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function svgEl(tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement {
  const e = document.createElementNS(XNS, tag) as SVGElement;
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  parent?.appendChild(e);
  return e;
}

const STAR = 'M16 3l3.9 8.3 9.1 1.1-6.7 6.2 1.8 9L16 22.4 7.9 27.6l1.8-9L3 12.4l9.1-1.1z';
function starsRow(n: number): HTMLElement {
  const row = h('span', { class: 'tm-stars', 'aria-hidden': 'true' });
  for (let k = 1; k <= 3; k++) {
    const on = k <= n;
    const s = svgEl('svg', { viewBox: '0 0 32 32', class: on ? 'on' : 'off' });
    svgEl('path', { d: STAR, fill: on ? '#ffd66b' : '#f6dc8c', stroke: '#2b1d0e', 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, s);
    row.append(s);
  }
  return row;
}

/** הציור הקבוע של המגילה: מסלול, שושנת רוחות, X ותיבה */
function drawArt(reachedIdx: number): SVGElement {
  const pts: [number, number][] = [[195, H - 52]];
  for (let i = 1; i <= STAGES.length; i++) pts.push([LEVEL_X(i), LEVEL_Y(i)]);
  pts.push([195, 140]);
  const d = smoothPath(pts);

  const svg = svgEl('svg', { class: 'tm-art', viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' });
  const defs = svgEl('defs', {}, svg);
  // החלק הצבעוני של המסלול: מלמטה ועד התחנה שהגיעו אליה
  const mask = svgEl('mask', { id: 'tm-reveal', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H }, defs);
  const stopY = LEVEL_Y(reachedIdx);
  svgEl('rect', { x: 0, y: stopY - 2, width: W, height: H - stopY + 2, fill: '#fff' }, mask);
  const glow = svgEl('filter', { id: 'tm-glow', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  svgEl('feGaussianBlur', { stdDeviation: 3, result: 'b' }, glow);
  const merge = svgEl('feMerge', {}, glow);
  svgEl('feMergeNode', { in: 'b' }, merge);
  svgEl('feMergeNode', { in: 'SourceGraphic' }, merge);

  // שביל ניאון: קו כהה רחב, מקווקו עמום, והחלק שכבר עברו - ציאן זוהר
  svgEl('path', { d, fill: 'none', stroke: '#0d0820', 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.55 }, svg);
  svgEl('path', { d, fill: 'none', stroke: '#5b4a85', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': '10 10' }, svg);
  svgEl('path', { d, fill: 'none', stroke: '#7ff6ff', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-dasharray': '10 10', mask: 'url(#tm-reveal)', filter: 'url(#tm-glow)' }, svg);

  // תווים פזורים לאורך המגילה
  const NOTES = ['♪', '♫', '♬'];
  for (let k = 0; k < 18; k++) {
    const t = svgEl('text', { x: (k * 97) % 360 + 15, y: 260 + k * 128, 'font-size': 26 + (k % 3) * 8, fill: k % 2 ? '#ff7ad9' : '#7ff6ff', opacity: 0.28 }, svg);
    t.textContent = NOTES[k % 3];
  }

  // הסוף: כוכב הבמה הגדול
  svgEl('path', { d: 'M195 52 l17 36 39 5 -29 27 8 39 -35 -19 -35 19 8 -39 -29 -27 39 -5z', fill: '#ffd66b', stroke: '#c7800f', 'stroke-width': 5, 'stroke-linejoin': 'round', filter: 'url(#tm-glow)' }, svg);
  return svg;
}

export interface TreasureMapView {
  el: HTMLElement;
  /** לקרוא אחרי שהמפה בתוך המסמך: מתאים גודל וגולל אל השלב הנוכחי */
  mount(scroller: HTMLElement): void;
}

export function treasureMap(starsFor: (id: string) => number, onPick: (stage: Stage) => void): TreasureMapView {
  const doneAt = STAGES.map((s) => starsFor(s.id) > 0);
  const firstOpen = doneAt.indexOf(false); // -1 = הכול הושלם
  const current = firstOpen === -1 ? null : firstOpen + 1;
  const reachedIdx = current ?? STAGES.length;

  const map = h('div', { class: 'tm-map' }, h('div', { class: 'tm-roll top' }), h('div', { class: 'tm-roll bottom' }));
  map.append(drawArt(reachedIdx));

  STAGES.forEach((s, k) => {
    const i = k + 1;
    const stars = starsFor(s.id);
    const done = doneAt[k];
    const isCurrent = current === i;
    // ב-?all הכל פתוח - בלי אפור, אחרת זה נראה נעול
    const grey = LOCK_BY_ORDER && !done && !isCurrent;
    const locked = LOCK_BY_ORDER && grey;

    const b = h(
      'button',
      {
        class: `tm-station${isBonus(s) ? ' bonus' : ''}${isCurrent ? ' current' : ''}${grey ? ' todo' : ''}`,
        type: 'button',
        style: `left:${LEVEL_X(i).toFixed(1)}px;top:${LEVEL_Y(i)}px`,
        'aria-label': `שלב ${i}`,
        'data-stage': s.id,
        'data-stars': String(stars),
        onclick: () => onPick(s),
      },
      h('span', { class: 'tm-coin' }),
      h('span', { class: 'tm-obj tm-emoji', 'aria-hidden': 'true' }, s.emoji),
      h('span', { class: 'tm-ring' }),
    ) as HTMLButtonElement;
    b.disabled = locked;
    if (isCurrent) b.append(h('img', { class: 'tm-pirate', src: pirateStand, alt: '', draggable: 'false' }));
    if (done) b.append(starsRow(stars));
    map.append(b);
  });

  const sizer = h('div', { class: 'tm-sizer' }, map);

  return {
    el: sizer,
    mount(scroller) {
      const fit = () => {
        if (!sizer.isConnected) {
          window.removeEventListener('resize', fit);
          return;
        }
        const vw = scroller.clientWidth;
        const scale = Math.min(vw, MAX_W) / W;
        sizer.style.height = `${H * scale}px`;
        map.style.transform = `translateX(${((vw - W * scale) / 2).toFixed(1)}px) scale(${scale.toFixed(4)})`;
        return scale;
      };
      window.addEventListener('resize', fit);
      const scale = fit() ?? 1;
      // השלב הנוכחי קצת מתחת לאמצע המסך
      const y = LEVEL_Y(reachedIdx) * scale;
      scroller.scrollTop = Math.max(0, y - scroller.clientHeight * 0.55);
    },
  };
}
