/**
 * הבמה: renderer, מצלמה קבועה, תאורה, רצפת הזירה והשוליים.
 *
 * המצלמה לא זזה אף פעם במשחק (PRD 4.1). בכל שינוי גודל מחשבים אותה מחדש:
 *   - טלפון לאורך: cover - הזירה (9:16) ממלאת את כל המסך, בלי שוליים.
 *     מה שנחתך הוא מהצדדים/קצוות של הרקע, שם יש רק עיטורים.
 *   - מסך רחב (מחשב/טאבלט לרוחב): contain - כל הזירה נראית, עם שוליים.
 * playBounds() מחזיר את הטרפז על הקרקע שרואים ושמשחקים בו (layout.ts).
 */
import * as THREE from 'three';
import { ARENA, HALF_D, HALF_W } from '../game/constants.ts';
import type { Stage } from '../game/stages.ts';
import { BACKGROUNDS } from './backgrounds.ts';
import type { PlayBounds } from '../game/layout.ts';
import { Ambient, type TexFit } from './ambient.ts';

/**
 * התמונה צרה פחות מהזירה (0.558 מול 0.5): מציגים את כל הגובה וחותכים
 * פס דק מכל צד, כדי שהציור לא יימתח. אותו חיתוך לרקע ולמסכות שלו.
 */
function fitToArena(tex: THREE.Texture): TexFit {
  const img = tex.image as { width: number; height: number };
  const imgAspect = img.width / img.height;
  const arenaAspect = ARENA.width / ARENA.depth;
  if (imgAspect > arenaAspect) {
    tex.repeat.set(arenaAspect / imgAspect, 1);
    tex.offset.set((1 - tex.repeat.x) / 2, 0);
  } else {
    tex.repeat.set(1, imgAspect / arenaAspect);
    tex.offset.set(0, (1 - tex.repeat.y) / 2);
  }
  return { repeat: tex.repeat, offset: tex.offset };
}

/** הטיית המצלמה מעל האופק */
const TILT_DEG = 64;
/** contain (מסך רחב): גבולות המסך (NDC) שהזירה צריכה להיכנס אליהם */
const FIT = { left: -0.98, right: 0.98, bottom: -0.96, top: 0.74 };
/** אזור המשחק במסך (NDC): מתחת ל-HUD ומעל קצה המסך */
const PLAY_NDC = { x: 0.97, top: 0.7, bottom: -0.96 };
/** מעל יחס כזה (רוחב/גובה) עוברים ל-contain */
const COVER_MAX_ASPECT = 0.75;

