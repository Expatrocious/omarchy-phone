// The phone shell: boot, lock, status bar, home pages, folders and widgets, workspaces and tiling windows,
// app switcher, notification shade, the Omarchy menu, search, notifications and the screensaver.
import { DEFAULT_CONFIG, validateConfig, itemSize, slug } from "./config.js";
import { allThemes, getTheme, themeVars, themeIconRoles, resolveWallpaper, wallpaperUrl } from "./themes.js";
import { dwindle, fuzzyScore, packPage, homeGrid, flowPage, MAX_WINDOWS, MAX_WORKSPACES } from "./layout.js";
import { APP_META, WIDGET_META, ASSISTANTS } from "./catalog.js";
import { MOUNTS } from "./apps.js";
import { BUILTIN, TITLES, TOGGLES, customWidget, wx } from "./widgets.js";
import { h, btn, ico, omarchyMark, appIcon, siteIcon, setIconRoles, setWebIcons, fmtTime, onLongPress, onSwipe } from "./dom.js";
import { icon } from "./icons.js";
import { store, files } from "./store.js";
import { detectDevice } from "./device.js";
import { OMARCHY_LOGO_SVG, LOGO_TXT } from "./omarchy-assets.js";

const $ = (s) => document.querySelector(s);
const phone = $("#phone"), bar = $("#bar"), home = $("#home"), desk = $("#desk"), layer = $("#layer");

// ---------------- config & quick settings ----------------
function load() {
  try { localStorage.removeItem("omaphone.config.v1"); } catch {} // the first version's settings, retired
  const saved = store.get("config.v2", null);
  return validateConfig(saved || DEFAULT_CONFIG).config;
}
let config = load();
const save = () => store.set("config.v2", config);
let quick = { dnd: false, torch: false, night: false, awake: false, sound: true, brightness: 1, ...store.get("quick", {}) };
quick.torch = false;

const state = { spaces: [], cur: -1, seq: 0, started: Date.now(), editing: false, locked: false, saver: false, lastInput: Date.now(), page: 0 };
// Sideways: the window is wider than tall. The on-screen keyboard only takes height, so while typing the shape is
// judged again only when the width changes: opening the keyboard upright never flips the phone sideways.
const orient = { land: false, w: innerWidth, h: innerHeight };
const isLand = () => orient.land;
const typing = () => !!document.activeElement?.matches?.("input:not([type=checkbox]):not([type=range]):not([type=file]), textarea, [contenteditable]");
const themeFns = new Set(), quickFns = new Set();
let mounted = [];
let battery = null;

// ---------------- services ----------------
const units = () => { const u = config.weather.units; if (u !== "auto") return u; return /-(US|LR|MM)\b/i.test(navigator.language || "") ? "f" : "c"; };
const weather = {
  data: store.get("wx", null),
  fns: new Set(),
  pending: null,
  cached() {
    const w = config.weather, d = this.data;
    return d && d.lat === w.lat && d.lon === w.lon && d.units === units() ? d : null;
  },
  get(force = false) {
    const w = config.weather;
    if (w.lat === null || w.lon === null) return Promise.resolve(null);
    const c = this.cached();
    if (c && !force && Date.now() - c.fetchedAt < 30 * 60e3) return Promise.resolve(c);
    if (this.pending) return this.pending;
    const u = units();
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}` +
      "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m" +
      "&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset" +
      `&timezone=auto&forecast_days=7&temperature_unit=${u === "f" ? "fahrenheit" : "celsius"}&wind_speed_unit=${u === "f" ? "mph" : "kmh"}`;
    this.pending = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject())).then((j) => {
      this.data = { current: j.current, hourly: j.hourly, daily: j.daily, lat: w.lat, lon: w.lon, units: u, fetchedAt: Date.now() };
      store.set("wx", this.data);
      for (const f of this.fns) try { f(this.data); } catch {}
      return this.data;
    }).catch(() => c || null).finally(() => { this.pending = null; });
    return this.pending;
  },
  listen(f) { this.fns.add(f); return () => this.fns.delete(f); },
  setPlace(city, lat, lon) { setConfig({ weather: { ...config.weather, city, lat, lon } }); return this.get(true); },
};

const timer = {
  end: 0, label: "",
  start(ms, label) { this.end = Date.now() + ms; this.label = label; toast(`${label} started`); },
  stop() { if (this.end) toast("Timer stopped"); this.end = 0; },
  left() { return this.end ? Math.max(0, this.end - Date.now()) : null; },
};

let ac = null;
function sfx(kind) {
  if (!quick.sound) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    const notes = { eat: [[660, 0.05], [880, 0.06]], bonus: [[660, 0.05], [880, 0.05], [1320, 0.09]], die: [[300, 0.12], [190, 0.2]],
      win: [[523, 0.08], [659, 0.08], [784, 0.14]], pop: [[520, 0.03]], tick: [[940, 0.02]], alarm: [[880, 0.22], [0, 0.1], [880, 0.22], [0, 0.1], [880, 0.32]],
      note: [[740, 0.06], [988, 0.09]] }[kind] || [[600, 0.05]];
    let t = ac.currentTime;
    for (const [f, d] of notes) {
      if (f) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "square";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.045, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(ac.destination);
        o.start(t);
        o.stop(t + d + 0.01);
      }
      t += d;
    }
  } catch {}
}
const vibrate = (ms) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms); } catch {} };

// The model: from the screen on an iPhone (the user can pick theirs when a size is shared), from the browser on Android
let uaModel = "";
const deviceInfo = () => detectDevice({ ua: navigator.userAgent, w: screen.width, h: screen.height, dpr: devicePixelRatio,
  touch: navigator.maxTouchPoints, model: uaModel, picked: store.get("deviceModel", "") });
const deviceName = () => deviceInfo().name;
function setDevice(name) {
  if (name) store.set("deviceModel", String(name).slice(0, 40)); else store.del("deviceModel");
  updateWidgets(true);
}
navigator.userAgentData?.getHighEntropyValues?.(["model"]).then((v) => {
  if (v?.model) { uaModel = String(v.model); updateWidgets(true); }
}).catch(() => {});
function uptime() { const m = Math.floor((Date.now() - state.started) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`; }
const batteryInfo = () => (battery ? { level: battery.level, charging: battery.charging } : null);
const batteryStr = () => (battery ? `${Math.round(battery.level * 100)}%${battery.charging ? " ⚡" : ""}` : "");

// ---------------- the shell API apps and widgets get ----------------
const shell = {
  get config() { return config; },
  get quick() { return quick; },
  get theme() { return getTheme(config); },
  setConfig: (patch, opts) => setConfig(patch, opts),
  replaceConfig(c) { config = validateConfig(c).config; save(); applyAll(); toast("Config applied"); },
  setTheme, setWallpaper, setQuick,
  onTheme(f) { themeFns.add(f); return () => themeFns.delete(f); },
  onQuick(f) { quickFns.add(f); return () => quickFns.delete(f); },
  openApp: (id, opts) => openApp(id, opts),
  openWeb, toast, notify, sfx, vibrate, weather, timer,
  lock: () => showLock(),
  reboot() { sessionStorage.removeItem("omaphone.booted"); location.reload(); },
  reset() {
    confirmSheet("Reset to stock?", "Theme, home screens and web apps go back to the defaults. Your notes, scores and PIN stay.", "reset", () => {
      config = validateConfig(DEFAULT_CONFIG).config;
      save();
      applyAll();
      toast("Back to stock");
    });
  },
  close() {},
  visible: () => false,
  homeVisible: () => state.cur === -1 && !covered() && !document.hidden,
  menu: () => openMenu(),
  screensaver: () => screensaver(),
  editHome: () => editHome(true),
  widgetSheet: () => widgetSheet(),
  placeOnHome: (item) => placeOnHome(item),
  hasPin: () => !!store.get("pin", null),
  clearPin: () => store.del("pin"),
  pinSetup: (done) => pinSetup(done),
  dial(n) { location.href = "tel:" + encodeURIComponent(n).replace(/%2B/g, "+"); },
  text(n, body) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    location.href = `sms:${n}${body ? (ios ? "&body=" : "?body=") + encodeURIComponent(body) : ""}`;
  },
  device: deviceName, deviceInfo, setDevice, uptime, battery: batteryStr, batteryInfo,
  running: () => running(),
  processes: () => running(),
  kill: (wid) => { if (state.spaces.some((s) => s.wins.some((w) => w.id === wid))) closeWin(wid); },
  goTo: (wid) => goTo(wid),
  uptimeMs: () => Date.now() - state.started,
  termContext: (cols, history) => ({ config, apps: APP_META, themes: allThemes(config), themeName: getTheme(config).name, device: deviceName(),
    screen: { w: screen.width, h: screen.height }, uptime: uptime(), now: new Date(), cols, battery: batteryStr(), weather: weatherLines(),
    notes: store.getText("notes"), history, running: running() }),
};

