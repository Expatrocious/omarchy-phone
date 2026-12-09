// Themes: Omarchy's own palettes (generated into omarchy-themes.js from each theme's colors.toml) plus the
// user's custom ones, the CSS variables they set, their app-icon colors and their wallpapers.
import { OMARCHY_THEMES, THEME_ORDER } from "./omarchy-themes.js";
import { iconRoles, mix } from "./icon-palette.js";

export const PALETTE_KEYS = ["accent", "selection", "muted", "background", "dark_background", "darker_background", "lighter_background",
  "foreground", "dark_foreground", "light_foreground", "bright_foreground", "red", "yellow", "orange", "green", "cyan", "blue", "magenta",
  "brown", "bright_red", "bright_yellow", "bright_green", "bright_cyan", "bright_blue", "bright_magenta"];
// What a custom theme must give; everything else is mixed from these
export const REQUIRED_KEYS = ["background", "foreground", "accent", "red", "green", "yellow", "blue", "magenta", "cyan"];

export const ALL_WALLPAPERS = THEME_ORDER.flatMap((id) => OMARCHY_THEMES[id].wallpapers.map((w) => w.file));

/** Fill in the palette keys a custom theme left out. Returns {colors, missing}. */
export function completePalette(p, mode) {
  const bg = p.background, fg = p.foreground, dark = mode !== "light";
  const derived = {
    selection: mix(bg, p.accent, 0.25),
    muted: mix(bg, fg, 0.35),
    dark_background: dark ? mix(bg, "#000000", 0.25) : mix(bg, fg, 0.06),
    darker_background: dark ? mix(bg, "#000000", 0.45) : mix(bg, fg, 0.12),
    lighter_background: mix(bg, fg, 0.08),
    dark_foreground: mix(fg, bg, 0.45),
    light_foreground: mix(fg, bg, 0.12),
    bright_foreground: dark ? mix(fg, "#ffffff", 0.35) : mix(fg, "#000000", 0.35),
    orange: mix(p.red, p.yellow, 0.5),
  };
  derived.brown = mix(p.orange || derived.orange, bg, 0.45);
  for (const k of ["red", "yellow", "green", "cyan", "blue", "magenta"]) derived["bright_" + k] = mix(p[k], dark ? "#ffffff" : "#000000", 0.15);
  const colors = {}, missing = [];
  for (const k of PALETTE_KEYS) {
    if (p[k]) colors[k] = p[k];
    else { colors[k] = derived[k]; missing.push(k); }
  }
  return { colors, missing };
}

/** Every theme by id: Omarchy's in their order, then the user's custom ones. */
export function allThemes(config) {
  const out = {};
  for (const id of THEME_ORDER) out[id] = { id, ...OMARCHY_THEMES[id] };
  for (const t of config?.customThemes || []) {
    const { colors, missing } = completePalette(t, t.mode);
    out[t.id] = { id: t.id, name: t.name, mode: t.mode, colors, missing, wallpapers: [], custom: true };
  }
  return out;
}

export function getTheme(config) {
  const all = allThemes(config);
  return all[config.theme] || all["tokyo-night"];
}

const ROLE_CACHE = new Map();
export function themeIconRoles(t) {
  const key = t.id + JSON.stringify(t.colors);
  if (!ROLE_CACHE.has(key)) ROLE_CACHE.set(key, iconRoles(t.colors, t.mode, t.missing) || iconRoles(OMARCHY_THEMES["tokyo-night"].colors, "dark"));
  return ROLE_CACHE.get(key);
}

/** CSS custom properties for a theme. */
export function themeVars(t) {
  const c = t.colors;
  return {
    "--bg": c.background, "--bg-dark": c.dark_background, "--bg-darker": c.darker_background, "--bg-light": c.lighter_background,
    "--fg": c.foreground, "--fg-dim": c.dark_foreground, "--fg-light": c.light_foreground, "--fg-bright": c.bright_foreground,
    "--muted": c.muted, "--sel": c.selection, "--accent": c.accent, "--on-accent": c.background,
    "--red": c.red, "--orange": c.orange, "--yellow": c.yellow, "--green": c.green, "--cyan": c.cyan, "--blue": c.blue,
    "--magenta": c.magenta, "--brown": c.brown,
  };
}

/** What to show behind the home screen: an Omarchy wallpaper, the wordmark on the theme color, or the user's photo. */
export function resolveWallpaper(config, t) {
  const w = config.wallpaper;
  if (w === "photo") return { kind: "photo" };
  if (w === "logo") return { kind: "logo" };
  if (w !== "auto" && ALL_WALLPAPERS.includes(w)) return { kind: "image", file: w };
  return t.wallpapers.length ? { kind: "image", file: t.wallpapers[0].file } : { kind: "logo" };
}
export const wallpaperUrl = (file, thumb = false) => `wallpapers/${thumb ? "thumbs/" : ""}${file}`;
