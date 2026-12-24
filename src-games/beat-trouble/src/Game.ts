/**
 * המנצח: מחבר מכונת מצבים (rules) ← → במה תלת-ממדית, קלט ו-UI.
 *
 * מצבי המסך:
 *   menu      - כותרת / בחירת שלב (הזירה מאחור, בלי משחק)
 *   play      - שלב ריצה: הילדה מזיזה, בודקים דריכה על תיבות
 *   bonus     - שלב בונוס (חפירה / תותחים): בוחרים תא ברשת 10×10
 *   feedback  - השהיית פידבק אחרי תשובה (בשני סוגי השלבים), הקלט נעול
 *   modal     - סיום שלב / ננסה שוב
 *
 * המיקומים (משבצות, נקודת התחלה, גבולות הליכה) נגזרים מהאזור שרואים בפועל
 * (Stage3D.playBounds) ומחושבים מחדש בכל שינוי גודל מסך.
 */
import * as THREE from 'three';
import { PLAYER, TIMING } from './game/constants.ts';
import {
  clampTo,
  inset,
  layoutSlots,
  startPoint,
  SLOT_INSET,
  START_INSET,
  WALK_INSET,
  type PlayBounds,
  type Point,
} from './game/layout.ts';
import { pickSlots, stepsOn } from './game/collision.ts';
import { Progress } from './game/progression.ts';
import { LineRun, PairsRun, StageRun, type Outcome } from './game/rules.ts';
import { formatFact } from './game/mathGenerator.ts';
import { isBonus, STAGES, stageLabel, type Stage } from './game/stages.ts';
import { Boombox } from './render/Boombox.ts';
import { Fx } from './render/fx.ts';
import { DancerSprite } from './render/DancerSprite.ts';
import { loadSprites } from './render/sprites.ts';
import { Stage3D } from './render/Scene.ts';
import { JOY_CLEARANCE, Joystick } from './input/Joystick.ts';
import { Hud } from './ui/Hud.ts';
import { Screens } from './ui/screens.ts';
import { installTapSound, sound } from './audio/sound.ts';
import { h } from './ui/dom.ts';
import { installPressFeedback } from './ui/press.ts';
import { PairsStage } from './ui/PairsStage.ts';
import { LineStage } from './ui/LineStage.ts';

type Mode = 'menu' | 'play' | 'bonus' | 'feedback' | 'modal';

type Bonus =
  | { kind: 'pairs'; run: PairsRun; ui: PairsStage }
  | { kind: 'line'; run: LineRun; ui: LineStage };

export class Game {
  private readonly stage3d: Stage3D;
  /** נוצרות ב-boot, אחרי שהספרייטים נטענו */
  private pirate!: DancerSprite;
  /** מי שזזה בזירה (בסבב הגרפיקה: הרקדנית) */
  private actor!: DancerSprite;
  private readonly fx = new Fx();
  private readonly joystick: Joystick;
  private readonly hud: Hud;
  private readonly screens = new Screens();
  private readonly progress = new Progress();
  private readonly surface: HTMLElement;

  private chests: Boombox[] = [];
  private leaving: Boombox[] = [];
  /** משבצות התיבות ונקודת ההתחלה - בעולם, לפי המסך הנוכחי */
  private slots: Point[] = [];
  private start0: Point = { x: 0, z: 8 };
  private walk: PlayBounds = { zTop: -8, zBottom: 8, xlTop: -4, xrTop: 4, xlBottom: -4, xrBottom: 4 };
  private run: StageRun | null = null;
  /** שלב בונוס פעיל (במקום run) */
  private bonus: Bonus | null = null;
  /** תוצאת הבונוס שמחכה לסוף ההשהיה */
  private bonusPending: string | null = null;
  private stageHost!: HTMLElement;
  private stage: Stage = STAGES[0];
  private mode: Mode = 'menu';
  private feedbackLeft = 0;
  private pending: Outcome | null = null;
  private readonly vel = new THREE.Vector2();
  private readonly headPoint = new THREE.Vector3();
  private readonly camUp = new THREE.Vector3();
  private readonly footPoint = new THREE.Vector3();
  private last = 0;
  private running = false;

