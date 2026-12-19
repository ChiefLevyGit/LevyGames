// הלוח: ציור איזומטרי של שלב, והאנימציה של כל צעד. לא מכיר תוכנית, שמירה או מטבעות.
//
// יחידת המידה היא רוחב אריח (--tw). כל המיקומים ב-CSS יחסיים אליו, ולכן שינוי גודל מסך
// משנה משתנה אחד. ציר x של הרשת (E) יורד ימינה על המסך, ציר y (S) יורד שמאלה.
// לכן 4 הכיוונים הם 4 אלכסונים, ושני ציורים (חזית, גב) ותמונת ראי שלהם מספיקים לכולם.
//
// --k הוא חצי הגובה של אריח (ביחידות רוחב): 0.25 = איזומטרי 2:1 רגיל, גבוה יותר = מבט יותר מלמעלה.
// בטלפון לאורך הרוחב הוא הגבול ויש גובה פנוי, אז k גדל והאריחים נעשים גבוהים וקריאים יותר.

import { mountAvatar } from '../../../js/avatar-view.js?v=1';
import { DELTA } from './engine.js?v=1';

const K_MIN = 0.25;
const K_MAX = 0.36;
const HEAD = 1.3; // מקום מעל הלוח לדמות שעומדת באריח האחורי
const BASE = 0.2; // עובי הבמה
const PET_SLOTS = ['pet', 'petHead', 'petNeck']; // החיה רחבה מאריח, אז היא מחכה למסך הניצחון
const SCREEN = { // כיוון ברשת -> איזה ציור ולאיזה צד הוא פונה על המסך
  E: { view: 'front', side: 'right' }, S: { view: 'front', side: 'left' },
  N: { view: 'back', side: 'right' }, W: { view: 'back', side: 'left' },
};
const TURN = { N: 0, E: 90, S: 180, W: 270 };
// w = רוחב באריחים, b = כמה הקצה התחתון נמוך ממרכז האריח כש-k = 0.25 (b שלילי = מרחף)
const SPRITES = {
  wall: { w: 0.94, b: 0.245 }, 'wall-torch': { w: 0.94, b: 0.245 }, well: { w: 0.84, b: 0.25 },
  chest: { w: 0.7, b: 0.2 }, coin: { w: 0.42, b: -0.1 },
  fox: { w: 0.78, b: 0.18 }, bear: { w: 0.68, b: 0.2 }, frog: { w: 0.58, b: 0.17 },
  hedgehog: { w: 0.62, b: 0.17 }, owl: { w: 0.62, b: 0.19 },
};

const imgUrl = (name) => new URL(`../img/${name}.webp?v=2`, import.meta.url).href;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => { setTimeout(r, reduced.matches ? Math.min(ms, 120) : ms); });
const div = (className, parent) => {
  const node = document.createElement('div');
  node.className = className;
  parent?.append(node);
  return node;
};

export class Board {
  constructor(host) {
    this.host = host;
    this.root = div('board', host);
    new ResizeObserver(() => this.fit()).observe(host);
  }

  // avatar = { char, worn } מהחנות, או null אם האווטרים לא נטענו (אז אמוג'י, והמשחק עובד)
  setAvatar(avatar) { this.avatar = avatar; }

  fit() {
    if (!this.level) return;
    const side = this.level.width + this.level.height;
    const air = HEAD + BASE + 0.08;
    const tw = Math.floor(Math.min(
      this.host.clientWidth / (side / 2 + 0.08),
      this.host.clientHeight / (side * K_MIN + air),
      230,
    ));
    const k = Math.max(K_MIN, Math.min(K_MAX, (this.host.clientHeight / tw - air) / side)); // הגובה שנשאר הולך לאריחים
    this.root.style.setProperty('--tw', `${tw}px`);
    this.root.style.setProperty('--k', k.toFixed(4));
    this.drawBase(this.level.width, this.level.height, k);
  }

