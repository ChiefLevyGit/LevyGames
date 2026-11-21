/**
 * תיבת אוצר תלת-ממדית, לפי לוח הקונספט של אלעד (Gemini):
 *   1. עץ + ברזל       - כל התיבות בהתחלה (סטנדרט)
 *   2. כחול + זהב      - תשובה נכונה: נצבעת, נפתחת, זהב מתפרץ
 *   3. אפור כהה + ברזל - תשובה שגויה: נצבעת, נפתחת קצת, ערפל ירוק, שוקעת
 *
 * המספר יושב על שלט קלף שמוצמד לחזית התיבה ותמיד פונה למצלמה (Sprite) -
 * קריא מכל זווית, גם כשהדמות עוברת לידו.
 */
import * as THREE from 'three';
import { CHEST } from '../game/constants.ts';

type Theme = 'wood' | 'gold' | 'grey';

const THEMES: Record<Theme, { body: number; band: number; bandMetal: number; inside: number }> = {
  wood: { body: 0xa8683a, band: 0x6c737d, bandMetal: 0.55, inside: 0x3a2414 },
  gold: { body: 0x2f62b0, band: 0xf0b63a, bandMetal: 0.75, inside: 0xffd75a },
  grey: { body: 0x4b4654, band: 0x7d838d, bandMetal: 0.5, inside: 0x1e1b22 },
};

type Anim =
  | { kind: 'spawn'; t: number; delay: number }
  | { kind: 'hop'; t: number; from: THREE.Vector3; to: THREE.Vector3 }
  | { kind: 'win'; t: number }
  | { kind: 'sink'; t: number }
  | { kind: 'vanish'; t: number }
  | null;

// ── גיאומטריות וטקסטורות משותפות ─────────────────────────────────────────
const W = CHEST.width;
const D = CHEST.depth;
const H = CHEST.baseHeight;
const R = D / 2; // רדיוס המכסה המעוגל

const baseGeo = new THREE.BoxGeometry(W, H, D);
// חצי גליל לאורך x (המכסה). thetaLength=π → החצי העליון אחרי הסיבוב.
const lidGeo = new THREE.CylinderGeometry(R, R, W, 20, 1, false, 0, Math.PI);
lidGeo.rotateZ(Math.PI / 2);
const bandGeo = new THREE.BoxGeometry(0.16, H + 0.02, D + 0.04);
const lidBandGeo = new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.16, 20, 1, false, 0, Math.PI);
lidBandGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.BoxGeometry(W + 0.04, 0.12, D + 0.04);
const lockGeo = new THREE.BoxGeometry(0.34, 0.4, 0.08);
const insideGeo = new THREE.BoxGeometry(W - 0.12, 0.05, D - 0.12);

let plankTexture: THREE.CanvasTexture | null = null;
/** קרשים אפורים בהירים; הצבע מגיע מהחומר (multiply), אז טקסטורה אחת לכל הערכות */
function planks(): THREE.CanvasTexture {
  if (plankTexture) return plankTexture;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e8e8e8';
  g.fillRect(0, 0, 256, 128);
  const rows = 4;
  for (let i = 0; i < rows; i++) {
    const y = (i * 128) / rows;
    g.fillStyle = i % 2 ? '#dcdcdc' : '#f2f2f2';
    g.fillRect(0, y + 2, 256, 128 / rows - 4);
    g.fillStyle = '#9a9a9a';
    g.fillRect(0, y, 256, 3);
    // סיבי עץ
    g.strokeStyle = 'rgba(0,0,0,0.08)';
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      const yy = y + 6 + k * 5;
      g.moveTo(0, yy);
      g.bezierCurveTo(80, yy + 3, 160, yy - 3, 256, yy + 1);
      g.stroke();
    }
  }
  plankTexture = new THREE.CanvasTexture(c);
  plankTexture.colorSpace = THREE.SRGBColorSpace;
  return plankTexture;
}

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
  // צל רך
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.roundRect(14, 18, w - 24, h - 26, 34);
  g.fill();
  // קלף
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
  // מספר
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

export class TreasureChest {
  readonly root = new THREE.Group();
  readonly value: number;
  private readonly body = new THREE.Group();
  private readonly lid = new THREE.Group();
  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly bandMat: THREE.MeshStandardMaterial;
  private readonly insideMat: THREE.MeshStandardMaterial;
  private readonly plaque: THREE.Sprite;
  private readonly plaqueMat: THREE.SpriteMaterial;
  private anim: Anim = null;
  private lidOpen = 0;
  private lidTarget = 0;
  private bobTime = Math.random() * 10;
  alive = true;