function weatherLines() {
  const w = weather.cached();
  if (!w) return null;
  const [desc, glyph] = wx(w.current.weather_code), d = w.daily;
  return [config.weather.city, `${glyph}  ${Math.round(w.current.temperature_2m)}° ${desc}, feels ${Math.round(w.current.apparent_temperature)}°`,
    ...d.time.slice(0, 4).map((t, i) => `${i ? new Date(t + "T12:00").toLocaleDateString([], { weekday: "short" }).padEnd(5) : "today"} ${wx(d.weather_code[i])[1]}  ${Math.round(d.temperature_2m_max[i])}° / ${Math.round(d.temperature_2m_min[i])}°`)];
}
// Open windows as processes (Activity's list, the terminal's top). pid follows the window's number.
const running = () => state.spaces.flatMap((s, i) => s.wins.map((w) => ({ id: w.app, name: APP_META.find((a) => a.id === w.app)?.name || w.app,
  wid: w.id, pid: 1000 + Number(w.id.slice(1)), ws: i + 1, opened: w.opened, focused: i === state.cur && s.focus === w.id,
  nodes: w.el.getElementsByTagName("*").length })));
function goTo(wid) {
  const i = state.spaces.findIndex((s) => s.wins.some((w) => w.id === wid));
  if (i < 0) return;
  closeOverlays();
  switchTo(i);
  focusWin(wid);
}

// ---------------- config & look ----------------
function setConfig(patch, opts = {}) {
  const before = config;
  config = validateConfig({ ...config, ...patch }).config;
  save();
  const changed = Object.keys(config).filter((k) => JSON.stringify(config[k]) !== JSON.stringify(before[k]));
  if (!changed.length) return;
  applyStyle();
  if (changed.some((k) => ["theme", "customThemes", "wallpaper", "iconStyle", "webIcons"].includes(k))) applyTheme();
  if (changed.some((k) => ["pages", "dock", "folders", "widgets", "webApps", "assistant", "webIcons"].includes(k))) renderHome();
  else updateWidgets(true);
  renderBar();
  layout();
  if (!opts.quiet) dispatchEvent(new CustomEvent("omaphone:config"));
}
function applyStyle() {
  const r = document.documentElement.style;
  r.setProperty("--radius", config.radius + "px");
  r.setProperty("--border", config.border + "px");
  r.setProperty("--gap", config.gaps + "px");
  r.setProperty("--fs", 14 * config.fontScale + "px");
}
function applyTheme() {
  const t = getTheme(config);
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries(themeVars(t))) r.setProperty(k, v);
  document.documentElement.dataset.mode = t.mode;
  $('meta[name="theme-color"]').content = t.colors.background;
  setWebIcons(config.webIcons);
  setIconRoles(themeIconRoles(t), config.iconStyle);
  applyWallpaper(t);
  for (const f of themeFns) try { f(t); } catch {}
}
function applyAll() { applyStyle(); applyTheme(); applyQuick(); renderBar(); renderHome(); layout(); }

let photoUrl = null;
async function applyWallpaper(t) {
  const w = resolveWallpaper(config, t), img = $("#wall-img"), logo = $("#wall-logo");
  logo.hidden = w.kind !== "logo";
  if (w.kind === "image") { img.src = wallpaperUrl(w.file); img.hidden = false; return; }
  if (w.kind === "photo") {
    const blob = await files.get("wallpaper");
    if (blob) {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      photoUrl = URL.createObjectURL(blob);
      img.src = photoUrl;
      img.hidden = false;
      return;
    }
    logo.hidden = false;
  }
  img.hidden = true;
  placeLogo();
}
/** The wordmark wallpaper sits in the home grid's bottom row, which the stock first page leaves free. */
function placeLogo() {
  const logo = $("#wall-logo"), pages = $("#pages"), page = pages.querySelector(".page");
  if (logo.hidden || !page) return;
  const p = pages.getBoundingClientRect(), cs = getComputedStyle(page);
  if (!p.height) return;
  // Sideways the stock first page fills every row, so the wordmark sits behind the middle of the pages instead
  if (isLand()) {
    logo.style.setProperty("--logo-y", `${p.top + p.height / 2 - $("#wall").getBoundingClientRect().top}px`);
    logo.style.setProperty("--logo-h", `${Math.round(p.height * 0.42)}px`);
    return;
  }
  const rows = cs.gridTemplateRows.split(" ").map(parseFloat).filter(Number.isFinite);
  const row = rows[rows.length - 1] || 60;
  logo.style.setProperty("--logo-y", `${p.bottom - $("#wall").getBoundingClientRect().top - parseFloat(cs.paddingBottom) - row / 2}px`);
  logo.style.setProperty("--logo-h", `${row}px`);
}
function setTheme(id) {
  const t = allThemes(config)[id];
  if (!t) return;
  setConfig({ theme: id, wallpaper: config.wallpaper === "photo" ? "photo" : "auto" });
}
async function setWallpaper(v) {
  const t = getTheme(config);
  if (v === "photo" && !(await files.get("wallpaper"))) { toast("Pick a photo in Themes first"); openApp("themes"); return; }
  if (v === "next") {
    const list = [...t.wallpapers.map((w) => w.file), "logo"];
    const cur = resolveWallpaper(config, t);
    const at = cur.kind === "image" ? list.indexOf(cur.file) : cur.kind === "logo" ? list.length - 1 : -1;
    v = list[(at + 1) % list.length];
  }
  setConfig({ wallpaper: v });
}

// ---------------- quick settings ----------------
let wakeLock = null;
async function setWake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => (wakeLock = null)); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}
function setQuick(patch) {
  quick = { ...quick, ...patch };
  store.set("quick", { ...quick, torch: false });
  applyQuick();
  for (const f of quickFns) try { f(quick); } catch {}
}
function applyQuick() {
  $("#night").classList.toggle("on", quick.night);
  $("#dim").style.opacity = String(Math.max(0, Math.min(0.7, 1 - quick.brightness)));
  $("#torch").hidden = !quick.torch;
  setWake(quick.awake);
  renderBarRight();
}

