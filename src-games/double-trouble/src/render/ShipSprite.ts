/**
 * הספינה של הלגונה (הפיראטית לא הולכת על המים). מהתמונה של אלעד: 4 מבטים -
 * חרטום אלינו, ירכתיים, צד ימין, צד שמאל - כספרייט שפונה למצלמה, כמו הדמות.
 *
 * game-feel:
 *   - תמיד מתנדנדת על הגלים (עולה-יורדת + הטיה איטית)
 *   - בתנועה: הטיה לכיוון הפנייה, ושובל קצף מאחור
 *   - שמחה: קפיצה על גל עם נדנוד; אופס: נדנוד חזק שדועך
 *
 * אותו ממשק כמו PirateSprite (Actor), כדי ש-Game יחליף ביניהם לפי השלב.
 */
import * as THREE from 'three';
import { aspect, blobShadow, sprite, type SpriteKey } from './sprites.ts';
import type { Fx } from './fx.ts';

type View = 'front' | 'back' | 'right' | 'left';
const TEXTURE: Record<View, SpriteKey> = { front: 'shipFront', back: 'shipBack', right: 'shipRight', left: 'shipLeft' };

export class ShipSprite {
  readonly root = new THREE.Group();
  /** גובה נקודת הראש (לבועה כשהיא מעל) */
  readonly headHeight: number;
  private readonly body: THREE.Sprite;
  private readonly mat: THREE.SpriteMaterial;
  private readonly shadow: THREE.Mesh;
  private readonly unitPerPx: number;
  private readonly fx: Fx;
  private view: View = 'back';
  private time = Math.random() * 10;
  private speed01 = 0;
  private turn = 0;
  private wakeTimer = 0;
  private action: { kind: 'celebrate' | 'oops'; t: number; dur: number } | null = null;

  /** @param height גובה הספינה (כולל תורן) ביחידות עולם */
  constructor(height: number, fx: Fx) {
    this.fx = fx;
    const ref = sprite('shipFront');
    this.unitPerPx = height / (ref.image as { height: number }).height;
    this.headHeight = height * 0.62;
    this.mat = new THREE.SpriteMaterial({ map: ref, transparent: true, alphaTest: 0.05 });
    this.body = new THREE.Sprite(this.mat);
    // הגוף שקוע מעט במים: העוגן 8% מעל תחתית התמונה
    this.body.center.set(0.5, 0.08);
    this.shadow = blobShadow(height * 0.75, height * 0.35, 0.22);
    this.root.add(this.shadow, this.body);
    this.setView('back');
  }

  private setView(v: View): void {
    this.view = v;
    const t = sprite(TEXTURE[v]);
    this.mat.map = t;
    this.mat.needsUpdate = true;
  }

  private size(): [number, number] {
    const t = sprite(TEXTURE[this.view]);
    const h = (t.image as { height: number }).height * this.unitPerPx;
    return [h * aspect(t), h];
  }

  update(dt: number, vx: number, vz: number, maxSpeed = 5): void {
    this.time += dt;
    const speed = Math.hypot(vx, vz);
    this.speed01 += (Math.min(1, speed / maxSpeed) - this.speed01) * Math.min(1, dt * 6);

    if (speed > 0.3) {
      // מבט לפי הכיוון הדומיננטי (כמו ההליכה של הדמות). הצד מקבל עדיפות קלה.
      if (Math.abs(vx) > Math.abs(vz) * 0.8) this.setView(vx > 0 ? 'right' : 'left');
      else this.setView(vz < 0 ? 'back' : 'front');
    }
    // הטיה לכיוון התנועה הרוחבית - הספינה "נשענת" בפנייה
    const targetTurn = Math.max(-1, Math.min(1, vx / maxSpeed));
    this.turn += (targetTurn - this.turn) * Math.min(1, dt * 4);

    // נדנוד גלים - תמיד, חזק יותר במנוחה
    let lift = Math.sin(this.time * 1.8) * 0.07;
    let roll = Math.sin(this.time * 1.3) * 0.045 * (1 - this.speed01 * 0.5) - this.turn * 0.09;
    let sx = 1;
    let sy = 1;

    const a = this.action;
    if (a) {
      a.t += dt;
      const p = Math.min(1, a.t / a.dur);
      if (a.kind === 'celebrate') {
        lift += Math.sin(Math.PI * Math.min(1, p * 1.4)) * 0.8;
        roll += Math.sin(p * Math.PI * 4) * 0.12 * (1 - p);
        const land = p > 0.7 ? Math.sin(((p - 0.7) / 0.3) * Math.PI) : 0;
        sy -= land * 0.1;
        sx += land * 0.06;
      } else {
        roll += Math.sin(p * Math.PI * 6) * 0.22 * (1 - p);
      }
      if (p >= 1) this.action = null;
    }

    // שובל: קצף לבן מאחורי הספינה, רק בתנועה
    this.wakeTimer -= dt;
    if (this.speed01 > 0.25 && this.wakeTimer <= 0) {
      this.wakeTimer = 0.07;
      const p = this.root.position;
      const back = speed > 0 ? 0.9 / speed : 0;
      this.fx.sparkle(p.x - vx * back, 0.15, p.z - vz * back, 2, 0xffffff);
    }

    const [w, h] = this.size();
    this.body.scale.set(w * sx, h * sy, 1);
    this.body.position.y = lift;
    this.mat.rotation = roll;
  }

  celebrate(): void {
    this.action = { kind: 'celebrate', t: 0, dur: 0.85 };
    this.setView('front');
  }

  oops(): void {
    this.action = { kind: 'oops', t: 0, dur: 0.8 };
  }

  resetPose(x: number, z: number): void {
    this.root.position.set(x, 0, z);
    this.speed01 = 0;
    this.turn = 0;
    this.action = null;
    this.setView('back');
  }

  getSteppingPoint(): { x: number; z: number } {
    return { x: this.root.position.x, z: this.root.position.z };
  }
}
