// כל אנימציית הקווים של המשחק עוברת כאן. שאר הקבצים מכירים רק את:
//   drawIn, writeText, write, eraseOut, skip, stop
// write = כתיבה בטוש של הפתרון; drawIn = ציורי הפרס (מפה, סוף פרק).

const SVG = 'http://www.w3.org/2000/svg';
const STROKES = 'path,line,polyline,polygon,circle,rect,ellipse,text';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ספרות וסימנים בכתב יד, בקו אחד, בתוך תיבה של 10x16
const GLYPHS = {
  0: 'M6 0C2 0 0 5 0 9C0 13 2 16 4.5 16C8 16 10 11 10 6C10 2 8 0 5 0.5',
  1: 'M2 4C4 3 6 1 7 0C6 5 5 11 4.5 16',
  2: 'M1 4C2 0 9 -1 9.5 3C10 7 4 11 0 15.5C3 14 6 17 10.5 15',
  3: 'M1 2C4 -1 10 0 9 3.5C8 6.5 5 7.5 3 7.5C7 7 10 9 9.5 12C8.5 16.5 2 17 0 14',
  4: 'M6 0C4 4 2 8 0 11C3 11 7 10.5 10.5 10M8 5C7.5 9 7 13 7 16',
  5: 'M9.5 0L3 0.5C2.5 3 2 5 1.5 7.5C5 5 10 7 9.5 11C9 16 3 17 0 14',
  6: 'M8.5 0C4 3 0 8 0.5 12C1 17 9 17 9.5 12C10 7 3 7 1 11',
  7: 'M0.5 1C4 0.5 7 0.5 10 0C7 5 5 10 3.5 16',
  8: 'M8 2C6 -1 1 0 1.5 3.5C2 7 9 8 9 12C9 17 0 17 0.5 12C1 8 9 6 8.5 2.5C8.3 1.5 8 1.5 7 1',
  9: 'M9 3C7 -1 1 1 0.5 5.5C0 10 7 10 9 4C9 8 8 12 6 16',
  '+': 'M5 3C5.3 6 4.8 10 5 13M0 8.3C3 8 7 8.2 10 7.7',
  '−': 'M0 8.5C3 8 7 8.2 10 7.5',
  '×': 'M1 4C4 7 6 9 9 12M9 3.5C6 7 3 10 1 12.5',
  ':': 'M5 4.5L5.2 5.2M4.8 11L5 11.7',
  '=': 'M0 6C3 5.5 7 6 10 5.5M0.5 11C3 10.5 7 11 10.5 10.3',
  '?': 'M1 4C2 -1 9 -1 9 4C9 8 5 8 5 11M5 14.5L5.2 15.3',
  '(': 'M7 -1C2 4 2 12 7 17',
  ')': 'M3 -1C8 4 8 12 3 17',
  ',': 'M3 13.5C3.5 15 2.5 17 1 18',
  '☐': 'M0.5 4C4 3.5 7 4 10 3.8C10.4 7 9.8 10 10 13.5C7 14 3 13.3 0.3 13.5C0 10 0.8 7 0.5 4',
  '<': 'M9 3C7 5 4 7 1 8C4 9 7 11 9 13',
  '>': 'M1 3C3 5 6 7 9 8C6 9 3 11 1 13',
  '…': 'M1 15L1.3 15.4M5 15L5.3 15.4M9 15L9.3 15.4',
  '·': 'M3 8L3.2 8.5',
  '✓': 'M0 9C2 11 3 12 4 14C6 8 9 3 12 0',
};
const WIDTH = { ',': 4, ' ': 5, '·': 6 };

function glyphPaths(text) {
  let x = 0;
  const out = [];
  for (const raw of String(text)) {
    const ch = raw === '-' ? '−' : raw;
    if (GLYPHS[ch]) out.push({ d: GLYPHS[ch], x });
    x += (WIDTH[ch] ?? 10) + 4;
  }
  return { out, width: Math.max(0, x - 4) };
}

