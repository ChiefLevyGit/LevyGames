// ממקם דמות בתוך מסגרת: הדמות וכל מה שהיא לובשת, הכי גדול שנכנס, עומדת על הרצפה.
// משתמשים: החנות, וכל מקום בפורטל שמציג דמות מלאה (js/portal.js).

import { CANVAS } from './avatar-view.js?v=2';

export const PET_SLOTS = ['pet', 'petHead', 'petNeck'];

// הגבולות (0..1 של הקנבס) של מה שבאמת מצויר בתמונה בגודל הקנבס
const inkCache = new Map();
async function inkOf(img) {
  if (!inkCache.has(img.src)) {
    await img.decode();
    const n = 128;
    const g = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data;
    let [l, t, r, b] = [n, n, 0, 0];
    for (let i = 3; i < px.length; i += 4) {
      if (px[i] < 40) continue;
      const x = ((i - 3) / 4) % n;
      const y = Math.floor((i - 3) / 4 / n);
      l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1);
    }
    inkCache.set(img.src, [l / n, t / n, r / n, b / n]);
  }
  return inkCache.get(img.src);
}

// הגבולות של אביזר, מהמקום שהמנוע נתן לו. לא מודדים על המסך: הבמה מתכווצת רק פריים אחד אחר כך
function boxOf(style) {
  const [left, top, w, h] = [style.left, style.top, style.width, style.height].map(parseFloat);
  const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
  const m = new DOMMatrix(style.transform);
  const pts = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => m.transformPoint(new DOMPoint(x - ox, y - oy)));
  const xs = pts.map((q) => left + ox + q.x);
  const ys = pts.map((q) => top + oy + q.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => v / CANVAS);
}

// host = האלמנט שהועבר ל-mountAvatar (position:absolute). box = המסגרת שממלאים.
// foot = כמה פיקסלים להשאיר מתחת לרגליים. current() = false מבטל, אם בינתיים הדמות הוחלפה.
export async function frameAvatar({ host, box, stage, char, foot = 0, current = () => true }) {
  const { clientWidth: W, clientHeight: H } = box;
  if (!W || !H) return;
  const nodes = [...stage.children];
  const pets = new Set(char.items.filter((i) => PET_SLOTS.includes(i.slot)).flatMap((i) => Object.values(i.images).map((im) => im.src)));
  nodes.forEach((img) => { img.style.translate = ''; });
  const all = await Promise.all(nodes.map(async (img) => {
    if (!img.style.width) return inkOf(img); // בסיס, בגד או שכבה: בגודל הקנבס
    return boxOf(img.style); // אביזר: לפי המקום והסיבוב שלו
  })).catch(() => null);
  if (!all?.length || !current() || stage.firstChild !== nodes[0]) return;
  const around = (list) => [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...list.map((x) => x[k])));
  const isPet = nodes.map((img) => pets.has(img.src));
  let [l, t, r, b] = around(all);
  if (W < H * 0.75 && isPet.includes(true)) { // במה צרה (טלפון): החיה יושבת צמוד, לפני הרגליים, והדמות נשארת גדולה
    const pet = around(all.filter((_, i) => isPet[i]));
    [l, t, r, b] = around(all.filter((_, i) => !isPet[i]));
    const move = pet[0] < (l + r) / 2 && pet[2] < (l + r) / 2 ? Math.max(0, l - pet[0]) : Math.min(0, r - pet[2]);
    nodes.forEach((img, i) => { if (isPet[i]) img.style.translate = `${move * CANVAS}px 0`; });
    b = Math.max(b, pet[3]);
  }
  const size = Math.min((W * 0.96) / (r - l), (H - foot - 8) / (b - t));
  Object.assign(host.style, { width: `${size}px`, height: `${size}px`, left: `${W / 2 - size * (l + r) / 2}px`, top: `${H - foot - size * b}px` });
}