// ---------------- status bar ----------------
// Like the phones people run Omarchy on: the Omarchy icon (the menu) and the time on the left; notifications,
// status and battery on the right. Open apps live in the switcher (and Alt+1-9).
function renderBar() {
  const open = new Set(state.spaces.flatMap((s) => s.wins.map((w) => w.app)));
  for (const t of document.querySelectorAll("#dock .tile[data-app]")) t.classList.toggle("running", open.has(t.dataset.app));
  renderWorkspaces();
  renderBarRight();
  tickClock();
}
// Sideways the bar becomes Omarchy's desktop bar (Waybar): workspaces 1-5 (more when more are open) on the left, the
// current one in the accent color, the clock in the middle. Tap one to go there; an empty one shows home (the
// desktop), and tapping it again from home opens the apps to start something.
function renderWorkspaces() {
  const el = $("#bar-ws");
  if (!isLand()) { if (el.childElementCount) el.replaceChildren(); return; }
  const names = (s) => s.wins.map((w) => APP_META.find((a) => a.id === w.app)?.name || w.app).join(" + ");
  el.replaceChildren(...Array.from({ length: Math.max(5, state.spaces.length) }, (_, i) => {
    const s = state.spaces[i];
    return h("button", { class: "ws-b" + (i === state.cur ? " on" : "") + (s ? " used" : ""), type: "button", text: String(i + 1),
      "aria-label": s ? `Workspace ${i + 1}: ${names(s)}` : `Workspace ${i + 1}, empty`, title: s ? names(s) : "empty",
      "aria-current": i === state.cur ? "true" : null,
      onclick: (e) => { e.stopPropagation(); closeOverlays(); if (s) switchTo(i); else if (state.cur === -1) openDrawer(); else switchTo(-1); } });
  }));
}
function renderBarRight() {
  const items = [];
  if (notifs.length) items.push(h("span", { class: "nb", title: `${notifs.length} notifications`, text: notifs.length > 9 ? "9+" : String(notifs.length) }));
  if (timer.end) items.push(ico("bell", "accent"));
  if (quick.dnd) items.push(ico("dnd"));
  if (quick.night) items.push(ico("moon"));
  if (quick.awake) items.push(ico("eye"));
  if (!quick.sound) items.push(ico("mute"));
  items.push(ico(navigator.onLine ? "wifi" : "offline", "net"));
  const b = batteryInfo();
  if (b) items.push(h("span", { class: "bat" }, h("span", { text: Math.round(b.level * 100) + "%" }), ico(b.charging ? "charging" : "battery")));
  $("#bar-r").replaceChildren(...items);
}
function tickClock(now = new Date()) {
  const time = fmtTime(now, config.clock24);
  $("#bar-clock").replaceChildren(h("span", { class: "bd", text: now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }).replace(/,/g, "") }),
    h("span", { class: "bt", text: time }));
  if (state.locked) {
    $("#lock-time").textContent = time.replace(/\s?[AP]M$/i, "");
    $("#lock-date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  }
}

// ---------------- home screen ----------------
const currentPage = () => {
  const p = $("#pages");
  return p.clientWidth ? Math.round(p.scrollLeft / p.clientWidth) : state.page;
};
// Home pages are made for the upright 4x6 grid. Sideways (8 wide) each one is laid out again and flows on to an
// extra page if it has to, so the screens shown can outnumber the pages in the config: pageMap says which is which.
let pageMap = [0];
const pagesReady = () => $("#pages").clientWidth > 0 && $("#pages").childElementCount === pageMap.length;
const toSrc = (ri) => pageMap[Math.max(0, Math.min(ri, pageMap.length - 1))] ?? 0;
const toRendered = (pi) => Math.max(0, pageMap.indexOf(pi));
/** A tile for an app id, "web:<id>" or "f:<folder id>". onOpen runs before it opens (folders close themselves). */
function itemTile(target, cls = "tile", onOpen = () => {}) {
  if (target.startsWith("f:")) {
    const f = config.folders.find((x) => x.id === target.slice(2));
    if (!f) return null;
    return h("button", { class: cls + " folder", type: "button", "aria-label": f.name + " folder", "data-folder": f.id, onclick: () => !state.editing && openFolder(f.id) },
      h("span", { class: "fold-ic" }, f.items.slice(0, 4).map((it) => miniIcon(it))), h("span", { class: "tile-l", text: f.name }));
  }
  if (target.startsWith("web:")) {
    const a = config.webApps.find((x) => x.id === target.slice(4));
    if (!a) return null;
    return h("button", { class: cls, type: "button", "aria-label": a.name, "data-app": target, onclick: () => { if (state.editing) return; onOpen(); openWeb(a.url); } }, siteIcon(a), h("span", { class: "tile-l", text: a.name }));
  }
  const m = APP_META.find((x) => x.id === target);
  if (!m) return null;
  return h("button", { class: cls, type: "button", "aria-label": m.name, "data-app": m.id, onclick: () => { if (state.editing) return; onOpen(); openApp(m.id); } }, appIcon(m.icon), h("span", { class: "tile-l", text: m.short || m.name }));
}
function miniIcon(it) {
  if (it.startsWith("web:")) { const a = config.webApps.find((x) => x.id === it.slice(4)); return a ? siteIcon(a, "mini-ic") : null; }
  const m = APP_META.find((x) => x.id === it);
  return m ? appIcon(m.icon, "mini-ic") : null;
}
function cleanupWidgets() {
  for (const m of mounted) try { m.cleanup?.(); } catch {}
  mounted = [];
}
function mountWidget(it) {
  const kind = it.slice(2), custom = it.startsWith("c:") ? config.widgets.find((w) => w.id === kind) : null;
  const title = custom ? custom.name : TITLES[kind] || "";
  const el = h("section", { class: "widget w-" + (custom ? "custom" : kind) }, title ? h("span", { class: "w-t", text: title }) : null);
  try {
    const api = custom ? customWidget(el, shell, custom) : BUILTIN[kind](el, shell);
    mounted.push({ el, ...api });
  } catch (e) {
    console.error(e);
    el.append(h("div", { class: "muted small", text: "widget error" }));
  }
  return el;
}
function renderHome(keepSrc) {
  cleanupWidgets();
  const pagesEl = $("#pages");
  const keep = keepSrc ?? toSrc(pagesReady() ? currentPage() : state.page);
  const pages = state.editing && config.pages.length < 6 ? [...config.pages, []] : config.pages;
  const { cols, rows } = homeGrid(orient.w, orient.h);
  gridKey = `${cols}x${rows}`;
  const shown = [];
  pageMap = [];
  pages.forEach((items, pi) => {
    for (const placed of flowPage(items.map(itemSize(config)), cols, rows)) {
      const page = h("div", { class: "page", "data-page": shown.length, "data-src": pi, style: { "--cols": cols, "--rows": rows } });
      fillPage(page, items, placed, pi);
      shown.push(page);
      pageMap.push(pi);
    }
  });
  pagesEl.replaceChildren(...shown);
  $("#dots").replaceChildren(...shown.map((_, i) => h("button", { class: "dot", type: "button", "aria-label": `Page ${i + 1}`, onclick: () => scrollToPage(i) })));
  $("#search").replaceChildren(ico("search"), h("span", { text: "Search" }));
  $("#search").title = `Search apps or ask ${ASSISTANTS[config.assistant].name}`;
  $("#dock").replaceChildren(...config.dock.map((d) => itemTile(d, "tile dock-tile")).filter(Boolean));
  renderBar();
  $("#edit-bar").hidden = !state.editing;
  home.classList.toggle("editing", state.editing);
  requestAnimationFrame(() => { scrollToPage(toRendered(Math.min(keep, pages.length - 1)), false); updateDots(); placeLogo(); });
}
let gridKey = "";
function fillPage(page, items, placed, pi) {
  for (const { i: ii, x, y, w, h: hh } of placed) {
    const it = items[ii];
    const el = it.startsWith("a:") ? itemTile(it.slice(2)) : it.startsWith("f:") ? itemTile(it) : mountWidget(it);
    if (!el) continue;
    el.classList.add("home-item");
    el.dataset.item = it;
    el.style.gridColumn = `${x + 1} / span ${w}`;
    el.style.gridRow = `${y + 1} / span ${hh}`;
    if (state.editing) {
      el.append(h("span", { class: "ed" },
        btn(ico("left"), (e) => { e.stopPropagation(); moveItem(pi, ii, -1); }, "ed-b", { "aria-label": "Move back" }),
        btn(ico("close"), (e) => { e.stopPropagation(); removeItem(pi, ii); }, "ed-b ed-x", { "aria-label": "Remove" }),
        btn(ico("right"), (e) => { e.stopPropagation(); moveItem(pi, ii, 1); }, "ed-b", { "aria-label": "Move forward" })));
    }
    page.append(el);
  }
  if (state.editing && !items.length) page.append(h("div", { class: "page-empty muted" }, "empty page", pi < config.pages.length ? btn("remove page", () => removePage(pi), "chip warn") : h("span", { class: "small", text: "add widgets here with + widget" })));
}
function scrollToPage(i, smooth = true) {
  const p = $("#pages");
  p.scrollTo({ left: i * p.clientWidth, behavior: smooth ? "smooth" : "instant" });
  state.page = i;
  updateDots(i);
}
function updateDots(i = currentPage()) {
  state.page = i;
  [...$("#dots").children].forEach((d, k) => d.classList.toggle("on", k === i));
}
function updateWidgets(force = false, now = new Date()) {
  const sec = Math.floor(now.getTime() / 1000);
  const show = shell.homeVisible() || force;
  for (const m of mounted) {
    if (!m.update || (!force && (!m.every || sec % m.every !== 0))) continue;
    if (!show && m.every < 30) continue;
    try { m.update(now); } catch (e) { console.error(e); }
  }
}
/** The screen an item shows on, now that a page can flow on to extra screens sideways. */
function pageOf(item, pi) {
  const el = [...$("#pages").children].find((pg) => Number(pg.dataset.src) === pi && pg.querySelector(`[data-item="${CSS.escape(item)}"]`));
  return el ? Number(el.dataset.page) : toRendered(pi);
}
function editPages(fn) {
  const pages = config.pages.map((p) => [...p]);
  fn(pages);
  setConfig({ pages: pages.filter((p, i) => p.length || i === 0) });
}
function moveItem(pi, ii, d) {
  editPages((pages) => {
    const p = pages[pi], j = ii + d;
    if (j >= 0 && j < p.length) [p[ii], p[j]] = [p[j], p[ii]];
    else if (j < 0 && pi > 0) pages[pi - 1].push(p.splice(ii, 1)[0]);
    else if (j >= p.length && pi < 5) { (pages[pi + 1] ||= []).unshift(p.splice(ii, 1)[0]); }
  });
}
function removeItem(pi, ii) { editPages((pages) => pages[pi].splice(ii, 1)); }
function removePage(pi) { editPages((pages) => pages.splice(pi, 1)); }
function editHome(on = true) {
  closeOverlays();
  switchTo(-1);
  state.editing = on;
  renderHome();
  if (on) toast("Editing home: move or remove items, then Done");
}
function placeOnHome(item) {
  const pages = config.pages.map((p) => [...p]);
  const size = itemSize({ ...config, widgets: config.widgets })(item);
  const fits = (p) => packPage([...p, item].map((it) => (it === item ? size : itemSize(config)(it)))).every(Boolean);
  const start = Math.min(toSrc(currentPage()), pages.length - 1);
  let at = [start, ...pages.keys()].find((i) => pages[i] && fits(pages[i]));
  if (at === undefined) {
    if (pages.length >= 6) return toast("Your home screens are full. Remove something first.");
    pages.push([]);
    at = pages.length - 1;
  }
  pages[at].push(item);
  setConfig({ pages });
  if (!config.pages.some((p) => p.includes(item))) return toast("Couldn't add that");
  switchTo(-1);
  requestAnimationFrame(() => scrollToPage(pageOf(item, at)));
  toast("Added to home");
}

// ---------------- folders ----------------
function setFolder(id, patch) {
  setConfig({ folders: config.folders.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
}
function newFolder() {
  if (config.folders.length >= 12) return toast("Twelve folders is the most");
  let n = config.folders.length + 1, id;
  do id = slug("folder-" + n++); while (config.folders.some((f) => f.id === id));
  setConfig({ folders: [...config.folders, { id, name: "Folder", items: [] }] });
  placeOnHome("f:" + id);
  openFolder(id, true);
}
function openFolder(id, editing = false) {
  const panel = h("div", { class: "folder-panel" });
  const draw = () => {
    const f = config.folders.find((x) => x.id === id);
    if (!f) return closeOverlays();
    if (!editing) {
      panel.replaceChildren(
        h("div", { class: "folder-h" }, h("span", { class: "folder-t", text: f.name }),
          btn(ico("edit"), () => { editing = true; draw(); }, "icon-btn", { "aria-label": "Edit " + f.name, title: "Edit folder" })),
        f.items.length ? h("div", { class: "folder-grid" }, f.items.map((it) => itemTile(it, "tile", closeOverlays)).filter(Boolean))
          : h("div", { class: "muted small center folder-empty", text: "Empty. Tap the pencil to add apps." }));
      return;
    }
    const name = h("input", { class: "field", value: f.name, maxlength: 16, "aria-label": "Folder name",
      onchange: (e) => setFolder(id, { name: e.target.value.trim() || "Folder" }) });
    const all = [...APP_META.map((m) => [m.id, m.name, () => appIcon(m.icon, "li-ic")]),
      ...config.webApps.map((a) => ["web:" + a.id, a.name, () => siteIcon(a, "li-ic")])];
    panel.replaceChildren(
      h("div", { class: "folder-h" }, name),
      h("div", { class: "folder-pick" }, all.map(([key, label, ic]) => h("label", { class: "pick-row" }, ic(), h("span", { class: "grow", text: label }),
        h("input", { type: "checkbox", class: "switch", checked: f.items.includes(key), onchange: (e) => {
          const cur = config.folders.find((x) => x.id === id);
          if (e.target.checked && cur.items.length >= 16) { e.target.checked = false; return toast("Sixteen is the most in one folder"); }
          setFolder(id, { items: e.target.checked ? [...cur.items, key] : cur.items.filter((x) => x !== key) });
        } })))),
      h("div", { class: "row" }, btn("delete folder", () => confirmSheet(`Delete "${f.name}"?`, "The apps in it stay on your phone.", "delete", () => {
        setConfig({ folders: config.folders.filter((x) => x.id !== id) });
      }), "chip warn"), h("span", { class: "grow" }), btn("done", () => { if (name.value.trim() && name.value.trim() !== f.name) setFolder(id, { name: name.value.trim() }); editing = false; draw(); })));
  };
  draw();
  overlay("folder", panel);
}

// ---------------- workspaces & windows ----------------
const deskRect = () => ({ w: desk.clientWidth, h: desk.clientHeight });
const covered = () => !!layer.children.length || state.locked || state.saver || !!$("#boot") || quick.torch;
function winVisible(w) {
  return state.cur >= 0 && state.spaces[state.cur]?.wins.includes(w) && !covered() && !document.hidden;
}
function openApp(id, opts = {}) {
  if (id.startsWith("web:")) {
    const a = config.webApps.find((x) => x.id === id.slice(4));
    if (a) openWeb(a.url);
    return;
  }
  const meta = APP_META.find((a) => a.id === id);
  if (!meta || !MOUNTS[id]) return toast(`No app called "${id}"`);
  closeOverlays();
  state.editing && editHome(false);
  for (let i = 0; i < state.spaces.length; i++) {
    const w = state.spaces[i].wins.find((x) => x.app === id);
    if (!w) continue;
    if (opts.to) { closeWin(w.id, true); break; }
    switchTo(i);
    focusWin(w.id);
    return;
  }
  let space = opts.split && state.cur >= 0 ? state.spaces[state.cur] : null;
  if (space && space.wins.length >= MAX_WINDOWS) { toast(`${MAX_WINDOWS} windows is the most that fit side by side`); space = null; }
  if (!space) {
    if (state.spaces.length >= MAX_WORKSPACES) closeSpace(0);
    space = { wins: [], focus: null };
    state.spaces.push(space);
  }
  const wid = "w" + ++state.seq;
  const body = h("div", { class: "win-body" });
  const el = h("section", { class: "win opening", "data-id": wid, "data-app": id },
    h("header", { class: "win-h" },
      h("button", { class: "win-b win-split", type: "button", "aria-label": "Open an app beside this one", title: "Tile another app beside it", html: icon("split"), onclick: (e) => { e.stopPropagation(); focusWin(wid); openDrawer("", { split: true }); } }),
      h("span", { class: "win-t" }, appIcon(meta.icon, "win-ic"), h("span", { class: "win-n", text: meta.name })),
      h("button", { class: "win-b win-x", type: "button", "aria-label": "Close " + meta.name, title: "Close", html: icon("close"), onclick: (e) => { e.stopPropagation(); closeWin(wid); } })),
    body);
  el.addEventListener("pointerdown", () => focusWin(wid), true);
  desk.append(el);
  const w = { id: wid, app: id, el, cleanup: null, opened: Date.now() };
  space.wins.push(w);
  space.focus = wid;
  const api = Object.assign(Object.create(shell), { close: () => closeWin(wid), visible: () => winVisible(w) });
  switchTo(state.spaces.indexOf(space));
  try { w.cleanup = MOUNTS[id](body, api, opts) || null; } catch (e) { console.error(e); body.append(h("div", { class: "red", text: "This app hit an error: " + e.message })); }
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("opening")));
}
function focusWin(wid) {
  const s = state.spaces.find((x) => x.wins.some((w) => w.id === wid));
  if (s) s.focus = wid;
  for (const w of desk.querySelectorAll(".win")) w.classList.toggle("focus", w.dataset.id === wid);
}
function closeWin(wid, quiet = false) {
  const si = state.spaces.findIndex((s) => s.wins.some((w) => w.id === wid));
  if (si < 0) return;
  const s = state.spaces[si], w = s.wins.find((x) => x.id === wid);
  s.wins = s.wins.filter((x) => x !== w);
  try { w.cleanup?.(); } catch {}
  w.el.classList.add("closing");
  setTimeout(() => w.el.remove(), 160);
  if (!s.wins.length) {
    state.spaces.splice(si, 1);
    if (state.cur === si) state.cur = -1;
    else if (state.cur > si) state.cur--;
  } else if (s.focus === wid) s.focus = s.wins[s.wins.length - 1].id;
  if (!quiet) switchTo(state.cur);
}
function closeSpace(i) { for (const w of [...(state.spaces[i]?.wins || [])]) closeWin(w.id, true); switchTo(state.cur); }
/** The home button (and the swipe home): from anywhere, back to the first home page, like a phone's home button. */
function goHome() {
  const onHome = state.cur === -1 && !layer.children.length && !state.editing;
  closeOverlays();
  if (state.editing) editHome(false);
  switchTo(-1);
  // already on home: a visible slide back to page 1; from an app the home screen is hidden, so jump
  requestAnimationFrame(() => scrollToPage(0, onHome)); // after editHome's own scroll, which runs in the same frame
}
function switchTo(i) {
  if (i >= state.spaces.length) return;
  state.cur = i;
  phone.classList.toggle("in-app", i >= 0);
  renderBar();
  layout();
  if (i === -1) updateWidgets(true);
}
function layout() {
  const { w: W, h: H } = deskRect(), g = config.gaps;
  state.spaces.forEach((s, i) => {
    const here = i === state.cur;
    const rects = dwindle(s.wins.length, { x: g, y: g, w: W - 2 * g, h: H - 2 * g }, Math.max(g, 4));
    s.wins.forEach((w, k) => {
      w.el.classList.toggle("away", !here);
      w.el.classList.toggle("focus", here && s.focus === w.id);
      w.el.classList.toggle("solo", s.wins.length === 1);
      const r = rects[k];
      Object.assign(w.el.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
    });
  });
}
function openWeb(url) { window.open(url, "_blank", "noopener,noreferrer"); }

// ---------------- overlays ----------------
function overlay(kind, panel, { onClose } = {}) {
  closeOverlays();
  const ov = h("div", { class: "overlay " + kind, onclick: (e) => { if (e.target === ov) closeOverlays(); } }, panel);
  ov._onClose = onClose;
  layer.append(ov);
  requestAnimationFrame(() => ov.classList.add("show"));
  return ov;
}
function closeOverlays() {
  for (const o of [...layer.children]) { try { o._onClose?.(); } catch {} o.remove(); }
}
function back() {
  if (quick.torch) return setQuick({ torch: false });
  if (state.saver) return stopSaver();
  if (layer.children.length) return closeOverlays();
  if (state.editing) return editHome(false);
  if (state.cur >= 0) return switchTo(-1);
}
function confirmSheet(title, text, yesLabel, yes) {
  overlay("sheet", h("div", { class: "sheet-panel" }, h("div", { class: "sheet-h", text: title }), h("p", { class: "muted", text }),
    h("div", { class: "row end" }, btn("cancel", closeOverlays, "chip"), btn(yesLabel, () => { closeOverlays(); yes(); }, "btn warn"))));
}

// ---------------- search (drawer) ----------------
function searchItems(opts) {
  const run = (f) => () => { closeOverlays(); f(); };
  const apps = APP_META.map((a) => ({ name: a.name, kind: a.game ? "game" : "app", icon: () => appIcon(a.icon, "li-ic"), run: run(() => openApp(a.id, opts)) }));
  if (opts.split) return apps;
  return [
    ...apps,
    ...config.webApps.map((a) => ({ name: a.name, kind: "web ↗", icon: () => siteIcon(a, "li-ic"), run: run(() => openWeb(a.url)) })),
    ...Object.values(allThemes(config)).map((t) => ({ name: "Theme: " + t.name, kind: "style", icon: () => ico("palette"), run: () => { setTheme(t.id); toast(t.name); } })),
    { name: "Next wallpaper", kind: "style", icon: () => ico("image"), run: () => setWallpaper("next") },
    { name: "Call someone", kind: "phone", icon: () => ico("phone"), run: run(() => openApp("phone")) },
    { name: "New text message", kind: "phone", icon: () => ico("chat"), run: run(() => openApp("messages")) },
    { name: "Edit home screen", kind: "home", icon: () => ico("edit"), run: run(() => editHome(true)) },
    { name: "Add a widget", kind: "home", icon: () => ico("widget"), run: run(widgetSheet) },
    { name: "Quick settings", kind: "system", icon: () => ico("gear"), run: openShade },
    { name: "Lock", kind: "system", icon: () => ico("lock"), run: run(showLock) },
    { name: "Screensaver", kind: "system", icon: () => ico("spark"), run: run(screensaver) },
    { name: "Restart", kind: "system", icon: () => ico("restart"), run: shell.reboot },
  ];
}
function openDrawer(q = "", opts = {}) {
  const a = ASSISTANTS[config.assistant];
  const input = h("input", { class: "drawer-in", placeholder: opts.split ? "Pick an app to open beside" : `Search apps or ask ${a.name}…`, value: q,
    autocapitalize: "off", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "go", "aria-label": "Search" });
  const content = h("div", { class: "drawer-body" });
  const items = searchItems(opts);
  let shown = [], sel = 0;
  const tile = (meta) => h("button", { class: "tile", type: "button", "aria-label": meta.name, onclick: () => { closeOverlays(); openApp(meta.id, opts); } }, appIcon(meta.icon), h("span", { class: "tile-l", text: meta.short || meta.name }));
  const webTile = (w) => h("button", { class: "tile", type: "button", "aria-label": w.name, onclick: () => { closeOverlays(); openWeb(w.url); } }, siteIcon(w), h("span", { class: "tile-l", text: w.name }));
  const section = (title, kids) => h("section", { class: "drawer-sec" }, h("div", { class: "drawer-sec-t", text: title }), h("div", { class: "drawer-grid" }, kids));
  function draw() {
    const qq = input.value.trim();
    if (!qq) {
      shown = [];
      content.replaceChildren(
        section("Apps", APP_META.filter((m) => !m.game).map(tile)),
        section("Games", APP_META.filter((m) => m.game).map(tile)),
        opts.split ? "" : section("Web", config.webApps.map(webTile)));
      return;
    }
    shown = items.map((it) => [fuzzyScore(qq, it.name), it]).filter(([s]) => s < Infinity).sort((x, y) => x[0] - y[0]).map(([, it]) => it).slice(0, 30);
    if (!opts.split) {
      shown.push({ name: `Ask ${a.name}: ${qq}`, kind: "ai ↗", icon: () => ico("spark"), run: () => { closeOverlays(); openWeb(a.url + encodeURIComponent(qq)); } });
      shown.push({ name: `Search the web: ${qq}`, kind: "web ↗", icon: () => ico("globe"), run: () => { closeOverlays(); openWeb("https://duckduckgo.com/?q=" + encodeURIComponent(qq)); } });
    }
    sel = 0;
    content.replaceChildren(h("div", { class: "results" }, shown.map((it, n) => h("button", { class: "result" + (n === 0 ? " sel" : ""), type: "button", onclick: it.run },
      it.icon(), h("span", { class: "li-n", text: it.name }), h("span", { class: "li-k muted small", text: it.kind })))));
  }
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    const rs = content.querySelectorAll(".result");
    if (e.key === "Enter" && shown[sel]) shown[sel].run();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = Math.max(0, Math.min(rs.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      rs.forEach((r, i) => r.classList.toggle("sel", i === sel));
      rs[sel]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Escape") closeOverlays();
  });
  const panel = h("div", { class: "drawer-panel" }, h("div", { class: "drawer-head" }, h("span", { class: "drawer-title", text: opts.split ? "Open beside" : "Apps" }),
    btn(ico("close"), closeOverlays, "icon-btn", { "aria-label": "Close" })), h("div", { class: "drawer-top" }, ico("search"), input), content);
  overlay("drawer", panel);
  draw();
  setTimeout(() => input.focus({ preventScroll: true }), 80);
}

// ---------------- the Omarchy menu ----------------
const MENU = () => ({
  title: "Go",
  items: [
    { name: "Apps", icon: "apps", run: () => openDrawer() },
    { name: "Learn", icon: "learn", sub: { title: "Learn", items: [
      { name: "Getting around", icon: "info", run: () => openApp("about") },
      { name: "Terminal commands", icon: "terminal", run: () => openApp("terminal") },
      { name: "omarchy.org ↗", icon: "globe", run: () => openWeb("https://omarchy.org/") },
    ] } },
    { name: "Style", icon: "palette", sub: { title: "Style", items: [
      { name: "Theme", icon: "palette", run: () => openApp("themes") },
      { name: "Next theme", icon: "palette", stay: true, run: () => { const ids = Object.keys(allThemes(config)); setTheme(ids[(ids.indexOf(config.theme) + 1) % ids.length]); toast(getTheme(config).name); } },
      { name: "Next background", icon: "image", stay: true, run: () => setWallpaper("next") },
      { name: "Screensaver", icon: "spark", run: () => screensaver() },
    ] } },
    { name: "Setup", icon: "gear", sub: { title: "Setup", items: [
      { name: "Settings", icon: "gear", run: () => openApp("settings") },
      { name: "Edit home screen", icon: "edit", run: () => editHome(true) },
      { name: "Add a widget", icon: "widget", run: () => widgetSheet() },
      { name: "Web apps", icon: "globe", run: () => openApp("webapps") },
      { name: "Weather place", icon: "sun", run: () => openApp("weather") },
    ] } },
    { name: "Games", icon: "game", sub: { title: "Games", items: APP_META.filter((a) => a.game).map((a) => ({ name: a.name, icon: "game", run: () => openApp(a.id) })) } },
    { name: "Customize with AI", icon: "spark", run: () => openApp("ai") },
    { name: "About", icon: "info", run: () => openApp("about") },
    { name: "System", icon: "power", sub: { title: "System", items: [
      { name: "Lock", icon: "lock", run: () => showLock() },
      { name: "Screensaver", icon: "spark", run: () => screensaver() },
      { name: "Restart", icon: "restart", run: () => shell.reboot() },
      { name: "Reset to stock", icon: "trash", run: () => shell.reset() },
    ] } },
  ],
});
function openMenu(level = MENU(), stack = []) {
  const input = h("input", { class: "menu-in", placeholder: "Search the menu…", autocapitalize: "off", autocomplete: "off", spellcheck: "false", "aria-label": "Search the menu" });
  const list = h("div", { class: "menu-list" });
  const flat = (lv) => lv.items.flatMap((it) => (it.sub ? flat(it.sub) : [it]));
  let rows = [], sel = 0;
  const choose = (it) => {
    if (it.sub) return openMenu(it.sub, [...stack, level]);
    if (!it.stay) closeOverlays();
    it.run();
  };
  const draw = () => {
    const q = input.value.trim();
    rows = q ? flat(MENU()).filter((it) => fuzzyScore(q, it.name) < Infinity) : level.items;
    sel = 0;
    list.replaceChildren(...rows.map((it, n) => h("button", { class: "menu-item" + (n === 0 ? " sel" : ""), type: "button", onclick: () => choose(it) },
      ico(it.icon), h("span", { class: "li-n", text: it.name }), it.sub ? ico("chevron", "muted") : null)));
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    const els = list.children;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = Math.max(0, Math.min(rows.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      [...els].forEach((el, i) => el.classList.toggle("sel", i === sel));
    } else if (e.key === "Enter" && rows[sel]) choose(rows[sel]);
    else if (e.key === "Escape" || (e.key === "Backspace" && !input.value && stack.length)) { e.preventDefault(); stack.length ? openMenu(stack[stack.length - 1], stack.slice(0, -1)) : closeOverlays(); }
  });
  const head = h("div", { class: "menu-head" },
    stack.length ? btn(ico("back"), () => openMenu(stack[stack.length - 1], stack.slice(0, -1)), "icon-btn", { "aria-label": "Back" }) : omarchyMark("menu-mark"),
    h("span", { text: level.title }), h("span", { class: "grow" }), h("span", { class: "muted small", text: "esc" }));
  overlay("menu", h("div", { class: "menu-panel" }, head, input, list));
  draw();
  if (matchMedia("(pointer: fine)").matches) setTimeout(() => input.focus({ preventScroll: true }), 60);
}

// ---------------- shade (quick settings + notifications) ----------------
let notifs = store.get("notifs", []);
function openShade() {
  $("#banner").classList.remove("show"); // its notification is in the shade's list
  const panel = h("div", { class: "shade-panel" });
  const draw = () => {
    const now = new Date(), b = batteryInfo(), online = navigator.onLine;
    const tile = (ic, name, on, fn, state = on ? "On" : "Off") => btn([h("span", { class: "qs-ic" }, ico(ic)), h("span", { class: "qs-txt" }, h("b", { text: name }), h("span", { text: state }))],
      fn, "qs" + (on ? " on" : ""), { "aria-pressed": on ? "true" : "false", "aria-label": `${name}: ${state}` });
    panel.replaceChildren(
      h("div", { class: "shade-top" },
        h("div", { class: "shade-tl" }, h("div", { class: "shade-time", text: fmtTime(now, config.clock24) }),
          h("div", { class: "shade-date", text: now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) })),
        h("span", { class: "grow" }),
        b ? h("span", { class: "shade-bat" }, ico(b.charging ? "charging" : "battery"), h("span", { text: `${Math.round(b.level * 100)}%` })) : null,
        btn(ico("lock"), () => showLock(), "icon-btn", { "aria-label": "Lock", title: "Lock" }),
        btn(ico("gear"), () => { closeOverlays(); openApp("settings"); }, "icon-btn", { "aria-label": "Settings", title: "Settings" })),
      h("div", { class: "qs-grid" },
        tile(online ? "wifi" : "offline", "Wi-Fi", online, () => toast("Your phone handles Wi-Fi and data"), online ? "Online" : "Offline"),
        ...TOGGLES.map(([k, ic, name]) => tile(ic, name, quick[k], () => { setQuick({ [k]: !quick[k] }); if (k === "torch" && quick.torch) closeOverlays(); else draw(); }))),
      h("label", { class: "bright" }, ico("sun"), h("input", { type: "range", min: 0.3, max: 1, step: 0.01, value: quick.brightness, "aria-label": "Brightness",
        oninput: (e) => { setQuick({ brightness: Number(e.target.value) }); e.target.nextSibling.textContent = Math.round(quick.brightness * 100) + "%"; } }),
        h("span", { class: "bright-v", text: Math.round(quick.brightness * 100) + "%" })),
      h("section", { class: "notif-panel" },
        h("div", { class: "notif-h" }, h("b", { text: "Notifications" }), h("span", { class: "muted", text: ` · ${notifs.length}` }), h("span", { class: "grow" }),
          notifs.length ? btn("Clear all", () => { notifs = []; store.set("notifs", notifs); draw(); renderLockNotifs(); renderBarRight(); }, "chip") : null),
        h("div", { class: "notif-list" }, notifs.length ? notifs.map((n) => notifCard(n, true)) : h("div", { class: "muted small center notif-none", text: "No notifications" }))),
      h("div", { class: "shade-grip", "aria-hidden": "true" }));
  };
  draw();
  const ov = overlay("shade", panel);
  onSwipe(panel, (d) => d === "up" && closeOverlays(), { filter: (e) => !e.target.closest("input") });
  return ov;
}
function notifCard(n, closable = false) {
  const meta = APP_META.find((a) => a.id === n.app);
  const ago = Math.floor((Date.now() - n.t) / 60000);
  return h("div", { class: "notif", onclick: () => { if (meta) { closeOverlays(); openApp(meta.id); } } },
    appIcon(meta?.icon || "omarchy", "notif-ic"),
    h("div", { class: "notif-b" }, h("div", { class: "notif-t" }, h("b", { text: n.title }), h("span", { class: "muted small", text: ago < 1 ? "now" : ago < 60 ? `${ago}m` : `${Math.floor(ago / 60)}h` })),
      n.body ? h("div", { class: "small", text: n.body }) : null),
    closable ? btn(ico("close"), (e) => { e.stopPropagation(); notifs = notifs.filter((x) => x.id !== n.id); store.set("notifs", notifs); e.target.closest(".notif").remove(); renderLockNotifs(); renderBarRight(); }, "icon-btn", { "aria-label": "Dismiss" }) : null);
}
function notify(title, body = "", opts = {}) {
  const n = { id: Date.now() + Math.random(), title: String(title).slice(0, 80), body: String(body).slice(0, 200), app: opts.app || "about", t: Date.now() };
  notifs = [n, ...notifs].slice(0, 30);
  store.set("notifs", notifs);
  renderLockNotifs();
  renderBarRight();
  if (quick.dnd) return;
  sfx(opts.sound || "note");
  const b = $("#banner");
  b.replaceChildren(notifCard(n));
  b.classList.add("show");
  clearTimeout(b._t);
  b._t = setTimeout(() => b.classList.remove("show"), 4200);
}
let toastT;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 2400);
}

