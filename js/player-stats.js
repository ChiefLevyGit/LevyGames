// הנתונים של שחקן אחד, לדף האוצרות ולדף ההישגים. רק קורא.
import { GAMES, PORTAL_GAMES, RETIRED_GAMES } from './games-data.js?v=21';
import { readAllProgress, readFor, STATS_NS, dayKey } from './storage.js?v=2';
import { summarize, computeAchievements } from './achievements.js?v=1';

export const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

// גם משחק שלא בגרסה הזו: הזמן ששיחקו בו אמיתי, וצריך שם להציג
const gameById = Object.fromEntries([...GAMES, ...RETIRED_GAMES].map((g) => [g.id, g]));
export const gameName = (id) => gameById[id]?.card?.name || gameById[id]?.name || id;

export async function loadStats(profile) {
  const [progress, raw] = await Promise.all([readAllProgress(profile.id), readFor(profile.id, STATS_NS, null)]);
  const stats = raw?.v === 1 ? raw : { games: {}, days: {}, records: [] };
  const summary = summarize(progress, stats, PORTAL_GAMES, dayKey());
  return { profile, progress, stats, summary, achievements: computeAchievements(summary) };
}

export function fmtTime(ms) {
  if (ms > 0 && ms < 60_000) return 'פחות מדקה';
  const min = Math.round((ms || 0) / 60_000);
  if (min < 60) return `${min} דק׳`;
  const rest = min % 60;
  return `${Math.floor(min / 60)}:${String(rest).padStart(2, '0')} שעות`;
}

export function fmtAgo(ts) {
  if (!ts) return '—';
  const days = Math.round((new Date(dayKey()) - new Date(dayKey(new Date(ts)))) / 86_400_000);
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  return `לפני ${days} ימים`;
}

export const fmtDays = (n) => (n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`);

// n הימים האחרונים, מהישן לחדש
export function lastDays(n) {
  const noon = new Date();
  noon.setHours(12, 0, 0, 0);
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(noon);
    date.setDate(noon.getDate() - (n - 1 - i));
    return { key: dayKey(date), date };
  });
}
