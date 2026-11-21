/**
 * הרקעים המצוירים (Gemini, 1536×2752 → webp 1024 רוחב).
 * המקורות: Design.info/art-originals/ (מחוץ לגיט) ו-lab/Double-Trouble/.
 */
import beach from '../assets/bg/beach.webp';
import jungle from '../assets/bg/jungle.webp';
import cave from '../assets/bg/cave.webp';
import ship from '../assets/bg/ship.webp';
import lagoon from '../assets/bg/lagoon.webp';
import type { Stage } from '../game/stages.ts';

export const BACKGROUNDS: Record<Stage['bg'], string> = { beach, jungle, cave, ship, lagoon };