// ---------------- app switcher ----------------
function snapshot(w, r) {
  const c = w.el.cloneNode(true);
  c.classList.remove("away", "opening", "closing");
  Object.assign(c.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
  const src = w.el.querySelectorAll("canvas"), dst = c.querySelectorAll("canvas");
  src.forEach((cv, i) => { try { const img = h("img", { src: cv.toDataURL(), style: { width: cv.style.width, height: cv.style.height } }); dst[i].replaceWith(img); } catch {} });
  const sIn = w.el.querySelectorAll("input, textarea"), dIn = c.querySelectorAll("input, textarea");
  sIn.forEach((x, i) => { if (dIn[i]) dIn[i].value = x.value; });
  const sb = w.el.querySelector(".win-body"), db = c.querySelector(".win-body");
  if (sb && db) requestAnimationFrame(() => { db.scrollTop = sb.scrollTop; });
  return c;
}
function openSwitcher() {
  const { w: W, h: H } = deskRect(), g = config.gaps;
  const strip = h("div", { class: "sw-strip" });
  const panel = h("div", { class: "sw-panel" }, strip,
    h("div", { class: "sw-actions" }, state.spaces.length ? btn("Clear all", () => { while (state.spaces.length) closeSpace(0); closeOverlays(); switchTo(-1); }, "chip warn") : null,
      btn([ico("home"), " Home"], () => { closeOverlays(); switchTo(-1); }, "chip")));
  const draw = () => {
    if (!state.spaces.length) { strip.replaceChildren(h("div", { class: "muted center sw-empty", text: "No open apps. Each app you open gets its own workspace; tile two or three side by side with the split button." })); return; }
    // Sideways the cards are bigger (wider windows), but never taller than the screen leaves room for
    const cardW = Math.max(120, Math.round(Math.min(isLand() ? 440 : 260, innerWidth * (isLand() ? 0.44 : 0.62), ((innerHeight - 140) * W) / Math.max(H, 1)))), scale = cardW / W;
    strip.replaceChildren(...state.spaces.map((s, i) => {
      const rects = dwindle(s.wins.length, { x: g, y: g, w: W - 2 * g, h: H - 2 * g }, Math.max(g, 4));
      const stage = h("div", { class: "sw-stage", style: { width: W + "px", height: H + "px", transform: `scale(${scale})` } }, s.wins.map((w, k) => snapshot(w, rects[k])));
      const card = h("div", { class: "sw-card" + (i === state.cur ? " cur" : ""), style: { width: cardW + "px" } },
        h("div", { class: "sw-h" }, h("b", { class: "sw-n", text: String(i + 1) }), ...s.wins.map((w) => appIcon(APP_META.find((a) => a.id === w.app)?.icon || "omarchy", "sw-ic")),
          h("span", { class: "sw-names", text: s.wins.map((w) => APP_META.find((a) => a.id === w.app)?.name).join(" + ") }),
          btn(ico("close"), (e) => { e.stopPropagation(); closeSpace(i); draw(); }, "icon-btn", { "aria-label": "Close workspace " + (i + 1) })),
        h("button", { class: "sw-prev", type: "button", "aria-label": "Open workspace " + (i + 1), style: { height: Math.round(H * scale) + "px" }, onclick: () => { closeOverlays(); switchTo(i); } }, stage));
      onSwipe(card, (d) => { if (d === "up") { card.classList.add("gone"); setTimeout(() => { closeSpace(i); draw(); }, 160); } });
      return card;
    }));
    requestAnimationFrame(() => strip.querySelector(".cur")?.scrollIntoView({ inline: "center", block: "nearest" }));
  };
  draw();
  overlay("switcher", panel);
}

// ---------------- widget sheet ----------------
function widgetSheet() {
  let tab = "built";
  const body = h("div", { class: "ws-body" });
  const tabs = h("div", { class: "tabs" });
  const add = (item) => { closeOverlays(); placeOnHome(item); };
  const draw = () => {
    tabs.replaceChildren(btn("widgets", () => { tab = "built"; draw(); }, "tab" + (tab === "built" ? " on" : "")), btn("yours", () => { tab = "yours"; draw(); }, "tab" + (tab === "yours" ? " on" : "")));
    if (tab === "built") {
      body.replaceChildren(h("div", { class: "section-t muted small", text: "BUILT IN" }), ...Object.entries(WIDGET_META).filter(([k]) => k !== "battery" || battery).map(([k, m]) => h("div", { class: "ws-row" },
        h("div", {}, h("div", {}, h("b", { text: m.name }), h("span", { class: "muted small", text: "  " + m.size })), h("div", { class: "muted small", text: m.desc })),
        h("span", { class: "grow" }), btn([ico("plus"), " add"], () => add("w:" + k), "chip"))));
    } else {
      body.replaceChildren(h("div", { class: "section-t muted small", text: "YOURS" }),
        ...(config.widgets.length ? config.widgets.map((w) => h("div", { class: "ws-row" },
          h("div", {}, h("div", {}, h("b", { text: w.name }), h("span", { class: "muted small", text: `  ${w.size} · ${w.kind}` }))),
          h("span", { class: "grow" }), btn([ico("plus"), " add"], () => add("c:" + w.id), "chip"),
          btn(ico("trash"), () => { setConfig({ widgets: config.widgets.filter((x) => x.id !== w.id) }); draw(); }, "icon-btn", { "aria-label": "Delete " + w.name })))
          : [h("div", { class: "muted small", text: "None yet. Describe one and your AI writes it." })]));
    }
  };
  draw();
  overlay("sheet", h("div", { class: "sheet-panel" }, h("div", { class: "sheet-h" }, h("span", { text: "Add a widget" }), h("span", { class: "grow" }),
    btn([ico("spark"), " create with AI"], () => { closeOverlays(); openApp("ai", { mode: "widget" }); }, "chip")), tabs, body));
}

// ---------------- lock screen & PIN ----------------
async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(salt + ":" + pin);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** A PIN pad: square dots and a plain keypad. With the PIN's length known, the last digit unlocks by itself;
 *  otherwise (choosing a PIN) the ⏎ key confirms. */
function pinPad(title, onDone, len = 0) {
  let val = "";
  const dots = h("div", { class: "pin-dots", role: "status" });
  const label = h("div", { class: "pin-label", text: title });
  const show = () => {
    const slots = Math.min(8, len || Math.max(4, val.length + 1));
    dots.replaceChildren(...Array.from({ length: slots }, (_, i) => h("i", { class: i < val.length ? "on" : i === val.length ? "next" : "" })));
    dots.setAttribute("aria-label", `${val.length} of ${len || "4 to 8"} digits`);
  };
  const press = (k) => {
    if (k === "⌫") val = val.slice(0, -1);
    else if (k === "⏎") { if (val.length >= 4) onDone(val, pad); return; }
    else if (/^\d$/.test(k) && val.length < (len || 8)) {
      val += k;
      if (len && val.length === len) { show(); onDone(val, pad); return; }
    }
    show();
  };
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", len ? "" : "⏎", "0", "⌫"];
  const pad = h("div", { class: "pin" }, label, dots,
    h("div", { class: "pin-keys" }, keys.map((k) => (k ? btn(k === "⌫" ? ico("backspace") : k === "⏎" ? ico("enter") : k, () => press(k), "pin-k" + (k === "⏎" ? " eq" : ""),
      { "aria-label": k === "⌫" ? "Delete" : k === "⏎" ? "Enter" : k }) : h("span")))));
  pad.reset = (msg) => { val = ""; show(); if (msg) { label.textContent = msg; pad.classList.remove("shake"); void pad.offsetWidth; pad.classList.add("shake"); } };
  pad.keydown = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("⌫"); else if (e.key === "Enter") press("⏎"); };
  show();
  return pad;
}
function pinSetup(done) {
  if (!crypto.subtle) return toast("A PIN needs the https:// version of the app");
  let first = null;
  const pad = pinPad("Choose a PIN (4 to 8 digits)", async (v, p) => {
    if (!first) { first = v; p.reset("Type it again"); return; }
    if (v !== first) { first = null; p.reset("They didn't match. Choose a PIN"); return; }
    const salt = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
    store.set("pin", { salt, hash: await hashPin(v, salt), len: v.length });
    closeOverlays();
    toast("PIN set");
    done?.();
  });
  const onKey = (e) => pad.keydown(e);
  addEventListener("keydown", onKey);
  overlay("sheet", h("div", { class: "sheet-panel pin-sheet" }, pad), { onClose: () => removeEventListener("keydown", onKey) });
}
function renderLockNotifs() {
  const box = $("#lock-notifs");
  if (!box) return;
  const shown = notifs.slice(0, 3), more = notifs.slice(3);
  const apps = [...new Set(more.map((n) => APP_META.find((a) => a.id === n.app)?.name || "Omarchy"))].slice(0, 2);
  box.replaceChildren(...shown.map((n) => notifCard(n)), more.length ? h("div", { class: "lock-more small", text: `${more.length} more from ${apps.join(" and ")}` }) : "");
}
// Only the PIN pad on screen listens for keys; an old one is dropped when the lock screen is redrawn
let pinKey = null;
const dropPinKey = () => { if (pinKey) removeEventListener("keydown", pinKey); pinKey = null; };
function showLock() {
  closeOverlays();
  dropPinKey();
  state.locked = true;
  $("#phone").classList.add("locked");
  const L = $("#lock");
  L.hidden = false;
  L.classList.remove("unlocking", "pinning");
  $("#lock-pin").replaceChildren();
  requestAnimationFrame(() => L.classList.add("show"));
  const w = weather.cached();
  $("#lock-wx").textContent = w ? `${wx(w.current.weather_code)[1]} ${Math.round(w.current.temperature_2m)}°, ${wx(w.current.weather_code)[0]}${config.weather.city ? " · " + config.weather.city.split(",")[0].toLowerCase() : ""}` : "";
  renderLockNotifs();
  tickClock();
}
let pinFails = 0, pinWait = 0;
function tryUnlock() {
  if (!state.locked) return;
  const pin = store.get("pin", null);
  const L = $("#lock");
  if (!pin) return unlock();
  if (L.classList.contains("pinning")) return;
  L.classList.add("pinning");
  const len = Number.isInteger(pin.len) && pin.len >= 4 && pin.len <= 8 ? pin.len : 0;
  const pad = pinPad("Enter PIN", async (v, p) => {
    if (Date.now() < pinWait) return p.reset(`Wait ${Math.ceil((pinWait - Date.now()) / 1000)}s`);
    if ((await hashPin(v, pin.salt)) === pin.hash) { pinFails = 0; dropPinKey(); unlock(); }
    else {
      pinFails++;
      if (pinFails >= 5) { pinWait = Date.now() + 30000; pinFails = 0; }
      vibrate(80);
      p.reset("Wrong PIN");
    }
  }, len);
  dropPinKey();
  pinKey = (e) => state.locked && pad.keydown(e);
  addEventListener("keydown", pinKey);
  $("#lock-pin").replaceChildren(pad, btn("Cancel", () => { L.classList.remove("pinning"); $("#lock-pin").replaceChildren(); dropPinKey(); }, "pin-cancel"));
}
function unlock() {
  const L = $("#lock");
  L.classList.add("unlocking");
  state.locked = false;
  $("#phone").classList.remove("locked");
  setTimeout(() => { L.hidden = true; L.classList.remove("show", "unlocking", "pinning"); $("#lock-pin").replaceChildren(); }, 300);
  updateWidgets(true);
}

