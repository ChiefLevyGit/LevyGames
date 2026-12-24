// עזרים לציור. כל ציור הוא 320x200; .sol = מה שמתווסף רק בהסבר, קבוצה אחת לכל צעד.
import { writeText } from '../lines.js?v=3';

export function s(tag, attrs = {}, ...kids) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) if (value != null) node.setAttribute(key, value);
  node.append(...kids.flat().filter(Boolean));
  return node;
}

export const canvas = (h = 200, w = 320) => s('svg', { viewBox: `0 0 ${w} ${h}`, class: 'art', direction: 'ltr' });
export const group = (cls, ...kids) => s('g', { class: cls }, ...kids);
export const line = (x1, y1, x2, y2, cls) => s('line', { x1, y1, x2, y2, class: cls });
export const path = (d, cls) => s('path', { d, class: cls });
export const circle = (cx, cy, r, cls) => s('circle', { cx, cy, r, class: cls });
export const rect = (x, y, width, height, cls, rx = 4) => s('rect', { x, y, width, height, rx, class: cls });
export const dot = (x, y, r = 4, cls = 'gold') => circle(x, y, r, `fill ${cls}`);

// מספר או תרגיל בקו אחד (מצויר מיד; lines.drawIn מנפיש אחר כך)
export function num(x, y, text, size = 18, cls = '', anchor = 'middle') {
  const g = s('g', { class: 'num' });
  writeText(g, String(text), { x, y, size, cls, anchor, duration: 0 });
  return g;
}

// מילים בעברית
export function word(x, y, text, size = 13, cls = '') {
  const t = s('text', { x, y, 'font-size': size, class: cls, direction: 'rtl', 'text-anchor': 'middle' });
  t.textContent = text;
  return t;
}

export const comma = (n) => Number(n).toLocaleString('en-US');

// איש מקלות. (x,y) = כפות הרגליים, k = גודל (1 = גובה 44)
const POSES = {
  stand: 'M0-28L-9-16M0-28L9-16',
  think: 'M0-28L-9-18M0-28L9-22L4-33',
  cheer: 'M0-28L-10-41M0-28L10-41',
  point: 'M0-28L-9-17M0-28L15-33',
  hold: 'M0-28L-11-24M0-28L11-24',
  carry: 'M0-28L-12-26M0-25L-12-21',
  reach: 'M0-28L-15-34M0-28L8-17',
  read: 'M0-28L-12-22M0-28L12-22',
  walk: 'M0-28L-10-19M0-28L10-22',
};
const HAIR = {
  tuft: 'M-2-44Q1-50 5-47',
  tail: 'M5-42Q14-40 11-30',
  bun: 'M-3-46a3.5 3.5 0 1 1 6 0',
};
export function stick(x, y, pose = 'stand', k = 1, cls = 'teal', hair = null) {
  const legs = pose === 'walk' ? 'M0-32L0-14L-12-1M0-14L9-7L10 0' : 'M0-32L0-14L-7 0M0-14L7 0';
  return s('g', { class: `stick ${cls}`, transform: `translate(${x} ${y}) scale(${k})` },
    circle(0, -39, 7), path(legs), path(POSES[pose]), hair && path(HAIR[hair], 'thin'),
    // פנים: שתי עיניים וחיוך
    path('M-2.6-40.5v.1M2.6-40.5v.1M-2.4-36.4Q0-34.6 2.4-36.4', 'face'));
}

export function arc(x1, x2, y, height, cls) {
  const mid = (x1 + x2) / 2;
  const dir = x2 >= x1 ? 1 : -1;
  return group(cls,
    path(`M${x1} ${y}Q${mid} ${y - height * 2} ${x2} ${y}`),
    path(`M${x2 - 6 * dir} ${y - 6}L${x2} ${y}L${x2 - 1 * dir} ${y - 9}`));
}
