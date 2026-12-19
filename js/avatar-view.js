// מנוע השכבות של האווטר: מצייר דמות + מה שהיא לובשת. בלי אחסון ובלי כסף.
// משתמשים בו: החנות (avatar-store.html), מבוך הנבואה, ועמוד הניסיון ב-Design.info.
//
// דמות = { id, label, facing:{front,back}, base:{directions}, items:[...] }, מתוך
// assets/avatars/catalog.json. הקטלוג נבנה ב-scripts/avatar-publish.py - לא עורכים אותו ביד.

export const CANVAS = 1024;
const CATALOG_URL = new URL('../assets/avatars/catalog.json', import.meta.url).href;

let catalogPromise = null;
// כל הנתיבים בקטלוג יחסיים אליו; כאן הם הופכים למוחלטים, כדי שיעבוד מכל עומק תיקייה
export function loadCatalog() {
  catalogPromise ||= fetch(CATALOG_URL).then((r) => {
    if (!r.ok) throw new Error(`קטלוג האווטרים לא נטען (${r.status})`);
    return r.json();
  }).then((cat) => {
    const abs = (u) => new URL(u, CATALOG_URL).href;
    const absLegs = (legs) => { for (const part of Object.values(legs || {})) if (part.src) part.src = abs(part.src); };
    for (const ch of cat.characters) {
      ch.thumb = abs(ch.thumb);
      for (const d of Object.values(ch.base.directions)) {
        d.image = abs(d.image);
        Object.values(d.hands || {}).forEach((h) => { h.image = abs(h.image); });
        absLegs(d.legs);
      }
      for (const it of ch.items) {
        it.icon = abs(it.icon);
        Object.values(it.images).forEach((im) => { im.src = abs(im.src); absLegs(im.legs); });
      }
    }
    return cat;
  }).catch((err) => { catalogPromise = null; throw err; });
  return catalogPromise;
}

const itemOf = (char, id) => char.items.find((i) => i.id === id);

/* ---------- לבוש: Set של מזהי פריטים ---------- */

// פריט אחד בכל משבצת. פריט שיושב על החיה (parent) מביא אותה איתו.
export function wearItem(char, worn, id) {
  const item = itemOf(char, id);
  const next = new Set(worn);
  if (!item) return next;
  for (const other of worn) if (itemOf(char, other)?.slot === item.slot) next.delete(other);
  next.add(id);
  return item.parent && !next.has(item.parent) ? wearItem(char, next, item.parent) : next;
}

// הורדת החיה מורידה גם את מה שעליה
export function takeOffItem(char, worn, id) {
  const next = new Set(worn);
  next.delete(id);
  for (const item of char.items) if (item.parent === id) next.delete(item.id);
  return next;
}

/* ---------- ציור ---------- */

function makeImg(src) {
  const node = new Image();
  node.src = src;
  node.alt = '';
  node.draggable = false;
  return node;
}

// המלבן של פריט על הקנבס (לפריטים שיושבים עליו)
function boxOf(item, dir, base) {
  const im = item.images[dir];
  const p = item.place[dir];
  const anchor = base.anchors[item.anchor];
  if (!im || !p || !anchor) return null;
  const w = im.size[0] * p.scale;
  const h = im.size[1] * p.scale;
  return { left: anchor[0] + p.dx - im.pivot[0] * w, top: anchor[1] + p.dy - im.pivot[1] * h, w, h };
}

