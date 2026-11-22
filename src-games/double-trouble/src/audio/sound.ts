/**
 * צלילים (ElevenLabs, 23/11). המקור: art-src/sounds.txt + art-src/audio/,
 * מנורמלים ל-‎-20 LUFS לתוך src/assets/audio/ (scripts/normalize_audio.py).
 *
 * - אפקטים בלבד, בלי מוזיקת רקע.
 * - WebAudio: נפתח במגע הראשון (דרישת דפדפן), ואז כל הקבצים נטענים מראש.
 * - השתקה = master gain אחד, ונשמרת במפתח הגלובלי של הפורטל (sound.muted),
 *   משותף לכל המשחקים. מחוץ לפורטל - localStorage של המשחק.
 */
import { createMuteStore } from '@levygames/game-kit';
import ui_tap from '../assets/audio/ui_tap.mp3';
import stage_start from '../assets/audio/stage_start.mp3';
import chest_correct from '../assets/audio/chest_correct.mp3';
import chest_wrong from '../assets/audio/chest_wrong.mp3';
import stage_win from '../assets/audio/stage_win.mp3';
import stage_fail from '../assets/audio/stage_fail.mp3';
import star_pop from '../assets/audio/star_pop.mp3';
import dig_found from '../assets/audio/dig_found.mp3';
import dig_wrong from '../assets/audio/dig_wrong.mp3';
import cannon_fire from '../assets/audio/cannon_fire.mp3';
import cannon_hit from '../assets/audio/cannon_hit.mp3';
import cannon_miss from '../assets/audio/cannon_miss.mp3';
import ship_sink from '../assets/audio/ship_sink.mp3';

const FILES = {
  ui_tap,
  stage_start,
  chest_correct,
  chest_wrong,
  stage_win,
  stage_fail,
  star_pop,
  dig_found,
  dig_wrong,
  cannon_fire,
  cannon_hit,
  cannon_miss,
  ship_sink,
};
export type SfxName = keyof typeof FILES;

/** תיקון עוצמה עדין פר צליל, מעל הנרמול (הלימיטר השאיר כמה מהם קצת מתחת ליעד) */
const GAIN: Partial<Record<SfxName, number>> = {
  ui_tap: 0.8,
  cannon_hit: 1.25,
  cannon_fire: 1.1,
  dig_found: 1.1,
};

const mute = createMuteStore('doubletrouble:muted');

type PlayOpts = { delay?: number; rate?: number; gain?: number };
/** צליל שהתבקש לפני שהפענוח נגמר מתנגן רק אם עברו פחות מזה (אחרת הוא כבר לא קשור למה שרואים) */
const QUEUE_MS = 600;

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly buffers = new Map<SfxName, AudioBuffer>();
  private readonly buttons = new Set<HTMLButtonElement>();
  muted = false;
  /** הקבצים יורדים כבר בטעינת הדף (fetch לא צריך מגע); רק הפענוח מחכה ל-AudioContext */
  private readonly raw: Promise<[SfxName, ArrayBuffer | null][]>;

  constructor() {
    this.raw = Promise.all(
      (Object.entries(FILES) as [SfxName, string][]).map(async ([name, url]): Promise<[SfxName, ArrayBuffer | null]> => {
        try {
          return [name, await (await fetch(url)).arrayBuffer()];
        } catch (err) {
          console.warn(`[sound] לא ירד: ${name}`, err);
          return [name, null];
        }
      }),
    );
    void mute.load().then((m) => this.applyMuted(m));
    // המגע הראשון בכל מקום פותח את האודיו
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  private unlock(): void {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
      void this.loadAll();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private async loadAll(): Promise<void> {
    const raw = await this.raw;
    await Promise.all(
      raw.map(async ([name, data]) => {
        if (!data) return;
        try {
          this.buffers.set(name, await this.ctx!.decodeAudioData(data));
        } catch (err) {
          console.warn(`[sound] לא פוענח: ${name}`, err);
        }
      }),
    );
    // מה שהתבקש בזמן הפענוח (הטפיחה של המגע הראשון, פעמון הפתיח) - אם זה עדיין טרי
    const now = performance.now();
    const queued = this.queue.splice(0);
    for (const q of queued) if (now - q.at < QUEUE_MS) this.play(q.name, q.opts);
  }

  private readonly queue: { name: SfxName; opts: PlayOpts; at: number }[] = [];

  /** @param delay שניות. @param rate גובה/מהירות (וריאציה קטנה מונעת חזרתיות) */
  play(name: SfxName, opts: PlayOpts = {}): void {
    if (!this.ctx || !this.master || this.muted) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      // האודיו נפתח אבל הקבצים עוד בפענוח: שומרים לרגע
      if (this.buffers.size === 0) this.queue.push({ name, opts, at: performance.now() });
      return;
    }
    this.played[name] = (this.played[name] ?? 0) + 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate ?? 1;
    const g = this.ctx.createGain();
    g.gain.value = (GAIN[name] ?? 1) * (opts.gain ?? 1);
    src.connect(g).connect(this.master);
    src.start(this.ctx.currentTime + (opts.delay ?? 0));
  }

  /** וריאציה אקראית קטנה בגובה, לצלילים שחוזרים הרבה */
  playVaried(name: SfxName, spread = 0.06): void {
    this.play(name, { rate: 1 + (Math.random() * 2 - 1) * spread });
  }

  /** לבדיקות: מצב האודיו וכמה צלילים נוגנו מכל סוג */
  readonly played: Partial<Record<SfxName, number>> = {};
  debug() {
    return { state: this.ctx?.state ?? 'none', buffers: this.buffers.size, total: Object.keys(FILES).length, muted: this.muted, played: { ...this.played } };
  }

  toggle(): void {
    this.applyMuted(!this.muted);
    void mute.save(this.muted);
    if (!this.muted) this.play('ui_tap');
  }

  private applyMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.03);
    for (const b of this.buttons) this.paint(b);
  }

  private paint(b: HTMLButtonElement): void {
    b.textContent = this.muted ? '🔇' : '🔊';
    b.setAttribute('aria-label', this.muted ? 'הפעלת צלילים' : 'השתקת צלילים');
    b.setAttribute('aria-pressed', String(this.muted));
  }

  /** כפתור השתקה. כמה כפתורים (HUD, מפה) מסונכרנים ביניהם */
  button(extraClass = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `icon-btn sound-btn ${extraClass}`.trim();
    b.dataset.noTap = '';
    b.addEventListener('click', () => this.toggle());
    this.buttons.add(b);
    this.paint(b);
    return b;
  }
}

export const sound = new Sound();

/** טפיחה לכל לחיצה על כפתור או תחנה במפה (מאזין אחד למסמך) */
export function installTapSound(root: HTMLElement): void {
  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('.btn, .icon-btn, .tm-station');
    if (!el || el.hasAttribute('data-no-tap') || (el as HTMLButtonElement).disabled) return;
    sound.playVaried('ui_tap', 0.08);
  });
}