// ---------------- screensaver ----------------
let saverRaf = 0;
function screensaver() {
  closeOverlays();
  state.saver = true;
  const el = $("#saver");
  el.hidden = false;
  const lines = LOGO_TXT.split("\n"), cols = Math.max(...lines.map((l) => l.length));
  const pre = h("pre", { class: "saver-art" });
  el.replaceChildren(pre, h("div", { class: "saver-hint", text: "tap to wake" }));
  const fit = () => { pre.style.fontSize = Math.min(22, (el.clientWidth * 0.92) / (cols * 0.6), (el.clientHeight * 0.62) / (lines.length * 1.2)) + "px"; };
  fit();
  const target = lines.map((l) => l.padEnd(cols));
  const glyphs = "▀▄█▌▐░▒▓■□▪▫◆◇○●";
  const colors = ["--accent", "--blue", "--magenta", "--cyan", "--green", "--yellow", "--red"];
  let start = performance.now(), cycle = 0;
  const done = target.map((l) => [...l].map(() => Math.random() * 1400));
  const loop = (t) => {
    saverRaf = requestAnimationFrame(loop);
    const e = t - start;
    if (e > 9000) { start = t; cycle++; done.forEach((row) => row.forEach((_, i) => (row[i] = Math.random() * 1400))); }
    pre.style.color = `var(${colors[cycle % colors.length]})`;
    pre.textContent = target.map((l, y) => [...l].map((ch, x) => (ch === " " ? " " : e > done[y][x] ? ch : glyphs[(Math.random() * glyphs.length) | 0])).join("")).join("\n");
  };
  saverRaf = requestAnimationFrame(loop);
  addEventListener("resize", fit);
  el._fit = fit;
}
function stopSaver() {
  cancelAnimationFrame(saverRaf);
  state.saver = false;
  state.lastInput = Date.now();
  const el = $("#saver");
  removeEventListener("resize", el._fit);
  el.hidden = true;
  el.replaceChildren();
}

