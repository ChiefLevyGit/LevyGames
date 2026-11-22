/**
 * אנימציית רקע - לפי ה-GIF של כל עולם (Design.info/reference/), מצוירת בקוד מעל ה-JPG החד:
 *   הר געש  - הסדקים זוהרים בפעימה (מסכה אדיטיבית) + גיצים ועשן עולים מהסדקים
 *   כפר     - עלים נושבים על הקרקע, דלילים (לא להסתיר את התרגיל)
 *   גולגולת - ערפל איטי בשוליים, שקוף - כבר יש ערפל מצויר
 *   לגונה   - נצנוץ מים (shader קל), רק איפה שיש מים לפי מסכה
 *   נמל ושאר העולמות - בלי אנימציה (אין GIF)
 *
 * מאגר משלו, לא של fx.ts - כדי שלא יגנוב חלקיקים מהמשוב (מטבעות/ניצוצות).
 * prefers-reduced-motion: הכל כבוי, הרקע סטטי.
 * שכבות הקרקע (renderOrder -1) מצוירות לפני הצללים, הדמות והתיבות.
 */
import * as THREE from 'three';
import { ARENA, HALF_D, HALF_W } from '../game/constants.ts';
import type { BgKey } from '../game/stages.ts';
import { MASKS } from './backgrounds.ts';
import { VOLCANO_VENTS } from './ambientMeta.ts';

/** חיתוך הטקסטורה על הזירה (כמו ב-Scene.loadBackgrounds) */
export interface TexFit {
  repeat: THREE.Vector2;
  offset: THREE.Vector2;
}

type Kind = 'ember' | 'smoke' | 'leaf';

interface Bit {
  obj: THREE.Object3D;
  mat: THREE.SpriteMaterial | THREE.MeshBasicMaterial;
  kind: Kind;
  vel: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  phase: number;
}

interface Puff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  speed: number;
  phase: number;
  base: number;
}

const SPRITES = 28;
const LEAVES = 7;
const PUFFS = 12;

export class Ambient {
  readonly root = new THREE.Group();
  readonly enabled =
    !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  private bg: BgKey | null = null;
  private t = 0;
  private spawnAcc = { ember: 0, smoke: 0, leaf: 0 };
  private readonly bits: Bit[] = [];
  private readonly puffs: Puff[] = [];
  private readonly vents: THREE.Vector3[] = [];

