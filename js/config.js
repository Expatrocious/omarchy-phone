// The whole phone is described by one small JSON config. Everything a user (or their AI) changes goes
// through validateConfig, which keeps only known keys, clamps numbers and drops anything unsafe, so a
// pasted AI reply can never inject markup or a javascript: link.
import { THEMES, THEME_KEYS, WALLPAPERS } from "./themes.js";

export const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  user: "you",
  host: "omaphone",
  theme: "tokyo-night",
  wallpaper: "aurora",
  gaps: 8,
  radius: 12,
  border: 2,
  fontScale: 1,
  clock24: false,
  workspaces: 5,
  favorites: ["terminal", "notes", "web:gmail", "web:messages", "web:calendar", "weather", "themes", "ai"],
  webApps: [
    { id: "gmail", name: "Gmail", url: "https://mail.google.com/", icon: "mail" },
    { id: "messages", name: "Messages", url: "https://messages.google.com/web/", icon: "chat" },
    { id: "calendar", name: "Calendar", url: "https://calendar.google.com/", icon: "calendar" },
    { id: "drive", name: "Drive", url: "https://drive.google.com/", icon: "folder" },
    { id: "photos", name: "Photos", url: "https://photos.google.com/", icon: "image" },
    { id: "maps", name: "Maps", url: "https://maps.google.com/", icon: "map" },
    { id: "youtube", name: "YouTube", url: "https://m.youtube.com/", icon: "play" },
    { id: "keep", name: "Keep", url: "https://keep.google.com/", icon: "note" },
    { id: "meet", name: "Meet", url: "https://meet.google.com/", icon: "video" },
    { id: "claude", name: "Claude", url: "https://claude.ai/", icon: "spark" },
    { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/", icon: "spark" },
    { id: "grok", name: "Grok", url: "https://grok.com/", icon: "spark" },
  ],
  customThemes: [],
  weather: { city: "", lat: null, lon: null, units: "auto" },
  motd: "Welcome to your tiling phone. Type `help`.",
});

export const ICONS = ["terminal", "note", "calc", "clock", "weather", "palette", "spark", "globe", "info", "mail", "chat",
  "calendar", "folder", "image", "map", "play", "video", "music", "star", "home"];

const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, lo, hi, d) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const isColor = (s) => typeof s === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s);
const slug = (s) => (typeof s === "string" ? s.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) : "");
const text = (s, max) => (typeof s === "string" ? s.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max) : "");

export function safeUrl(u) {
  if (typeof u !== "string") return "";
  try {
    const url = new URL(u.trim());
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

/** Returns {config, errors}. Never throws; unknown keys are dropped, bad values fall back to defaults. */
export function validateConfig(input) {
  const errors = [];
  const d = clone(DEFAULT_CONFIG);
  if (!input || typeof input !== "object" || Array.isArray(input)) return { config: d, errors: ["Config must be a JSON object."] };
  const c = { version: 1 };
  c.user = text(input.user, 20).replace(/\s+/g, "") || d.user;
  c.host = slug(input.host) || d.host;
  c.wallpaper = WALLPAPERS.includes(input.wallpaper) ? input.wallpaper : d.wallpaper;
  c.gaps = Math.round(clamp(input.gaps, 0, 24, d.gaps));
  c.radius = Math.round(clamp(input.radius, 0, 28, d.radius));
  c.border = Math.round(clamp(input.border, 0, 6, d.border));
  c.fontScale = Math.round(clamp(input.fontScale, 0.85, 1.3, d.fontScale) * 100) / 100;
  c.clock24 = typeof input.clock24 === "boolean" ? input.clock24 : d.clock24;
  c.workspaces = Math.round(clamp(input.workspaces, 3, 9, d.workspaces));
  c.motd = text(input.motd, 160) || d.motd;

  c.customThemes = [];
  for (const t of Array.isArray(input.customThemes) ? input.customThemes.slice(0, 12) : []) {
    const id = slug(t?.id || t?.name);
    if (!id || THEMES[id]) { errors.push(`Custom theme "${t?.name || id}" needs a new id.`); continue; }
    const ok = THEME_KEYS.every((k) => isColor(t[k]));
    if (!ok) { errors.push(`Custom theme "${id}" needs hex colors for ${THEME_KEYS.join(", ")}.`); continue; }
    const theme = { id, name: text(t.name, 30) || id, light: t.light === true };
    for (const k of THEME_KEYS) theme[k] = t[k].toLowerCase();
    c.customThemes.push(theme);
  }
  const themeIds = new Set([...Object.keys(THEMES), ...c.customThemes.map((t) => t.id)]);
  c.theme = themeIds.has(input.theme) ? input.theme : d.theme;
  if (input.theme && !themeIds.has(input.theme)) errors.push(`Unknown theme "${input.theme}".`);

  c.webApps = [];
  const seen = new Set();
  for (const a of Array.isArray(input.webApps) ? input.webApps.slice(0, 40) : d.webApps) {
    const id = slug(a?.id || a?.name);
    const url = safeUrl(a?.url);
    if (!id || seen.has(id)) continue;
    if (!url) { errors.push(`Web app "${a?.name || id}" needs an https:// link.`); continue; }
    seen.add(id);
    c.webApps.push({ id, name: text(a.name, 24) || id, url, icon: ICONS.includes(a.icon) ? a.icon : "globe" });
  }

  const known = new Set(["terminal", "notes", "calculator", "clock", "weather", "themes", "webapps", "ai", "about"]);
  const favs = Array.isArray(input.favorites) ? input.favorites : d.favorites;
  c.favorites = favs.filter((f) => typeof f === "string" && (known.has(f) || (f.startsWith("web:") && seen.has(f.slice(4))))).slice(0, 12);

  const w = input.weather && typeof input.weather === "object" ? input.weather : {};
  c.weather = {
    city: text(w.city, 60),
    lat: typeof w.lat === "number" && Math.abs(w.lat) <= 90 ? w.lat : null,
    lon: typeof w.lon === "number" && Math.abs(w.lon) <= 180 ? w.lon : null,
    units: ["auto", "c", "f"].includes(w.units) ? w.units : "auto",
  };
  return { config: c, errors };
}

/** The prompt a user pastes into any AI chat (Claude, ChatGPT, Gemini, Grok). No API key involved. */
export function aiPrompt(config, request) {
  return `You are customizing a phone web app that looks like a tiling Linux desktop. Its whole setup is this JSON:

${JSON.stringify(config, null, 2)}

Rules:
- Reply with ONLY the complete updated JSON, nothing else.
- Keep the same keys. Numbers: gaps 0-24, radius 0-28, border 0-6, fontScale 0.85-1.3, workspaces 3-9.
- theme: one of ${Object.keys(THEMES).join(", ")}, or the id of a theme you add to customThemes.
- customThemes entries: {"id","name","light"(true/false),${THEME_KEYS.map((k) => `"${k}"`).join(",")}} with #rrggbb colors.
- wallpaper: one of ${WALLPAPERS.join(", ")}.
- webApps entries: {"id","name","url" (https only),"icon" (one of ${ICONS.join(", ")})}.
- favorites: built-in app ids (terminal, notes, calculator, clock, weather, themes, webapps, ai, about) or "web:<webApp id>".

What I want changed: ${request || "(describe the change here)"}`;
}

export function extractJSON(reply) {
  if (typeof reply !== "string") return null;
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : reply;
  const start = body.indexOf("{"), end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(body.slice(start, end + 1)); } catch { return null; }
}
