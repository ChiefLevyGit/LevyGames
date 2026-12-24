// ולידציה של בנק השאלות של math-quiz. הרצה: node scripts/validate-math-quiz.mjs
import { QUESTIONS } from '../games/math-quiz/js/questions.js';
import { SOLUTIONS } from '../games/math-quiz/js/solutions.js';

const errors = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const plainNumber = (text) => String(text).replace(/,/g, '');
// מחשב ביטוי כמו "5 × 3 + 3" או "56 : 8". מקבל רק ספרות ופעולות.
function evaluate(expression) {
  const js = plainNumber(expression).replace(/−/g, '-').replace(/×/g, '*').replace(/:/g, '/');
  if (!/^[\d\s+\-*/()]+$/.test(js)) return NaN;
  return Function(`return (${js});`)();
}

check(QUESTIONS.length === 100, `צריך 100 שאלות, יש ${QUESTIONS.length}`);
check(new Set(QUESTIONS.map((q) => q.id)).size === QUESTIONS.length, 'יש id כפול');

const lastDifficulty = {};
QUESTIONS.forEach((q, i) => {
  const at = `${q.id}:`;
  check(q.level === i + 1, `${at} level ${q.level} לא לפי הסדר`);
  check(q.chapter === Math.ceil(q.level / 10), `${at} chapter שגוי`);
  check(q.prompt && q.explanation && q.visual?.kind, `${at} חסר prompt / explanation / visual`);
  if (q.type === 'mc') {
    check(q.choices?.length === 4 && new Set(q.choices).size === 4, `${at} צריך 4 אפשרויות שונות`);
    check(q.choices?.includes(q.answer), `${at} התשובה לא בין האפשרויות`);
  } else {
    check(q.type === 'input', `${at} type לא מוכר`);
    check(/^\d{1,5}$/.test(q.answer), `${at} תשובה לא מספרית: ${q.answer}`);
  }
  check(q.difficulty >= (lastDifficulty[q.topic] || 0), `${at} הקושי יורד בנושא ${q.topic}`);
  lastDifficulty[q.topic] = q.difficulty;
  check(!i || QUESTIONS[i - 1].topic !== q.topic, `${at} אותו נושא כמו השאלה הקודמת`);

  const v = q.visual;
  if (v.kind === 'column') {
    const sign = v.op === '-' ? -1 : 1;
    if (String(v.a).includes('?')) { // ספרה חסרה
      const a = Number(String(v.a).replace('?', q.answer));
      check(a + sign * v.b === v.result, `${at} הספרה ${q.answer} לא סוגרת את התרגיל`);
    } else {
      const value = v.a + sign * v.b;
      // q086: התשובה היא משפט ("לא, התשובה היא 443")
      const given = /[א-ת]/.test(q.answer) ? plainNumber(q.answer).match(/\d+$/)?.[0] : plainNumber(q.answer);
      check(Number(given) === value, `${at} ${v.a} ${v.op} ${v.b} = ${value}, לא ${q.answer}`);
    }
  }
  if (v.kind === 'balance') {
    const left = evaluate(v.left.replace('?', q.answer));
    check(left === evaluate(v.right), `${at} המאזניים לא מאוזנים: ${v.left} עם ${q.answer} = ${left}, ימין ${v.right}`);
  }
});

// פתרונות מלאים: קיים לכל שאלה, כל שוויון נכון, והשורה האחרונה כוללת את התשובה
const HEBREW = /[א-ת]/;
const SUPPORTED = /^[\d\s+−×:=(),?☐<>…]+$/;
check(Object.keys(SOLUTIONS).length === QUESTIONS.length, 'מספר הפתרונות שונה ממספר השאלות');
for (const q of QUESTIONS) {
  const lines = SOLUTIONS[q.id];
  if (!lines?.length) { errors.push(`${q.id}: אין פתרון`); continue; }
  for (const text of lines) {
    if (!HEBREW.test(text)) check(SUPPORTED.test(text), `${q.id}: תו שאין לו כתב יד: ${text}`);
    for (const [run] of text.matchAll(/[\d(][\d\s+−×:=(),]*=[\d\s+−×:=(),]*\d\)?/g)) {
      const sides = run.split('=').map(evaluate);
      check(sides.every((x) => x === sides[0]), `${q.id}: שוויון לא נכון: ${run}`);
    }
  }
  const last = plainNumber(lines.at(-1));
  let answer = plainNumber(q.answer);
  if (HEBREW.test(answer) && /\d/.test(answer)) answer = answer.match(/\d+$/)[0]; // q086
  const pattern = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/___/g, '\\d+');
  check(new RegExp(`(^|[^\\d])${pattern}($|[^\\d])`).test(last), `${q.id}: השורה האחרונה בלי התשובה ${q.answer}: ${lines.at(-1)}`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} שגיאות`);
  process.exit(1);
}
const count = (key) => QUESTIONS.reduce((acc, q) => ({ ...acc, [q[key]]: (acc[q[key]] || 0) + 1 }), {});
console.log('OK: 100 questions', JSON.stringify({ type: count('type'), topic: count('topic'), difficulty: count('difficulty') }));