// stage = אלמנט בגודל 1024x1024 (מוקטן ב-CSS transform). מחליף את כל התוכן שלו.
// onItem(node, item) נקרא לכל פריט שצויר - לעמוד הניסיון.
// legs = לצייר את הרגליים כשכבות נפרדות, כדי ש-strideAvatar יוכל להזיז אותן. רק למי שהולך.
export function drawAvatar(stage, char, worn, dir, { hideSlots = [], onItem = null, legs = false } = {}) {
  const base = char.base.directions[dir];
  const items = char.items.filter((i) => worn.has(i.id) && !hideSlots.includes(i.slot));
  const nodes = [];
  // תמונות שכבר על הבמה ממוחזרות: אלמנט חדש לאותה תמונה מהבהב לפריים אחד
  const pool = onItem ? null : (stage.avatarNodes ||= new Map());
  const img = (src, css) => {
    const node = pool?.get(src) || makeImg(src);
    pool?.set(src, node);
    node.style.cssText = `position:absolute;left:0;top:0;max-width:none;${css}`;
    return node;
  };

  // בגד שלם (עליונית): המודל צייר אותה לובשת אותו באותה תנוחה, אז הוא מחליף את הבסיס
  const full = items.find((i) => i.images[dir]?.replacesBase)?.images[dir];
  const moving = { a: [], b: [] };
  const part = (cut, name, z) => { // שכבה שנחתכה: at = המקום שלה על הקנבס, pivots = הנקודה שהרגל מסתובבת סביבה
    if (!cut[name]) return;
    const [x, y] = cut[name].at;
    const pivot = cut.pivots[name];
    const node = img(cut[name].src, `left:${x}px;top:${y}px;z-index:${z};pointer-events:none;`
      + (pivot ? `transform-origin:${pivot[0] - x}px ${pivot[1] - y}px` : ''));
    moving[name]?.push(node);
    nodes.push(node);
  };
  const cut = legs && (full || base).legs;
  if (cut) for (const name of ['under', 'b', 'a', 'over']) part(cut, name, base.z);
  else nodes.push(img(full ? full.src : base.image, `z-index:${base.z}`));

  // שכבת יד: האצבעות מעל הפריט המוחזק, כדי שייראה אחוז ולא מודבק
  for (const [slot, hand] of Object.entries(base.hands || {})) {
    if (items.some((i) => (i.hand || i.slot) === slot)) nodes.push(img(hand.image, `z-index:${hand.z};pointer-events:none`));
  }

  for (const item of items) {
    const im = item.images[dir];
    const p = item.place[dir];
    if (!im || im.replacesBase) continue;
    if (im.layer) { // שכבה בגודל הקנבס המלא שיושבת בדיוק על הבסיס (נעליים, קסדה)
      if (cut && im.legs) for (const name of ['b', 'a']) part(im.legs, name, im.z);
      else nodes.push(img(im.src, `z-index:${im.z};pointer-events:none`));
      continue;
    }
    if (!p) continue;
    let anchor = base.anchors[item.anchor];
    let k = 1;
    if (item.parent) { // קולר: יושב על עוגן של החיה, והגודל יחסי אליה
      const parent = items.find((i) => i.id === item.parent);
      const box = parent && boxOf(parent, dir, base);
      const spot = box && parent.anchors?.[dir]?.[item.anchor];
      if (!spot) continue;
      anchor = [box.left + spot[0] * box.w, box.top + spot[1] * box.h];
      k = parent.place[dir].scale;
    }
    if (!anchor) continue;
    const w = im.size[0] * p.scale * k;
    const h = im.size[1] * p.scale * k;
    const px = im.pivot[0] * w;
    const py = im.pivot[1] * h;
    // flipX סביב ה-pivot עצמו (transform-origin), אז ה-pivot נשאר במקומו
    const node = img(im.src, `width:${w}px;height:${h}px;left:${anchor[0] + p.dx - px}px;top:${anchor[1] + p.dy - py}px;`
      + `z-index:${p.z};transform-origin:${px}px ${py}px;transform:rotate(${p.rot}deg)${im.flipX ? ' scaleX(-1)' : ''};`);
    onItem?.(node, item);
    nodes.push(node);
  }
  stage.replaceChildren(...nodes);
  return cut ? moving : null;
}

/* ---------- הליכה ---------- */

// כמה הרגל מתנופפת (מעלות), מתרוממת, ומתקרבת לצופה; וכמה הגוף יורד (%) ונוטה (מעלות) באמצע הצעד
const WALK = { swing: 11, lift: 0.1, near: 0.04, dip: 1.2, lean: 0.8 };

// תנוחה אחת באמצע צעד. p = 0..1 לאורך הצעד (ב-0 וב-1 הרגליים צמודות), lead = הרגל שיוצאת קדימה,
// size = אורך הצעד (1 = אריח שלם). moving = מה ש-drawAvatar החזיר. host = העוטף של הבמה.
function strideAvatar(host, moving, char, dir, p, lead, size) {
  const open = Math.sin(Math.PI * p) * size;
  const lift = Math.sin(2 * Math.PI * p) * size * WALK.lift; // חצי צעד לכל רגל
  const ahead = char.facing[dir] === 'right' ? -1 : 1; // לאן "קדימה" בציור המקורי, לפני תמונת ראי
  const near = dir === 'front' ? WALK.near : -WALK.near; // בחזית צועדים אל הצופה
  const pose = (nodes, way, up) => {
    for (const node of nodes) node.style.transform = `rotate(${way * ahead * WALK.swing * open}deg) scaleY(${1 + way * near * open - Math.max(0, up)})`;
  };
  pose(moving[lead], 1, lift);
  pose(moving[lead === 'a' ? 'b' : 'a'], -1, -lift);
  host.style.transform = `translateY(${WALK.dip * open}%) rotate(${-ahead * WALK.lean * open}deg)`;
}

// עוטף: יוצר בתוך host במה של 1024 שמוקטנת לרוחב שלו. מחזיר { draw(worn, dir, opts), stride(p, lead, size) }.
// stride עובד רק אחרי draw עם legs: true, ורק לדמות שיש לה שכבות רגליים (walks). אחרת הוא לא עושה כלום.
export function mountAvatar(host, char) {
  const stage = document.createElement('div');
  stage.style.cssText = `position:absolute;left:0;top:0;width:${CANVAS}px;height:${CANVAS}px;transform-origin:0 0;direction:ltr`;
  host.replaceChildren(stage);
  const fit = () => { stage.style.transform = `scale(${host.clientWidth / CANVAS})`; };
  new ResizeObserver(fit).observe(host);
  fit();
  let drawn = null;
  return {
    stage,
    draw(worn, dir, opts) { drawn = { dir, moving: drawAvatar(stage, char, worn, dir, opts) }; },
    get walks() { return Boolean(drawn?.moving); },
    stride(p, lead = 'a', size = 1) { if (drawn?.moving) strideAvatar(host, drawn.moving, char, drawn.dir, p, lead, size); },
  };
}
