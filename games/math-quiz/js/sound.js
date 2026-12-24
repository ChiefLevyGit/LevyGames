// צלילים קיימים בלבד, דרך js/sfx.js. ההשתקה: המפתח הגלובלי 'sound.muted', משותף לכל האתר.
import { jdSound, localSound, play } from '../../../js/sfx.js?v=1';
import { readGlobal, writeGlobal } from '../../../js/storage.js?v=2';

const MUTE_KEY = 'sound.muted';
let muted = false;

const SOUNDS = {
  tap: jdSound('Cursor - 1', 0.35),
  right: jdSound('Select - 1', 0.5),
  again: jdSound('Cursor - 3', 0.25), // טעות: רך, בלי צליל עונש
  explain: jdSound('Popup Open - 1', 0.3),
  coins: localSound('loot-pickup.mp3', 0.4),
  chapter: localSound('level-up.mp3', 0.45),
};

export async function initMute() { muted = (await readGlobal(MUTE_KEY, false)) === true; return muted; }
export async function toggleMute() { muted = !muted; await writeGlobal(MUTE_KEY, muted); return muted; }
export const sfx = (name) => { if (!muted) play(SOUNDS[name]); };
