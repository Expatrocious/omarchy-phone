// App icons, in two styles like Omarchy's own icon sets: "papercraft" (the default) and "arcade" (pixel art).
// Omarchy's own apps use Omarchy's icons (js/omarchy-assets.js); the phone's other apps are drawn in
// js/paper-icons.js and here, on the arcade set's 16x16 grid of 28-unit pixels, in the same color roles,
// so every theme recolors them alike.
import { ARCADE, PAPERCRAFT } from "./omarchy-assets.js";
import { PAPER_ICONS } from "./paper-icons.js";

const ROLE = { m: "icon_main", e: "icon_main_end", k: "icon_mark", p: "icon_paper", b: "icon_body", g: "icon_edge", i: "icon_ink",
  s: "icon_shadow", r: "icon_red", o: "icon_orange" };

function grid(draw) {
  const g = Array.from({ length: 16 }, () => Array(16).fill(""));
  const set = (x, y, c) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = c; };
  const api = {
    px: set,
    rect: (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, c); },
    disc: (cx, cy, r, c) => { for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= r * r) set(i, j, c); },
    clear: (x, y, w = 1, h = 1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, ""); },
    // a 1px dark rim around everything drawn so far, like the arcade icons' outlines
    outline: (c = "s") => {
      const filled = (i, j) => i >= 0 && i < 16 && j >= 0 && j < 16 && g[j][i] && g[j][i] !== "*";
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++)
        if (!g[j][i] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => filled(i + dx, j + dy))) g[j][i] = "*";
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) if (g[j][i] === "*") g[j][i] = c;
    },
  };
  draw(api);
  return g;
}

