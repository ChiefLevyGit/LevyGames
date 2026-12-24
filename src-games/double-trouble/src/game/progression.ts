/**
 * כוכבים, שמירה ודיווח לפורטל. הדיווח הוא נגזרת של השמירה - באותה קריאה
 * (חוק שני ב-CLAUDE.md של הריפו).
 *
 * אזהרה: `namespace` ו-`fallbackKey` הם חוזה מול מה שכבר שמור. לא משנים בלי מיגרציה.
 */
import { createSaveStore } from '@levygames/game-kit';
import { STAGES } from './stages.ts';

export interface SaveData {
  v: 1;
  /** stageId → הכי הרבה כוכבים שהושגו (1-3) */
  stars: Record<string, number>;
}

function sanitize(raw: unknown): SaveData {
  const out: SaveData = { v: 1, stars: {} };
  if (!raw || typeof raw !== 'object') return out;
  const stars = (raw as { stars?: unknown }).stars;
  if (!stars || typeof stars !== 'object') return out;
  for (const s of STAGES) {
    const n = (stars as Record<string, unknown>)[s.id];
    if (typeof n === 'number' && Number.isFinite(n)) out.stars[s.id] = Math.max(0, Math.min(3, Math.round(n)));
  }
  return out;
}

const store = createSaveStore<SaveData>({
  gameId: 'double-trouble',
  namespace: 'doubleTrouble.v1',
  fallbackKey: 'doubletrouble:v1',
  sanitize,
  paysCoins: true,
});

export class Progress {
  private data: SaveData = { v: 1, stars: {} };

  async load(): Promise<void> {
    this.data = await store.load();
  }

  starsFor(stageId: string): number {
    return this.data.stars[stageId] ?? 0;
  }

  /** למסך הפתיחה: כמה איים הושלמו (כוכב אחד לפחות) וכמה כוכבים בסך הכול */
  summary(): { done: number; total: number; stars: number } {
    let done = 0;
    let stars = 0;
    for (const s of STAGES) {
      const n = this.starsFor(s.id);
      if (n > 0) done++;
      stars += n;
    }
    return { done, total: STAGES.length, stars };
  }

  /** שומר רק שיפור. best = שיא חדש, coins = כמה מטבעות השלב הוסיף (רק בפעם הראשונה שמסיימים אותו). */
  async record(stageId: string, stars: number): Promise<{ best: boolean; coins: number }> {
    if (stars <= this.starsFor(stageId)) return { best: false, coins: 0 };
    this.data.stars[stageId] = stars;
    const done = STAGES.filter((s) => this.starsFor(s.id) > 0).length;
    const coins = await store.save(this.data, { kind: 'levels', done, total: STAGES.length });
    return { best: true, coins };
  }
}
