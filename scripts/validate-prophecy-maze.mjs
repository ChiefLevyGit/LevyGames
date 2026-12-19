#!/usr/bin/env node
// ולידציה של מבוך הנבואה: node scripts/validate-prophecy-maze.mjs
// לכל שלב: אפשר לסיים, ואפשר לאסוף את *כל* מטבעות הכוכב, בתוך מספר הפקודות המותר.
// הפתרון נבדק דרך המנוע האמיתי של המשחק, לא דרך החיפוש. ועוד: טבלת המטבעות של אלעד.
import { LEVELS } from '../games/prophecy-maze/js/levels.js';
import { CommandMazeEngine, DELTA } from '../games/prophecy-maze/js/engine.js';
import { coinsForLevels } from '../js/coin-rules.js';

const ORDER = 'NESW';
function solve(lv, allStars) {
  const blocked = new Set(lv.obstacles.map((o) => `${o.x},${o.y}`));
  const bit = new Map(lv.stars.map((s, i) => [`${s.x},${s.y}`, 1 << i]));
  const full = (1 << lv.stars.length) - 1;
  const queue = [{ ...lv.start, mask: 0, path: '' }];
  const seen = new Set([`${lv.start.x},${lv.start.y},${lv.start.dir},0`]);
  for (let head = 0; head < queue.length; head += 1) {
    const s = queue[head];
    for (const cmd of 'FLR') {
      const n = { ...s, path: s.path + cmd };
      if (cmd === 'F') {
        n.x += DELTA[s.dir].dx; n.y += DELTA[s.dir].dy;
        const key = `${n.x},${n.y}`;
        if (n.x < 0 || n.y < 0 || n.x >= lv.width || n.y >= lv.height || blocked.has(key)) continue;
        n.mask |= bit.get(key) || 0;
        if (n.x === lv.battery.x && n.y === lv.battery.y) {
          if (!allStars || n.mask === full) return n.path;
          continue;
        }
      } else n.dir = ORDER[(ORDER.indexOf(s.dir) + (cmd === 'R' ? 1 : 3)) % 4];
      const id = `${n.x},${n.y},${n.dir},${n.mask}`;
      if (!seen.has(id)) { seen.add(id); queue.push(n); }
    }
  }
  return null;
}

const MAX_SIZE = 7; // 7x7 הוא הגבול שעדיין קריא בטלפון של 360px
let bad = 0;
const fail = (msg) => { bad += 1; console.error('FAIL', msg); };
const engine = new CommandMazeEngine(LEVELS);
LEVELS.forEach((lv, i) => {
  if (lv.id !== i + 1) fail(`שלב ${lv.id}: המספר לא תואם למיקום`);
  engine.loadLevel(i);
  if (Math.max(lv.width, lv.height) > MAX_SIZE) fail(`שלב ${lv.id}: ${lv.width}x${lv.height}, המקסימום ${MAX_SIZE}x${MAX_SIZE}`);
  const cells = [lv.start, lv.battery, ...lv.obstacles, ...lv.stars].map((c) => `${c.x},${c.y}`);
  if (new Set(cells).size !== cells.length) fail(`שלב ${lv.id}: שני דברים על אותו אריח`);
  for (const all of [false, true]) {
    const path = solve(lv, all);
    if (!path || path.length > lv.maxCommands) { fail(`שלב ${lv.id}: ${all ? 'כל המטבעות' : 'סיום'} = ${path?.length ?? 'בלתי אפשרי'}, מותר ${lv.maxCommands}`); continue; }
    const sim = engine.simulateProgram([...path]);
    if (sim.outcome !== 'win' || (all && sim.starsCollected !== sim.totalStars)) fail(`שלב ${lv.id}: המנוע לא מסכים עם הפתרון ${path}`);
    if (all) console.log(`שלב ${lv.id} (${lv.width}x${lv.height}): ${path.length}/${lv.maxCommands} פקודות, ${path.replace(/F/g, '').length} פניות, ${path}`);
  }
});
for (const [done, coins] of [[0, 0], [1, 3], [3, 9], [4, 17], [8, 36], [12, 58], [15, 77], [16, 80], [19, 89], [20, 102]]) {
  if (coinsForLevels('prophecy-maze', done) !== coins) fail(`מטבעות אחרי ${done} שלבים: ${coinsForLevels('prophecy-maze', done)}, צריך ${coins}`);
}
for (const other of ['math-tower', 'code-a-bot']) if (coinsForLevels(other, 12)) fail(`${other} לא אמור לזכות במטבעות`);
if (LEVELS.length !== 20) fail(`יש ${LEVELS.length} שלבים, צריך 20`);
console.log(bad ? `${bad} כשלונות` : 'הכל תקין');
process.exitCode = bad ? 1 : 0;
