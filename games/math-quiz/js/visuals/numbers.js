// plain, column, digits, numberline, hops, balance
import { arc, canvas, circle, comma, group, line, num, path, rect, stick, word } from './svg.js?v=3';

/* ---------- plain: התרגיל כתוב גדול במרכז ---------- */

// ex = מה שכתוב בשאלה (בלי ex: איש חושב), sol = שורות ההסבר, arcs = מה מחשבים קודם (מספרי תווים ב-ex)
const PLAIN = {
  q007: { ex: '85 − 23 = 62', sol: ['62 + 23 = 85', '✓'] },
  q009: { ex: '9 × 0 = ?', sol: ['9 × 0 = 0'] },
  q013: { ex: '7 × 1 = ?', sol: ['7 × 1 = 7'] },
  q030: { sol: ['6,201', '6,120', '6,021'], note: 'משווים מאות' },
  q038: { ex: '3 + 4 × 2 = ?', arc: [4, 9], sol: ['3 + 8 = 11'] },
  q040: { sol: ['1,009', '1,099', '1,909'], note: 'מהקטן לגדול' },
  q053: { ex: '503 − 278 = 225', sol: ['225 + 278 = 503', '✓'] },
  q058: { sol: ['2,345 · 2,354', '2,435 · 2,543'], note: 'השלישי: 2,435' },
  q071: { ex: null, sol: ['(5 + 5) × 3', '10 × 3 = 30'] },
  q073: { ex: '(6 + 4) × 7 = ?', arc: [0, 7], sol: ['10 × 7 = 70'] },
  q074: { sol: ['2,000 + 30', '= 2,030'] },
  q078: { sol: ['6 × 4 = 24', '8 × 3 = 24'] },
  q081: { sol: ['5 × 1 = 5', '5 : 1 = 5', '5 + 0 = 5', '5 × 0 = 0'] },
  q098: { ex: '20 − 3 × 5 = ?', arc: [5, 10], sol: ['20 − 15 = 5'] },
};

export function plain(q, solved) {
  const data = PLAIN[q.id] || { ex: null, sol: [] };
  const svg = canvas();
  const lines = data.sol;
  if (data.ex) {
    // תרגיל ארוך מוקטן כדי שייכנס (ספרה = 14 יחידות רוחב בגובה 16)
    const size = Math.min(30, 4400 / [...data.ex].reduce((w, ch) => w + ({ ',': 4, ' ': 5 }[ch] ?? 10) + 4, 0));
    const y = solved ? 58 : 95;
    svg.append(num(160, y, data.ex, size, 'gold'));
    if (!solved) svg.append(stick(40, 190, 'point', 1.3), path('M62 160Q150 180 160 122', 'teal thin'));
    else {
      if (data.arc) {
        const at = charX(data.ex, size, 160);
        const [from, to] = data.arc;
        const x1 = at(from);
        const x2 = at(to - 1) + 16;
        svg.append(group('sol', path(`M${x1} ${y - 20}Q${(x1 + x2) / 2} ${y - 52} ${x2} ${y - 20}`, 'pink'), word((x1 + x2) / 2, 11, 'קודם', 12, 'pink')));
      }
      lines.forEach((text, i) => svg.append(group('sol', num(160, 115 + i * 45, text, 24, 'teal'))));
    }
    return svg;
  }
  if (!solved) {
    svg.append(stick(110, 185, 'think', 2.2), circle(152, 92, 4, 'teal'), circle(166, 75, 7, 'teal'),
      path('M178 60C170 30 215 15 232 32C262 20 285 52 262 68C268 92 220 100 208 84C188 92 170 80 178 60', 'teal'), num(224, 56, '?', 32, 'pink'));
    return svg;
  }
  const gap = Math.min(44, 160 / Math.max(1, lines.length));
  const top = (200 - gap * lines.length - (data.note ? 24 : 0)) / 2 + gap / 2;
  lines.forEach((text, i) => svg.append(group('sol', num(160, top + i * gap, text, 22, i ? 'teal' : 'gold'))));
  if (data.note) svg.append(group('sol', word(160, top + lines.length * gap + 4, data.note, 15, 'pink')));
  return svg;
}

