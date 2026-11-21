/**
 * המנצח: מחבר מכונת מצבים (rules) ← → במה תלת-ממדית, קלט ו-UI.
 *
 * מצבי המסך:
 *   menu      - כותרת / בחירת שלב (הזירה מאחור, בלי משחק)
 *   play      - הילדה מזיזה, בודקים דריכה על תיבות
 *   feedback  - השהיית פידבק אחרי פגיעה: התיבה נפתחת, הקלט נעול
 *
 * המיקומים (משבצות, נקודת התחלה, גבולות הליכה) נגזרים מהאזור שרואים בפועל
 * (Stage3D.playBounds) ומחושבים מחדש בכל שינוי גודל מסך.
 *   modal     - סיום שלב / ננסה שוב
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
import { StageRun, type Outcome } from './game/rules.ts';
import { STAGES, type Stage } from './game/stages.ts';
import { TreasureChest } from './render/TreasureChest.ts';
import { Fx } from './render/fx.ts';
import { PirateCharacter } from './render/PirateCharacter.ts';
import { Stage3D } from './render/Scene.ts';
import { Joystick } from './input/Joystick.ts';
import { Hud } from './ui/Hud.ts';
import { Screens } from './ui/screens.ts';
import { h } from './ui/dom.ts';

type Mode = 'menu' | 'play' | 'feedback' | 'modal';

export class Game {
  private readonly stage3d: Stage3D;
  private readonly pirate = new PirateCharacter();
  private readonly fx = new Fx();
  private readonly joystick: Joystick;
  private readonly hud: Hud;
  private readonly screens = new Screens();
  private readonly progress = new Progress();
  private readonly surface: HTMLElement;

  private chests: TreasureChest[] = [];
  private leaving: TreasureChest[] = [];
  /** משבצות התיבות ונקודת ההתחלה - בעולם, לפי המסך הנוכחי */
  private slots: Point[] = [];
  private start0: Point = { x: 0, z: 8 };
  private walk: PlayBounds = { zTop: -8, zBottom: 8, xlTop: -4, xrTop: 4, xlBottom: -4, xrBottom: 4 };
  private run: StageRun | null = null;
  private stage: Stage = STAGES[0];
  private mode: Mode = 'menu';
  private feedbackLeft = 0;
  private pending: Outcome | null = null;
  private readonly vel = new THREE.Vector2();
  private readonly headPoint = new THREE.Vector3();
  private readonly footPoint = new THREE.Vector3();
  private last = 0;
  private running = false;

  constructor(app: HTMLElement) {
    const host = h('div', { class: 'stage-host' });
    this.surface = h('div', { class: 'play-surface', 'aria-label': 'זירת המשחק. גוררים כדי ללכת.' });
    app.append(host);
    this.stage3d = new Stage3D(host);
    host.append(this.surface);

    this.hud = new Hud(() => this.openSelect());
    host.append(this.hud.bubble);
    app.append(this.hud.el, this.screens.el, h('div', { class: 'rotate-hint' }, h('span', {}, '📱'), 'סובבי את הטלפון לאורך'));

    this.joystick = new Joystick(this.surface);
    this.joystick.enabled = false;

    this.pirate.root.scale.setScalar(PLAYER.scale);
    this.stage3d.scene.add(this.pirate.root, this.fx.root);
    this.pirate.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else this.start();
    });
  }

  async boot(): Promise<void> {
    await Promise.all([this.progress.load(), this.stage3d.loadBackgrounds()]);
    this.stage3d.applyStage(this.stage);
    this.onResize();
    this.pirate.resetPose(this.start0.x, this.start0.z);
    this.hud.show(false);
    this.screens.title(() => this.openSelect());
    this.start();
  }

  private onResize(): void {
    this.stage3d.resize();
    const b = this.stage3d.playBounds();
    this.slots = layoutSlots(inset(b, ...SLOT_INSET));
    this.start0 = startPoint(inset(b, ...START_INSET));
    this.walk = inset(b, ...WALK_INSET);
    const p = this.pirate.root.position;
    const c = clampTo(this.walk, { x: p.x, z: p.z });
    p.x = c.x;
    p.z = c.z;
  }

  // ── לולאה ────────────────────────────────────────────────────────────────
  private start(): void {
    if (this.running) return;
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
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.tick(dt);
    this.stage3d.render();
    requestAnimationFrame(this.frame);
  };

  private tick(dt: number): void {
    if (this.mode === 'play') this.move(dt);
    else this.vel.multiplyScalar(Math.max(0, 1 - PLAYER.decel * dt));

    const p = this.pirate.root.position;
    this.pirate.update(dt, this.vel.x, this.vel.y, PLAYER.maxSpeed);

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
    this.headPoint.set(p.x, 2.05 * PLAYER.scale + 0.2, p.z);
    const foot = this.stage3d.toScreen(this.footPoint);
    const head = this.stage3d.toScreen(this.headPoint);
    this.hud.placeBubble(foot, head, this.surface.clientWidth, this.surface.clientHeight);
  }

  private move(dt: number): void {
    const j = this.joystick.vector;
    // ימינה במסך = +x, למטה במסך = +z
    const tx = j.x * PLAYER.maxSpeed;
    const tz = j.y * PLAYER.maxSpeed;
    const rate = this.joystick.active && (j.x || j.y) ? PLAYER.accel : PLAYER.decel;
    const k = Math.min(1, rate * dt);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.y += (tz - this.vel.y) * k;

    const p = this.pirate.root.position;
    const c = clampTo(this.walk, { x: p.x + this.vel.x * dt, z: p.z + this.vel.y * dt });
    p.x = c.x;
    p.z = c.z;
  }

  private checkHits(): void {
    const foot = this.pirate.getSteppingPoint();
    for (const c of this.chests) {
      if (c.hittable && stepsOn(foot, c)) {
        this.resolve(c);
        return;
      }
    }
  }

  // ── זרימת שלב ─────────────────────────────────────────────────────────────
  private openSelect(): void {
    this.mode = 'menu';
    this.joystick.enabled = false;
    this.joystick.release();
    this.hud.show(false);
    this.clearChests(true);
    this.screens.select(
      (id) => this.progress.starsFor(id),
      (s) => this.startStage(s),
      () => this.screens.title(() => this.openSelect()),
    );
  }

  private startStage(stage: Stage): void {
    this.stage = stage;
    this.run = new StageRun(stage.table);
    this.stage3d.applyStage(stage);
    this.pirate.resetPose(this.start0.x, this.start0.z);
    this.vel.set(0, 0);
    this.screens.hide();
    this.hud.show(true);
    const idx = STAGES.indexOf(stage) + 1;
    this.hud.setStage(`שלב ${idx} • כפולה ${stage.table}`);
    this.clearChests(true);
    this.beginExercise();
  }

  /** תרגיל חדש: 4 תיבות עץ במשבצות אקראיות (לא מתחת לרגליים) */
  private beginExercise(): void {
    const run = this.run!;
    const snap = run.snapshot();
    this.refreshHud();
    this.hud.setEquation(`${snap.exercise.table} × ${snap.exercise.multiplier} = ?`);

    const picked = pickSlots(snap.active.length, this.pirate.getSteppingPoint(), Math.random, this.slots);
    snap.active.forEach((value, i) => {
      const chest = new TreasureChest(value);
      const slot = this.slots[picked[i]];
      chest.spawnAt(slot.x, slot.z, i * 0.08);
      this.stage3d.scene.add(chest.root);
      this.chests.push(chest);
    });

    this.mode = 'play';
    this.joystick.enabled = true;
  }

  private resolve(cube: TreasureChest): void {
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
      this.fx.coins(cube.x, cube.z);
      this.pirate.celebrate();
      this.hud.setEquation(`${ex.table} × ${ex.multiplier} = ${ex.answer}`, 'right');
    } else {
      cube.sink();
      this.fx.greenMist(cube.x, cube.z);
      this.fx.dustPuff(cube.x, cube.z, 8);
      this.pirate.oops();
      this.hud.setEquation(`${ex.table} × ${ex.multiplier} ≠ ${cube.value}`, 'wrong');
    }
    this.refreshHud();
  }

  private afterFeedback(): void {
    const run = this.run!;
    const outcome = this.pending;
    this.pending = null;

    if (outcome === 'complete') {
      this.mode = 'modal';
      this.clearChests(false);
      const stars = run.stars();
      const idx = STAGES.indexOf(this.stage);
      const next = STAGES[idx + 1];
      void this.progress.record(this.stage.id, stars).then((best) => {
        this.screens.complete(
          stars,
          best,
          !!next,
          () => next && this.startStage(next),
          () => this.startStage(this.stage),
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
          this.pirate.resetPose(this.start0.x, this.start0.z);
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
    this.hud.setEquation(`${snap.exercise.table} × ${snap.exercise.multiplier} = ?`);
    const picked = pickSlots(this.chests.length, this.pirate.getSteppingPoint(), Math.random, this.slots);
    this.chests.forEach((c, i) => c.hopTo(this.slots[picked[i]].x, this.slots[picked[i]].z));
    this.mode = 'play';
    this.joystick.enabled = true;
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
      snapshot: () => this.run?.snapshot() ?? null,
      cubes: () => this.chests.map((c) => ({ value: c.value, x: c.x, z: c.z, hittable: c.hittable })),
      bounds: () => this.stage3d.playBounds(),
      slots: () => this.slots,
      player: () => this.pirate.getSteppingPoint(),
      teleport: (x: number, z: number) => this.pirate.root.position.set(x, 0, z),
    };
  }
}
