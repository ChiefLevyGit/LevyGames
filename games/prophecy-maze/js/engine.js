// מנוע הפקודות. לוגיקה בלבד: בלי DOM, בלי ציור ובלי אחסון.
// הועתק מהדוגמה של ג'מיני (CommandMazeEngine). מה שהשתנה: השמירה יצאה ל-save.js
// והטקסטים ל-main.js.

const DIRS = ['N', 'E', 'S', 'W'];
export const DELTA = {
  N: { dx: 0, dy: -1 }, E: { dx: 1, dy: 0 }, S: { dx: 0, dy: 1 }, W: { dx: -1, dy: 0 },
};
const turnLeft = (dir) => DIRS[(DIRS.indexOf(dir) + 3) % 4];
const turnRight = (dir) => DIRS[(DIRS.indexOf(dir) + 1) % 4];

export class CommandMazeEngine {
  constructor(levels) {
    this.levels = levels;
    this.currentLevelIndex = 0;
    this.program = [];
    this.status = 'idle'; // 'idle' | 'running' | 'win' | 'fail'
  }

  get level() { return this.levels[this.currentLevelIndex]; }

  loadLevel(index) {
    this.currentLevelIndex = Math.max(0, Math.min(this.levels.length - 1, index));
    this.program = [];
    this.status = 'idle';
  }

  addCommand(cmd) {
    if (this.status === 'running' || !['F', 'L', 'R'].includes(cmd)) return false;
    if (this.program.length >= this.level.maxCommands) return false;
    this.status = 'idle';
    this.program.push(cmd);
    return true;
  }

  removeCommand(index) {
    if (this.status === 'running' || index < 0 || index >= this.program.length) return false;
    this.status = 'idle';
    this.program.splice(index, 1);
    return true;
  }

  clearProgram() {
    if (this.status === 'running') return false;
    this.program = [];
    this.status = 'idle';
    return true;
  }

  // מריץ את התוכנית מההתחלה ומחזיר את כל הצעדים מראש. אותה תוכנית = אותה תוצאה, תמיד.
  simulateProgram(program = this.program) {
    const lv = this.level;
    let { x, y, dir } = lv.start;
    const collected = new Set();
    const steps = [];
    let outcome = 'incomplete';

    for (let i = 0; i < program.length; i += 1) {
      const cmd = program[i];
      const from = { x, y, dir };
      if (cmd === 'L' || cmd === 'R') {
        dir = cmd === 'L' ? turnLeft(dir) : turnRight(dir);
        steps.push({ stepIndex: i, cmd, from, to: { x, y, dir }, event: 'turn' });
        continue;
      }
      const nx = x + DELTA[dir].dx;
      const ny = y + DELTA[dir].dy;
      const to = { x: nx, y: ny, dir };
      const obstacle = lv.obstacles.find((o) => o.x === nx && o.y === ny);
      if (nx < 0 || nx >= lv.width || ny < 0 || ny >= lv.height) outcome = 'crash_wall';
      else if (obstacle) outcome = { pit: 'fall_pit', animal: 'crash_animal' }[obstacle.type] || 'crash_rock';
      if (outcome !== 'incomplete') {
        steps.push({ stepIndex: i, cmd, from, to, event: outcome });
        break;
      }
      x = nx;
      y = ny;
      const key = `${x},${y}`;
      const star = lv.stars.some((s) => s.x === x && s.y === y) && !collected.has(key);
      if (star) collected.add(key);
      const win = x === lv.battery.x && y === lv.battery.y;
      steps.push({ stepIndex: i, cmd, from, to, event: win ? 'win' : 'move', collectedStar: star ? key : null });
      if (win) { outcome = 'win'; break; }
    }
    return { steps, outcome, starsCollected: collected.size, totalStars: lv.stars.length };
  }
}