// איפה מתחיל התו ה-i של תרגיל ממורכז (אותם רוחבים כמו ב-lines.js)
function charX(text, size, center) { // at(i) = איפה מתחיל התו ה-i
  const k = size / 16;
  const widths = [...text].map((ch) => ({ ',': 4, ' ': 5, '·': 6 }[ch] ?? 10) + 4);
  const total = widths.reduce((a, b) => a + b, -4) * k;
  return (i) => center - total / 2 + widths.slice(0, i).reduce((a, b) => a + b, 0) * k;
}

/* ---------- column: תרגיל במאונך על משבצות ---------- */

export function column(q, solved) {
  const { a, b, op, result } = q.visual;
  const minus = op === '-';
  const missing = String(a).includes('?');
  const top = String(missing ? result - b : a);
  const bottom = String(b);
  const total = missing ? result : minus ? a - b : a + b;
  const cols = Math.max(top.length, bottom.length, String(total).length);
  const CELL = 36;
  const right = 160 + (cols * CELL) / 2 + CELL / 2;
  const x = (i) => right - CELL / 2 - i * CELL; // i = 0 באחדות
  const digits = (text) => [...text].reverse();
  const svg = canvas();
  const paper = group('grid nodraw');
  for (let gx = right % CELL; gx <= 320; gx += CELL) paper.append(line(gx, 4, gx, 196));
  for (let gy = 16; gy <= 196; gy += CELL) paper.append(line(4, gy, 316, gy));
  svg.append(paper);

  const topDigits = digits(String(a)); // ב-q061 יש "?" באמצע
  topDigits.forEach((d, i) => {
    if (d !== '?') svg.append(num(x(i), 70, d, 22, 'gold'));
    else {
      svg.append(rect(x(i) - 14, 54, 28, 32, 'pink'));
      if (solved) svg.append(group('sol', num(x(i), 70, digits(top)[i], 22, 'pink')));
    }
  });
  digits(bottom).forEach((d, i) => svg.append(num(x(i), 106, d, 22, 'gold')));
  svg.append(num(x(cols) , 106, minus ? '−' : '+', 20, 'teal'), line(x(cols) - 14, 126, right, 126, 'teal'));
  if (missing) digits(String(result)).forEach((d, i) => svg.append(num(x(i), 148, d, 22, 'gold')));
  else if (!solved) for (let i = 0; i < String(total).length; i++) svg.append(rect(x(i) - 13, 134, 26, 30, 'dim'));
  if (!solved) return svg;

  // ההסבר: טור אחרי טור מהאחדות, עם העברה/פריטה מעל
  if (missing) {
    svg.append(group('sol', num(160, 184, `${comma(result)} − ${comma(b)} = ${comma(result - b)}`, 15, 'teal')));
    return svg;
  }
  const work = digits(top).map(Number);
  const low = digits(bottom).map(Number);
  const res = digits(String(total));
  let carry = 0;
  for (let i = 0; i < res.length; i++) {
    const step = group('sol');
    if (minus) {
      const need = low[i] || 0;
      if (work[i] < need) {
        let j = i + 1;
        while (j < work.length && work[j] === 0) j++;
        work[j] -= 1;
        for (let k = j - 1; k > i; k--) work[k] = 9;
        work[i] += 10;
        for (let k = j; k >= i; k--) {
          step.append(line(x(k) - 9, 80, x(k) + 9, 60, 'pink'), num(x(k), 40, work[k], 13, 'pink'));
        }
      }
    } else {
      const sum = (work[i] || 0) + (low[i] || 0) + carry;
      carry = sum > 9 ? 1 : 0;
      if (carry) step.append(num(x(i + 1), 40, '1', 13, 'pink'));
    }
    step.append(num(x(i), 148, res[i], 22, 'teal'));
    svg.append(step);
  }
  if (q.id === 'q086') svg.append(group('sol', num(160, 184, '443 + 359 = 802', 15, 'pink')));
  return svg;
}

/* ---------- digits: כרטיסי מקום ---------- */

const PLACES = ['אלפים', 'מאות', 'עשרות', 'אחדות'];
const VALUES = [1000, 100, 10, 1];

