// הלוח: ציור איזומטרי של שלב, והאנימציה של כל צעד. לא מכיר תוכנית, שמירה או מטבעות.
//
// יחידת המידה היא רוחב אריח (--tw). כל המיקומים ב-CSS יחסיים אליו, ולכן שינוי גודל מסך
// משנה משתנה אחד. ציר x של הרשת (E) יורד ימינה על המסך, ציר y (S) יורד שמאלה.
// לכן 4 הכיוונים הם 4 אלכסונים, ושני ציורים (חזית, גב) ותמונת ראי שלהם מספיקים לכולם.
//
// --k הוא חצי הגובה של אריח (ביחידות רוחב): 0.25 = איזומטרי 2:1 רגיל, גבוה יותר = מבט יותר מלמעלה.
// בטלפון לאורך הרוחב הוא הגבול ויש גובה פנוי, אז k גדל והאריחים נעשים גבוהים וקריאים יותר.
//
// מבט: spin = כמה רבעי סיבוב הלוח מסובב על המסך (עם כיוון השעון). הרשת עצמה לא מסתובבת:
// כל מה שתלוי בכיוון על המסך עובר דרך ground() ו-onScreen(), והשלב והצעדים לא יודעים מזה.

import { mountAvatar } from '../../../js/avatar-view.js?v=2';
import { DELTA } from './engine.js?v=1';

const K_MIN = 0.25;
const K_MAX = 0.36;
const K_TOP = 0.42; // הכי מלמעלה שאפשר. הציורים *-top.webp מצוירים בדיוק לזווית הזאת
const K_SWAP = 0.385; // מכאן ומעלה האבן מצוירת במבט מלמעלה
const SPIN_MS = 280;
const STEP_MS = 520; // אריח אחד
const BUMP = 0.2; // כמה מתקרבים (באריחים) למה שחוסם את הדרך
const HEAD = 1.3; // מקום מעל הלוח לדמות שעומדת באריח האחורי
const BASE = 0.2; // עובי הבמה
const PET_SLOTS = ['pet', 'petHead', 'petNeck']; // החיה רחבה מאריח, אז היא מחכה למסך הניצחון
const SCREEN = { // כיוון ברשת -> איזה ציור ולאיזה צד הוא פונה על המסך
  E: { view: 'front', side: 'right' }, S: { view: 'front', side: 'left' },
  N: { view: 'back', side: 'right' }, W: { view: 'back', side: 'left' },
};
const TURN = { N: 0, E: 90, S: 180, W: 270 };
const DIRS = ['N', 'E', 'S', 'W'];
// w = רוחב באריחים, b = כמה הקצה התחתון נמוך ממרכז האריח כש-k = 0.25 (b שלילי = מרחף)
const SPRITES = {
  wall: { w: 0.94, b: 0.245 }, 'wall-torch': { w: 0.94, b: 0.245 }, well: { w: 0.84, b: 0.25 },
  gate: { w: 0.8, b: 0.19 }, coin: { w: 0.36, b: -0.12 },
  fox: { w: 0.78, b: 0.18 }, bear: { w: 0.68, b: 0.2 }, frog: { w: 0.58, b: 0.17 },
  hedgehog: { w: 0.62, b: 0.17 }, owl: { w: 0.62, b: 0.19 },
};

