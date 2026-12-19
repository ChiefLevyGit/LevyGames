// כמה מטבעות שווה התקדמות. פונקציות טהורות, בלי אחסון.
// הארנק (js/avatar-wallet.js) משלם לפיהן, והמשחק רק *מציג* לפיהן. אף משחק לא כותב לארנק.
//
// החלטת אלעד (19/12/2026): רק משחק שעבר לעיצוב של הדמויות מזכה במטבעות.
// משחק שאין לו שורה כאן = 0. כשמשחק עובר עיצוב, מוסיפים לו שורה.

export const WELCOME_GIFT = 50;

// כמה לכל שלב, ובונוס חד-פעמי כשמסיימים שלב מסוים
const LEVEL_RULES = {
  'prophecy-maze': { perLevel: 3, bonus: { 4: 5, 8: 7, 12: 10, 15: 10, 20: 10 } }, // 20 שלבים = 102
};

// סך המטבעות ששווים done שלבים ראשונים. ההפרש בין שני ערכים = התשלום על מה שנוסף.
export function coinsForLevels(gameId, done) {
  const rule = LEVEL_RULES[gameId];
  if (!rule) return 0;
  const n = Math.max(0, Math.floor(Number(done) || 0));
  const bonus = Object.entries(rule.bonus).reduce((sum, [level, coins]) => sum + (n >= Number(level) ? coins : 0), 0);
  return n * rule.perLevel + bonus;
}

// הפירוט של שלב אחד, לתצוגה במסך הניצחון: { base, bonus }
export function coinsAtLevel(gameId, level) {
  const rule = LEVEL_RULES[gameId];
  return { base: rule?.perLevel || 0, bonus: rule?.bonus[level] || 0 };
}
