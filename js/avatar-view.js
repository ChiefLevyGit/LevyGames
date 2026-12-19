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
    for (const ch of cat.characters) {
      ch.thumb = abs(ch.thumb);
      for (const d of Object.values(ch.base.directions)) {
        d.image = abs(d.image);
        Object.values(d.hands || {}).forEach((h) => { h.image = abs(h.image); });
      }
      for (const it of ch.items) {
        it.icon = abs(it.icon);
        Object.values(it.images).forEach((im) => { im.src = abs(im.src); });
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
export function drawAvatar(stage, char, worn, dir, { hideSlots = [], onItem = null } = {}) {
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
  const full = items.find((i) => i.images[dir]?.replacesBase);
  nodes.push(img(full ? full.images[dir].src : base.image, `z-index:${base.z}`));

  // שכבת יד: האצבעות מעל הפריט המוחזק, כדי שייראה אחוז ולא מודבק
  for (const [slot, hand] of Object.entries(base.hands || {})) {
    if (items.some((i) => (i.hand || i.slot) === slot)) nodes.push(img(hand.image, `z-index:${hand.z};pointer-events:none`));
  }

  for (const item of items) {
    const im = item.images[dir];
    const p = item.place[dir];
    if (!im || im.replacesBase) continue;
    if (im.layer) { // שכבה בגודל הקנבס המלא שיושבת בדיוק על הבסיס (נעליים, קסדה)
      nodes.push(img(im.src, `z-index:${im.z};pointer-events:none`));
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
}

// עוטף: יוצר בתוך host במה של 1024 שמוקטנת לרוחב שלו. מחזיר { draw(worn, dir, opts) }.
export function mountAvatar(host, char) {
  const stage = document.createElement('div');
  stage.style.cssText = `position:absolute;left:0;top:0;width:${CANVAS}px;height:${CANVAS}px;transform-origin:0 0;direction:ltr`;
  host.replaceChildren(stage);
  const fit = () => { stage.style.transform = `scale(${host.clientWidth / CANVAS})`; };
  new ResizeObserver(fit).observe(host);
  fit();
  return { stage, draw: (worn, dir, opts) => drawAvatar(stage, char, worn, dir, opts) };
}