  private readonly glowMat = new THREE.MeshBasicMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
  });
  private readonly glow: THREE.Mesh;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly water: THREE.Mesh;

  constructor() {
    const plane = new THREE.PlaneGeometry(ARENA.width, ARENA.depth);
    const flat = (m: THREE.Material, y: number) => {
      const mesh = new THREE.Mesh(plane, m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = y;
      mesh.renderOrder = -1;
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    };
    this.glow = flat(this.glowMat, 0.006);

    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uMask: { value: null },
        uFit: { value: new THREE.Vector4(1, 1, 0, 0) },
        uTint: { value: new THREE.Color(0xffffff) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D uMask; uniform vec4 uFit; uniform vec3 uTint;
        varying vec2 vUv;
        void main() {
          float m = texture2D(uMask, uFit.zw + vUv * uFit.xy).r;
          if (m < 0.02) discard;
          // קוסטיקה: קווי אור שזזים לאט (גרסה מוקטנת של "tileable water caustic")
          vec2 p = vUv * vec2(3.2, 5.7) * 6.2831 - 250.0;
          vec2 i = p;
          float c = 1.0;
          for (int n = 0; n < 3; n++) {
            float t = uTime * 0.35 * (1.0 - 3.5 / float(n + 1));
            i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
            c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005), p.y / (cos(i.y + t) / 0.005)));
          }
          c = 1.17 - pow(c / 3.0, 1.4);
          float v = clamp(pow(abs(c), 8.0), 0.0, 1.0);
          gl_FragColor = vec4(uTint * v * m * 0.32, 1.0);
        }`,
    });
    this.water = flat(this.waterMat, 0.005);

    const soft = softTexture();
    for (let i = 0; i < SPRITES; i++) {
      const mat = new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.renderOrder = 4;
      this.root.add(s);
      this.bits.push({ obj: s, mat, kind: 'ember', vel: new THREE.Vector3(), life: 0, max: 1, size: 1, phase: 0 });
    }
    const leafTex = leafTexture();
    const leafGeo = new THREE.PlaneGeometry(0.42, 0.24);
    for (let i = 0; i < LEAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: leafTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(leafGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.order = 'YXZ';
      m.visible = false;
      m.renderOrder = -1;
      this.root.add(m);
      this.bits.push({ obj: m, mat, kind: 'leaf', vel: new THREE.Vector3(), life: 0, max: 1, size: 1, phase: 0 });
    }
    const puffGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < PUFFS; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: soft, color: 0xd8e6e2, transparent: true, depthWrite: false, opacity: 0 });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = -1;
      mesh.visible = false;
      this.root.add(mesh);
      this.puffs.push({ mesh, mat, speed: 0, phase: 0, base: 0 });
    }
  }

  /** טוען את המסכות. fit = אותו חיתוך כמו של הרקעים */
  async load(fit: (tex: THREE.Texture) => TexFit): Promise<void> {
    const loader = new THREE.TextureLoader();
    const [glow, water] = await Promise.all(
      [MASKS.volcanoGlow, MASKS.lagoonWater].map((u) => loader.loadAsync(u).catch(() => null)),
    );
    if (glow) {
      glow.colorSpace = THREE.SRGBColorSpace;
      const f = fit(glow);
      // נקודות הפליטה לעולם, באותו חיתוך כמו הרקע
      for (const [u, v] of VOLCANO_VENTS) {
        const x = ((u - f.offset.x) / f.repeat.x - 0.5) * ARENA.width;
        const z = -((1 - v - f.offset.y) / f.repeat.y - 0.5) * ARENA.depth;
        if (Math.abs(x) <= HALF_W && Math.abs(z) <= HALF_D) this.vents.push(new THREE.Vector3(x, 0.25, z));
      }
      this.glowMat.map = glow;
      this.glowMat.needsUpdate = true;
    }
    if (water) {
      const f = fit(water);
      this.waterMat.uniforms.uMask.value = water;
      (this.waterMat.uniforms.uFit.value as THREE.Vector4).set(f.repeat.x, f.repeat.y, f.offset.x, f.offset.y);
    }
  }

  /** מחליף עולם: מסתיר את כל מה שהיה, ומדליק את השכבות של הרקע החדש */
  set(bg: BgKey | null, tint = 0xffffff): void {
    this.bg = this.enabled ? bg : null;
    for (const b of this.bits) {
      b.life = 0;
      b.obj.visible = false;
    }
    this.glow.visible = this.bg === 'volcano' && !!this.glowMat.map;
    this.water.visible = this.bg === 'lagoon' && !!this.waterMat.uniforms.uMask.value;
    (this.waterMat.uniforms.uTint.value as THREE.Color).set(tint);
    const fog = this.bg === 'skull';
    this.puffs.forEach((p, i) => {
      p.mesh.visible = fog;
      if (!fog) return;
      // שוליים: 5 בכל צד + 2 בתחתית, מפוזרים לאורך
      const side = i < 10 ? (i % 2 ? 1 : -1) : 0;
      const s = side ? 3.2 + Math.random() * 1.6 : 4.5 + Math.random();
      p.mesh.scale.set(s, s * 0.8, 1);
      p.mesh.position.set(
        side ? side * (HALF_W - 0.5 - Math.random() * 0.6) : (i === 10 ? -2 : 2.5),
        0.02 + i * 0.002,
        side ? -HALF_D + ((i >> 1) + Math.random() * 0.6) * (ARENA.depth / 5) : HALF_D - 1.2,
      );
      p.base = p.mesh.position.z;
      p.speed = (0.25 + Math.random() * 0.25) * (Math.random() < 0.5 ? -1 : 1);
      p.phase = Math.random() * Math.PI * 2;
    });
    this.spawnAcc = { ember: 0, smoke: 0, leaf: Math.random() };
  }

  update(dt: number): void {
    if (!this.bg) return;
    this.t += dt;
    const t = this.t;

    if (this.bg === 'volcano') {
      // פעימה איטית עם ריצוד קטן - "נשימה" של לבה
      this.glowMat.opacity = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.1)) + 0.08 * Math.sin(t * 7.3);
      this.emit('ember', 7, dt);
      this.emit('smoke', 1.6, dt);
    } else if (this.bg === 'village') {
      this.emit('leaf', 0.7, dt);
    } else if (this.bg === 'lagoon') {
      this.waterMat.uniforms.uTime.value = t;
    } else if (this.bg === 'skull') {
      for (const p of this.puffs) {
        // נע לאט למעלה/למטה סביב המיקום שלו, ונושם בשקיפות
        p.mesh.position.z = p.base + Math.sin(t * p.speed + p.phase) * 1.4;
        p.mesh.position.x += Math.sin(t * 0.3 + p.phase) * 0.002;
        p.mat.opacity = 0.16 + 0.12 * (0.5 + 0.5 * Math.sin(t * 0.6 + p.phase));
      }
    }

    for (const b of this.bits) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const k = Math.max(0, b.life / b.max); // 1 → 0
      const o = b.obj;
      if (b.kind === 'ember') {
        b.vel.x += Math.sin(t * 5 + b.phase) * dt * 0.8;
        o.position.addScaledVector(b.vel, dt);
        b.mat.opacity = Math.min(1, (1 - k) * 8) * k * (0.75 + 0.25 * Math.sin(t * 25 + b.phase));
        o.scale.setScalar(b.size * (0.5 + 0.5 * k));
      } else if (b.kind === 'smoke') {
        o.position.addScaledVector(b.vel, dt);
        b.mat.opacity = Math.min(1, (1 - k) * 4) * k * 0.4;
        o.scale.setScalar(b.size * (1.6 - k));
      } else {
        // עלה: נסחף ברוח, מתנדנד ומתהפך (כיווץ ברוחב)
        o.position.x += b.vel.x * dt;
        o.position.z += (b.vel.z + Math.sin(t * 2.2 + b.phase) * 0.5) * dt;
        o.rotation.y += b.vel.y * dt;
        o.scale.set(Math.abs(Math.cos(t * 3 + b.phase)) * 0.8 + 0.2, 1, 1);
        b.mat.opacity = Math.min(1, (1 - k) * 6, k * 6) * 0.85;
        if (o.position.x > HALF_W + 0.6) b.life = 0;
      }
      if (b.life <= 0) o.visible = false;
    }
  }

  private emit(kind: Kind, perSec: number, dt: number): void {
    this.spawnAcc[kind] += perSec * dt;
    while (this.spawnAcc[kind] >= 1) {
      this.spawnAcc[kind] -= 1;
      // עלים = Mesh שטוח על הקרקע; גיצים ועשן = Sprite
      const b = this.bits.find((x) => x.life <= 0 && (kind === 'leaf') === (x.obj instanceof THREE.Mesh));
      if (!b) return;
      b.kind = kind;
      b.phase = Math.random() * Math.PI * 2;
      const o = b.obj;
      if (kind === 'leaf') {
        // מהשוליים השמאליים, ברוח ימינה ומעט למטה (כמו ב-GIF)
        o.position.set(-HALF_W - 0.4, 0.03, -HALF_D + Math.random() * ARENA.depth * 0.85);
        o.rotation.y = Math.random() * Math.PI * 2;
        b.vel.set(1.4 + Math.random() * 0.9, (Math.random() - 0.5) * 3, 0.3 + Math.random() * 0.4);
        b.life = b.max = 14;
      } else {
        if (!this.vents.length) return;
        const v = this.vents[(Math.random() * this.vents.length) | 0];
        o.position.copy(v);
        const mat = b.mat as THREE.SpriteMaterial;
        if (kind === 'ember') {
          mat.blending = THREE.AdditiveBlending;
          mat.color.set(Math.random() < 0.5 ? 0xffb347 : 0xff7a2a);
          b.size = 0.1 + Math.random() * 0.12;
          b.vel.set((Math.random() - 0.5) * 0.6, 1.3 + Math.random() * 1.2, (Math.random() - 0.5) * 0.4);
          b.life = b.max = 0.9 + Math.random() * 0.9;
        } else {
          mat.blending = THREE.NormalBlending;
          mat.color.set(0x8f8682);
          b.size = 0.7 + Math.random() * 0.5;
          b.vel.set((Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.4, -0.1);
          b.life = b.max = 2.2 + Math.random() * 1.2;
        }
        mat.needsUpdate = true;
      }
      b.mat.opacity = 0;
      o.visible = true;
    }
  }
}

/** כתם רך (גיצים, עשן, ערפל) */
function softTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** עלה דקל קטן: ירוק עם עורק מרכזי, בגוון של הצמחייה בכפר */
function leafTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 36;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5fa63a';
  g.strokeStyle = '#2f6b22';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(3, 18);
  g.quadraticCurveTo(30, -4, 61, 18);
  g.quadraticCurveTo(30, 40, 3, 18);
  g.fill();
  g.stroke();
  g.strokeStyle = '#a9d36f';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(6, 18);
  g.lineTo(58, 18);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
