/**
 * תיבת אוצר מהתמונות של אלעד (לוח הקונספט של Gemini), כספרייט שפונה למצלמה:
 *   עץ (סגורה)              - כל התיבות בהתחלה
 *   זהב → זהב פתוחה         - תשובה נכונה: הופכת לזהב, נפתחת עם זוהר ומטבעות
 *   אפורה → אפורה פתוחה     - תשובה שגויה: הופכת לאפורה, ערפל ירוק, שוקעת
 *
 * game-feel: כל החלפת תמונה מלווה ב"פופ" (כיווץ-מתיחה עם overshoot), כדי
 * שההחלפה תיראה כמו תנועה ולא כמו הבהוב. במנוחה התיבה "נושמת" קלות.
 *
 * המספר: שלט קלף על חזית התיבה, תמיד פונה למצלמה ותמיד מעל הכל.
 */
import * as THREE from 'three';
import { CHEST } from '../game/constants.ts';
import { aspect, blobShadow, sprite, type SpriteKey } from './sprites.ts';

/** רוחב התיבה במסך (יחידות עולם). הטביעה לדריכה היא CHEST.width × CHEST.depth. */
const VISUAL_W = 3.0;

type Anim =
  | { kind: 'spawn'; t: number; delay: number }
  | { kind: 'hop'; t: number; from: THREE.Vector3; to: THREE.Vector3 }
  | { kind: 'win'; t: number; opened: boolean }
  | { kind: 'sink'; t: number; opened: boolean }
  | { kind: 'vanish'; t: number }
  | null;

