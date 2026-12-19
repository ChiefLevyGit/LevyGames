// צלילים מסונתזים, בלי קבצים. הבסיס מהדוגמה של ג'מיני, בגוונים רכים (בלי sawtooth).
// ההשתקה: המפתח הגלובלי 'sound.muted', משותף לכל האתר.
import { readGlobal, writeGlobal } from '../../../js/storage.js?v=2';

const MUTE_KEY = 'sound.muted';
let ctx = null;
let muted = false;

export async function initMute() { muted = (await readGlobal(MUTE_KEY, false)) === true; return muted; }
export async function toggleMute() { muted = !muted; await writeGlobal(MUTE_KEY, muted); return muted; }

function tone(freq, duration, { type = 'sine', vol = 0.13, delay = 0, to = null } = {}) {
  if (muted) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  } catch { /* בלי Web Audio - פשוט שקט */ }
}

export const sfx = {
  click: () => tone(540, 0.08, { type: 'triangle', vol: 0.1, to: 680 }),
  remove: () => tone(380, 0.08, { type: 'triangle', vol: 0.09, to: 260 }),
  step: () => tone(320, 0.12, { to: 440 }),
  turn: () => tone(440, 0.12, { type: 'triangle', vol: 0.1, to: 560 }),
  star: () => { tone(784, 0.16); tone(1046.5, 0.26, { delay: 0.08 }); },
  bump: () => { tone(220, 0.2, { type: 'triangle', to: 130 }); },
  fall: () => { tone(520, 0.45, { to: 130 }); tone(240, 0.2, { delay: 0.45, vol: 0.08, to: 180 }); },
  hmm: () => { tone(400, 0.16, { type: 'triangle', vol: 0.1 }); tone(330, 0.22, { type: 'triangle', vol: 0.1, delay: 0.15 }); },
  win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.3, { type: 'triangle', delay: i * 0.11 })),
};
