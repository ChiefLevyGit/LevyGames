/**
 * מפת האוצר: מסך בחירת השלב (עיצוב Claude Design, 22/11).
 *
 * מגילה אנכית של 390×2520 פיקסלים לוגיים, שגוללים בה מלמטה (שלב 1) למעלה
 * (ה-X). המגילה מצוירת בגודל קבוע ומוקטנת/מוגדלת לרוחב המסך ב-transform,
 * כך שהמיקומים מהעיצוב נשמרים בכל גודל טלפון.
 *
 * מצבים: הושלם = צבע + כוכבים · נוכחי = טבעת זהב פועמת והפיראטית עליו ·
 * עוד לא = אפור. הנעילה עצמה מאחורי LOCK_BY_ORDER (stages.ts).
 */
import { h } from './dom.ts';
import { LOCK_BY_ORDER, STAGES, type Stage } from '../game/stages.ts';
import pirateStand from '../assets/sprites/pirate-stand.webp';
import beach from '../assets/map/beach.svg';
import jungle from '../assets/map/jungle.svg';
import cave from '../assets/map/cave.svg';
import ship from '../assets/map/ship.svg';
import lagoon from '../assets/map/lagoon.svg';
import harbor from '../assets/map/harbor.svg';
import volcano from '../assets/map/volcano.svg';
import village from '../assets/map/village.svg';
import skull from '../assets/map/skull.svg';
import dig from '../assets/map/dig.svg';
import cannon from '../assets/map/cannon.svg';
import compass from '../assets/map/compass.svg';

const W = 390;
const H = 2520;
/** מעבר לרוחב הזה (טאבלט) המגילה לא גדלה, אלא ממורכזת */
const MAX_W = 520;
const XNS = 'http://www.w3.org/2000/svg';

const ICONS = { beach, jungle, cave, ship, lagoon, harbor, volcano, village, skull, dig, cannon, compass };
type IconKey = keyof typeof ICONS;

/** האייקון לפי סוג השלב: בונוס = הכלי שלו, מעורב = מצפן (משהו נסתר), אחרת = העולם */
function iconFor(s: Stage): IconKey {
  if (s.kind === 'dig') return 'dig';
  if (s.kind === 'cannon') return 'cannon';
  if (s.tables.length > 1) return 'compass';
  return s.bg;
}

const isBonus = (s: Stage) => s.kind === 'dig' || s.kind === 'cannon';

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
  pts.push([150, 150]);
  const d = smoothPath(pts);

  const svg = svgEl('svg', { class: 'tm-art', viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' });
  const defs = svgEl('defs', {}, svg);
  // החלק הצבעוני של המסלול: מלמטה ועד התחנה שהגיעו אליה
  const mask = svgEl('mask', { id: 'tm-reveal', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H }, defs);
  const stopY = LEVEL_Y(reachedIdx);
  svgEl('rect', { x: 0, y: stopY - 2, width: W, height: H - stopY + 2, fill: '#fff' }, mask);

  svgEl('path', { d, fill: 'none', stroke: '#2b1d0e', 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.35 }, svg);
  svgEl('path', { d, fill: 'none', stroke: '#8f8673', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': '9 9' }, svg);
  svgEl('path', { d, fill: 'none', stroke: '#b8452c', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': '9 9', mask: 'url(#tm-reveal)' }, svg);

  // שושנת רוחות, למטה משמאל
  const cx = 70;
  const cy = H - 110;
  svgEl('circle', { cx, cy, r: 30, fill: '#f6dc8c', stroke: '#2b1d0e', 'stroke-width': 3 }, svg);
  svgEl('path', { d: `M${cx} ${cy - 26} L${cx + 7} ${cy} L${cx} ${cy + 26} L${cx - 7} ${cy} Z`, fill: '#2b1d0e' }, svg);
  svgEl('path', { d: `M${cx - 26} ${cy} L${cx} ${cy - 7} L${cx + 26} ${cy} L${cx} ${cy + 7} Z`, fill: '#2b1d0e', opacity: 0.55 }, svg);

  // ה-X של האוצר למעלה, ותיבה לידו
  svgEl('path', { d: 'M126 84 L170 128 M170 84 L126 128', stroke: '#2b1d0e', 'stroke-width': 17, 'stroke-linecap': 'round' }, svg);
  svgEl('path', { d: 'M126 84 L170 128 M170 84 L126 128', stroke: '#d93c4e', 'stroke-width': 11, 'stroke-linecap': 'round' }, svg);
  svgEl('path', { d: 'M238 98 h44 v22 h-44 z', fill: '#8a5628', stroke: '#2b1d0e', 'stroke-width': 3.5, 'stroke-linejoin': 'round' }, svg);
  svgEl('path', { d: 'M238 98 Q260 84 282 98', fill: '#c99a5c', stroke: '#2b1d0e', 'stroke-width': 3.5, 'stroke-linejoin': 'round' }, svg);
  svgEl('rect', { x: 256, y: 92, width: 6, height: 28, fill: '#f5b02e', stroke: '#2b1d0e', 'stroke-width': 2 }, svg);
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
    const grey = !done && !isCurrent;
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
        'data-icon': iconFor(s),
        onclick: () => onPick(s),
      },
      h('span', { class: 'tm-coin' }),
      h('img', { class: 'tm-obj', src: ICONS[iconFor(s)], alt: '', draggable: 'false' }),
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