export function digits(q, solved) {
  const { n, mark, cards } = q.visual;
  const all = String(n).padStart(4, '0').split('').map(Number);
  const marked = mark != null;
  const given = marked || q.id === 'q066'; // המספר עצמו כתוב בשאלה
  const svg = canvas();
  const x = (i) => 52 + i * 72;
  const top = cards ? 62 : 30;
  if (cards && !solved) cards.forEach((d, i) => svg.append(rect(x(i) - 22, 8, 44, 40, 'pink', 8), num(x(i), 28, d, 22, 'pink')));
  for (let i = 0; i < 4; i++) {
    const on = marked && (i === mark || (q.id === 'q094' && i === 1));
    svg.append(rect(x(i) - 31, top, 62, 74, on ? 'pink' : 'teal', 10));
    if (!marked || solved) svg.append(word(x(i), top + 92, PLACES[i], 14, on ? 'pink' : 'teal'));
    if (given) svg.append(num(x(i), top + 37, all[i], 34, on ? 'pink' : 'gold'));
    else if (solved) svg.append(group('sol', num(x(i), top + 37, all[i], 34, 'gold')));
    else svg.append(num(x(i), top + 37, '?', 24, 'dim'));
  }
  if (!solved) return svg;
  const parts = all.map((d, i) => d * VALUES[i]).filter(Boolean);
  const sum = q.id === 'q094' ? '9,000 − 500 = 8,500'
    : q.id === 'q002' ? `7 × 100 = 700`
      : parts.map(comma).join(' + ');
  svg.append(group('sol', num(160, 176, sum, Math.min(16, 290 / sum.length * 1.3), 'pink')));
  return svg;
}

/* ---------- numberline ---------- */

const ARROWS = { q014: [4599], q018: [2000], q020: [1900], q037: [500, 600], q054: [6998], q090: [4000, 4100, 4200] };

export function numberline(q, solved) {
  const { from, to, step, arrow, hide = [], round, hops } = q.visual;
  const svg = canvas();
  const Y = 120;
  const x = (v) => 24 + ((v - from) / (to - from)) * 272;
  svg.append(line(10, Y, 310, Y, 'teal'), path('M302 114L310 120L302 126', 'teal'));
  const ticks = Math.round((to - from) / step);
  const long = comma(to).length > 3 && ticks > 4;
  const endsOnly = ticks > 10 || hops;
  for (let i = 0; i <= ticks; i++) {
    const v = from + i * step;
    svg.append(line(x(v), Y - 7, x(v), Y + 7, 'teal'));
    const hidden = hide.includes(v);
    if (endsOnly && i && i < ticks) continue;
    const y = Y + 22 + (long && i % 2 ? 18 : 0);
    if (!hidden) svg.append(num(x(v), y, comma(v), long ? 9 : 11, 'gold'));
    else if (!solved) svg.append(num(x(v), y, '?', 14, 'pink'));
  }
  if (arrow != null) {
    svg.append(path(`M${x(arrow)} 56L${x(arrow)} 106M${x(arrow) - 7} 97L${x(arrow)} 108L${x(arrow) + 7} 97`, 'pink'));
    svg.append(num(x(arrow), 42, hide.includes(arrow) ? '?' : comma(arrow), 17, 'pink'));
  }
  if (!solved) return svg;

  if (hide.length) {
    svg.append(group('sol', num(x(arrow), 20, comma(arrow), 15, 'gold')));
    const starts = ARROWS[q.id] || [];
    starts.forEach((v, i) => {
      const next = starts[i + 1] ?? arrow;
      svg.append(group('sol', arc(x(v), x(next), Y - 9, 14, 'gold'), num((x(v) + x(next)) / 2, Y - 36 - (i % 2) * 13, `+${comma(Math.abs(next - v))}`.replace('+', next > v ? '+' : '−'), 9, 'gold')));
    });
    if (q.id === 'q054') svg.append(group('sol', arc(x(7000), x(arrow), Y - 9, 14, 'teal')));
  } else if (round) {
    const unit = to - from;
    const target = arrow - from >= unit / 2 ? to : from;
    svg.append(group('sol', arc(x(arrow), x(target), Y - 9, 22, 'gold'), circle(x(target), Y + 22 + (long && target === to && ticks % 2 ? 18 : 0), 18, 'gold')));
  } else if (q.id === 'q083') {
    svg.append(group('sol', rect(x(3450), Y - 12, x(3549) - x(3450), 24, 'gold'), num(x(3450), 90, '3,450', 10, 'gold'), num(x(3549), 66, '3,549', 14, 'pink'), line(x(3549), 78, x(3549), 108, 'pink')));
  } else {
    // q100: כמה מספרים יש באמצע
    for (let v = from + 1; v < to; v++) svg.append(group('sol', circle(x(v), Y + 22 + (long && (v - from) % 2 ? 18 : 0), 17, 'pink'), num(x(v), 70, v - from, 18, 'pink')));
  }
  return svg;
}

