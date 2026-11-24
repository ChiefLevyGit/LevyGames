/**
 * רקעי העולמות (Gemini, 1536×2752 → webp 1024 רוחב).
 * המקורות: Design.info/art-originals/bg-*.jpg (מחוץ לגיט) → scripts/prepare_backgrounds.py
 */
import street from '../assets/bg/street.webp';
import studio from '../assets/bg/studio.webp';
import rooftop from '../assets/bg/rooftop.webp';
import skatepark from '../assets/bg/skatepark.webp';
import subway from '../assets/bg/subway.webp';
import court from '../assets/bg/court.webp';
import disco from '../assets/bg/disco.webp';
import stage from '../assets/bg/stage.webp';
import type { Stage } from '../game/stages.ts';

export const BACKGROUNDS: Record<Stage['bg'], string> = { street, studio, rooftop, skatepark, subway, court, disco, stage };
