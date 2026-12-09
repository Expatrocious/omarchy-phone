// The whole phone is described by one small JSON config. Everything a user (or their AI) changes goes
// through validateConfig, which keeps only known keys, clamps numbers and drops anything unsafe, so a
// pasted AI reply can never inject markup or a javascript: link.
import { THEME_ORDER } from "./omarchy-themes.js";
import { ALL_WALLPAPERS, PALETTE_KEYS, REQUIRED_KEYS } from "./themes.js";
import { APP_IDS, ASSISTANTS, SIZES, WEB_ICON_STYLES, WIDGET_COLORS, WIDGET_KINDS, WIDGET_META } from "./catalog.js";
import { ICON_STYLES } from "./pixel-icons.js";
import { packPage } from "./layout.js";

const DEFAULT_WEB_APPS = [
  { id: "gmail", name: "Gmail", url: "https://mail.google.com/" },
  { id: "messages", name: "Messages", url: "https://messages.google.com/web/" },
  { id: "calendar", name: "Calendar", url: "https://calendar.google.com/" },
  { id: "drive", name: "Drive", url: "https://drive.google.com/" },
  { id: "photos", name: "Photos", url: "https://photos.google.com/" },
  { id: "maps", name: "Maps", url: "https://maps.google.com/" },
  { id: "youtube", name: "YouTube", url: "https://m.youtube.com/" },
  { id: "keep", name: "Keep", url: "https://keep.google.com/" },
  { id: "meet", name: "Meet", url: "https://meet.google.com/" },
  { id: "claude", name: "Claude", url: "https://claude.ai/" },
  { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/" },
  { id: "grok", name: "Grok", url: "https://grok.com/" },
];

export const DEFAULT_PAGES = [
  ["w:fetch", "w:weather", "a:phone", "a:camera", "a:photos", "a:clock", "a:terminal", "a:notes", "a:calculator", "a:themes"],
  ["w:clock", "w:pet", "w:calendar", "w:toggles"],
  ["w:games", "a:contacts", "a:weather", "a:webapps", "a:ai", "w:life", "w:note", "a:about", "a:web:claude", "a:web:youtube", "a:web:maps", "a:activity"],
];
export const DEFAULT_DOCK = ["messages", "f:games", "f:google", "settings"];
export const DEFAULT_FOLDERS = [
  { id: "games", name: "Games", items: ["snake", "mines", "bricks"] },
  { id: "google", name: "Google", items: ["web:gmail", "web:calendar", "web:drive", "web:photos", "web:maps", "web:youtube", "web:keep", "web:meet", "web:messages"] },
];
// The stock layout before folders (version 2): a phone still on it gets the new stock layout
const V2_PAGES = [
  ["w:fetch", "w:weather", "a:snake", "a:themes", "a:ai", "a:settings"],
  ["w:clock", "w:pet", "w:calendar", "w:toggles"],
  ["w:games", "a:mines", "a:bricks", "a:calculator", "a:clock", "w:life", "w:note", "a:weather", "a:webapps", "a:about", "a:web:claude"],
];
const V2_DOCK = ["phone", "messages", "terminal", "notes"];

export const DEFAULT_CONFIG = Object.freeze({
  version: 3,
  user: "you",
  host: "omaphone",
  theme: "tokyo-night",
  wallpaper: "auto",
  radius: 0,
  border: 2,
  gaps: 6,
  fontScale: 1,
  clock24: false,
  assistant: "claude",
  iconStyle: "papercraft",
  webIcons: "themed",
  dock: DEFAULT_DOCK,
  pages: DEFAULT_PAGES,
  folders: DEFAULT_FOLDERS,
  widgets: [],
  webApps: DEFAULT_WEB_APPS,
  weather: { city: "", lat: null, lon: null, units: "auto" },
  lockOnStart: false,
  screensaver: 0,
  motd: "Welcome to your Omarchy-style phone. Type `help`.",
  customThemes: [],
});

const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, lo, hi, d) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const isColor = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
export const slug = (s) => (typeof s === "string" ? s.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) : "");
export const text = (s, max) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, max) : "");

