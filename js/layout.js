// Dwindle tiling (Hyprland's default): each new window splits the remaining space along its longer side.
// On a portrait phone: 1 = full screen, 2 = top/bottom, 3 = top + bottom split left/right.
export const MAX_WINDOWS = 3;
export const MAX_WORKSPACES = 9;

export function dwindle(n, rect, gap) {
  const out = [];
  let r = { ...rect };
  for (let i = 0; i < n; i++) {
    if (i === n - 1) { out.push(r); break; }
    if (r.h >= r.w) {
      const h1 = Math.round((r.h - gap) / 2);
      out.push({ x: r.x, y: r.y, w: r.w, h: h1 });
      r = { x: r.x, y: r.y + h1 + gap, w: r.w, h: r.h - h1 - gap };
    } else {
      const w1 = Math.round((r.w - gap) / 2);
      out.push({ x: r.x, y: r.y, w: w1, h: r.h });
      r = { x: r.x + w1 + gap, y: r.y, w: r.w - w1 - gap, h: r.h };
    }
  }
  return out;
}

/** Home-screen grid: place items (sizes [w, h]) first-fit, left to right, top to bottom. null = doesn't fit. */
export const COLS = 4, ROWS = 6;
export function packPage(sizes, cols = COLS, rows = ROWS) {
  const used = Array.from({ length: rows }, () => Array(cols).fill(false));
  const free = (x, y, w, h) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (used[j][i]) return false;
    return true;
  };
  return sizes.map(([w, h]) => {
    for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= cols; x++) {
      if (!free(x, y, w, h)) continue;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) used[j][i] = true;
      return { x, y, w, h };
    }
    return null;
  });
}

/**
 * The home grid for a window: the phone's 4x6 upright; sideways (wider than tall) 8 columns and as many rows as the
 * height allows (3 on a phone, more on a tablet or a desktop browser). Either way a page has room for its 24 cells.
 */
export function homeGrid(w, h) {
  if (!(w > h)) return { cols: COLS, rows: ROWS, land: false };
  return { cols: 8, rows: h < 560 ? 3 : h < 760 ? 4 : 6, land: true };
}

/**
 * Lay one home page (made for the 4x6 grid) out on a grid of another shape: items taller or wider than the grid are
 * shrunk to it, and whatever doesn't fit flows on to extra pages, in order, so nothing is ever dropped.
 * Returns a list of pages, each a list of { i (the item's index), x, y, w, h }.
 */
export function flowPage(sizes, cols = COLS, rows = ROWS) {
  let rest = sizes.map(([w, h], i) => ({ i, w: Math.max(1, Math.min(w, cols)), h: Math.max(1, Math.min(h, rows)) }));
  const out = [];
  while (rest.length) {
    const pos = packPage(rest.map((r) => [r.w, r.h]), cols, rows);
    const page = [], next = [];
    rest.forEach((r, k) => (pos[k] ? page.push({ i: r.i, ...pos[k] }) : next.push(r)));
    if (!page.length) break; // can't happen once sizes are clamped, but never loop forever
    out.push(page);
    rest = next;
  }
  return out.length ? out : [[]];
}

/** Small fuzzy matcher for search: all query letters in order; earlier, tighter matches score lower. */
export function fuzzyScore(query, target) {
  const q = query.toLowerCase().replace(/\s+/g, ""), t = target.toLowerCase();
  if (!q) return 0;
  let ti = 0, score = 0, last = -1;
  for (const ch of q) {
    const i = t.indexOf(ch, ti);
    if (i < 0) return Infinity;
    score += i - (last + 1) + (last < 0 ? i : 0);
    last = i; ti = i + 1;
  }
  return score + (t.startsWith(q) ? -100 : 0);
}
