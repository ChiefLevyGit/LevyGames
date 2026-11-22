/**
 * הרקעים המצוירים (Gemini, 1536×2752 → webp 1024 רוחב).
 * המקורות: Design.info/art-originals/ (מחוץ לגיט) ו-lab/Double-Trouble/.
 * ארבעת האחרונים + המסכות: scripts/prepare_backgrounds.py
 */
import beach from '../assets/bg/beach.webp';
import jungle from '../assets/bg/jungle.webp';
import cave from '../assets/bg/cave.webp';
import ship from '../assets/bg/ship.webp';
import lagoon from '../assets/bg/lagoon.webp';
import harbor from '../assets/bg/harbor.webp';
import volcano from '../assets/bg/volcano.webp';
import village from '../assets/bg/village.webp';
import skull from '../assets/bg/skull.webp';
import volcanoGlow from '../assets/bg/volcano-glow.webp';
import lagoonWater from '../assets/bg/lagoon-water.webp';
import type { Stage } from '../game/stages.ts';

export const BACKGROUNDS: Record<Stage['bg'], string> = { beach, jungle, cave, ship, lagoon, harbor, volcano, village, skull };

/** מסכות לשכבות האנימציה (ambient.ts) */
export const MASKS = { volcanoGlow, lagoonWater } as const;