// בתוך המסלולים יש רק M/L/C עם זוגות x,y, אז מספיק להזיז ולהגדיל כל מספר שני.
// רעד קטן ושונה בכל כתיבה, כדי שלא ייראה כמו פונט
function place(d, dx, dy, k) {
  let i = 0;
  const tilt = (Math.random() - 0.5) * 0.9;
  return d.replace(/-?\d*\.?\d+/g, (n) => {
    const y = i++ % 2;
    return ` ${((Number(n) + (Math.random() - 0.5) * 0.4 + (y ? tilt : 0)) * k + (y ? dy : dx)).toFixed(2)}`;
  });
}

// כותב תרגיל או מספר בקו. el = אלמנט SVG (אז x/y הם מרכז השורה) או אלמנט HTML.
// size = גובה ספרה. duration: 0 = מצויר מיד, בלי אנימציה.
export function writeText(el, text, { duration = 900, x = 0, y = 0, size = 24, anchor = 'middle', cls = '', delay = 0 } = {}) {
  const { out, width } = glyphPaths(text);
  const k = size / 16;
  const inSvg = el instanceof SVGElement;
  let root = el;
  if (!inSvg) {
    root = document.createElementNS(SVG, 'svg');
    root.setAttribute('viewBox', `-3 -4 ${width + 6} 25`);
    root.setAttribute('width', ((width + 6) * k).toFixed(1));
    root.setAttribute('height', (25 * k).toFixed(1));
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', text);
    root.classList.add('written');
    el.replaceChildren(root);
  }
  const left = !inSvg ? 0 : anchor === 'start' ? x : anchor === 'end' ? x - width * k : x - (width * k) / 2;
  const group = document.createElementNS(SVG, 'g');
  group.setAttribute('class', `glyphs ${cls}`.trim());
  group.dataset.text = text;
  for (const g of out) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', inSvg ? place(g.d, left + g.x * k, y - size / 2, k) : place(g.d, g.x, 0, 1));
    group.append(path);
  }
  root.append(group);
  return duration ? drawIn(group, { duration: Math.max(200, duration / 2), stagger: duration / 2 / Math.max(1, out.length), delay }) : Promise.resolve();
}

// מצייר את כל הקווים שבתוך el, אחד אחרי השני. טקסט וצורות מלאות (class="fill") מופיעים בהדרגה.
export function drawIn(el, { duration = 900, stagger = 60, delay = 0 } = {}) {
  if (!el || still()) return Promise.resolve();
  const nodes = el.matches(STROKES) ? [el] : [...el.querySelectorAll(STROKES)];
  const step = Math.min(stagger, 1400 / Math.max(1, nodes.length));
  const runs = nodes.map((node, i) => {
    const options = { duration, delay: delay + i * step, fill: 'backwards', easing: 'ease-in-out' };
    if (node.tagName === 'text' || node.closest('.fill, .nodraw')) {
      return node.animate([{ opacity: 0 }, { opacity: 1 }], options);
    }
    node.setAttribute('pathLength', '1');
    return node.animate([
      { strokeDasharray: '1 2', strokeDashoffset: 1.02, fillOpacity: 0 },
      { strokeDasharray: '1 2', strokeDashoffset: 0, fillOpacity: 1 },
    ], options);
  });
  return Promise.all(runs.map((a) => a.finished.catch(() => {})));
}

export function eraseOut(el, { duration = 300 } = {}) {
  if (!el || still()) return Promise.resolve();
  const run = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' });
  return run.finished.then(() => run.cancel(), () => {});
}

/* ---------- כתיבה ביד: טוש, עיפרון או גיר ---------- */

const PACE = 1.1; // מהירות הכתיבה: גדול יותר = לאט יותר
const SHAPES = 'path,line,circle,rect,ellipse,polyline,polygon';
// כלי הכתיבה של כל סגנון (body[data-style]). tip = הנקודה בציור הכלי שנוגעת בקו
const TOOLS = {
  white: { tip: [2.4, 53.6], svg: '<svg width="56" height="56" viewBox="0 0 70 70"><path d="M3 67L14 48L22 56Z" fill="#1446c8"/><path d="M14 48L48 12Q54 6 62 14Q68 20 62 26L26 60L22 56Z" fill="#fff" stroke="#38404c" stroke-width="2"/><path d="M42 18L56 32" stroke="#1446c8" stroke-width="10"/></svg>' },
  note: { tip: [1.6, 54.4], svg: '<svg width="56" height="56" viewBox="0 0 70 70"><path d="M2 68L10 48L52 6Q56 2 62 8Q68 14 64 18L22 60Z" fill="#ffc531" stroke="#1c2a4a" stroke-width="2"/><path d="M2 68L10 48L22 60Z" fill="#f4d3a6" stroke="#1c2a4a" stroke-width="2"/><path d="M2 68L5 60L10 65Z" fill="#1c2a4a"/><path d="M46 12L58 24" stroke="#e0337f" stroke-width="7"/></svg>' },
  chalk: { tip: [2.4, 42.6], svg: '<svg width="45" height="45" viewBox="0 0 56 56"><path d="M3 53L6 40L38 8Q42 4 48 10Q54 16 50 20L18 52Z" fill="#fff" stroke="#14306e" stroke-width="2"/></svg>' },
};

