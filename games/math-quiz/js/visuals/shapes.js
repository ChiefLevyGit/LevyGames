// array, groups, polygon, tri-sides
import { canvas, circle, dot, group, line, num, path, rect, stick, word } from './svg.js?v=3';

/* ---------- array: נקודות בשורות ---------- */

export function array(q, solved) {
  const { rows, cols } = q.visual;
  const svg = canvas();
  const gap = Math.min(26, 180 / rows, 200 / cols);
  const mid = q.id === 'q088' ? 95 : 140; // q088 צריך מקום לחיסור בצד
  const x = (c) => mid - (gap * (cols - 1)) / 2 + c * gap;
  const y = (r) => 100 - (gap * (rows - 1)) / 2 + r * gap;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) svg.append(dot(x(c), y(r), gap * 0.22));
  if (!solved) return svg;
  for (let r = 0; r < rows; r++) {
    svg.append(group('sol',
      rect(x(0) - gap / 2, y(r) - gap * 0.4, gap * cols, gap * 0.8, 'teal thin', gap * 0.4),
      num(x(cols - 1) + gap / 2 + 26, y(r), cols * (r + 1), Math.min(12, gap * 0.6), r === rows - 1 ? 'pink' : 'teal')));
  }
  if (q.id === 'q088') { // קטפו 12
    const picked = group('sol');
    for (let i = 0; i < 12; i++) {
      const cx = x(cols - 1 - (i % cols));
      const cy = y(rows - 1 - Math.floor(i / cols));
      picked.append(line(cx - 6, cy - 6, cx + 6, cy + 6, 'pink'));
    }
    svg.append(picked, group('sol', num(274, 100, '72 − 12 = 60', 9, 'pink')));
  }
  return svg;
}

/* ---------- groups: קבוצות שוות ---------- */

export function groups(q, solved) {
  const { groups: count, each, share } = q.visual;
  const total = count * each;
  const answer = Number(q.answer);
  // בחילוק לא מראים את החלוקה לפני ההסבר
  const hidden = answer === count || answer === each;
  const svg = canvas();
  const per = count > 4 ? Math.ceil(count / 2) : count;
  const lines = Math.ceil(count / per);
  const w = 312 / per;
  const h = 180 / lines;
  const R = Math.min(w, h) / 2 - 3;
  const center = (g) => [4 + w * (g % per) + w / 2, 6 + h * Math.floor(g / per) + h / 2];
  const inside = (g) => {
    const [cx, cy] = center(g);
    const side = Math.ceil(Math.sqrt(each));
    const step = Math.min(13, (R * 1.35) / Math.max(1, side));
    return Array.from({ length: each }, (_, i) => [
      cx + ((i % side) - (side - 1) / 2) * step,
      cy + (Math.floor(i / side) - (Math.ceil(each / side) - 1) / 2) * step,
    ]);
  };
  if (hidden && !solved) {
    const cols = Math.min(12, Math.ceil(total / 3) || 1);
    for (let i = 0; i < total; i++) svg.append(dot(160 + ((i % cols) - (cols - 1) / 2) * 22, (share ? 30 : 60) + Math.floor(i / cols) * 22, 5.5));
    if (share) for (let g = 0; g < count; g++) svg.append(stick(160 + (g - (count - 1) / 2) * Math.min(60, 300 / count), 188, 'hold', count > 5 ? 0.8 : 1.1));
    return svg;
  }
  for (let g = 0; g < count; g++) {
    for (const [px, py] of inside(g)) svg.append(dot(px, py, Math.min(5, R / 8)));
    if (!each) svg.append(stick(center(g)[0], center(g)[1] + R * 0.7, 'hold', R / 40));
    if (solved) {
      const [cx, cy] = center(g);
      svg.append(group('sol', circle(cx, cy, R, 'teal'), each ? null : num(cx, cy - R * 0.62, '0', 10, 'pink')));
    }
  }
  if (solved && each) svg.append(group('sol', num(160, 193, `${count} × ${each} = ${total}`, 11, 'pink')));
  return svg;
}

/* ---------- polygon: צלע אחרי צלע ---------- */

function corners(sides, cx, cy, R, irregular) {
  const wobble = [1, 0.72, 0.95, 0.8, 1.05, 0.78, 0.92, 0.85];
  return Array.from({ length: sides }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / sides + (sides === 4 ? Math.PI / 4 : 0) + (irregular ? (i % 2 ? 0.22 : -0.1) : 0);
    const k = irregular ? wobble[i] * 1.12 : 1;
    return [cx + R * k * Math.cos(a), cy + R * k * Math.sin(a)];
  });
}