/* ---------- hops: סדרה כאבני קפיצה ---------- */

export function hops(q, solved) {
  const { nums, next } = q.visual;
  const all = next == null ? nums : [...nums, next];
  const gapAt = next == null ? all.indexOf(null) : all.length - 1;
  const stepSize = all[1] - all[0];
  const svg = canvas();
  const x = (i) => 34 + i * (252 / (all.length - 1));
  all.forEach((v, i) => {
    const y = 130;
    svg.append(path(`M${x(i) - 28} ${y}C${x(i) - 24} ${y - 22} ${x(i) + 24} ${y - 22} ${x(i) + 28} ${y}C${x(i) + 22} ${y + 16} ${x(i) - 22} ${y + 16} ${x(i) - 28} ${y}`, i === gapAt ? 'pink' : 'teal'));
    if (i !== gapAt) svg.append(num(x(i), y - 2, comma(v), 11, 'gold'));
    else if (!solved) svg.append(num(x(i), y - 2, '?', 17, 'pink'));
    else svg.append(group('sol', num(x(i), y - 2, comma(q.answer), 11, 'pink')));
  });
  svg.append(stick(x(gapAt - 1), 112, 'cheer', 0.9, 'pink'));
  if (solved) {
    const label = `${stepSize > 0 ? '+' : '−'}${Math.abs(stepSize)}`;
    for (let i = 0; i < all.length - 1; i++) {
      svg.append(group('sol', arc(x(i) + 6, x(i + 1) - 6, 160 - 1, -12, 'gold'), num((x(i) + x(i + 1)) / 2, 184, label, 11, 'gold')));
    }
  }
  return svg;
}

/* ---------- balance: מאזניים עם ריבוע ריק ---------- */

// איך מוצאים את המספר החסר: הפעולה ההפוכה
const INVERSE = {
  q019: ['70 − 45 = 25'],
  q031: ['100 − 40 = 60'],
  q049: ['300 + 125 = 425'],
  q064: ['36 : 4 = 9'],
  q067: ['56 : 8 = 7'],
  q068: ['573 − 200 = 373'],
  q075: ['38 − 3 = 35', '35 : 5 = 7'],
  q077: ['467 + 238 = 705'],
  q082: ['1,000 − 364 = 636'],
  q084: ['72 : 8 = 9'],
};

export function balance(q, solved) {
  const { left, right } = q.visual;
  const svg = canvas();
  svg.append(line(70, 40, 250, 40, 'gold'), line(160, 40, 160, 112, 'gold'), path('M160 112L142 134H178Z', 'gold'), circle(160, 34, 6, 'gold'));
  for (const cx of [70, 250]) svg.append(path(`M${cx} 40L${cx - 52} 96M${cx} 40L${cx + 52} 96`, 'teal thin'), path(`M${cx - 62} 96Q${cx} 130 ${cx + 62} 96Z`, 'teal'));
  const value = comma(q.answer);
  const size = Math.min(17, 160 / (left.length - 1 + value.length)); // לפי האורך אחרי שהריבוע מתמלא
  svg.append(num(250, 82, right, 17, 'gold'));
  if (!solved) {
    svg.append(num(70, 82, left.replace('?', '☐'), size, 'gold'));
    return svg;
  }
  // הריבוע מתמלא: התשובה נכתבת בדיוק במקומו
  const [pre, post] = left.split('?');
  const full = pre + value + post;
  const at = charX(full, size, 70);
  const from = at(pre.length);
  const to = at(pre.length + value.length) - (size / 16) * 4;
  svg.append(num(at(0), 82, pre, size, 'gold', 'start'), num(at(full.length - post.length), 82, post, size, 'gold', 'start'),
    group('sol', rect(from - 3, 82 - size / 2 - 4, to - from + 6, size + 8, 'pink'), num(from, 82, value, size, 'pink', 'start')));
  (INVERSE[q.id] || []).forEach((text, i) => svg.append(group('sol', num(160, 156 + i * 28, text, 17, 'teal'))));
  return svg;
}