  constructor(app: HTMLElement) {
    const host = h('div', { class: 'stage-host' });
    this.surface = h('div', { class: 'play-surface', 'aria-label': 'זירת המשחק. גוררים כדי ללכת.' });
    app.append(host);
    this.stageHost = host;
    this.stage3d = new Stage3D(host);
    host.append(this.surface);

    this.hud = new Hud(() => this.openSelect());
    host.append(this.hud.bubble);
    app.append(this.hud.el, this.screens.el, h('div', { class: 'rotate-hint' }, h('span', {}, '📱'), 'סובבי את הטלפון לאורך'));

    installPressFeedback(app);
    installTapSound(app);
    this.joystick = new Joystick(this.surface);
    this.joystick.enabled = false;

    this.stage3d.scene.add(this.fx.root);
    this.dragHint = h('div', { class: 'drag-hint', 'aria-hidden': 'true' }, h('span', {}, '👆'));
    host.append(this.dragHint);
    this.curtain = h('div', { class: 'curtain', 'aria-hidden': 'true' });
    this.banner = h('div', { class: 'stage-banner', 'aria-hidden': 'true' });
    app.append(this.banner, this.curtain);

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else this.start();
    });
  }

  /** @param onProgress נקרא מיד כשהשמירה נטענת (לפני הספרייטים), בשביל מסך הפתיחה */
  async boot(onProgress?: (islandsDone: number, islandsTotal: number, stars: number) => void): Promise<void> {
    await Promise.all([
      this.progress.load().then(() => {
        const s = this.progress.summary();
        onProgress?.(s.done, s.total, s.stars);
      }),
      this.stage3d.loadBackgrounds(),
      loadSprites(this.stage3d.renderer.capabilities.getMaxAnisotropy()),
    ]);
    // גובה הדמות: אותו גובה כמו הדמות מהפרימיטיבים (1.95 × scale)
    this.pirate = new DancerSprite(1.95 * PLAYER.scale);
    this.stage3d.scene.add(this.pirate.root);
    this.actor = this.pirate;
    this.stage3d.applyStage(this.stage);
    this.onResize();
    this.actor.resetPose(this.start0.x, this.start0.z);
    this.hud.show(false);
    // אין מסך כותרת: מסך הפתיחה נעלם ישר אל המפה
    this.openSelectNow();
    this.start();
  }

  private onResize(): void {
    this.stage3d.resize();
    const b = this.stage3d.playBounds();
    this.slots = layoutSlots(inset(b, ...SLOT_INSET));
    this.start0 = startPoint(inset(b, ...START_INSET));
    this.walk = inset(b, ...WALK_INSET);
    // resize יכול להגיע בזמן הטעינה (סיבוב מסך), לפני שהדמות נוצרה
    if (!this.pirate) return;
    const p = this.actor.root.position;
    const c = clampTo(this.walk, { x: p.x, z: p.z });
    p.x = c.x;
    p.z = c.z;
  }

  // ── לולאה ────────────────────────────────────────────────────────────────
  private start(): void {
    // visibilitychange יכול לקרוא לזה לפני שה-boot הסתיים
    if (this.running || !this.pirate) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private stop(): void {
    this.running = false;
    this.joystick.release();
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    // מגבילים dt: אחרי טאב מוסתר / קפיצת פריים לא "מטלפרטים"
    const realDt = Math.min(0.1, (now - this.last) / 1000);
    const dt = Math.min(0.05, realDt);
    this.last = now;
    this.tick(dt);
    this.stage3d.render(realDt);
    requestAnimationFrame(this.frame);
  };

  private tick(dt: number): void {
    this.joystick.shown = this.run !== null && (this.mode === 'play' || this.mode === 'feedback');
    if (this.mode === 'play') this.move(dt);
    else this.vel.multiplyScalar(Math.max(0, 1 - PLAYER.decel * dt));

    const p = this.actor.root.position;
    this.actor.update(dt, this.vel.x, this.vel.y, PLAYER.maxSpeed);

    for (const c of this.chests) c.update(dt);
    for (const c of this.leaving) c.update(dt);
    this.leaving = this.leaving.filter((c) => {
      if (!c.finished) return true;
      this.stage3d.scene.remove(c.root);
      c.dispose();
      return false;
    });
    this.fx.update(dt);

    if (this.mode === 'play') this.checkHits();

    if (this.mode === 'feedback') {
      this.feedbackLeft -= dt;
      if (this.feedbackLeft <= 0) this.afterFeedback();
    }

    // התרגיל מתחת לדמות; ליד תחתית המסך הוא עובר מעל הראש
    this.footPoint.set(p.x, 0, p.z + 0.35);
    // הראש לאורך ה"למעלה" של המצלמה, לא אנכית בעולם: הספרייט תמיד פונה למצלמה,
    // וקו אנכי בעולם נראה קצר ממנו (המצלמה מוטה) - אז הבועה "מעל הראש" נחתה על החזה
    this.camUp.set(0, 1, 0).applyQuaternion(this.stage3d.camera.quaternion);
    this.headPoint.set(p.x, 0, p.z).addScaledVector(this.camUp, this.actor.headHeight);
    const foot = this.stage3d.toScreen(this.footPoint);
    const head = this.stage3d.toScreen(this.headPoint);
    // הבועה לא יורדת על הג'ויסטיק שבמנוחה: ליד התחתית היא עוברת מעל הראש
    const floor = this.surface.clientHeight - (this.joystick.isVisible ? JOY_CLEARANCE : 0);
    this.hud.placeBubble(foot, head, this.surface.clientWidth, floor);
  }

  private move(dt: number): void {
    const j = this.joystick.vector;
    if (!this.hasMoved && (j.x || j.y)) {
      this.hasMoved = true;
      this.dragHint.classList.remove('on');
    }
    // ימינה במסך = +x, למטה במסך = +z
    const tx = j.x * PLAYER.maxSpeed;
    const tz = j.y * PLAYER.maxSpeed;
    const rate = this.joystick.active && (j.x || j.y) ? PLAYER.accel : PLAYER.decel;
    const k = Math.min(1, rate * dt);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.y += (tz - this.vel.y) * k;

    const p = this.actor.root.position;
    const c = clampTo(this.walk, { x: p.x + this.vel.x * dt, z: p.z + this.vel.y * dt });
    p.x = c.x;
    p.z = c.z;
  }

  private checkHits(): void {
    const foot = this.actor.getSteppingPoint();
    for (const c of this.chests) {
      if (c.hittable && stepsOn(foot, c)) {
        this.resolve(c);
        return;
      }
    }
  }

  // ── זרימת שלב ─────────────────────────────────────────────────────────────
  /**
   * מעבר מסך רך: וילון כהה נכנס (180ms), מחליפים מאחוריו, וילון יוצא.
   * הקלט נעול במהלך המעבר כדי שלחיצה כפולה לא תפתח שלב פעמיים.
   */
  private transitioning = false;
  /** רמז הגרירה מוצג עד התזוזה הראשונה בסשן */
  private readonly dragHint: HTMLElement;
  private hasMoved = false;
  private readonly curtain: HTMLElement;
  private readonly banner: HTMLElement;
  private transition(swap: () => void): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.curtain.classList.add('on');
    window.setTimeout(() => {
      swap();
      requestAnimationFrame(() => {
        this.curtain.classList.remove('on');
        this.transitioning = false;
      });
    }, 200);
  }

  /** פתיח שלב: הכותרת נופלת פנימה עם קפיץ, ונעלמת לבד */
  private showBanner(title: string, sub: string): void {
    this.banner.replaceChildren(h('strong', {}, title), h('span', {}, sub));
    this.banner.classList.remove('show');
    void this.banner.offsetWidth; // מאתחל את האנימציה
    this.banner.classList.add('show');
    sound.play('stage_start');
  }

  private openSelect(): void {
    if (this.mode === 'play' || this.mode === 'bonus' || this.mode === 'feedback' || this.mode === 'modal') {
      this.transition(() => this.openSelectNow());
      return;
    }
    this.openSelectNow();
  }

  private openSelectNow(): void {
    this.mode = 'menu';
    this.dragHint.classList.remove('on');
    this.joystick.enabled = false;
    this.joystick.release();
    this.hud.show(false);
    this.clearChests(true);
    this.closeBonus();
    this.screens.select(
      (id) => this.progress.starsFor(id),
      (s) => this.transition(() => this.startStage(s)),
    );
  }

  private startStage(stage: Stage): void {
    if (isBonus(stage)) {
      this.startBonus(stage);
      return;
    }
    this.closeBonus();
    this.stage = stage;
    this.actor = this.pirate;
    this.pirate.root.visible = true;
    this.run = new StageRun(stage.kinds);
    this.stage3d.applyStage(stage);
    this.actor.resetPose(this.start0.x, this.start0.z);
    this.vel.set(0, 0);
    this.screens.hide();
    this.hud.show(true);
    const idx = STAGES.indexOf(stage) + 1;
    this.hud.setStage(`שלב ${idx} • ${stageLabel(stage)}`);
    this.showBanner(stage.arena, stageLabel(stage));
    this.clearChests(true);
    this.beginExercise();
  }

  /** תרגיל חדש: 4 תיבות עץ במשבצות אקראיות (לא מתחת לרגליים) */
  private beginExercise(): void {
    const run = this.run!;
    const snap = run.snapshot();
    this.refreshHud();
    this.hud.setEquation(formatFact(snap.exercise));

    const picked = pickSlots(snap.active.length, this.actor.getSteppingPoint(), Math.random, this.slots);
    snap.active.forEach((value, i) => {
      const chest = new Boombox(value);
      const slot = this.slots[picked[i]];
      chest.spawnAt(slot.x, slot.z, i * 0.08);
      this.stage3d.scene.add(chest.root);
      this.chests.push(chest);
    });

    this.mode = 'play';
    this.joystick.enabled = true;
    this.dragHint.classList.toggle('on', !this.hasMoved);
  }

  private resolve(cube: Boombox): void {
    const run = this.run!;
    const outcome = run.answer(cube.value);
    const ex = run.snapshot().exercise;
    this.pending = outcome;
    this.mode = 'feedback';
    this.feedbackLeft = TIMING.feedback;
    this.joystick.release();
    this.joystick.enabled = false;
    this.vel.set(0, 0);

    this.chests = this.chests.filter((c) => c !== cube);
    this.leaving.push(cube);

    if (outcome === 'correct' || outcome === 'complete') {
      cube.win();
      sound.playVaried('boom_right', 0.05);
      // בינוני (game-feel): מטבעות + ניצוצות + רעידה קטנה, בלי hit-stop (ילדות)
      this.fx.coins(cube.x, cube.z, outcome === 'complete' ? 36 : 22);
      this.fx.sparkle(cube.x, 1.6, cube.z + 0.8, outcome === 'complete' ? 34 : 18);
      this.stage3d.shake(outcome === 'complete' ? 0.4 : 0.22);
      this.actor.celebrate();
      this.hud.bump('right');
      this.hud.setEquation(formatFact(ex, ex.answer), 'right');
    } else {
      cube.sink();
      sound.play('boom_wrong');
      // קטן: ערפל + רעידה עדינה. טעות לא אמורה להרגיש כמו עונש
      // התיבה האפורה הפתוחה כבר מצוירת עם ערפל ירוק; מוסיפים רק ניצוצות ירוקים רכים
      this.fx.sparkle(cube.x, 1.2, cube.z + 0.8, 12, 0x7dffa8);
      this.stage3d.shake(0.14);
      this.actor.oops();
      this.hud.bump('wrong');
      this.hud.setEquation(formatFact(ex, cube.value, '≠'), 'wrong');
    }
    this.refreshHud();
  }

  // ── שלבי בונוס (זוגות / קו ריקוד) ─────────────────────────────────────────
  private startBonus(stage: Stage): void {
    this.stage = stage;
    this.run = null;
    this.closeBonus();
    this.clearChests(true);
    this.stage3d.applyStage(stage);
    // בבונוס אין הליכה: הדמות והג'ויסטיק יוצאים מהתמונה
    this.pirate.root.visible = false;
    this.joystick.enabled = false;
    this.joystick.release();
    this.dragHint.classList.remove('on');
    this.screens.hide();
    this.hud.show(true);
    this.hud.showBubble(false);
    const idx = STAGES.indexOf(stage) + 1;
    this.hud.setStage(`שלב ${idx} • בונוס`);
    this.showBanner(stage.arena, stageLabel(stage));
    this.bonus =
      stage.kind === 'pairs'
        ? { kind: 'pairs', run: new PairsRun(stage.targets ?? [10]), ui: new PairsStage((i, j) => this.onPair(i, j)) }
        : { kind: 'line', run: new LineRun(stage.kinds), ui: new LineStage((n) => this.onStep(n)) };
    this.stageHost.append(this.bonus.ui.el);
    this.syncBonus();
  }

  private syncBonus(): void {
    const b = this.bonus!;
    // שני ענפים, כדי ש-TS יחבר כל ממשק לתמונת המצב שלו
    if (b.kind === 'pairs') b.ui.render(b.run.snapshot());
    else b.ui.render(b.run.snapshot());
    this.refreshBonusHud();
    b.ui.enabled = true;
    this.mode = 'bonus';
  }

  private refreshBonusHud(): void {
    const snap = this.bonus!.run.snapshot();
    this.hud.setProgress(snap.correct, snap.goal);
    this.hud.setHearts(snap.maxMistakes - snap.mistakes, snap.maxMistakes);
  }

  private onPair(i: number, j: number): void {
    const b = this.bonus;
    if (this.mode !== 'bonus' || b?.kind !== 'pairs') return;
    const out = b.run.pair(i, j);
    b.ui.feedback(i, j, out, b.run.snapshot());
    this.afterBonusPick(out, 0);
  }

  private onStep(n: number): void {
    const b = this.bonus;
    if (this.mode !== 'bonus' || b?.kind !== 'line') return;
    const out = b.run.step(n);
    const animMs = b.ui.feedback(n, out, b.run.snapshot());
    this.afterBonusPick(out, animMs);
  }

  /** משותף לשני הבונוסים: נועלים קלט, ממתינים לאנימציה + השהיית הפידבק */
  private afterBonusPick(out: Outcome, animMs: number): void {
    const b = this.bonus!;
    b.ui.enabled = false;
    this.bonusPending = out;
    this.mode = 'feedback';
    this.feedbackLeft = TIMING.feedback + animMs / 1000;
    const right = out === 'correct' || out === 'complete';
    this.stage3d.shake(right ? (out === 'complete' ? 0.35 : 0.2) : 0.1);
    this.refreshBonusHud();
    if (right) this.hud.bump('right');
    else this.hud.bump('wrong');
  }

  private closeBonus(): void {
    this.bonus?.ui.el.remove();
    this.bonus = null;
    this.bonusPending = null;
    this.hud.showBubble(true);
  }

  private afterFeedback(): void {
    if (this.bonus) {
      this.afterBonusFeedback();
      return;
    }
    const run = this.run!;
    const outcome = this.pending;
    this.pending = null;

    if (outcome === 'complete') {
      this.mode = 'modal';
      this.clearChests(false);
      const stars = run.stars();
      const idx = STAGES.indexOf(this.stage);
      const next = STAGES[idx + 1];
      void this.progress.record(this.stage.id, stars).then(({ best, coins }) => {
        this.screens.complete(
          stars,
          best,
          coins,
          !!next,
          () => next && this.transition(() => this.startStage(next)),
          () => this.transition(() => this.startStage(this.stage)),
          () => this.openSelect(),
        );
      });
      return;
    }

    if (outcome === 'failed') {
      this.mode = 'modal';
      this.clearChests(false);
      this.screens.failed(
        () => {
          this.screens.hide();
          run.next(); // restart
          this.actor.resetPose(this.start0.x, this.start0.z);
          this.beginExercise();
        },
        () => this.openSelect(),
      );
      return;
    }

    run.next();
    if (outcome === 'correct') {
      this.clearChests(false);
      this.beginExercise();
      return;
    }

    // wrong: אותו תרגיל, התיבות שנשארו קופצות למשבצות חדשות
    const snap = run.snapshot();
    this.hud.setEquation(formatFact(snap.exercise));
    const picked = pickSlots(this.chests.length, this.actor.getSteppingPoint(), Math.random, this.slots);
    this.chests.forEach((c, i) => c.hopTo(this.slots[picked[i]].x, this.slots[picked[i]].z));
    this.mode = 'play';
    this.joystick.enabled = true;
  }

  private afterBonusFeedback(): void {
    const b = this.bonus!;
    const outcome = this.bonusPending;
    this.bonusPending = null;
    if (outcome === 'complete') {
      this.mode = 'modal';
      const stars = b.run.stars();
      const next = STAGES[STAGES.indexOf(this.stage) + 1];
      void this.progress.record(this.stage.id, stars).then(({ best, coins }) => {
        this.screens.complete(
          stars,
          best,
          coins,
          !!next,
          () => next && this.transition(() => this.startStage(next)),
          () => this.transition(() => this.startStage(this.stage)),
          () => this.openSelect(),
        );
      });
      return;
    }
    if (outcome === 'failed') {
      this.mode = 'modal';
      this.screens.failed(
        () => {
          this.screens.hide();
          b.run.next(); // איפוס
          this.syncBonus();
        },
        () => this.openSelect(),
      );
      return;
    }
    b.run.next();
    this.syncBonus();
  }

  private clearChests(instant: boolean): void {
    for (const c of this.chests) {
      if (instant) {
        this.stage3d.scene.remove(c.root);
        c.dispose();
      } else {
        c.vanish();
        this.leaving.push(c);
      }
    }
    this.chests = [];
    if (instant) {
      for (const c of this.leaving) {
        this.stage3d.scene.remove(c.root);
        c.dispose();
      }
      this.leaving = [];
    }
  }

  private refreshHud(): void {
    const s = this.run!.snapshot();
    this.hud.setProgress(s.correct, s.goal);
    this.hud.setHearts(s.maxMistakes - s.mistakes, s.maxMistakes);
  }

  // ── נקודת אחיזה לבדיקות (scripts/smoke.mjs) ───────────────────────────────
  debug() {
    return {
      mode: () => this.mode,
      sound: () => sound.debug(),
      snapshot: () => this.run?.snapshot() ?? null,
      cubes: () => this.chests.map((c) => ({ value: c.value, x: c.x, z: c.z, hittable: c.hittable })),
      bounds: () => this.stage3d.playBounds(),
      bonus: () => (this.bonus ? { kind: this.bonus.kind, ...this.bonus.run.snapshot() } : null),
      pair: (i: number, j: number) => this.onPair(i, j),
      step: (n: number) => this.onStep(n),
      slots: () => this.slots,
      player: () => this.actor.getSteppingPoint(),
      teleport: (x: number, z: number) => this.actor.root.position.set(x, 0, z),
    };
  }
}