// ---------------- boot ----------------
function boot() {
  const b = $("#boot");
  const after = () => {
    if (config.lockOnStart || store.get("pin", null)) showLock();
    if (!store.get("welcomed", false)) {
      store.set("welcomed", true);
      setTimeout(() => notify("Welcome to your Omarchy-style phone", "Hold an empty spot to edit home. Tap the Omarchy icon for the menu.", { app: "about" }), 900);
    }
  };
  if (sessionStorage.getItem("omaphone.booted")) { b.remove(); after(); return; }
  sessionStorage.setItem("omaphone.booted", "1");
  b.append(h("div", { class: "boot-logo", html: OMARCHY_LOGO_SVG }), h("div", { class: "boot-bar" }, h("i")), h("div", { class: "boot-note", text: "unofficial · runs in your browser" }));
  requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add("go")));
  let gone = false;
  const finish = () => { if (gone) return; gone = true; b.classList.add("done"); setTimeout(() => { b.remove(); after(); }, 320); };
  setTimeout(finish, 1500);
  b.addEventListener("click", finish);
}

// ---------------- fitting the screen ----------------
// An iPhone home-screen app starts one status bar short of the screen (an empty band at the bottom, 68 points on an
// iPhone Air) and grows to the whole screen within a second only when the page's root is as tall as the screen
// (100vh, see app.css): iOS then fires resize and everything is laid out again. Nothing is drawn below the short
// height before that, so the phone just follows the window (fixed, inset 0) and never forces a height of its own.
// iOS 27 also blurs whatever sits right under its status bar, so the top keeps 20 px clear of it (as Samsung's
// TryGalaxy does: iOS 27, or a version the browser doesn't say). Phones with their own home bar (a bottom safe
// area) get a home button instead of a second pill.
const iosApp = navigator.standalone === true;
function iosVersion() {
  const ua = navigator.userAgent, v = /Version\/(\d+)/.exec(ua), os = /OS (\d+)_/.exec(ua);
  return v ? Number(v[1]) : os && Number(os[1]) < 18 ? Number(os[1]) : 0; // Safari 26+ freezes "OS 18_6" in the UA
}
function updateOrient() {
  const w = innerWidth, h = innerHeight;
  if (!w || !h || (typing() && w === orient.w)) return;
  Object.assign(orient, { land: homeGrid(w, h).land, w, h });
  document.documentElement.classList.toggle("land", orient.land);
}
function fitScreen() {
  const root = document.documentElement;
  updateOrient();
  if (iosApp) {
    root.classList.add("ios-app");
    const v = iosVersion();
    root.classList.toggle("ios-blur", !v || v >= 27);
  }
  const probe = h("div", { style: { position: "fixed", visibility: "hidden", height: "env(safe-area-inset-bottom, 0px)" } });
  document.body.append(probe);
  phone.classList.toggle("sys-home", probe.offsetHeight > 0);
  probe.remove();
}

