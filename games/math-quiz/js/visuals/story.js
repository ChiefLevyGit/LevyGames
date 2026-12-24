// story: 2-3 ריבועי קומיקס, הראשון בימין. בכל ריבוע הדמות *עושה* את מה שקרה (נושאת, יורדת, נכנסת),
// עם פנים ופרט אחד שמזהה אותה - העקרונות מ-visual-grammar של stick-figure-shorts, בקו הזוהר של המשחק.
import { canvas, circle, group, line, num, path, rect, stick, word } from './svg.js?v=3';

const GROUND = 122;

// עזרים: כולם מצוירים סביב (0, GROUND), ברוחב של עד ~90
const at = (dx, ...kids) => {
  const g = group('', ...kids);
  g.setAttribute('transform', `translate(${dx} 0)`);
  return g;
};
const floor = () => line(-42, GROUND, 42, GROUND, 'dim');
const books = (x, y, n) => group('', ...Array.from({ length: n }, (_, i) => rect(x - 9 + (i % 2) * 2, y - i * 6, 18, 5, 'pink', 1)));
const shelf = (x, n) => group('', path(`M${x - 15} ${GROUND}V60H${x + 15}V${GROUND}M${x - 15} 81H${x + 15}M${x - 15} 102H${x + 15}`, 'teal thin'),
  ...Array.from({ length: n }, (_, i) => rect(x - 12 + (i % 4) * 7, [66, 87, 107][Math.floor(i / 4)], 4, 15, 'gold', 1)));
const go = (x1, x2, y) => path(`M${x1} ${y}H${x2}M${x2 - Math.sign(x2 - x1) * 6} ${y - 5}L${x2} ${y}L${x2 - Math.sign(x2 - x1) * 6} ${y + 5}`, 'gold thin');
const jar = (x) => path(`M${x - 13} 98V${GROUND}H${x + 13}V98M${x - 17} 98H${x + 17}`, 'teal');
const beads = (list) => group('', ...list.map(([x, y]) => circle(x, y, 3.2, 'pink')));
const seats = (heads) => group('', ...Array.from({ length: 6 }, (_, i) => {
  const x = -30 + (i % 3) * 30;
  const y = 72 + Math.floor(i / 3) * 34;
  return group('', path(`M${x - 9} ${y - 2}V${y + 14}H${x + 9}V${y - 2}`, 'teal thin'), i < heads ? circle(x, y - 3, 6, 'gold') : null);
}));
const train = (x) => group('', rect(x - 22, 62, 44, 52, 'teal', 8), rect(x - 15, 70, 12, 14, 'teal', 2), rect(x + 3, 70, 12, 14, 'teal', 2),
  path(`M${x - 6} 114V90H${x + 6}V114`, 'gold thin'), circle(x - 12, 118, 4, 'teal'), circle(x + 12, 118, 4, 'teal'));

// label = מה שידוע, result = מה שמתגלה בהסבר, scene = מה קורה בריבוע
const PANELS = {
  'books+30': { label: '120 + 30', result: '150', scene: () => [shelf(-24, 8), stick(18, GROUND, 'carry', 1.15, 'teal', 'tuft'), books(2, 90, 4), go(30, 6, 48)] },
  'books-50': { label: '− 50', result: '150 − 50 = 100', scene: () => [shelf(-24, 4), stick(14, GROUND, 'carry', 1.15, 'teal', 'tail'), books(30, 90, 4), go(4, 34, 48)] },
  'beads-125': { label: '300 − 125', result: '175', title: 'מיה', scene: () => [jar(-22), beads([[-28, 112], [-19, 115], [-24, 105], [-15, 108], [-2, 78], [6, 70]]), stick(20, GROUND, 'reach', 1.15, 'teal', 'tail')] },
  'beads-98': { label: '− 98', result: '175 − 98 = 77', title: 'נוי', scene: () => [jar(-22), beads([[-27, 114], [-18, 112], [-2, 78], [7, 72]]), stick(20, GROUND, 'reach', 1.15, 'gold', 'bun')] },
  class1: { label: '345', result: '345', title: "ג'1", scene: () => [stick(0, GROUND, 'read', 1.25, 'teal', 'tuft'), path('M-17 78L0 84L17 78V95L0 101L-17 95ZM0 84V101', 'pink'), books(-30, 116, 4)] },
  'class2-128': { label: '345 − 128', result: '217', title: "ג'2", scene: () => [stick(0, GROUND, 'read', 1.25, 'gold', 'tail'), path('M-17 78L0 84L17 78V95L0 101L-17 95ZM0 84V101', 'pink'), books(-30, 116, 2)] },
  together: { label: '?', result: '345 + 217 = 562', title: 'יחד', scene: () => [books(0, 116, 7), stick(-25, GROUND, 'cheer', 0.95, 'teal', 'tuft'), stick(25, GROUND, 'cheer', 0.95, 'gold', 'tail')] },
  hall435: { label: '435', result: '435', title: 'הצגה 1', scene: () => [seats(4)] },
  'hall+88': { label: '435 + 88', result: '523', title: 'הצגה 2', scene: () => [seats(5), go(46, 34, 103)] },
  empty: { label: '600 − ?', result: '600 − 523 = 77', title: 'ריקים', scene: () => [at(20, path('M-9 90V106H9V90M-9 106V122M9 106V122', 'pink')), stick(-18, GROUND, 'think', 1.25, 'teal', 'tuft')] },
  'train-256': { label: '820 − 256', result: '564', title: 'ירדו', scene: () => [train(-20), stick(22, GROUND, 'walk', 1.1, 'gold', 'bun'), go(8, 38, 50)] },
  'train+139': { label: '+ 139', result: '564 + 139 = 703', title: 'עלו', scene: () => [train(-20), stick(22, GROUND, 'walk', 1.1, 'teal', 'tail'), go(38, 8, 50)] },
};

export function story(q, solved) {
  const panels = q.visual.panels.map((key) => PANELS[key]).filter(Boolean);
  const svg = canvas();
  const w = 312 / panels.length;
  panels.forEach((p, i) => {
    const mid = 4 + (panels.length - 1 - i) * w + w / 2;
    svg.append(rect(mid - w / 2 + 3, 6, w - 6, 188, 'teal', 8));
    if (p.title) svg.append(word(mid, 30, p.title, 16, 'gold'));
    svg.append(at(mid, floor(), ...p.scene()));
    const fit = (text) => Math.min(14, (w - 18) / (text.length * 0.8)); // שייכנס לרוחב הריבוע
    svg.append(num(mid, 143, p.label, fit(p.label), 'gold'));
    if (solved) svg.append(group('sol', num(mid, 172, p.result, fit(p.result), 'pink')));
  });
  return svg;
}