const plaqueCache = new Map<number, THREE.CanvasTexture>();
function plaqueTexture(value: number): THREE.CanvasTexture {
  const hit = plaqueCache.get(value);
  if (hit) return hit;
  const w = 256;
  const h = 176;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.roundRect(14, 18, w - 24, h - 26, 34);
  g.fill();
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#fff8e6');
  grad.addColorStop(1, '#f1dfb4');
  g.fillStyle = grad;
  g.strokeStyle = '#5b3a1e';
  g.lineWidth = 9;
  g.beginPath();
  g.roundRect(10, 8, w - 24, h - 26, 30);
  g.fill();
  g.stroke();
  const text = String(value);
  g.fillStyle = '#1f2a3d';
  g.font = `900 ${text.length >= 3 ? 96 : 118}px Rubik, "Arial Rounded MT Bold", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, (w - 14) / 2 + 2, (h - 18) / 2 + 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  plaqueCache.set(value, tex);
  return tex;
}

const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** "פופ": מתחיל מכווץ/מתוח ומתייצב ב-1 עם overshoot. 0..1 → [sx, sy] */
function pop(p: number, amount = 0.22): [number, number] {
  const e = Math.exp(-6 * p) * Math.cos(p * Math.PI * 3.2); // קפיץ דועך
  return [1 + amount * e * 0.7, 1 - amount * e];
}

export class TreasureChest {
  readonly root = new THREE.Group();
  readonly value: number;
  private readonly visual = new THREE.Group();
  private readonly body: THREE.Sprite;
  private readonly mat: THREE.SpriteMaterial;
  private readonly plaque: THREE.Sprite;
  private readonly plaqueMat: THREE.SpriteMaterial;
  private readonly shadow: THREE.Mesh;
  /** פיקסל-לעולם קבוע: כל התמונות נחתכו מאותו רוחב, אז החלפה לא משנה גודל */
  private readonly unitPerPx: number;
  private anim: Anim = null;
  private popT = 1;
  private breathTime = Math.random() * 10;
  alive = true;
  /** בלגונה התיבות צפות: נדנוד על הגלים */
  floating = false;

  constructor(value: number) {
    this.value = value;
    const wood = sprite('woodClosed');
    this.unitPerPx = VISUAL_W / (wood.image as { width: number }).width;
    this.mat = new THREE.SpriteMaterial({ map: wood, transparent: true, alphaTest: 0.04 });
    this.body = new THREE.Sprite(this.mat);
    this.body.center.set(0.5, 0);
    this.setImage('woodClosed');
    // הספרייט עומד בקצה הקדמי של הטביעה; גוף התיבה "מאחוריו" במסך = עמוק יותר בעולם
    this.visual.position.z = CHEST.depth / 2;
    this.visual.add(this.body);

    this.shadow = blobShadow(VISUAL_W * 1.05, CHEST.depth * 1.15, 0.38);
    this.shadow.position.z = 0.1;

    this.plaqueMat = new THREE.SpriteMaterial({ map: plaqueTexture(value), depthTest: false, transparent: true });
    this.plaque = new THREE.Sprite(this.plaqueMat);
    this.plaque.scale.set(1.25, 0.86, 1);
    this.plaque.center.set(0.5, 0.5);
    this.plaque.position.set(0, 0.5, CHEST.depth / 2 + 0.25);
    this.plaque.renderOrder = 10;

    this.root.add(this.shadow, this.visual, this.plaque);
  }

  private setImage(k: SpriteKey): void {
    const t = sprite(k);
    this.mat.map = t;
    this.mat.needsUpdate = true;
    const w = (t.image as { width: number }).width * this.unitPerPx;
    this.body.scale.set(w, w / aspect(t), 1);
    this.baseScale.set(w, w / aspect(t));
  }
  private readonly baseScale = new THREE.Vector2(1, 1);

  get x(): number {
    return this.root.position.x;
  }
  get z(): number {
    return this.root.position.z;
  }
  get hittable(): boolean {
    return this.alive && this.anim === null;
  }
  get finished(): boolean {
    return !this.alive && this.anim === null;
  }

  spawnAt(x: number, z: number, delay = 0): void {
    this.root.position.set(x, 0, z);
    this.root.scale.setScalar(0.001);
    this.anim = { kind: 'spawn', t: 0, delay };
  }

  hopTo(x: number, z: number): void {
    this.anim = { kind: 'hop', t: 0, from: this.root.position.clone(), to: new THREE.Vector3(x, 0, z) };
  }

  /** תשובה נכונה: זהב, ואחרי רגע - פתוחה */
  win(): void {
    this.alive = false;
    this.setImage('goldClosed');
    this.popT = 0;
    this.plaqueMat.color.set(0xd9ffe6);
    this.anim = { kind: 'win', t: 0, opened: false };
  }

  /** תשובה שגויה: אפורה, ואחרי רגע - פתוחה עם ערפל, ואז שוקעת */
  sink(): void {
    this.alive = false;
    this.setImage('greyClosed');
    this.popT = 0;
    this.plaqueMat.color.set(0xffd6d0);
    this.anim = { kind: 'sink', t: 0, opened: false };
  }

  vanish(): void {
    this.alive = false;
    this.anim = { kind: 'vanish', t: 0 };
  }

  update(dt: number): void {
    // נשימה במנוחה (נפח נשמר) + פופ אחרי החלפת תמונה
    this.breathTime += dt;
    const breath = this.alive ? Math.sin(this.breathTime * 2.1) * 0.018 : 0;
    let sx = 1 - breath * 0.5;
    let sy = 1 + breath;
    if (this.popT < 1) {
      this.popT = Math.min(1, this.popT + dt / 0.55);
      const [px, py] = pop(this.popT);
      sx *= px;
      sy *= py;
    }
    this.body.scale.set(this.baseScale.x * sx, this.baseScale.y * sy, 1);
    if (this.floating) {
      this.body.position.y = Math.sin(this.breathTime * 1.7) * 0.08 - 0.12;
      this.mat.rotation = Math.sin(this.breathTime * 1.2) * 0.05;
    }

    const a = this.anim;
    if (!a) return;

    if (a.kind === 'spawn') {
      if (a.delay > 0) {
        a.delay -= dt;
        return;
      }
      a.t += dt / 0.45;
      const p = Math.min(1, a.t);
      this.root.scale.setScalar(Math.max(0.001, easeOutBack(p)));
      this.root.position.y = (1 - p) * 2.5;
      if (p >= 1) {
        this.root.position.y = 0;
        this.popT = 0.35; // נחיתה קטנה
        this.anim = null;
      }
    } else if (a.kind === 'hop') {
      a.t += dt / 0.45;
      const p = Math.min(1, a.t);
      this.root.position.lerpVectors(a.from, a.to, easeInOut(p));
      this.root.position.y = Math.sin(Math.PI * p) * 2;
      if (p >= 1) {
        this.root.position.y = 0;
        this.popT = 0.2; // נחיתה עם כיווץ
        this.anim = null;
      }
    } else if (a.kind === 'win') {
      a.t += dt;
      if (!a.opened && a.t > 0.16) {
        a.opened = true;
        this.setImage('goldOpen');
        this.popT = 0;
      }
      this.root.position.y = a.t < 0.3 ? Math.sin((a.t / 0.3) * Math.PI) * 0.45 : 0;
      // בסוף - מתכווצת ונעלמת
      const end = 0.95;
      if (a.t > end - 0.22) this.root.scale.setScalar(Math.max(0.001, (end - a.t) / 0.22));
      if (a.t >= end) {
        this.root.visible = false;
        this.anim = null;
      }
    } else if (a.kind === 'sink') {
      a.t += dt;
      if (!a.opened && a.t > 0.16) {
        a.opened = true;
        this.setImage('greyOpen');
        this.popT = 0;
      }
      // רעד קטן, ואז שוקעת לתוך הקרקע ודוהה
      this.visual.position.x = a.t < 0.35 ? Math.sin(a.t * 70) * 0.07 * (1 - a.t / 0.35) : 0;
      const k = Math.max(0, (a.t - 0.45) / 0.45);
      this.root.position.y = -k * 1.6;
      this.mat.opacity = 1 - k;
      this.plaque.visible = k < 0.5;
      this.shadow.visible = k < 0.6;
      if (a.t >= 0.9) {
        this.root.visible = false;
        this.anim = null;
      }
    } else {
      a.t += dt / 0.25;
      const p = Math.min(1, a.t);
      this.root.scale.setScalar(Math.max(0.001, 1 - p));
      if (p >= 1) {
        this.root.visible = false;
        this.anim = null;
      }
    }
  }

  dispose(): void {
    this.mat.dispose();
    this.plaqueMat.dispose();
    (this.shadow.material as THREE.Material).dispose();
    this.shadow.geometry.dispose();
  }
}