  constructor(value: number) {
    this.value = value;
    this.bodyMat = new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.75 });
    this.bandMat = new THREE.MeshStandardMaterial({ roughness: 0.35 });
    this.insideMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    this.setTheme('wood');

    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    // בסיס
    const base = mesh(baseGeo, this.bodyMat, this.body);
    base.position.y = H / 2;
    base.receiveShadow = true;
    for (const x of [-W / 2 + 0.28, W / 2 - 0.28]) mesh(bandGeo, this.bandMat, this.body).position.set(x, H / 2, 0);
    mesh(rimGeo, this.bandMat, this.body).position.y = H - 0.04;
    mesh(lockGeo, this.bandMat, this.body).position.set(0, H - 0.22, D / 2 + 0.03);
    // הפנים הזוהרים (נראים כשהמכסה נפתח)
    const inside = new THREE.Mesh(insideGeo, this.insideMat);
    inside.position.y = H - 0.04;
    this.body.add(inside);

    // מכסה: ציר בקצה האחורי העליון, כך שסיבוב שלילי ב-x פותח אחורה
    this.lid.position.set(0, H, -D / 2);
    const lidShell = new THREE.Group();
    lidShell.position.z = D / 2;
    mesh(lidGeo, this.bodyMat, lidShell);
    for (const x of [-W / 2 + 0.28, W / 2 - 0.28]) mesh(lidBandGeo, this.bandMat, lidShell).position.x = x;
    this.lid.add(lidShell);
    this.body.add(this.lid);
    this.root.add(this.body);

    // שלט המספר: מוצמד לחזית, מעט מעל קו המכסה, פונה תמיד למצלמה
    this.plaqueMat = new THREE.SpriteMaterial({ map: plaqueTexture(value), depthTest: false, transparent: true });
    this.plaque = new THREE.Sprite(this.plaqueMat);
    this.plaque.scale.set(1.5, 1.03, 1);
    this.plaque.position.set(0, H * 0.62, D / 2 + 0.12);
    this.plaque.renderOrder = 10;
    this.root.add(this.plaque);
  }

  private setTheme(t: Theme): void {
    const th = THEMES[t];
    this.bodyMat.color.set(th.body);
    this.bandMat.color.set(th.band);
    this.bandMat.metalness = th.bandMetal;
    this.insideMat.color.set(th.inside);
    this.insideMat.emissive.set(t === 'gold' ? 0xffb300 : t === 'grey' ? 0x2bff7a : 0x000000);
    this.insideMat.emissiveIntensity = t === 'wood' ? 0 : 0.9;
  }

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

  /** תשובה נכונה: תיבת הזהב */
  win(): void {
    this.alive = false;
    this.setTheme('gold');
    this.plaqueMat.color.set(0xd9ffe6);
    this.lidTarget = 1;
    this.anim = { kind: 'win', t: 0 };
  }

  /** תשובה שגויה: התיבה האפורה */
  sink(): void {
    this.alive = false;
    this.setTheme('grey');
    this.plaqueMat.color.set(0xffd6d0);
    this.lidTarget = 0.45;
    this.anim = { kind: 'sink', t: 0 };
  }

  /** יציאה שקטה (תרגיל חדש) */
  vanish(): void {
    this.alive = false;
    this.anim = { kind: 'vanish', t: 0 };
  }

  update(dt: number): void {
    this.bobTime += dt;
    // נשימה קטנה של המכסה כשהתיבה מחכה - מרמזת "יש בפנים משהו"
    const idle = this.alive ? Math.max(0, Math.sin(this.bobTime * 2.4)) * 0.04 : 0;
    this.lidOpen += (this.lidTarget - this.lidOpen) * Math.min(1, dt * 9);
    this.lid.rotation.x = -(this.lidOpen * 1.9 + idle);

    const a = this.anim;
    if (!a) return;

    if (a.kind === 'spawn') {
      if (a.delay > 0) {
        a.delay -= dt;
        return;
      }
      a.t += dt / 0.42;
      const p = Math.min(1, a.t);
      this.root.scale.setScalar(Math.max(0.001, easeOutBack(p)));
      this.root.position.y = (1 - p) * 2.5;
      if (p >= 1) this.anim = null;
    } else if (a.kind === 'hop') {
      a.t += dt / 0.45;
      const p = Math.min(1, a.t);
      this.root.position.lerpVectors(a.from, a.to, easeInOut(p));
      this.root.position.y = Math.sin(Math.PI * p) * 2;
      const squash = 1 + Math.sin(Math.PI * p) * 0.1;
      this.body.scale.set(1 / squash, squash, 1 / squash);
      if (p >= 1) {
        this.body.scale.setScalar(1);
        this.root.position.y = 0;
        this.anim = null;
      }
    } else if (a.kind === 'win') {
      a.t += dt / 0.95;
      const p = Math.min(1, a.t);
      // קפיצת שמחה קטנה, פתיחה, ואז כיווץ בסוף
      this.root.position.y = p < 0.3 ? Math.sin((p / 0.3) * Math.PI) * 0.5 : 0;
      this.root.scale.setScalar(p < 0.75 ? 1 : Math.max(0.001, 1 - (p - 0.75) / 0.25));
      if (p >= 1) {
        this.root.visible = false;
        this.anim = null;
      }
    } else if (a.kind === 'sink') {
      a.t += dt / 0.9;
      const p = Math.min(1, a.t);
      this.body.position.x = p < 0.35 ? Math.sin(p * 70) * 0.08 * (1 - p / 0.35) : 0;
      this.root.position.y = p < 0.45 ? 0 : -((p - 0.45) / 0.55) * (H + R + 0.4);
      this.plaque.visible = p < 0.6;
      if (p >= 1) {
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
    this.bodyMat.dispose();
    this.bandMat.dispose();
    this.insideMat.dispose();
    this.plaqueMat.dispose();
  }
}