  // מרכז אריח + b. תלוי ב---k, אז שינוי גודל מסך לא מחייב למקם מחדש
  place(node, x, y, b = 0) {
    const deep = x + y + 1 + Math.max(0, b) * 4;
    node.style.left = `calc(var(--tw) * ${this.level.height / 2 + (x - y) / 2})`;
    node.style.top = `calc(var(--tw) * (${HEAD + Math.min(0, b)} + ${deep} * var(--k)))`;
  }

  load(level) {
    this.level = level;
    const { width: w, height: h } = level;
    this.root.replaceChildren();
    this.root.style.cssText = `width:calc(var(--tw) * ${(w + h) / 2});height:calc(var(--tw) * (${HEAD + BASE} + ${w + h} * var(--k)))`;
    this.root.insertAdjacentHTML('beforeend', '<svg class="base" aria-hidden="true"></svg>');
    this.fit();

    const corner = `left:calc(var(--tw) * ${h / 2});top:calc(var(--tw) * ${HEAD});`;
    const floor = div('floor', this.root);
    floor.style.cssText = `${corner}grid-template-columns:repeat(${w}, var(--tw))`;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const tile = div(`tile${(x + y) % 2 ? ' alt' : ''}`, floor);
        tile.style.backgroundPosition = `${((x * 2 + y) % 3) * 50}% ${((y * 2 + x) % 3) * 50}%`;
      }
    }
    const marks = div('floor marks', this.root); // אותה זווית כמו הרצפה, אבל מעל הכול: חומה לא מסתירה את החץ
    marks.style.cssText = corner;
    this.arrow = div('arrow', marks);

    this.coins = new Map(level.stars.map((s) => [`${s.x},${s.y}`, this.sprite('coin', s.x, s.y)]));
    this.things = new Map(level.obstacles.map((o, i) => {
      const name = { pit: 'well', animal: o.variant }[o.type] || (i % 3 === 1 ? 'wall-torch' : 'wall');
      return [`${o.x},${o.y}`, this.sprite(name, o.x, o.y)];
    }));
    this.chest = this.sprite('chest', level.battery.x, level.battery.y);

    this.hero = div('hero', this.root);
    this.body = div('hero-body', this.hero);
    this.views = null;
    if (this.avatar) {
      this.views = {};
      for (const view of ['front', 'back']) {
        this.views[view] = div('hero-view', this.body);
        mountAvatar(this.views[view], this.avatar.char).draw(this.avatar.worn, view, { hideSlots: PET_SLOTS });
      }
    } else div('hero-emoji', this.body).textContent = '🧙‍♀️';
    this.reset();
  }

  // הצד של הבמה: שתי פאות אבן שרואים מלמטה
  drawBase(w, h, k) {
    const left = [0, HEAD + h * k];
    const bottom = [w / 2, HEAD + (w + h) * k];
    const right = [(w + h) / 2, HEAD + w * k];
    const pt = ([x, y], dy = 0) => `${x * 100},${(y + dy) * 100}`;
    const side = (a, b, cls) => `<polygon class="${cls}" points="${pt(a)} ${pt(b)} ${pt(b, BASE)} ${pt(a, BASE)}"/>`
      + `<polyline points="${pt(a, BASE / 2)} ${pt(b, BASE / 2)}"/>`;
    const svg = this.root.querySelector('.base');
    svg.setAttribute('viewBox', `0 0 ${(w + h) * 50} ${((w + h) * k + HEAD + BASE) * 100}`);
    svg.innerHTML = side(left, bottom, 'lit') + side(bottom, right, 'dim');
  }

  sprite(name, x, y) {
    const { w, b } = SPRITES[name];
    const node = div(`sprite s-${name}`, this.root);
    node.style.width = `calc(var(--tw) * ${w})`;
    node.style.zIndex = String(10 + (x + y) * 10);
    const img = new Image();
    img.src = imgUrl(name);
    img.alt = '';
    img.draggable = false;
    node.append(img);
    this.place(node, x, y, b);
    return node;
  }

  reset() {
    this.epoch = (this.epoch || 0) + 1; // עוצר צעד שעוד באוויר: הוא שייך ללוח הקודם
    const { start } = this.level;
    this.hero.className = 'hero still';
    this.body.className = 'hero-body';
    this.put(start.x, start.y);
    this.face(start.dir, start.x, start.y);
    this.coins.forEach((c) => c.classList.remove('taken'));
    this.chest.classList.remove('open');
    this.chest.firstChild.src = imgUrl('chest');
    void this.hero.offsetWidth; // בלי זה החזרה להתחלה מונפשת
    this.hero.classList.remove('still');
  }

  put(x, y, z = x + y) {
    this.place(this.hero, x, y, 0.133);
    this.hero.style.zIndex = String(15 + Math.round(z * 10));
  }

  face(dir, x, y) {
    const { view, side } = SCREEN[dir];
    this.arrow.classList.remove('off');
    this.arrow.style.transform = `translate(calc(var(--tw) * ${x}), calc(var(--tw) * ${y})) rotate(${TURN[dir]}deg)`;
    if (!this.views) return;
    for (const [name, node] of Object.entries(this.views)) {
      node.classList.toggle('on', name === view);
      node.classList.toggle('flip', this.avatar.char.facing[name] !== side);
    }
  }

  // מנפיש צעד אחד של הסימולציה. נפתר כשהצעד נגמר.
  async step({ event, from, to, collectedStar }) {
    const { epoch } = this;
    const stale = () => epoch !== this.epoch;
    if (event === 'turn') {
      this.face(to.dir, to.x, to.y);
      this.pulse('hop');
      return wait(330);
    }
    const { dx, dy } = DELTA[from.dir];
    const front = Math.max(from.x + from.y, to.x + to.y); // בזמן תנועה הדמות מעל שני האריחים
    if (event === 'move' || event === 'fall_pit') {
      this.put(to.x, to.y, front);
      this.arrow.classList.add('off');
      this.pulse('walk');
      await wait(430);
      if (stale()) return undefined;
      this.put(to.x, to.y);
      if (event === 'fall_pit') {
        this.pulse('fall');
        return wait(700);
      }
      this.face(to.dir, to.x, to.y);
      if (collectedStar) this.coins.get(collectedStar).classList.add('taken');
      return wait(60);
    }
    if (event === 'win') { // נעצרת ליד התיבה ולא עליה
      this.put(from.x + dx * 0.4, from.y + dy * 0.4, from.x + from.y + (dx + dy > 0 ? 0 : -0.5));
      this.arrow.classList.add('off');
      this.pulse('walk');
      await wait(430);
      if (stale()) return undefined;
      this.chest.firstChild.src = imgUrl('chest-open');
      this.chest.classList.add('open');
      return wait(250);
    }
    // התנגשות: מתקרבים, נתקלים, חוזרים
    this.put(from.x + dx * 0.28, from.y + dy * 0.28, from.x + from.y);
    await wait(260);
    if (stale()) return undefined;
    const thing = this.things.get(`${to.x},${to.y}`);
    if (thing) {
      thing.classList.remove('nudge');
      void thing.offsetWidth;
      thing.classList.add('nudge');
    }
    this.put(from.x, from.y);
    return wait(430);
  }

  pulse(name) {
    this.body.className = 'hero-body';
    void this.body.offsetWidth;
    this.body.classList.add(name);
  }

  // מטבעות שקופצים מהתיבה: אחד לכל מטבע שנכנס לארנק
  async burst(count) {
    const { x, y } = this.level.battery;
    for (let i = 0; i < count; i += 1) {
      const c = div('fly', this.root);
      const dx = (((i * 0.618) % 1) - 0.5) * 1.8;
      const dy = -0.9 - ((i * 0.37) % 0.7);
      c.style.cssText = `--dx:${dx};--dy:${dy};animation-delay:${i * 60}ms`;
      this.place(c, x, y, -0.15);
      c.addEventListener('animationend', () => c.remove());
    }
    return wait(count ? 900 + count * 60 : 350);
  }

  cheer() { this.pulse('cheer'); }
}
