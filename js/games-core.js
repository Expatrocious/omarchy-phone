// Game rules, kept apart from drawing so tests can play them. Genres, not copies: a snake, a minefield,
// a brick wall. Every function here is pure apart from mutating the state object it is given.

/** Small seeded random numbers (mulberry32), so tests are repeatable. */
export function rng(seed = Date.now()) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------- Snake ----------------
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function snakeNew(cols, rows, rand) {
  const y = Math.floor(rows / 2), x = Math.max(2, Math.floor(cols / 3));
  const s = { cols, rows, body: [[x, y], [x - 1, y], [x - 2, y]], dir: [1, 0], queue: [], grow: 0, score: 0, eaten: 0,
    alive: true, won: false, food: null, bonus: null };
  s.food = freeCell(s, rand);
  return s;
}

export function freeCell(s, rand) {
  const taken = new Set(s.body.map(([x, y]) => y * s.cols + x));
  if (s.food) taken.add(s.food[1] * s.cols + s.food[0]);
  if (s.bonus) taken.add(s.bonus.at[1] * s.cols + s.bonus.at[0]);
  const free = [];
  for (let i = 0; i < s.cols * s.rows; i++) if (!taken.has(i)) free.push([i % s.cols, Math.floor(i / s.cols)]);
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}

/** Queue a turn (up to 3 ahead, so quick swipes aren't lost). Reversing into yourself is ignored. */
export function snakeTurn(s, name) {
  const d = DIRS[name];
  if (!d || !s.alive) return false;
  const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
  if ((d[0] === -last[0] && d[1] === -last[1]) || (d[0] === last[0] && d[1] === last[1])) return false;
  if (s.queue.length >= 3) return false;
  s.queue.push(d);
  return true;
}

/** One step. Returns what happened: "move", "eat", "bonus", "dead" or "won". */
export function snakeStep(s, rand) {
  if (!s.alive) return "dead";
  if (s.queue.length) s.dir = s.queue.shift();
  const [hx, hy] = s.body[0];
  const nx = hx + s.dir[0], ny = hy + s.dir[1];
  const tailLeaves = s.grow === 0;
  const hitsSelf = s.body.some(([bx, by], i) => bx === nx && by === ny && !(tailLeaves && i === s.body.length - 1));
  if (nx < 0 || ny < 0 || nx >= s.cols || ny >= s.rows || hitsSelf) { s.alive = false; return "dead"; }
  s.body.unshift([nx, ny]);
  if (s.grow > 0) s.grow--; else s.body.pop();
  let what = "move";
  if (s.food && nx === s.food[0] && ny === s.food[1]) {
    s.score += 1; s.eaten += 1; s.grow += 1; what = "eat";
    s.food = null;
    s.food = freeCell(s, rand);
    if (!s.food) { s.won = true; s.alive = false; return "won"; }
    if (s.eaten % 5 === 0 && !s.bonus) { const at = freeCell(s, rand); if (at) s.bonus = { at, ttl: 40 }; }
  } else if (s.bonus && nx === s.bonus.at[0] && ny === s.bonus.at[1]) {
    s.score += 5; s.grow += 2; s.bonus = null; what = "bonus";
  }
  if (s.bonus && --s.bonus.ttl <= 0) s.bonus = null;
  return what;
}

/** Steps per second: starts calm, speeds up as you eat. */
export const snakeSpeed = (s) => 6.5 + Math.min(9, s.eaten * 0.35);

// ---------------- Mines ----------------
export const MINE_LEVELS = { easy: [9, 9, 10], medium: [9, 14, 22], hard: [10, 16, 35] };

export function minesNew(w, h, n) {
  return { w, h, n, cells: Array.from({ length: w * h }, () => ({ mine: false, adj: 0, open: false, flag: false })),
    laid: false, over: false, won: false, lost: -1, opened: 0 };
}