// ---------------- input, gestures, ticks ----------------
function wire() {
  $("#bar-menu").replaceChildren(omarchyMark());
  $("#nav-back").replaceChildren(ico("back"));
  $("#nav-home").replaceChildren(h("i", { class: "pill" }), ico("home"));
  $("#nav-recent").replaceChildren(ico("recents"));
  $(".lock-ic").replaceChildren(ico("lock"));
  $("#wall-logo").replaceChildren(h("div", { class: "wl", html: OMARCHY_LOGO_SVG }));
  $("#bar-menu").addEventListener("click", () => (layer.querySelector(".menu") ? closeOverlays() : openMenu()));
  $("#bar-clock").addEventListener("click", () => (layer.querySelector(".shade") ? closeOverlays() : openShade()));
  $("#bar-r").addEventListener("click", () => (layer.querySelector(".shade") ? closeOverlays() : openShade()));
  onSwipe(bar, (d) => d === "down" && openShade(), { min: 24 });
  $("#search").addEventListener("click", () => openDrawer());
  $("#nav-back").addEventListener("click", back);
  $("#nav-home").addEventListener("click", (e) => { if (e.currentTarget.dataset.longpressed) return; goHome(); });
  $("#nav-recent").addEventListener("click", () => (layer.querySelector(".switcher") ? closeOverlays() : openSwitcher()));
  onLongPress($("#nav-home"), () => { if (!layer.querySelector(".switcher")) openSwitcher(); }, 450);
  // Upright the bar runs along the bottom: swipe up for home, sideways to change workspace. Sideways it's a rail on
  // the right edge, so the same moves turn with it: swipe in (left) for home, up and down to change workspace.
  onSwipe($("#nav"), (d) => {
    const land = isLand(), homeDir = land ? "left" : "up";
    if (d === homeDir) { if (state.cur === -1 && state.spaces.length && !layer.children.length) { closeOverlays(); openSwitcher(); } else goHome(); return; }
    const step = land ? { up: -1, down: 1 }[d] : { left: 1, right: -1 }[d];
    if (!step) return;
    const n = state.spaces.length;
    if (!n) return;
    const next = state.cur + step;
    switchTo(next < -1 ? n - 1 : next >= n ? -1 : next);
  });
  $("#edit-done").addEventListener("click", () => editHome(false));
  $("#edit-widget").addEventListener("click", widgetSheet);
  $("#edit-folder").addEventListener("click", newFolder);
  $("#edit-page").addEventListener("click", () => { if (config.pages.length >= 6) return toast("Six pages is the most"); setConfig({ pages: [...config.pages, ["w:clock"]] }); requestAnimationFrame(() => scrollToPage(toRendered(config.pages.length - 1))); });
  const pagesEl = $("#pages");
  pagesEl.addEventListener("scroll", () => { clearTimeout(pagesEl._t); pagesEl._t = setTimeout(() => updateDots(), 60); }, { passive: true });
  onSwipe(pagesEl, (d) => { if (state.editing) return; if (d === "up") openDrawer(); if (d === "down") openShade(); }, { min: 50 });
  onLongPress(pagesEl, (e) => { if (!state.editing && !e.target.closest(".tg-b, .cw button, .gm-b, input")) editHome(true); }, 550);
  $("#lock").addEventListener("click", (e) => { if (!e.target.closest(".pin, .pin-cancel, .notif")) tryUnlock(); });
  onSwipe($("#lock"), (d) => d === "up" && tryUnlock(), { filter: (e) => !e.target.closest(".pin") });
  $("#saver").addEventListener("pointerdown", stopSaver);
  $("#torch").addEventListener("click", () => setQuick({ torch: false }));
  $("#banner").addEventListener("click", () => $("#banner").classList.remove("show"));
  // Turning the phone: lay home out again for the new shape (on the same page) and retile the windows. The apps
  // follow by themselves: each window is a CSS size container, and the games watch their own size.
  let rotT = 0;
  const onResize = () => {
    const srcPage = toSrc(state.page), wasLand = orient.land;
    fitScreen(); // judges the shape again (updateOrient)
    const g = homeGrid(orient.w, orient.h);
    if (`${g.cols}x${g.rows}` !== gridKey) renderHome(srcPage);
    else scrollToPage(state.page, false);
    layout();
    placeLogo();
    if (orient.land !== wasLand) {
      renderBar();
      if (layer.querySelector(".switcher")) openSwitcher();
    }
  };
  addEventListener("resize", () => { onResize(); clearTimeout(rotT); rotT = setTimeout(onResize, 250); }); // iOS reports the final size a beat late
  screen.orientation?.addEventListener?.("change", () => setTimeout(onResize, 60));
  addEventListener("online", renderBarRight);
  addEventListener("offline", renderBarRight);
  for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => (state.lastInput = Date.now()), { capture: true, passive: true });
  addEventListener("keydown", (e) => {
    if (state.saver) { stopSaver(); e.preventDefault(); return; }
    if (state.locked) { if (e.key === "Enter" || e.key === " ") tryUnlock(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === " ") { e.preventDefault(); openDrawer(); }
    else if (e.altKey && e.key === " ") { e.preventDefault(); openMenu(); }
    else if (e.altKey && /^[0-9]$/.test(e.key)) { e.preventDefault(); const i = Number(e.key) - 1; closeOverlays(); switchTo(i < 0 ? -1 : Math.min(i, state.spaces.length - 1)); }
    else if (e.key === "Escape") back();
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && quick.awake) setWake(true); });
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const onVV = () => {
      const kb = innerHeight - vv.height > 140;
      phone.classList.toggle("kb", kb);
      document.documentElement.style.setProperty("--vvh", vv.height + "px");
      if (kb) window.scrollTo(0, 0);
      layout();
    };
    vv.addEventListener("resize", onVV);
  }
  navigator.getBattery?.().then((b) => {
    battery = b;
    for (const ev of ["levelchange", "chargingchange"]) b.addEventListener(ev, () => { renderBarRight(); updateWidgets(true); });
    renderBarRight();
  }).catch(() => {});
}
function tick() {
  const now = new Date();
  tickClock(now);
  updateWidgets(false, now);
  if (timer.end && Date.now() >= timer.end) {
    const label = timer.label;
    timer.end = 0;
    notify("Time's up", label, { app: "clock", sound: "alarm" });
    if (quick.dnd) sfx("alarm");
    vibrate([300, 120, 300]);
    renderBarRight();
  }
  if (config.screensaver && !state.saver && !state.locked && !document.hidden && Date.now() - state.lastInput > config.screensaver * 60000) screensaver();
  if (now.getSeconds() === 0) weather.get();
}

