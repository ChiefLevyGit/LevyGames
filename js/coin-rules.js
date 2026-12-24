// כמה מטבעות שווה התקדמות. פונקציות טהורות, בלי אחסון.
// הארנק (js/avatar-wallet.js) משלם לפיהן, והמשחק רק *מציג* לפיהן. אף משחק לא כותב לארנק.
//
// החלטת אלעד (19/12/2026): רק משחק שעבר לעיצוב של הדמויות מזכה במטבעות.
// משחק שאין לו שורה כאן = 0. כשמשחק עובר עיצוב, מוסיפים לו שורה.
//
// החלטת אלעד (19/12/2026): משחק ותיק שמתחיל לזכות לא משלם על שלבים ישנים. לכן הוא מדווח
// payFrom: כמה שלבים כבר היו גמורים בפתיחה הראשונה של הגרסה המזכה (נשמר פעם אחת ולא משתנה):
//   reportProgress(id, { kind: 'levels', done, total, payFrom })
// עד שהוא לא דיווח payFrom הוא לא משלם כלום. isNew = משחק שמזכה מיום הולדתו, אין בו שלבים ישנים.

export const WELCOME_GIFT = 50;

// כמה לכל שלב, ובונוס חד-פעמי כשמסיימים שלב מסוים
const LEVEL_RULES = {
  'prophecy-maze': { isNew: true, perLevel: 3, bonus: { 4: 5, 8: 7, 12: 10, 15: 10, 20: 10 } }, // 20 שלבים = 102
  'math-quiz': { isNew: true, perLevel: 3, bonus: {} }, // 100 שאלות = 300
};

// סך המטבעות ששווים done שלבים ראשונים. ההפרש בין שני ערכים = התשלום על מה שנוסף.
export function coinsForLevels(gameId, done) {
  const rule = LEVEL_RULES[gameId];
  if (!rule) return 0;
  const n = Math.max(0, Math.floor(Number(done) || 0));
  const bonus = Object.entries(rule.bonus).reduce((sum, [level, coins]) => sum + (n >= Number(level) ? coins : 0), 0);
  return n * rule.perLevel + bonus;
}

// מאיזה שלב מתחילים לשלם. record = הרקורד מחוזה ההתקדמות.
export function payFrom(gameId, record) {
  if (LEVEL_RULES[gameId]?.isNew) return 0;
  return Math.max(0, Number(record.payFrom ?? record.done) || 0);
}

// הפירוט של שלב אחד, לתצוגה במסך הניצחון: { base, bonus }
export function coinsAtLevel(gameId, level) {
  const rule = LEVEL_RULES[gameId];
  return { base: rule?.perLevel || 0, bonus: rule?.bonus[level] || 0 };
}