export function neighbors(b, i) {
  const x = i % b.w, y = Math.floor(i / b.w), out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy;
    if ((dx || dy) && nx >= 0 && ny >= 0 && nx < b.w && ny < b.h) out.push(ny * b.w + nx);
  }
  return out;
}

/** Mines go down on the first tap, never on or next to it, so the first tap always opens an area. */
export function minesLay(b, safe, rand) {
  const keep = new Set([safe, ...neighbors(b, safe)]);
  let pool = [...b.cells.keys()].filter((i) => !keep.has(i));
  if (pool.length < b.n) pool = [...b.cells.keys()].filter((i) => i !== safe);
  b.n = Math.min(b.n, pool.length);
  for (let k = 0; k < b.n; k++) {
    const j = Math.floor(rand() * pool.length);
    b.cells[pool[j]].mine = true;
    pool.splice(j, 1);
  }
  b.cells.forEach((c, i) => { c.adj = neighbors(b, i).filter((j) => b.cells[j].mine).length; });
  b.laid = true;
}

export function minesOpen(b, i, rand) {
  if (b.over) return b;
  if (!b.laid) minesLay(b, i, rand);
  const c = b.cells[i];
  if (c.open || c.flag) return b;
  if (c.mine) { c.open = true; b.over = true; b.lost = i; return b; }
  const stack = [i];
  while (stack.length) {
    const k = stack.pop(), cell = b.cells[k];
    if (cell.open || cell.flag || cell.mine) continue;
    cell.open = true;
    b.opened++;
    if (cell.adj === 0) for (const j of neighbors(b, k)) if (!b.cells[j].open) stack.push(j);
  }
  if (b.opened === b.w * b.h - b.n) { b.won = true; b.over = true; b.cells.forEach((x) => { if (x.mine) x.flag = true; }); }
  return b;
}

/** Tap a number whose mines are all flagged: open everything else around it. */
export function minesChord(b, i, rand) {
  const c = b.cells[i];
  if (b.over || !c.open || !c.adj) return b;
  const ns = neighbors(b, i);
  if (ns.filter((j) => b.cells[j].flag).length !== c.adj) return b;
  for (const j of ns) if (!b.cells[j].flag && !b.cells[j].open) minesOpen(b, j, rand);
  return b;
}

export function minesFlag(b, i) {
  const c = b.cells[i];
  if (!b.over && !c.open) c.flag = !c.flag;
  return b;
}
export const minesLeft = (b) => b.n - b.cells.filter((c) => c.flag).length;

// ---------------- Bricks ----------------
export const BRICK_COLORS = ["red", "orange", "yellow", "green", "cyan", "blue", "magenta"];

/** Brick layout for a level: {c, r, hp, color}. Later levels are taller, patterned and tougher. */
export function bricksLevel(level, cols = 8) {
  const rows = Math.min(4 + level, 9), out = [], shape = (level - 1) % 4;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const mid = (cols - 1) / 2;
    const on = shape === 0 ? true
      : shape === 1 ? (r + c) % 2 === 0 || r === 0
        : shape === 2 ? Math.abs(c - mid) <= r * 0.75 + 0.5
          : c % 3 !== 1 || r % 2 === 0;
    if (on) out.push({ c, r, hp: level > 1 && r < Math.min(level - 1, 3) ? 2 : 1, color: BRICK_COLORS[r % BRICK_COLORS.length] });
  }
  return out;
}

/** Circle against box: which way to bounce, or null when they don't touch. */
export function hitBox(cx, cy, r, x, y, w, h) {
  const nx = Math.max(x, Math.min(cx, x + w)), ny = Math.max(y, Math.min(cy, y + h));
  const dx = cx - nx, dy = cy - ny;
  if (dx * dx + dy * dy > r * r) return null;
  const overlapX = Math.min(cx + r - x, x + w - (cx - r)), overlapY = Math.min(cy + r - y, y + h - (cy - r));
  return overlapX < overlapY ? "x" : "y";
}
