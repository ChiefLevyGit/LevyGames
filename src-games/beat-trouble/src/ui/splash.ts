/**
 * מסך הפתיחה. ה-HTML וה-CSS שלו נמצאים ב-index.html וב-src/splash.css, כדי
 * שיופיע לפני שה-JS נטען. כאן רק ממלאים מספרים ומסיימים.
 */

/** זמן מינימלי מתחילת הטעינה של הדף, כדי שהנחיתה והחבל יספיקו להתנגן */
const MIN_MS = 2400;
const FINISH_MS = 300; // השלמת החבל
const FADE_MS = 350; // היעלמות

const el = () => document.getElementById('splash');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function splashStats(islandsDone: number, islandsTotal: number, stars: number): void {
  const s = el();
  if (!s) return;
  const islands = document.getElementById('splash-islands');
  const st = document.getElementById('splash-stars');
  if (islands) islands.textContent = `${islandsDone}/${islandsTotal}`;
  if (st) st.textContent = String(stars);
  s.classList.add('has-stats');
}

/** מחכה לזמן המינימלי, משלים את החבל, ומעלים את המסך */
export async function finishSplash(): Promise<void> {
  const s = el();
  if (!s) return;
  const left = MIN_MS - performance.now();
  if (left > 0) await wait(left);
  s.classList.add('ready');
  await wait(FINISH_MS);
  s.classList.add('out');
  await wait(FADE_MS);
  s.remove();
}

/** בלי המתנה (למשל כשאין WebGL ומוצגת הודעת שגיאה) */
export function dropSplash(): void {
  el()?.remove();
}