const edges = (points, cls = 'teal') => points.map(([x, y], i) => {
  const [nx, ny] = points[(i + 1) % points.length];
  return line(x, y, nx, ny, cls);
});

// מספר על כל צלע, כלפי חוץ
function counted(svg, points, center, start = 0, size = 11) {
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    const mx = (x + nx) / 2;
    const my = (y + ny) / 2;
    const d = Math.hypot(mx - center[0], my - center[1]) || 1;
    svg.append(group('sol', line(x, y, nx, ny, 'pink'), num(mx + ((mx - center[0]) / d) * 13, my + ((my - center[1]) / d) * 13, start + i + 1, size, 'gold')));
  });
  return start + points.length;
}

export function polygon(q, solved) {
  const { sides, irregular, count, shape, shapes } = q.visual;
  const svg = canvas();

  if (q.id === 'q056') { // "2 צלעות יותר ממרובע": המשושה מופיע רק בהסבר
    svg.append(...edges(corners(4, solved ? 70 : 110, 100, 55)), num(solved ? 140 : 200, 100, '+', 20, 'gold'), num(solved ? 165 : 232, 100, '2', 26, 'gold'));
    if (solved) {
      const six = corners(6, 250, 100, 55);
      svg.append(group('sol', ...edges(six)));
      counted(svg, six, [250, 100]);
    }
    return svg;
  }

  if (shape === 'house') {
    if (!solved) {
      const tri = [[75, 45], [125, 115], [25, 115]];
      const box = [[195, 45], [285, 45], [285, 135], [195, 135]];
      svg.append(...edges(tri), ...edges(box), num(160, 90, '+', 22, 'gold'));
    } else {
      const house = [[160, 20], [230, 80], [230, 165], [90, 165], [90, 80]];
      svg.append(...edges(house), path('M90 80H230', 'dim dash nodraw'));
      counted(svg, house, [160, 110]);
    }
    return svg;
  }

  const list = shapes || Array(count || 1).fill(sides);
  const R = list.length > 1 ? 38 : 70;
  let n = 0;
  list.forEach((k, i) => {
    const cx = list.length > 1 ? 58 + i * 102 : 160;
    const points = corners(k, cx, 100, R, irregular);
    svg.append(...edges(points));
    if (solved) n = counted(svg, points, [cx, 100], n, list.length > 1 ? 9 : 14);
  });
  if (solved && list.length > 1) svg.append(group('sol', num(160, 180, `${list.join(' + ')} = ${n}`, 17, 'pink')));
  return svg;
}

/* ---------- tri-sides: משולש עם אורכי צלעות ---------- */

export function triSides(q, solved) {
  let { a, b, c } = q.visual;
  c ??= 21 - a - b;
  const svg = canvas();
  const secret = q.id === 'q085' && !solved; // האורכים הם התשובה
  // בסיס = c, ושאר הקודקוד לפי חוק הקוסינוסים
  const px = (b * b + c * c - a * a) / (2 * c);
  const py = Math.sqrt(Math.max(0, b * b - px * px));
  const k = Math.min(200 / c, 125 / py);
  const base = 146;
  const A = [160 - (c * k) / 2, base];
  const B = [160 + (c * k) / 2, base];
  const C = [A[0] + px * k, base - py * k];
  const sides = [[A, B, c], [C, B, a], [A, C, b]];
  if (secret) {
    svg.append(path('M70 160L130 45L260 160Z', 'teal'), num(150, 120, '?', 34, 'pink'));
    return svg;
  }
  const hide = (i) => !solved && (q.id === 'q047' ? i !== 0 : q.visual.c == null && i === 0);
  const center = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
  sides.forEach(([p, r, length], i) => {
    svg.append(line(p[0], p[1], r[0], r[1], 'teal'));
    const mx = (p[0] + r[0]) / 2;
    const my = (p[1] + r[1]) / 2;
    const d = Math.hypot(mx - center[0], my - center[1]);
    const [ox, oy] = [(mx - center[0]) / d, (my - center[1]) / d];
    const label = [mx + ox * 20, my + oy * 20];
    svg.append(num(label[0], label[1], hide(i) ? '?' : length, 17, hide(i) ? 'pink' : 'gold'));
    // מסמנים רק צלעות שוות זו לזו. במשולש שונה צלעות אין סימנים
    if (!solved || sides.filter((side) => side[2] === length).length < 2) return;
    svg.append(group('sol', line(mx - ox * 7, my - oy * 7, mx + ox * 7, my + oy * 7, 'pink')));
  });
  const sum = { q047: '4 + 4 + 4 = 12', q089: '21 − 16 = 5' }[q.id];
  if (solved && sum) svg.append(group('sol', num(160, 190, sum, 14, 'pink')));
  return svg;
}
