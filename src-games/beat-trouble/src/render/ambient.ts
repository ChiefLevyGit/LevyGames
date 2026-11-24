/**
 * אנימציית רקע לכל עולם, מצוירת בקוד מעל הרקע הסטטי:
 *   דיסקו   - שלושה זרקורים צבעוניים שגולשים על הרצפה (shader אדיטיבי עדין).
 *             ה-GIF ב-reference/disco-motion.gif מראה ריבועים מתחלפים; זרקורים נעים
 *             לא צריכים להתיישר עם הריבועים בתמונה, ולכן נראים נכון בכל חיתוך מסך.
 *   במה     - קונפטי צבעוני נופל לאט ומסתובב.
 *   גג      - הנורות מנצנצות (נקודות אור שנדלקות ונכבות בשליש העליון).
 *   השאר    - כמה ניצוצות איטיים, דלילים (לא להסתיר את התרגיל).
 *
 * מאגר משלו, לא של fx.ts - כדי שלא יגנוב חלקיקים מהמשוב.
 * prefers-reduced-motion: הכל כבוי, הרקע סטטי.
 */
import * as THREE from 'three';
import { HALF_D, HALF_W, ARENA } from '../game/constants.ts';
import type { BgKey } from '../game/stages.ts';

/** חיתוך הטקסטורה על הזירה (כמו ב-Scene.loadBackgrounds) */
export interface TexFit {
  repeat: THREE.Vector2;
  offset: THREE.Vector2;
}

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const CONFETTI = 34;
const TWINKLES = 22;
const CONFETTI_COLORS = [0xff7ad9, 0x7ff6ff, 0xffd66b, 0x9bff7a, 0xb18cff];

let glowTex: THREE.CanvasTexture | null = null;
function glow(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,240,200,0.75)');
  grad.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

interface Bit {
  mesh: THREE.Mesh | THREE.Sprite;
  vel: THREE.Vector3;
  spin: number;
  phase: number;
  speed: number;
}

export class Ambient {
  readonly root = new THREE.Group();
  private bg: BgKey | null = null;
  private time = 0;
  private readonly spot: THREE.Mesh;
  private readonly spotMat: THREE.ShaderMaterial;
  private readonly confetti: Bit[] = [];
  private readonly twinkles: Bit[] = [];

  constructor() {
    // זרקורי דיסקו: מישור על הקרקע, shader של 3 כתמים צבעוניים נעים
    this.spotMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float uTime;
        vec3 spot(vec2 c, vec3 col, float r){ float d = distance(vUv * vec2(0.5625, 1.0), c * vec2(0.5625, 1.0)); return col * smoothstep(r, 0.0, d); }
        void main(){
          float t = uTime;
          vec3 c = spot(vec2(0.5 + 0.32 * sin(t * 0.7), 0.5 + 0.30 * sin(t * 0.53 + 1.0)), vec3(1.0, 0.35, 0.85), 0.24)
                 + spot(vec2(0.5 + 0.30 * sin(t * 0.61 + 2.1), 0.5 + 0.33 * cos(t * 0.47)), vec3(0.35, 0.95, 1.0), 0.22)
                 + spot(vec2(0.5 + 0.28 * cos(t * 0.83 + 0.5), 0.5 + 0.28 * sin(t * 0.71 + 2.7)), vec3(1.0, 0.85, 0.3), 0.2);
          gl_FragColor = vec4(c * 0.32, 1.0);
        }`,
    });
    this.spot = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.width, ARENA.depth), this.spotMat);
    this.spot.rotation.x = -Math.PI / 2;
    this.spot.position.y = 0.01;
    this.spot.renderOrder = -1;
    this.spot.visible = false;
    this.root.add(this.spot);

    // קונפטי: מלבנים קטנים דו-צדדיים שנופלים ומסתובבים
    const geo = new THREE.PlaneGeometry(0.16, 0.26);
    for (let i = 0; i < CONFETTI; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.confetti.push({ mesh, vel: new THREE.Vector3(), spin: 0, phase: Math.random() * 10, speed: 0 });
      this.resetConfetti(this.confetti[i], true);
    }

    // ניצנוצים: ספרייטי זוהר שנדלקים ונכבים
    for (let i = 0; i < TWINKLES; i++) {
      const mat = new THREE.SpriteMaterial({ map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      this.root.add(s);
      this.twinkles.push({ mesh: s, vel: new THREE.Vector3(), spin: 0, phase: Math.random() * Math.PI * 2, speed: 0.8 + Math.random() * 1.6 });
    }
  }

  private resetConfetti(b: Bit, anywhere: boolean): void {
    b.mesh.position.set((Math.random() * 2 - 1) * HALF_W, anywhere ? Math.random() * 7 : 6 + Math.random() * 2, (Math.random() * 2 - 1) * HALF_D);
    b.vel.set((Math.random() - 0.5) * 0.4, -(0.7 + Math.random() * 0.6), 0);
    b.spin = (Math.random() - 0.5) * 6;
  }

  /** מיקומי הניצנוצים לפי העולם: בגג - שורת הנורות בשליש העליון; אחרת פזורים */
  private placeTwinkles(): void {
    const roof = this.bg === 'rooftop';
    for (const b of this.twinkles) {
      const x = (Math.random() * 2 - 1) * HALF_W * 0.9;
      const z = roof ? -HALF_D + Math.random() * ARENA.depth * 0.55 : (Math.random() * 2 - 1) * HALF_D * 0.9;
      b.mesh.position.set(x, roof ? 0.3 : 0.6 + Math.random() * 2, z);
      const size = roof ? 0.9 + Math.random() * 0.6 : 0.4 + Math.random() * 0.3;
      b.mesh.scale.set(size, size, 1);
    }
  }

  async load(_fit: (tex: THREE.Texture) => TexFit): Promise<void> {}

  set(bg: BgKey | null, _tint = 0xffffff): void {
    this.bg = REDUCED ? null : bg;
    this.spot.visible = this.bg === 'disco';
    const confetti = this.bg === 'stage';
    for (const b of this.confetti) {
      b.mesh.visible = confetti;
      if (confetti) this.resetConfetti(b, true);
    }
    // ניצנוצים: הרבה בגג, מעט בשאר (לא בדיסקו - שם יש זרקורים)
    const n = !this.bg || this.bg === 'disco' ? 0 : this.bg === 'rooftop' ? TWINKLES : 6;
    this.twinkles.forEach((b, i) => (b.mesh.visible = i < n));
    this.placeTwinkles();
  }

  update(dt: number): void {
    if (!this.bg) return;
    this.time += dt;
    this.spotMat.uniforms.uTime.value = this.time;
    if (this.bg === 'stage') {
      for (const b of this.confetti) {
        b.phase += dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        b.mesh.position.x += Math.sin(b.phase * 2.3) * 0.006;
        b.mesh.rotation.x += b.spin * dt;
        b.mesh.rotation.y += b.spin * 0.7 * dt;
        if (b.mesh.position.y < 0.05) this.resetConfetti(b, false);
      }
    }
    for (const b of this.twinkles) {
      if (!b.mesh.visible) continue;
      b.phase += dt * b.speed;
      const on = Math.max(0, Math.sin(b.phase));
      (b.mesh.material as THREE.SpriteMaterial).opacity = on * on * (this.bg === 'rooftop' ? 0.85 : 0.5);
      if (b.phase > Math.PI * 2) {
        b.phase -= Math.PI * 2;
        if (this.bg !== 'rooftop') b.mesh.position.x = (Math.random() * 2 - 1) * HALF_W * 0.9;
      }
    }
  }
}