function toSVG(g) {
  const paths = {};
  g.forEach((row, y) => {
    for (let x = 0; x < 16;) {
      const c = row[x];
      if (!c) { x++; continue; }
      let x2 = x;
      while (x2 < 16 && row[x2] === c) x2++;
      (paths[c] ||= []).push(`M${x} ${y}h${x2 - x}v1h${x - x2}z`);
      x = x2;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" shape-rendering="crispEdges"><g transform="translate(32 32) scale(28)">${
    Object.entries(paths).map(([c, d]) => `<path fill="{{${ROLE[c]}}}" d="${d.join("")}"/>`).join("")}</g></svg>`;
}

// A framed "screen" like Omarchy's terminal icon: an edge-colored frame, two mark dots top right
const screen = (d) => { d.rect(0, 1, 16, 14, "g"); d.rect(1, 3, 14, 11, "b"); d.rect(1, 2, 14, 1, "g"); d.px(12, 2, "k"); d.px(14, 2, "k"); };

const DRAW = {
  phone: (d) => {
    d.rect(2, 1, 4, 5, "m"); d.rect(3, 6, 3, 2, "m"); d.rect(4, 8, 3, 1, "m"); d.rect(5, 9, 3, 1, "m");
    d.rect(6, 10, 3, 1, "m"); d.rect(7, 11, 3, 1, "m"); d.rect(9, 10, 5, 4, "m");
    d.rect(3, 2, 1, 3, "e"); d.rect(10, 11, 3, 1, "e");
    d.outline();
  },
  chat: (d) => {
    d.rect(1, 2, 14, 9, "m"); d.clear(1, 2); d.clear(14, 2); d.clear(1, 10); d.clear(14, 10);
    d.rect(3, 11, 3, 1, "m"); d.rect(3, 12, 2, 1, "m"); d.px(3, 13, "m");
    for (const x of [4, 7, 10]) d.rect(x, 5, 2, 2, "p");
    d.outline();
  },
  weather: (d) => {
    d.disc(5.5, 5.5, 3.2, "o");
    for (const [x, y] of [[5, 0], [0, 5], [1, 1], [9, 1], [1, 9]]) d.px(x, y, "o");
    d.disc(7.5, 10.5, 3, "p"); d.disc(11, 9.5, 3.5, "p"); d.rect(4, 11, 11, 3, "p");
    d.rect(5, 12, 9, 1, "e");
    d.outline();
  },
  clock: (d) => {
    d.disc(8, 8, 7, "p");
    for (const [x, y] of [[7, 2], [8, 2], [13, 7], [13, 8], [7, 13], [8, 13], [2, 7], [2, 8]]) d.px(x, y, "i");
    d.rect(7, 4, 2, 4, "m"); d.rect(9, 7, 3, 2, "k");
    d.outline();
  },
  settings: (d) => {
    d.disc(8, 8, 5.2, "m");
    for (const [x, y, w, h] of [[6, 1, 4, 3], [6, 12, 4, 3], [1, 6, 3, 4], [12, 6, 3, 4], [2, 2, 3, 3], [11, 2, 3, 3], [2, 11, 3, 3], [11, 11, 3, 3]]) d.rect(x, y, w, h, "m");
    d.disc(8, 8, 2.3, "b");
    d.outline();
  },
  themes: (d) => {
    d.disc(8, 8.5, 6.6, "p"); d.disc(10.5, 11.5, 1.8, "");
    d.rect(4, 4, 2, 2, "r"); d.rect(7, 3, 2, 2, "o"); d.rect(10, 4, 2, 2, "k"); d.rect(3, 8, 2, 2, "m");
    d.outline();
  },
  snake: (d) => {
    screen(d);
    d.rect(3, 5, 6, 1, "m"); d.rect(3, 6, 1, 3, "m"); d.rect(3, 8, 7, 1, "m"); d.rect(9, 9, 1, 3, "m"); d.rect(5, 11, 5, 1, "m");
    d.px(4, 11, "k"); d.px(12, 6, "r"); d.px(12, 5, "o");
  },
  mines: (d) => {
    d.disc(8, 8.5, 4.4, "m");
    d.rect(7, 1, 2, 3, "m"); d.rect(7, 13, 2, 3, "m"); d.rect(1, 7, 3, 2, "m"); d.rect(12, 7, 3, 2, "m");
    d.rect(3, 3, 2, 2, "m"); d.rect(11, 3, 2, 2, "m"); d.rect(3, 12, 2, 2, "m"); d.rect(11, 12, 2, 2, "m");
    d.rect(5, 6, 2, 2, "p"); d.px(7, 6, "e");
    d.outline();
  },
  bricks: (d) => {
    screen(d);
    d.rect(2, 4, 3, 1, "r"); d.rect(6, 4, 3, 1, "o"); d.rect(10, 4, 4, 1, "k");
    d.rect(2, 6, 4, 1, "m"); d.rect(7, 6, 3, 1, "r"); d.rect(11, 6, 3, 1, "o");
    d.rect(7, 9, 2, 2, "p"); d.rect(5, 12, 6, 1, "m");
  },
  camera: (d) => {
    d.rect(1, 5, 14, 9, "m"); d.rect(5, 3, 6, 2, "m"); d.rect(2, 4, 2, 1, "b");
    d.disc(8, 9.5, 3.5, "p"); d.disc(8, 9.5, 2.3, "b"); d.px(7, 8, "p"); d.rect(12, 6, 2, 1, "p");
    d.outline();
  },
  contacts: (d) => {
    d.rect(2, 1, 12, 14, "p"); d.disc(8, 6, 3.2, "m"); d.rect(7, 4, 2, 2, "p"); d.rect(6, 7, 4, 1, "p");
    d.rect(4, 11, 8, 1, "i"); d.rect(5, 13, 6, 1, "i"); d.rect(11, 0, 2, 3, "k");
    d.outline();
  },
  pet: (d) => {
    d.rect(3, 4, 10, 9, "m"); d.clear(3, 4); d.clear(12, 4); d.rect(4, 13, 2, 1, "m"); d.rect(10, 13, 2, 1, "m");
    d.px(4, 2, "k"); d.px(5, 3, "k"); d.px(11, 2, "k"); d.px(10, 3, "k");
    d.rect(5, 7, 2, 2, "b"); d.rect(9, 7, 2, 2, "b"); d.px(5, 7, "p"); d.px(9, 7, "p"); d.rect(7, 10, 2, 1, "r");
    d.outline();
  },
  // ---- Google's apps in the arcade style (generic shapes in the theme's colors, not Google's logos) ----
  "g-gmail": (d) => {
    d.rect(1, 3, 14, 10, "p"); d.rect(1, 3, 2, 10, "m"); d.rect(13, 3, 2, 10, "m");
    for (let i = 0; i < 5; i++) { d.rect(3 + i, 3 + i, 1, 2, "m"); d.rect(12 - i, 3 + i, 1, 2, "m"); }
    d.outline();
  },
  "g-calendar": (d) => {
    d.rect(1, 2, 14, 13, "m"); d.rect(2, 6, 12, 8, "p"); d.rect(4, 1, 1, 3, "b"); d.rect(11, 1, 1, 3, "b");
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d.px(3 + c * 3, 7 + r * 2, r === 1 && c === 2 ? "k" : "i");
    d.rect(9, 9, 2, 1, "k");
    d.outline();
  },
  "g-drive": (d) => {
    for (let y = 2; y < 12; y++) d.rect(6 - Math.floor((y - 2) * 0.55), y, 3, 1, "m");
    for (let y = 2; y < 11; y++) d.rect(8 + Math.floor((y - 2) * 0.6), y, 3, 1, "k");
    d.rect(4, 11, 11, 3, "o"); d.clear(14, 11); d.clear(4, 13);
    d.outline();
  },
  "g-photos": (d) => {
    const petal = (cx, cy, keep, c) => { for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= 10 && keep(i, j)) d.px(i, j, c); };
    petal(8, 5, (i) => i >= 8, "m"); petal(11, 8, (i, j) => j >= 8, "k"); petal(8, 11, (i) => i < 8, "o"); petal(5, 8, (i, j) => j < 8, "r");
    d.outline();
  },
  "g-maps": (d) => {
    d.rect(1, 3, 4, 11, "p"); d.rect(5, 2, 6, 11, "p"); d.rect(11, 3, 4, 11, "p"); d.rect(5, 3, 1, 10, "i"); d.rect(10, 3, 1, 10, "i");
    d.px(2, 11, "i"); d.px(4, 10, "i"); d.px(12, 11, "i");
    d.disc(8, 5.5, 3.4, "m"); d.rect(6, 8, 4, 2, "m"); d.rect(7, 10, 2, 2, "m"); d.rect(7, 4, 2, 2, "p");
    d.outline();
  },
  "g-youtube": (d) => {
    d.rect(1, 4, 14, 9, "r"); d.clear(1, 4); d.clear(14, 4); d.clear(1, 12); d.clear(14, 12);
    d.rect(6, 6, 2, 5, "p"); d.rect(8, 7, 2, 3, "p"); d.px(10, 8, "p");
    d.outline();
  },
  "g-keep": (d) => {
    d.rect(3, 1, 10, 14, "m"); d.clear(11, 1, 2, 1); d.clear(12, 2); d.px(11, 2, "s");
    d.disc(8, 6.5, 2.7, "p"); d.rect(7, 9, 2, 1, "p"); d.rect(7, 10, 2, 1, "b"); d.rect(7, 12, 2, 1, "b");
    d.outline();
  },
  "g-meet": (d) => {
    d.rect(1, 4, 10, 8, "m"); d.clear(1, 4); d.clear(10, 4); d.clear(1, 11); d.clear(10, 11);
    d.rect(11, 6, 1, 4, "k"); d.rect(12, 5, 1, 6, "k"); d.rect(13, 4, 2, 8, "k"); d.px(3, 6, "p");
    d.outline();
  },
  "g-messages": (d) => {
    d.disc(8, 7, 6.2, "m"); d.rect(3, 11, 2, 2, "m"); d.px(2, 13, "m");
    d.rect(5, 6, 6, 1, "p"); d.rect(5, 8, 4, 1, "p");
    d.outline();
  },
  "g-docs": (d) => {
    d.rect(3, 1, 10, 14, "m"); d.clear(11, 1, 2, 1); d.clear(12, 2); d.px(11, 2, "p");
    for (const y of [6, 8, 10]) d.rect(5, y, 6, 1, "p");
    d.rect(5, 12, 4, 1, "p");
    d.outline();
  },
  "g-sheets": (d) => {
    d.rect(3, 1, 10, 14, "k"); d.clear(11, 1, 2, 1); d.clear(12, 2); d.px(11, 2, "p");
    d.rect(5, 6, 6, 7, "p"); d.rect(6, 7, 1, 2, "k"); d.rect(8, 7, 2, 2, "k"); d.rect(6, 10, 1, 2, "k"); d.rect(8, 10, 2, 2, "k");
    d.outline();
  },
  "g-slides": (d) => {
    d.rect(3, 1, 10, 14, "o"); d.clear(11, 1, 2, 1); d.clear(12, 2); d.px(11, 2, "p");
    d.rect(5, 7, 6, 5, "p"); d.rect(6, 8, 4, 3, "o");
    d.outline();
  },
  "g-gemini": (d) => {
    d.rect(6, 2, 2, 12, "m"); d.rect(1, 7, 12, 2, "m"); d.rect(5, 5, 4, 6, "m"); d.rect(4, 6, 6, 4, "m");
    d.px(13, 1, "k"); d.rect(12, 2, 3, 1, "k"); d.px(13, 3, "k");
    d.outline();
  },
};

export const PIXEL = Object.fromEntries(Object.entries(DRAW).map(([name, draw]) => [name, toSVG(grid(draw))]));

export const ICON_STYLES = ["papercraft", "arcade"];
/** Every app icon template per style (Omarchy's and ours), with {{icon_role}} placeholders. */
export const ICON_SETS = { papercraft: { ...PAPERCRAFT, ...PAPER_ICONS }, arcade: { ...ARCADE, ...PIXEL } };

/** A ready SVG string in the given colors (from themeIconRoles). A name missing from a style falls back to the other style. */
export function iconSVG(name, roles, style = "papercraft") {
  const set = ICON_SETS[style] || ICON_SETS.papercraft, other = ICON_SETS[style === "arcade" ? "papercraft" : "arcade"];
  const t = set[name] || other[name] || set.omarchy;
  return t.replace(/\{\{(\w+)\}\}/g, (_, k) => roles[k] || "#888888");
}
