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