export function safeUrl(u) {
  if (typeof u !== "string") return "";
  try {
    const url = new URL(u.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

/** A custom widget from an AI reply. Returns the clean widget or null, and pushes reasons into errors. */
export function validateWidget(w, errors = []) {
  if (!w || typeof w !== "object") return null;
  const id = slug(w.id || w.name);
  const kind = Object.hasOwn(WIDGET_KINDS, w.kind) ? w.kind : null;
  if (!id || !kind) { errors.push(`Widget "${text(w.name, 24) || id || "?"}" needs an id and a kind (${Object.keys(WIDGET_KINDS).join(", ")}).`); return null; }
  const out = { id, name: text(w.name, 24) || id, kind, size: Object.hasOwn(SIZES, w.size) && w.size !== "1x1" ? w.size : "4x1",
    color: WIDGET_COLORS.includes(w.color) ? w.color : "accent" };
  if (w.text !== undefined) out.text = text(w.text, 160);
  if (w.sub !== undefined) out.sub = text(w.sub, 80);
  if (kind === "countdown") {
    const ok = typeof w.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(w.date) && !Number.isNaN(Date.parse(w.date + "T00:00:00"));
    if (!ok) { errors.push(`Widget "${out.name}" needs a date like 2027-01-31.`); return null; }
    out.date = w.date;
  }
  if (kind === "counter" || kind === "progress") {
    out.max = Math.round(clamp(w.max, 1, 1e6, kind === "progress" ? 100 : 8));
    out.value = Math.round(clamp(w.value, 0, out.max, 0));
    out.unit = text(w.unit, 10);
  }
  if (kind === "checklist") {
    out.items = (Array.isArray(w.items) ? w.items : []).map((s) => text(s, 40)).filter(Boolean).slice(0, 8);
    if (!out.items.length) { errors.push(`Widget "${out.name}" needs some items.`); return null; }
  }
  if (kind === "links") {
    out.links = (Array.isArray(w.links) ? w.links : []).map((l) => ({ label: text(l?.label, 20), url: safeUrl(l?.url) })).filter((l) => l.label && l.url).slice(0, 4);
    if (!out.links.length) { errors.push(`Widget "${out.name}" needs links with a label and an https:// url.`); return null; }
  }
  if (kind === "ascii") {
    const art = typeof w.art === "string" ? w.art.replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, "") : "";
    out.art = art.split("\n").slice(0, 14).map((l) => l.slice(0, 40)).join("\n");
    if (!out.art.trim()) { errors.push(`Widget "${out.name}" needs some art.`); return null; }
  }
  return out;
}

function validateTheme(t, errors) {
  const id = slug(t?.id || t?.name);
  if (!id || THEME_ORDER.includes(id)) { errors.push(`Custom theme "${text(t?.name, 30) || id}" needs a new id.`); return null; }
  if (!REQUIRED_KEYS.every((k) => isColor(t[k]))) { errors.push(`Custom theme "${id}" needs #rrggbb colors for ${REQUIRED_KEYS.join(", ")}.`); return null; }
  const out = { id, name: text(t.name, 30) || id, mode: t.mode === "light" ? "light" : "dark" };
  for (const k of PALETTE_KEYS) if (isColor(t[k])) out[k] = t[k].toLowerCase();
  return out;
}

/** Returns {config, errors}. Never throws; unknown keys are dropped, bad values fall back to defaults. */
export function validateConfig(input) {
  const errors = [];
  const d = clone(DEFAULT_CONFIG);
  if (!input || typeof input !== "object" || Array.isArray(input)) return { config: d, errors: ["Config must be a JSON object."] };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (input.version === 2) {
    input = { ...input };
    if (same(input.pages, V2_PAGES)) delete input.pages;
    if (same(input.dock, V2_DOCK)) delete input.dock;
  }
  const c = { version: 3 };
  c.user = text(input.user, 20).replace(/\s+/g, "") || d.user;
  c.host = slug(input.host) || d.host;

  c.customThemes = [];
  for (const t of Array.isArray(input.customThemes) ? input.customThemes.slice(0, 12) : []) {
    const th = validateTheme(t, errors);
    if (th && !c.customThemes.some((x) => x.id === th.id)) c.customThemes.push(th);
  }
  const themeIds = new Set([...THEME_ORDER, ...c.customThemes.map((t) => t.id)]);
  c.theme = themeIds.has(input.theme) ? input.theme : d.theme;
  if (input.theme && !themeIds.has(input.theme)) errors.push(`Unknown theme "${text(String(input.theme), 40)}".`);
  c.wallpaper = ["auto", "logo", "photo", ...ALL_WALLPAPERS].includes(input.wallpaper) ? input.wallpaper : d.wallpaper;

  c.radius = Math.round(clamp(input.radius, 0, 16, d.radius));
  c.border = Math.round(clamp(input.border, 0, 4, d.border));
  c.gaps = Math.round(clamp(input.gaps, 0, 16, d.gaps));
  c.fontScale = Math.round(clamp(input.fontScale, 0.85, 1.3, d.fontScale) * 100) / 100;
  c.clock24 = typeof input.clock24 === "boolean" ? input.clock24 : d.clock24;
  c.assistant = Object.hasOwn(ASSISTANTS, input.assistant) ? input.assistant : d.assistant;
  c.iconStyle = ICON_STYLES.includes(input.iconStyle) ? input.iconStyle : d.iconStyle;
  c.webIcons = WEB_ICON_STYLES.includes(input.webIcons) ? input.webIcons : d.webIcons;
  c.lockOnStart = input.lockOnStart === true;
  c.screensaver = [0, 1, 2, 5, 10, 30].includes(input.screensaver) ? input.screensaver : d.screensaver;
  c.motd = text(input.motd, 160) || d.motd;

  c.webApps = [];
  const seen = new Set();
  for (const a of Array.isArray(input.webApps) ? input.webApps.slice(0, 40) : d.webApps) {
    const id = slug(a?.id || a?.name);
    const url = safeUrl(a?.url);
    if (!id || seen.has(id)) continue;
    if (!url) { errors.push(`Web app "${text(a?.name, 24) || id}" needs an https:// link.`); continue; }
    seen.add(id);
    c.webApps.push({ id, name: text(a.name, 24) || id, url });
  }

  c.widgets = [];
  for (const w of Array.isArray(input.widgets) ? input.widgets.slice(0, 24) : []) {
    const ok = validateWidget(w, errors);
    if (ok && !c.widgets.some((x) => x.id === ok.id)) c.widgets.push(ok);
  }
  // Folders hold apps and web apps (not other folders); "f:<id>" puts one on a page or in the dock
  const appOk = (it) => typeof it === "string" && (APP_IDS.includes(it) || (it.startsWith("web:") && seen.has(it.slice(4))));
  c.folders = [];
  for (const f of Array.isArray(input.folders) ? input.folders.slice(0, 12) : d.folders) {
    const id = slug(f?.id || f?.name);
    if (!id || c.folders.some((x) => x.id === id)) continue;
    const items = (Array.isArray(f.items) ? f.items : []).filter(appOk).filter((v, i, a) => a.indexOf(v) === i).slice(0, 16);
    c.folders.push({ id, name: text(f.name, 16) || id, items });
  }
  const folderIds = new Set(c.folders.map((f) => f.id));
  const custom = new Set(c.widgets.map((w) => w.id));
  const validItem = (it) => typeof it === "string" && (
    (it.startsWith("w:") && Object.hasOwn(WIDGET_META, it.slice(2))) ||
    (it.startsWith("c:") && custom.has(it.slice(2))) ||
    (it.startsWith("f:") && folderIds.has(it.slice(2))) ||
    (it.startsWith("a:web:") && seen.has(it.slice(6))) ||
    (it.startsWith("a:") && APP_IDS.includes(it.slice(2))));
  const pages = Array.isArray(input.pages) ? input.pages : d.pages;
  c.pages = pages.filter(Array.isArray).map((p) => p.filter(validItem).slice(0, 24)).filter((p) => p.length).slice(0, 6);
  if (!c.pages.length) c.pages = [[]];
  // Anything that can't fit its page moves on to a new page after it instead of disappearing
  const fitted = [], queue = [...c.pages];
  while (queue.length && fitted.length < 6) {
    const p = queue.shift(), pos = packPage(p.map(itemSize(c)));
    const keep = p.filter((_, i) => pos[i]), spill = p.filter((_, i) => !pos[i]);
    fitted.push(keep);
    if (spill.length && keep.length) queue.unshift(spill);
  }
  c.pages = fitted;

  const dockOk = (it) => appOk(it) || (typeof it === "string" && it.startsWith("f:") && folderIds.has(it.slice(2)));
  c.dock = (Array.isArray(input.dock) ? input.dock : d.dock).filter(dockOk).filter((v, i, a) => a.indexOf(v) === i).slice(0, 5);

  const w = input.weather && typeof input.weather === "object" ? input.weather : {};
  c.weather = {
    city: text(w.city, 60),
    lat: typeof w.lat === "number" && Math.abs(w.lat) <= 90 ? w.lat : null,
    lon: typeof w.lon === "number" && Math.abs(w.lon) <= 180 ? w.lon : null,
    units: ["auto", "c", "f"].includes(w.units) ? w.units : "auto",
  };
  return { config: c, errors };
}

/** Grid size [cols, rows] of a home-screen item. */
export const itemSize = (config) => (it) => {
  if (it.startsWith("a:") || it.startsWith("f:")) return [1, 1];
  if (it.startsWith("w:")) return SIZES[WIDGET_META[it.slice(2)].size];
  return SIZES[config.widgets.find((w) => w.id === it.slice(2))?.size] || [4, 1];
};

/** The prompt a user pastes into any AI chat (Claude, ChatGPT, Gemini, Grok). No API key involved. */
export function aiPrompt(config, request) {
  return `You are customizing a phone web app styled after the Omarchy Linux desktop. Its whole setup is this JSON:

${JSON.stringify(config, null, 2)}

Rules:
- Reply with ONLY the complete updated JSON, nothing else.
- Keep the same keys. Numbers: radius 0-16, border 0-4, gaps 0-16, fontScale 0.85-1.3; screensaver is minutes: 0, 1, 2, 5, 10 or 30.
- theme: one of ${THEME_ORDER.join(", ")}, or the id of a theme you add to customThemes.
- customThemes entries: {"id","name","mode":"dark" or "light",${REQUIRED_KEYS.map((k) => `"${k}"`).join(",")}} as #rrggbb. Optional: ${PALETTE_KEYS.filter((k) => !REQUIRED_KEYS.includes(k)).join(", ")}.
- wallpaper: "auto" (the theme's own), "logo" (the Omarchy wordmark on the theme color) or "photo" (the user's own picture).
- assistant: ${Object.keys(ASSISTANTS).join(", ")} (where search sends questions).
- iconStyle: ${ICON_STYLES.map((x) => `"${x}"`).join(" or ")} (Omarchy's two app icon sets, both in the theme's colors).
- webIcons: "themed" (Google's apps and YouTube get icons drawn in that style and the theme's colors) or "original" (every web app shows its site's own icon).
- webApps entries: {"id","name","url"} with https:// links only.
- folders: up to 12 of {"id","name","items"}; items are app ids (${APP_IDS.join(", ")}) or "web:<webApp id>", up to 16.
- dock: up to 5 of: app ids, "web:<webApp id>" or "f:<folder id>".
- pages: up to 6 home screens, each a list placed left to right, top to bottom on a 4-wide, 6-tall grid. Items: "a:<app id>", "a:web:<webApp id>" or "f:<folder id>" (1x1 icons), built-in widgets ${Object.entries(WIDGET_META).map(([k, v]) => `"w:${k}" (${v.size})`).join(", ")}, or "c:<id>" for a custom widget in widgets.
- widgets: custom widgets, see the shape: {"id","name","size" (${Object.keys(SIZES).filter((s) => s !== "1x1").join(", ")}),"kind" (${Object.keys(WIDGET_KINDS).join(", ")}),"color" (${WIDGET_COLORS.join(", ")}),"text","sub","date" (YYYY-MM-DD, countdown),"value","max","unit" (counter, progress),"items" (checklist),"links" ([{"label","url"}]),"art" (ascii)}.

What I want changed: ${request || "(describe the change here)"}`;
}

/** The prompt for one new home-screen widget. */
export function widgetPrompt(request) {
  return `Make one home-screen widget for my phone web app. Reply with ONLY a JSON object, nothing else.

Shape: {"id":"short-id","name":"Shown name","size":"4x1","kind":"text","color":"accent", ...fields}
- size: ${Object.keys(SIZES).filter((s) => s !== "1x1").join(", ")} (columns x rows; the screen is 4 wide)
- color: ${WIDGET_COLORS.join(", ")}
- kind and its fields:
${Object.entries(WIDGET_KINDS).map(([k, v]) => `  ${k}: ${v}`).join("\n")}
  text: {"text":"big line","sub":"small line"}
  countdown: {"date":"2027-06-01","text":"until summer"}
  counter: {"text":"Water","max":8,"unit":"glasses"}
  checklist: {"items":["Water the plants","Gym","Read 10 pages"]}
  links: {"links":[{"label":"Docs","url":"https://example.com"}]}
  ascii: {"art":"multi-line\\nascii art"}
  progress: {"text":"Book club","value":35,"max":100,"unit":"%"}
Links must be https://. No HTML.

The widget I want: ${request || "(describe it here)"}`;
}

export function extractJSON(reply) {
  if (typeof reply !== "string") return null;
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : reply;
  const start = body.indexOf("{"), end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(body.slice(start, end + 1)); } catch { return null; }
}