const STONE = ['wall', 'wall-torch', 'well']; // מלמעלה רואים את האבן נמוכה, אז יש לה ציור נוסף
const imgUrl = (name) => new URL(`../img/${name}.webp?v=3`, import.meta.url).href;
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
    this.spin = 0; // שבר רק בזמן האנימציה
    this.spinTo = 0;
    this.fromAbove = false;
    this.wantK = null; // null = הזווית שהכי מתאימה למסך
    this.lead = 'a'; // הרגל שיצאה קדימה בצעד האחרון
    this.onDrag = () => {}; // נקרא כשמתחילים לגרור
    this.preload = [...STONE.map((name) => `${name}-top`), 'gate-open'].map((name) => Object.assign(new Image(), { src: imgUrl(name) })); // שההחלפה לא תהבהב
    new ResizeObserver(() => this.fit()).observe(host);
    this.wireDrag();
  }

  // avatar = { char, worn } מהחנות, או null אם האווטרים לא נטענו (אז אמוג'י, והמשחק עובד)
  setAvatar(avatar) { this.avatar = avatar; }

  fit() {
    if (!this.level) return;
    const side = this.level.width + this.level.height; // סיבוב ברבעים לא משנה את הרוחב והגובה על המסך
    const air = HEAD + BASE + 0.08;
    const low = this.wantK ?? K_MIN;
    const tw = Math.floor(Math.min(
      this.host.clientWidth / (side / 2 + 0.08),
      this.host.clientHeight / (side * low + air),
      230,
    ));
    this.k = this.wantK ?? Math.max(low, Math.min(K_MAX, (this.host.clientHeight / tw - air) / side)); // הגובה שנשאר הולך לאריחים
    this.root.style.setProperty('--tw', `${tw}px`);
    this.root.style.setProperty('--k', this.k.toFixed(4));
    this.drawGround();
  }

  // נקודה ברשת (0,0 = מרכז האריח הראשון) -> מקום על הקרקע אחרי הסיבוב, ביחס למרכז הלוח
  ground(x, y) {
    const cos = Math.cos(this.spin * Math.PI / 2);
    const sin = Math.sin(this.spin * Math.PI / 2);
    const dx = x + 0.5 - this.level.width / 2;
    const dy = y + 0.5 - this.level.height / 2;
    const round = (n) => Math.round(n * 1e4) / 1e4; // cos(90°) הוא לא בדיוק 0
    return { x: round(dx * cos - dy * sin), y: round(dx * sin + dy * cos) };
  }

  // כמה האריח קרוב לצופה. קובע מי מסתיר את מי
  depth(x, y) {
    const g = this.ground(x, y);
    return g.x + g.y + (this.level.width + this.level.height) / 2 - 1;
  }

  // לאיזה כיוון על המסך פונה כיוון ברשת
  onScreen(dir) { return SCREEN[DIRS[(((DIRS.indexOf(dir) + Math.round(this.spin)) % 4) + 4) % 4]]; }

  // מרכז אריח + b. תלוי ב---k, אז שינוי גודל מסך לא מחייב למקם מחדש
  place(node, x, y, b = 0) {
    const g = this.ground(x, y);
    const half = (this.level.width + this.level.height) / 2;
    node.style.left = `calc(var(--tw) * ${half / 2 + (g.x - g.y) / 2})`;
    node.style.top = `calc(var(--tw) * (${HEAD + Math.min(0, b)} + ${half + g.x + g.y + Math.max(0, b) * 4} * var(--k)))`;
  }

  /* ---------- מבט: סיבוב וזווית ---------- */

  // מחליק לרבע הסיבוב to. הציורים דו-ממדיים ונכונים רק ברבעים, אז הלוח לא נשאר באמצע
  rotateTo(to) {
    this.spinTo = to;
    cancelAnimationFrame(this.spinFrame);
    const from = this.spin;
    const start = performance.now();
    const frame = (now) => {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - start) / SPIN_MS));
      this.spin = t < 1 ? from + (to - from) * (1 - (1 - t) ** 3) : to;
      if (t < 1) this.spinFrame = requestAnimationFrame(frame);
      else this.spin = this.spinTo = ((to % 4) + 4) % 4;
      this.drawSpin();
    };
    this.spinFrame = requestAnimationFrame(frame);
  }

  art(name) { return imgUrl(this.fromAbove && STONE.includes(name) ? `${name}-top` : name); }

  // k = זווית הראייה שהיא בחרה. נשארת גם בשלב הבא
  tiltTo(k) {
    this.wantK = Math.max(K_MIN, Math.min(K_TOP, k));
    const above = this.wantK > K_SWAP;
    if (above !== this.fromAbove) {
      this.fromAbove = above;
      this.root.classList.toggle('from-above', above);
      for (const { node, name } of this.sprites) if (STONE.includes(name)) node.firstChild.src = this.art(name);
    }
    this.fit();
  }

  // אצבע (או עכבר) על הלוח: לצדדים מסובבת, למעלה ולמטה משנה זווית. כשעוזבים הלוח ננעל על הצד הקרוב
  wireDrag() {
    let drag = null;
    this.host.addEventListener('pointerdown', (e) => {
      if (drag || e.button !== 0 || !this.level) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null };
    });
    this.host.addEventListener('pointermove', (e) => {
      if (e.pointerId !== drag?.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.axis) { // נגיעה רועדת של ילדה היא לא גרירה. הכיוון הראשון קובע, כדי שסיבוב לא ישנה גם זווית
        if (Math.hypot(dx, dy) < 8) return;
        cancelAnimationFrame(this.spinFrame);
        Object.assign(drag, { axis: Math.abs(dx) > Math.abs(dy) ? 'spin' : 'tilt', x: e.clientX, y: e.clientY, spin: this.spin, k: this.k });
        this.host.setPointerCapture(e.pointerId);
        this.host.classList.add('dragging');
        this.onDrag();
        return;
      }
      if (drag.axis === 'tilt') { this.tiltTo(drag.k + dy * 0.0012); return; }
      this.spin = drag.spin - dx / Math.min(240, this.host.clientWidth * 0.5); // חצי מסך = רבע סיבוב. הצד הקרוב הולך עם האצבע
      this.drawSpin();
    });
    const end = (e) => {
      if (e.pointerId !== drag?.id) return;
      if (drag.axis === 'spin') {
        const turned = this.spin - drag.spin;
        const near = Math.round(this.spin);
        const flick = Math.abs(turned) > 0.18 && near === Math.round(drag.spin); // גם החלקה קצרה מסובבת
        this.rotateTo(flick ? near + Math.sign(turned) : near);
      }
      drag = null;
      this.host.classList.remove('dragging');
    };
    this.host.addEventListener('pointerup', end);
    this.host.addEventListener('pointercancel', end);
    // בלי זה כרום רואה בגרירה מהירה החלקה, ובולע את ההקשה הראשונה שאחריה
    this.host.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }

  drawSpin() {
    this.drawGround();
    for (const { node, x, y, b } of this.sprites) {
      this.place(node, x, y, b);
      node.style.zIndex = String(10 + Math.round(this.depth(x, y) * 10));
    }
    this.put(...this.heroAt);
    this.faceView(this.dir);
  }

  load(level) {
    this.level = level;
    cancelAnimationFrame(this.spinFrame);
    this.spin = 0; // שלב חדש נפתח מהצד הרגיל
    this.spinTo = 0;
    this.sprites = [];
    const { width: w, height: h } = level;
    this.root.replaceChildren();
    this.root.style.cssText = `width:calc(var(--tw) * ${(w + h) / 2});height:calc(var(--tw) * (${HEAD + BASE} + ${w + h} * var(--k)))`;
    this.root.insertAdjacentHTML('beforeend', '<svg class="base" aria-hidden="true"></svg>');

    const middle = `left:50%;top:calc(var(--tw) * (${HEAD} + ${(w + h) / 2} * var(--k)));width:calc(var(--tw) * ${w});height:calc(var(--tw) * ${h});`;
    const floor = div('floor', this.root);
    floor.style.cssText = `${middle}grid-template-columns:repeat(${w}, var(--tw))`;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const tile = div(`tile${(x + y) % 2 ? ' alt' : ''}`, floor);
        tile.style.backgroundPosition = `${((x * 2 + y) % 3) * 50}% ${((y * 2 + x) % 3) * 50}%`;
      }
    }
    const marks = div('floor marks', this.root); // אותה זווית כמו הרצפה, אבל מעל הכול: חומה לא מסתירה את החץ
    marks.style.cssText = middle;
    this.arrow = div('arrow', marks);
    this.fit();

    this.coins = new Map(level.stars.map((s) => [`${s.x},${s.y}`, this.sprite('coin', s.x, s.y)]));
    this.things = new Map(level.obstacles.map((o, i) => {
      const name = { pit: 'well', animal: o.variant }[o.type] || (i % 3 === 1 ? 'wall-torch' : 'wall');
      return [`${o.x},${o.y}`, this.sprite(name, o.x, o.y)];
    }));
    this.gate = this.sprite('gate', level.battery.x, level.battery.y);

    this.hero = div('hero', this.root);
    this.body = div('hero-body', this.hero);
    this.views = null;
    this.figures = [];
    if (this.avatar) {
      this.views = {};
      for (const view of ['front', 'back']) {
        this.views[view] = div('hero-view', this.body);
        const figure = mountAvatar(this.views[view], this.avatar.char);
        figure.draw(this.avatar.worn, view, { hideSlots: PET_SLOTS, legs: true });
        this.figures.push(figure);
      }
    } else div('hero-emoji', this.body).textContent = '🧙‍♀️';
    this.reset();
  }

  // הרצפה, וצד הבמה: פאות האבן שפונות אל הצופה
  drawGround() {
    const { k, level: { width: w, height: h } } = this;
    const cos = Math.cos(this.spin * Math.PI / 2);
    const sin = Math.sin(this.spin * Math.PI / 2);
    const matrix = [(cos - sin) / 2, (cos + sin) * k, -(cos + sin) / 2, (cos - sin) * k].map((n) => n.toFixed(5));
    for (const floor of this.root.querySelectorAll('.floor')) floor.style.transform = `matrix(${matrix}, 0, 0) translate(-50%, -50%)`;

    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => {
      const g = this.ground(x - 0.5, y - 0.5);
      return [(w + h) / 4 + (g.x - g.y) / 2, HEAD + ((w + h) / 2 + g.x + g.y) * k];
    });
    const pt = ([x, y], dy = 0) => `${(x * 100).toFixed(1)},${((y + dy) * 100).toFixed(1)}`;
    const svg = this.root.querySelector('.base');
    svg.setAttribute('viewBox', `0 0 ${(w + h) * 50} ${((w + h) * k + HEAD + BASE) * 100}`);
    svg.innerHTML = corners.map((b, i) => {
      const a = corners[(i + 1) % 4];
      if (a[0] >= b[0] - 0.001) return ''; // פאה אחורית
      const cls = a[1] < b[1] ? 'lit' : 'dim';
      return `<polygon class="${cls}" points="${pt(a)} ${pt(b)} ${pt(b, BASE)} ${pt(a, BASE)}"/>`
        + `<polyline points="${pt(a, BASE / 2)} ${pt(b, BASE / 2)}"/>`;
    }).join('');
  }

  sprite(name, x, y) {
    const { w, b } = SPRITES[name];
    const node = div(`sprite s-${name}`, this.root);
    node.style.width = `calc(var(--tw) * ${w})`;
    node.style.zIndex = String(10 + Math.round(this.depth(x, y) * 10));
    const img = new Image();
    img.src = this.art(name);
    img.alt = '';
    img.draggable = false;
    node.append(img);
    this.place(node, x, y, b);
    this.sprites.push({ node, name, x, y, b });
    return node;
  }

  reset() {
    this.epoch = (this.epoch || 0) + 1; // עוצר צעד שעוד באוויר: הוא שייך ללוח הקודם
    const { start } = this.level;
    this.body.className = 'hero-body';
    this.walked = { end: -1e9, frame: 0 };
    this.put(start.x, start.y);
    this.stride(0);
    this.face(start.dir, start.x, start.y);
    this.coins.forEach((c) => c.classList.remove('taken'));
    this.gate.classList.remove('open');
    this.gate.firstChild.src = imgUrl('gate');
  }

  // x,y יכולים להיות באמצע צעד. z = פונקציה ולא מספר: אם הלוח מסתובב באמצע, הסדר מחושב מחדש
  put(x, y, z = () => this.depth(x, y)) {
    this.heroAt = [x, y, z];
    this.place(this.hero, x, y, 0.133);
    this.hero.style.zIndex = String(15 + Math.round(z() * 10));
  }

  // שני הציורים זזים יחד, אז אם הלוח מסתובב באמצע צעד ההליכה ממשיכה מאותה תנוחה
  stride(p, size = 1) {
    if (reduced.matches) return;
    for (const figure of this.figures) figure.stride(p, this.lead, size);
  }

  // הולכת ל-(x,y). מחזיר false אם עברו שלב או איפסו באמצע.
  // walked = מתי הצעד האחרון נגמר, והשעה של הפריים שבו זה קרה. הצעד הבא ממשיך מאותו רגע, בלי עצירה
  walk(x, y, time, z) {
    const { epoch, heroAt: [fromX, fromY] } = this;
    const ms = reduced.matches ? Math.min(time, 120) : time;
    const size = Math.sqrt(Math.hypot(x - fromX, y - fromY)); // צעד קצר = רגליים פחות פתוחות
    const next = performance.now() - this.walked.end < 100; // גם אם הפריים האחרון איחר
    const now = next ? this.walked.frame : performance.now();
    const start = next ? this.walked.end : now;
    this.lead = this.lead === 'a' ? 'b' : 'a';
    if (!this.figures.some((f) => f.walks)) this.pulse('walk'); // אמוג'י, או דמות בלי שכבות רגליים
    return new Promise((done) => {
      const frame = (t) => {
        if (epoch !== this.epoch) { done(false); return; }
        const p = Math.max(0, Math.min(1, (t - start) / ms));
        this.put(fromX + (x - fromX) * p, fromY + (y - fromY) * p, z);
        this.stride(p, size);
        if (p < 1) { requestAnimationFrame(frame); return; }
        this.walked = { end: start + ms, frame: t };
        done(true);
      };
      frame(now);
    });
  }

  face(dir, x, y) {
    this.arrow.classList.remove('off');
    this.arrow.style.transform = `translate(calc(var(--tw) * ${x}), calc(var(--tw) * ${y})) rotate(${TURN[dir]}deg)`;
    this.faceView(dir);
  }

  faceView(dir) {
    this.dir = dir;
    if (!this.views) return;
    const { view, side } = this.onScreen(dir);
    for (const [name, node] of Object.entries(this.views)) {
      node.classList.toggle('on', name === view);
      node.classList.toggle('flip', this.avatar.char.facing[name] !== side);
    }
  }

  // מנפיש צעד אחד של הסימולציה. נפתר כשהצעד נגמר.
  async step({ event, from, to, collectedStar }) {
    if (event === 'turn') {
      this.face(to.dir, to.x, to.y);
      this.pulse('hop');
      return wait(330);
    }
    const { dx, dy } = DELTA[from.dir];
    const near = () => this.depth(from.x, from.y);
    const front = () => Math.max(near(), this.depth(to.x, to.y)); // בזמן תנועה הדמות מעל שני האריחים
    if (event === 'move' || event === 'fall_pit') {
      this.arrow.classList.add('off');
      if (!await this.walk(to.x, to.y, STEP_MS, front)) return undefined;
      this.put(to.x, to.y);
      if (event === 'fall_pit') {
        this.pulse('fall');
        return wait(700);
      }
      this.face(to.dir, to.x, to.y);
      if (collectedStar) this.coins.get(collectedStar).classList.add('taken');
      return undefined;
    }
    if (event === 'win') { // נעצרת לפני השער ולא עליו
      this.arrow.classList.add('off');
      if (!await this.walk(from.x + dx * 0.4, from.y + dy * 0.4, 300, () => near() + (this.depth(to.x, to.y) > near() ? 0 : -0.5))) return undefined;
      this.gate.firstChild.src = imgUrl('gate-open');
      this.gate.classList.add('open');
      return wait(250);
    }
    // התנגשות: מתקרבים, נתקלים, חוזרים
    if (!await this.walk(from.x + dx * BUMP, from.y + dy * BUMP, 260, near)) return undefined;
    const thing = this.things.get(`${to.x},${to.y}`);
    if (thing) {
      thing.classList.remove('nudge');
      void thing.offsetWidth;
      thing.classList.add('nudge');
    }
    if (!await this.walk(from.x, from.y, 260, near)) return undefined;
    return wait(170);
  }

  pulse(name) {
    this.body.className = 'hero-body';
    void this.body.offsetWidth;
    this.body.classList.add(name);
  }

  // המטבע שקופץ מעל השער, עם הסכום שנכנס לארנק
  async prize(amount) {
    const { x, y } = this.level.battery;
    const coin = div('prize', this.root);
    div('prize-coin', coin);
    div('prize-sum', coin).textContent = `+${amount}`;
    this.place(coin, x, y, -0.72);
    await wait(1500);
    coin.remove();
  }

  cheer() { this.pulse('cheer'); }
}