let marker = null;
let job = null; // הכתיבה הנוכחית

function tip(x, y) {
  if (!marker) {
    marker = document.createElement('div');
    marker.className = 'marker';
    marker.setAttribute('aria-hidden', 'true');
    document.body.append(marker);
  }
  const style = document.body.dataset.style || 'white';
  const tool = TOOLS[style];
  if (marker.dataset.style !== style) { marker.dataset.style = style; marker.innerHTML = tool.svg; }
  marker.style.opacity = '1';
  marker.style.transform = `translate(${x - tool.tip[0]}px, ${y - tool.tip[1]}px)`;
}
const lift = () => { if (marker) marker.style.opacity = '0'; };

function tween(run, ms, step) {
  return new Promise((done) => {
    const from = performance.now();
    const tick = (now) => {
      if (run.dead) return done();
      const p = run.fast ? 1 : Math.min(1, (now - from) / ms);
      step(p);
      return p < 1 ? requestAnimationFrame(tick) : done();
    };
    requestAnimationFrame(tick);
  });
}

async function stroke(run, node) {
  const m = node.getScreenCTM();
  const length = node.getTotalLength?.() || 0;
  node.style.visibility = '';
  if (!m || !length) return;
  node.style.strokeDasharray = `${length} ${length + 9}`;
  const ms = Math.min(420, 70 + length * m.a * 3.2) * PACE;
  await tween(run, ms, (p) => {
    node.style.strokeDashoffset = length * (1 - p);
    const at = node.getPointAtLength(length * p).matrixTransform(node.getScreenCTM() || m);
    if (!run.fast) tip(at.x, at.y);
  });
  node.style.strokeDasharray = '';
  node.style.strokeDashoffset = '';
}

// מילה (או טקסט בתוך ציור) נחשפת מימין לשמאל
async function reveal(run, node) {
  node.style.visibility = '';
  const box = node.getBoundingClientRect();
  await tween(run, (70 + box.width * 2.6) * PACE, (p) => {
    node.style.clipPath = p < 1 ? `inset(-30% -5% -30% ${(1 - p) * 100}%)` : '';
    if (!run.fast) tip(box.right - box.width * p, box.bottom - box.height * 0.3 + Math.sin(p * 22) * 4);
  });
}

// כותב את כל מה שב-nodes לפי הסדר: קווים, מילים (.w) וטקסט. בתנועה מופחתת הכול כבר כתוב.
export async function write(nodes) {
  stop();
  if (still()) return;
  const items = nodes.flatMap((node) => (node.matches(`${SHAPES},text,.w`) ? [node] : [...node.querySelectorAll(`${SHAPES},text,.w`)]));
  const run = { items, dead: false, fast: false };
  job = run;
  for (const item of items) item.style.visibility = 'hidden';
  for (const item of items) {
    if (run.dead) return;
    if (run.fast) item.style.visibility = '';
    else if (item.matches('.w,text')) await reveal(run, item);
    else await stroke(run, item);
  }
  if (job === run) { lift(); job = null; }
}

// עוזבים את המסך באמצע כתיבה
export function stop() {
  if (job) job.dead = true;
  job = null;
  lift();
}

// קופץ לסוף: הכתיבה הנוכחית וכל האנימציות שבתוך el
export function skip(el) {
  if (job) { job.fast = true; lift(); }
  for (const run of el?.getAnimations({ subtree: true }) || []) {
    try { run.finish(); } catch { /* אנימציה אינסופית (CSS) - משאירים */ }
  }
}
