/**
 * הספרייטים מהתמונות של אלעד (Gemini), אחרי scripts/prepare_dancer.py.
 * נטענים פעם אחת ב-boot; כל הבומבוקסים והדמות משתפים את אותן טקסטורות.
 */
import * as THREE from 'three';
import dancerTurn from '../assets/sprites/dancer-turn.webp';
import dancerWalkFront from '../assets/sprites/dancer-walkFront.webp';
import dancerWalkBack from '../assets/sprites/dancer-walkBack.webp';
import dancerWalkSide from '../assets/sprites/dancer-walkSide.webp';
import dancerHappy from '../assets/sprites/dancer-happy.webp';
import dancerOops from '../assets/sprites/dancer-oops.webp';
import boomIdle from '../assets/sprites/boombox-idle.webp';
import boomRight from '../assets/sprites/boombox-right.webp';
import boomWrong from '../assets/sprites/boombox-wrong.webp';
import sticker from '../assets/sprites/sticker.webp';

const URLS = { dancerTurn, dancerWalkFront, dancerWalkBack, dancerWalkSide, dancerHappy, dancerOops, boomIdle, boomRight, boomWrong, sticker };
export type SpriteKey = keyof typeof URLS;

const loaded = new Map<SpriteKey, THREE.Texture>();

export async function loadSprites(maxAnisotropy: number): Promise<void> {
  const loader = new THREE.TextureLoader();
  await Promise.all(
    (Object.keys(URLS) as SpriteKey[]).map(async (k) => {
      const tex = await loader.loadAsync(URLS[k]);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, maxAnisotropy);
      loaded.set(k, tex);
    }),
  );
}

export function sprite(k: SpriteKey): THREE.Texture {
  const t = loaded.get(k);
  if (!t) throw new Error(`ספרייט ${k} לא נטען - loadSprites() לפני יצירת אובייקטים`);
  return t;
}

/** יחס רוחב/גובה של התמונה */
export function aspect(t: THREE.Texture): number {
  const img = t.image as { width: number; height: number };
  return img.width / img.height;
}

/** צל עגול רך על הקרקע - לספרייטים, שלא מטילים צל במפת הצללים */
let blobTexture: THREE.CanvasTexture | null = null;
export function blobShadow(width: number, depth: number, opacity = 0.32): THREE.Mesh {
  if (!blobTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    blobTexture = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: blobTexture, transparent: true, opacity, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = 1;
  return m;
}
