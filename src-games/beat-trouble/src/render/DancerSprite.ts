/**
 * הרקדנית: ספרייט שפונה למצלמה, מתוך הגיליונות של אלעד (Gemini, scripts/prepare_dancer.py):
 *   עמידה      - 12 זוויות (סיבוב 360°; השמאל = שיקוף), לפי הכיוון האחרון. נשימה עדינה.
 *   הליכה      - 3 גיליונות: קדימה (8), אחורה (5), צד ימין (8). שמאל = שיקוף של ימין.
 *                קצב הפריימים לפי המהירות, כך שהרגליים לא "מחליקות".
 *   שמחה       - 6 פריימים (ידיים למעלה, קפיצה, סיבוב, סקוואט, פוזה), פנים למצלמה.
 *   אופס       - 4 פריימים (הפתעה, ידיים על הלחיים, מעידה, משיכת כתפיים).
 *
 * כל הגיליונות מנורמלים בסקריפט לאותו גובה עמידה (standH), ולכן גודל העולם
 * של פיקסל אחד קבוע לכל גיליון בנפרד: height / standH.
 * root.position = נקודת הדריכה. האנימציות ויזואליות בלבד.
 */
import * as THREE from 'three';
import { blobShadow, sprite, type SpriteKey } from './sprites.ts';
import { DANCER_SHEETS } from './dancerSheets.ts';

type SheetName = keyof typeof DANCER_SHEETS;
const TEXTURE: Record<SheetName, SpriteKey> = {
  turn: 'dancerTurn',
  walkFront: 'dancerWalkFront',
  walkBack: 'dancerWalkBack',
  walkSide: 'dancerWalkSide',
  happy: 'dancerHappy',
  oops: 'dancerOops',
};

/** פריימים לשנייה בהליכה במהירות מלאה (8 פריימים → מחזור ב-~0.6 שנייה) */
const WALK_FPS = 13;
const HAPPY_DUR = 0.9;
const OOPS_DUR = 0.8;

export class DancerSprite {
  readonly root = new THREE.Group();
  /** גובה נקודת הראש (לבועה כשהיא מעל) */
  readonly headHeight: number;
  private readonly body: THREE.Sprite;
  private readonly mat: THREE.SpriteMaterial;
  private readonly shadow: THREE.Mesh;
  private readonly height: number;
  private readonly textures = new Map<SheetName, THREE.Texture>();

  private sheet: SheetName = 'turn';
  private frame = 0;
  private yaw = 0; // כיוון אחרון: 0 = אל המצלמה, π/2 = ימינה, π = גב
  private walkClock = 0;
  private breathTime = 0;
  private speed01 = 0;
  private action: { kind: 'celebrate' | 'oops'; t: number; dur: number } | null = null;

  /** @param height גובה הדמות העומדת ביחידות עולם */
  constructor(height: number) {
    this.height = height;
    this.headHeight = height + 0.2;
    for (const name of Object.keys(DANCER_SHEETS) as SheetName[]) {
      // עותק לכל גיליון: ה-repeat/offset פרטיים לדמות
      const t = sprite(TEXTURE[name]).clone();
      t.repeat.set(1 / DANCER_SHEETS[name].frames, 1);
      t.needsUpdate = true;
      this.textures.set(name, t);
    }
    this.mat = new THREE.SpriteMaterial({ map: this.textures.get('turn')!, transparent: true, alphaTest: 0.05 });
    this.body = new THREE.Sprite(this.mat);
    const w = height * (DANCER_SHEETS.turn.cellW / DANCER_SHEETS.turn.standH);
    this.shadow = blobShadow(w * 1.1, w * 0.55, 0.35);
    this.root.add(this.shadow, this.body);
    this.show('turn', 0, false);
  }

  /** מציג פריים מגיליון: מחליף טקסטורה, גודל ועוגן לפי המטא של הגיליון */
  private show(name: SheetName, frame: number, flip: boolean): void {
    const meta = DANCER_SHEETS[name];
    if (name !== this.sheet) {
      this.sheet = name;
      this.mat.map = this.textures.get(name)!;
      this.mat.needsUpdate = true;
    }
    this.frame = ((frame % meta.frames) + meta.frames) % meta.frames;
    // שיקוף דרך הטקסטורה: Sprite מתעלם מ-scale שלילי (הוא מחשב את הגודל כאורך וקטור)
    const t = this.textures.get(name)!;
    t.repeat.x = (flip ? -1 : 1) / meta.frames;
    t.offset.set((this.frame + (flip ? 1 : 0)) / meta.frames, 0);
    // העוגן: הרגליים (bottomPad פיקסלים מעל תחתית התא)
    this.body.center.set(0.5, meta.bottomPad / meta.cellH);
  }

  private sizeFor(name: SheetName): [number, number] {
    const meta = DANCER_SHEETS[name];
    const k = this.height / meta.standH;
    return [meta.cellW * k, meta.cellH * k];
  }

  update(dt: number, vx: number, vz: number, maxSpeed = 5): void {
    const speed = Math.hypot(vx, vz);
    const target01 = Math.min(1, speed / maxSpeed);
    this.speed01 += (target01 - this.speed01) * Math.min(1, dt * 12);
    if (speed > 0.3) this.yaw = Math.atan2(vx, vz);

    let sx = 1;
    let sy = 1;
    let tilt = 0;
    this.breathTime += dt;

    const a = this.action;
    if (a) {
      a.t += dt;
      const p = Math.min(1, a.t / a.dur);
      if (a.kind === 'celebrate') {
        const frames = DANCER_SHEETS.happy.frames;
        this.show('happy', Math.min(frames - 1, Math.floor(p * frames)), false);
      } else {
        const frames = DANCER_SHEETS.oops.frames;
        this.show('oops', Math.min(frames - 1, Math.floor(p * frames)), false);
        tilt = Math.sin(p * Math.PI * 4) * 0.05 * (1 - p);
      }
      if (p >= 1) this.action = null;
    } else if (speed > 0.3) {
      // הליכה: גיליון לפי הכיוון הדומיננטי, קצב לפי מהירות
      this.walkClock += dt * WALK_FPS * (0.45 + 0.55 * this.speed01);
      const f = Math.floor(this.walkClock);
      if (Math.abs(vx) > Math.abs(vz) * 0.8) this.show('walkSide', f, vx < 0);
      else if (vz < 0) this.show('walkBack', f, false);
      else this.show('walkFront', f, false);
    } else {
      // עמידה: הזווית הקרובה מתוך 12, ונשימה עדינה (נפח נשמר)
      this.walkClock = 0;
      const step = (Math.PI * 2) / 12;
      this.show('turn', Math.round(this.yaw / step), false);
      const breath = Math.sin(this.breathTime * 2.3) * 0.02;
      sy += breath;
      sx -= breath * 0.5;
    }

    const [w, h] = this.sizeFor(this.sheet);
    this.body.scale.set(w * sx, h * sy, 1);
    this.mat.rotation = tilt;
  }

  celebrate(): void {
    this.action = { kind: 'celebrate', t: 0, dur: HAPPY_DUR };
    this.yaw = 0;
  }

  oops(): void {
    this.action = { kind: 'oops', t: 0, dur: OOPS_DUR };
    this.yaw = 0;
  }

  resetPose(x: number, z: number): void {
    this.root.position.set(x, 0, z);
    this.yaw = 0;
    this.speed01 = 0;
    this.action = null;
    this.show('turn', 0, false);
  }

  getSteppingPoint(): { x: number; z: number } {
    return { x: this.root.position.x, z: this.root.position.z };
  }
}
