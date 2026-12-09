// A port of Omarchy's bin/omarchy-theme-icon-palette (MIT, (c) David Heinemeier Hansson): the colors its
// arcade app icons are drawn in, derived from a theme palette. tests/ checks it against the real script.
const HUES = "red orange yellow green cyan blue magenta bright_red bright_yellow bright_green bright_cyan bright_blue bright_magenta".split(" ");
const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
const chan = (c, i) => parseInt(c.slice(i, i + 2), 16) / 255;

function hls(c) {
  const r = chan(c, 1), g = chan(c, 3), b = chan(c, 5);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), L = (max + min) / 2;
  if (max === min) return { H: 0, L, S: 0 };
  const d = max - min, S = L <= 0.5 ? d / (max + min) : d / (2 - max - min);
  let H = max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  H = (H / 6) * 360;
  return { H: H < 0 ? H + 360 : H, L, S };
}
const hue = (c) => hls(c).H, sat = (c) => hls(c).S, light = (c) => hls(c).L;
const byte = (v) => Math.floor(v * 255 + 0.5).toString(16).padStart(2, "0");
const gap = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return d > 180 ? 360 - d : d; };
const dist = (a, b) => Math.sqrt([1, 3, 5].reduce((s, i) => s + (chan(a, i) - chan(b, i)) ** 2, 0));
export const mix = (a, b, p) => "#" + [1, 3, 5].map((i) => byte(chan(a, i) * (1 - p) + chan(b, i) * p)).join("");

function hueTo(p, q, t) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function fromHls(h, l, s) {
  h = (h % 360) / 360;
  if (h < 0) h += 1;
  if (s === 0) return "#" + byte(l).repeat(3);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return "#" + [hueTo(p, q, h + 1 / 3), hueTo(p, q, h), hueTo(p, q, h - 1 / 3)].map(byte).join("");
}

/** colors: the theme's palette; missing: keys that were filled in rather than set by the theme. */
export function iconRoles(colors, mode, missing = []) {
  const color = {};
  for (const [k, v] of Object.entries(colors)) if (!missing.includes(k)) color[k] = String(v).toLowerCase();
  const bg = color.background, fg = color.foreground;
  if (!isHex(bg) || !isHex(fg) || !isHex(color.accent)) return null;
  const distinct = (c, from, apart, fallback) => (isHex(c) && dist(c, from) > apart ? c : fallback);
  const bare = () => !HUES.some((k) => k in color);
  let paper, body, shadow, contrast;
  if (mode === "light") {
    paper = bg;
    body = distinct(color.lighter_background, bg, 0.02, mix(bg, fg, 0.06));
    shadow = mix(distinct(color.dark_background, bg, 0.02, mix(bg, fg, 0.1)), fg, 0.35);
    contrast = fg;
  } else {
    paper = distinct(color.bright_foreground, bg, 0.3, fg);
    body = bg;
    shadow = color.darker_background;
    if (!isHex(shadow) || light(shadow) > light(bg) + 0.05) shadow = mix(bg, "#000000", 0.5);
    contrast = shadow;
  }
  // Neutrals the theme sets itself come first, since the roles below derive from them.
  if (isHex(color.icon_paper)) paper = color.icon_paper;
  if (isHex(color.icon_body)) body = color.icon_body;
  if (isHex(color.icon_shadow)) shadow = color.icon_shadow;
  if (mode !== "light") contrast = shadow;
  let edge = color.muted;
  if (!isHex(edge) || dist(edge, body) <= 0.08 || dist(edge, paper) <= 0.15 || dist(edge, fg) <= 0.05) edge = mix(body, fg, 0.25);
  let ink = color.dark_foreground;
  if (!isHex(ink) || dist(ink, paper) <= 0.15) ink = mix(paper, body, 0.55);
  let main = color.accent;
  if ((sat(main) < 0.2 || dist(main, paper) <= 0.25) && isHex(color.blue)) main = color.blue;
  if (isHex(color.icon_main)) main = color.icon_main;

  const pick = (keys, lo, hi) => {
    for (const k of keys) {
      const c = color[k];
      if (isHex(c) && sat(c) >= 0.12 && hue(c) >= lo && hue(c) <= hi && gap(c, main) >= 25) return c;
    }
    return "";
  };
  const vivid = () => {
    let best = "";
    for (const k of HUES) {
      const c = color[k];
      if (isHex(c) && sat(c) >= 0.35 && gap(c, main) >= 40 && light(c) >= 0.3 && light(c) <= 0.85 && (best === "" || sat(c) > sat(best))) best = c;
    }
    return best;
  };
  const drawn = (h) => fromHls(h, Math.min(0.65, Math.max(0.5, light(main))), Math.max(0.55, sat(main)));

  let mark = pick(["bright_magenta", "magenta"], 245, 290);
  if (!mark) mark = pick(["yellow", "bright_yellow", "green", "orange"], 30, 55);
  if (!mark) mark = vivid();
  if (!mark && bare() && sat(main) >= 0.2) mark = fromHls(hue(main) + 40, light(main), sat(main));
  if (!mark) mark = mix(fg, edge, 0.5);
  if (isHex(color.icon_mark)) mark = color.icon_mark;
  let red = color.red;
  if (!isHex(red) || (bare() && sat(red) < 0.2)) red = drawn(355);
  let orange = color.orange;
  if (!isHex(orange) || (bare() && sat(orange) < 0.2)) orange = drawn(25);

  const roles = { icon_main: main, icon_main_end: mix(main, paper, 0.3), icon_mark: mark, icon_paper: paper, icon_body: body, icon_edge: edge,
    icon_ink: ink, icon_shadow: shadow, icon_contrast: contrast, icon_red: red, icon_orange: orange };
  for (const k of Object.keys(roles)) if (isHex(color[k])) roles[k] = color[k];
  return Object.values(roles).every(isHex) ? roles : null;
}