// ---------------- updates ----------------
// sw.js installs a new version in the background and takes over. An installed home-screen app is usually resumed,
// not reopened, so look for updates on every return too. Within a few seconds of opening or returning, reload straight
// into the new version; later than that, wait until the app is left, so nothing in use is interrupted.
// Only over https (or with ?sw, for the end-to-end check on localhost).
function watchUpdates() {
  if (!("serviceWorker" in navigator) || !(location.protocol === "https:" || new URLSearchParams(location.search).has("sw"))) return;
  const sw = navigator.serviceWorker, updating = !!sw.controller;
  let fresh = Date.now(), checked = Date.now(), ready = false, reloading = false;
  const reload = () => { if (!reloading) { reloading = true; location.reload(); } };
  sw.addEventListener("controllerchange", () => {
    if (!updating) return; // the first install, nothing to swap
    if (Date.now() - fresh < 15000) reload();
    else if (!ready) { ready = true; toast("Update downloaded. It loads when you leave the app."); }
  });
  sw.register("sw.js").then((reg) => {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { if (ready) reload(); return; }
      fresh = Date.now();
      if (fresh - checked > 60000) { checked = fresh; reg.update().catch(() => {}); }
    });
  }).catch(() => {});
}

// ---------------- start ----------------
fitScreen();
wire();
applyAll();
boot();
setInterval(tick, 1000);
weather.get();
watchUpdates();
// handy for debugging and the end-to-end check (tools/e2e.mjs)
window.omaphone = { state, shell, openApp, switchTo, openDrawer, openMenu, openShade, openSwitcher, showLock, tryUnlock, screensaver, stopSaver,
  editHome, widgetSheet, placeOnHome, notify, closeOverlays, setTheme, get config() { return config; } };