export class Stage3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 200);
  private readonly floorMat = new THREE.MeshStandardMaterial({ color: 0xf1d9a6, roughness: 0.95 });
  private readonly rimMat = new THREE.MeshStandardMaterial({ color: 0x4fb6c9, roughness: 0.8 });
  private readonly edgeMat = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.8 });
  /** הרקע המצויר - מישור נפרד מעל רצפת הצבע */
  private readonly paintMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  private readonly paint: THREE.Mesh;
  private readonly edges = new THREE.Group();
  /** אנימציית הרקע (גיצים, עלים, ערפל, נצנוץ מים) */
  private readonly ambient = new Ambient();
  private readonly textures = new Map<Stage['bg'], THREE.Texture>();
  private readonly target = new THREE.Vector3(0, 0, 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private bounds: PlayBounds = { zTop: -8, zBottom: 8, xlTop: -4, xrTop: 4, xlBottom: -4, xrBottom: 4 };

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Neutral ולא ACES: ACES מוריד רוויה ומשנה את הצבעים של הרקעים המצוירים
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    // הדמות והתיבות הם ספרייטים עם צל עגול משלהם - אין צורך במפת צללים (חוסך GPU בטלפון)
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.className = 'stage-canvas';
    host.appendChild(this.renderer.domElement);

    this.paint = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.width, ARENA.depth), this.paintMat);
    this.paint.rotation.x = -Math.PI / 2;
    this.paint.position.y = 0.002;
    this.paint.receiveShadow = true;
    this.paint.visible = false;

    this.buildLights();
    this.buildArena();
    this.scene.add(this.paint, this.edges, this.ambient.root);
  }

  /** טוען את כל הרקעים מראש (9 רקעים ~790KB + מסכות 7KB). שלב בלי רקע טעון נופל לצבע. */
  async loadBackgrounds(): Promise<void> {
    const loader = new THREE.TextureLoader();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    await Promise.all([
      ...(Object.keys(BACKGROUNDS) as Stage['bg'][]).map(async (key) => {
        try {
          const tex = await loader.loadAsync(BACKGROUNDS[key]);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(8, maxAniso);
          fitToArena(tex);
          this.textures.set(key, tex);
        } catch {
          /* נשארים עם צבע הרצפה */
        }
      }),
      this.ambient.load(fitToArena),
    ]);
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xfff6e0, 0x6a8fa8, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(-8, 22, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const s = sun.shadow.camera;
    s.left = -HALF_W - 2;
    s.right = HALF_W + 2;
    s.top = HALF_D + 2;
    s.bottom = -HALF_D - 2;
    s.near = 1;
    s.far = 60;
    sun.shadow.bias = -0.0006;
    sun.shadow.radius = 4;
    this.scene.add(sun);
  }

  private buildArena(): void {
    // שוליים: משטח גדול מתחת לזירה (מים/דשא - לפי השלב)
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), this.rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = -0.25;
    this.scene.add(rim);

    // רצפת הזירה
    const floor = new THREE.Mesh(new THREE.BoxGeometry(ARENA.width, 0.5, ARENA.depth), this.floorMat);
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // מסגרת עץ נמוכה - מסמנת לילדה איפה הקצה
    const t = 0.45;
    const h = 0.35;
    const mk = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.edgeMat);
      m.position.set(x, h / 2 - 0.02, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.edges.add(m);
    };
    mk(ARENA.width + t * 2, t, 0, -HALF_D - t / 2);
    mk(ARENA.width + t * 2, t, 0, HALF_D + t / 2);
    mk(t, ARENA.depth, -HALF_W - t / 2, 0);
    mk(t, ARENA.depth, HALF_W + t / 2, 0);
  }

  applyStage(stage: Stage): void {
    this.floorMat.color.set(stage.floor);
    const tex = this.textures.get(stage.bg);
    this.paint.visible = !!tex;
    if (tex) {
      this.paintMat.map = tex;
      this.paintMat.needsUpdate = true;
    }
    // גוון (שקיעה/ערב) כשאותו רקע משמש כמה שלבים
    this.paintMat.color.set(stage.tint ?? 0xffffff);
    this.ambient.set(tex ? stage.bg : null, stage.tint ?? 0xffffff);
    // הרקעים המצוירים כוללים שוליים משלהם (צמחייה, סלעים, דופן ספינה)
    this.edges.visible = !tex;
    this.rimMat.color.set(stage.rim);
    this.scene.background = new THREE.Color(stage.sky);
    this.scene.fog = new THREE.Fog(stage.sky, 60, 120);
  }

  resize(): void {
    // fitCamera מחשב מיקום מאפס - מבטלים קודם את הזזת הרעידה
    this.camera.position.sub(this.shakeOffset);
    this.shakeOffset.set(0, 0, 0);
    const el = this.renderer.domElement.parentElement;
    const w = el?.clientWidth || window.innerWidth;
    const h = el?.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.fitCamera();
  }

  private fitCamera(): void {
    const tilt = THREE.MathUtils.degToRad(TILT_DEG);
    const dir = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
    const place = (d: number, tz: number) => {
      this.target.set(0, 0, tz);
      this.camera.position.copy(this.target).addScaledVector(dir, d);
      this.camera.lookAt(this.target);
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
    };
    const search = (fits: (d: number) => boolean, wantFar: boolean) => {
      let lo = 3;
      let hi = 200;
      for (let i = 0; i < 32; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid) === wantFar) lo = mid;
        else hi = mid;
      }
      return wantFar ? lo : hi;
    };

    if (this.camera.aspect <= COVER_MAX_ASPECT) {
      // cover: המרחק הגדול ביותר שבו כל 4 פינות המסך עדיין נופלות בתוך הזירה.
      // אחרי כל ניסיון ממרכזים את הטרפז הגלוי על הזירה (הזזת המטרה ב-z).
      const corners: Array<[number, number]> = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
      const centered = (d: number) => {
        place(d, 0);
        const far = this.groundAt(0, 1);
        const near = this.groundAt(0, -1);
        const tz = far && near ? -(far.z + near.z) / 2 : 0;
        place(d, tz);
      };
      const fits = (d: number) => {
        centered(d);
        return corners.every(([x, y]) => {
          const p = this.groundAt(x, y);
          return !!p && Math.abs(p.x) <= HALF_W && Math.abs(p.z) <= HALF_D;
        });
      };
      centered(search(fits, true));
    } else {
      // contain: הקרוב ביותר שבו כל הזירה בתוך FIT
      const m = 0.5;
      const pts = [
        new THREE.Vector3(-HALF_W - m, 0, -HALF_D - m),
        new THREE.Vector3(HALF_W + m, 0, -HALF_D - m),
        new THREE.Vector3(-HALF_W - m, 0, HALF_D + m),
        new THREE.Vector3(HALF_W + m, 0, HALF_D + m),
      ];
      const fits = (d: number) => {
        place(d, 0.4);
        return pts.every((p) => {
          const v = p.clone().project(this.camera);
          return v.x >= FIT.left && v.x <= FIT.right && v.y >= FIT.bottom && v.y <= FIT.top;
        });
      };
      place(search(fits, false), 0.4);
    }
    this.bounds = this.computeBounds();
  }

  /** איפה קרן מנקודת מסך (NDC) פוגשת את הקרקע */
  private groundAt(x: number, y: number): THREE.Vector3 | null {
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
  }

  /** הטרפז על הקרקע בין ה-HUD לתחתית המסך, חתוך לגבולות הזירה */
  private computeBounds(): PlayBounds {
    const tl = this.groundAt(-PLAY_NDC.x, PLAY_NDC.top);
    const tr = this.groundAt(PLAY_NDC.x, PLAY_NDC.top);
    const bl = this.groundAt(-PLAY_NDC.x, PLAY_NDC.bottom);
    const br = this.groundAt(PLAY_NDC.x, PLAY_NDC.bottom);
    if (!tl || !tr || !bl || !br) return this.bounds;
    const cx = (v: number) => Math.max(-HALF_W, Math.min(HALF_W, v));
    const cz = (v: number) => Math.max(-HALF_D, Math.min(HALF_D, v));
    return {
      zTop: cz(tl.z),
      zBottom: cz(bl.z),
      xlTop: cx(tl.x),
      xrTop: cx(tr.x),
      xlBottom: cx(bl.x),
      xrBottom: cx(br.x),
    };
  }

  playBounds(): PlayBounds {
    return this.bounds;
  }

  /** מיקום מסך (פיקסלים CSS) של נקודה בעולם - לבועת התרגיל */
  toScreen(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    const el = this.renderer.domElement;
    return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight };
  }

  // ── רעידת מצלמה (game-feel): trauma דועך, רעידה = trauma², סכום סינוסים ──
  private trauma = 0;
  private shakeT = 0;
  private readonly shakeOffset = new THREE.Vector3();
  /** 0 כשהמשתמשת ביקשה צמצום תנועה במערכת */
  private readonly shakeStrength =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;

  /** מוסיף trauma (לא מאפס). קטן: 0.1-0.2, בינוני: 0.3-0.5 */
  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** dt אמיתי - הרעידה דועכת גם אם המשחק בהשהיה */
  render(realDt = 0): void {
    this.camera.position.sub(this.shakeOffset);
    this.shakeOffset.set(0, 0, 0);
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 1.6 * realDt);
      this.shakeT += realDt * 30;
      const s = this.trauma * this.trauma * this.shakeStrength;
      // הזזה במישור המסך (ימינה/למעלה של המצלמה), לא שינוי זווית - המיקומים נשארים
      this.shakeOffset.set(0.35 * s * Math.sin(this.shakeT * 1.7), 0.22 * s * Math.sin(this.shakeT * 2.3), 0);
      this.shakeOffset.applyQuaternion(this.camera.quaternion);
      this.camera.position.add(this.shakeOffset);
    }
    this.ambient.update(realDt);
    this.renderer.render(this.scene, this.camera);
  }
}
