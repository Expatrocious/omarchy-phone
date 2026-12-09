import { DEFAULT_CONFIG, validateConfig } from "./config.js";
import { THEMES, allThemes, wallpaperCSS, WALLPAPERS } from "./themes.js";
import { dwindle, fuzzyScore, MAX_WINDOWS } from "./layout.js";
import { APPS, h } from "./apps.js";
import { icon } from "./icons.js";

const KEY = "omaphone.config.v1";
const $ = (s) => document.querySelector(s);
const desk = $("#desk"), bar = $("#bar"), home = $("#home");
let config = load();
const state = { ws: 0, spaces: [], focus: null, full: null, seq: 0, started: Date.now() };

function load() {
  try { return validateConfig(JSON.parse(localStorage.getItem(KEY)) || DEFAULT_CONFIG).config; }
  catch { return validateConfig(DEFAULT_CONFIG).config; }
}
function save() { localStorage.setItem(KEY, JSON.stringify(config)); }

// ---------------- shell API for apps ----------------
const shell = {
  get config() { return config; },
  setConfig(patch, opts = {}) { config = validateConfig({ ...config, ...patch }).config; save(); applyConfig(opts); },
  replaceConfig(c) { config = validateConfig(c).config; save(); applyConfig(); toast("Config applied"); },
  openApp, openWeb, toast,
  lock: () => showLock(true),
  reboot: () => { sessionStorage.removeItem("omaphone.booted"); location.reload(); },
  reset() {
    if (!confirmSheet("Reset to stock?", "Theme, layout and web apps go back to the defaults. Your notes stay.", () => { config = validateConfig(DEFAULT_CONFIG).config; save(); applyConfig(); toast("Back to stock"); })) return;
  },
  termContext: () => ({ config, apps: APPS, device: deviceName(), screen: { w: screen.width, h: screen.height }, uptime: uptime(), now: new Date() }),
};

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone (Safari)";
  if (/iPad/.test(ua)) return "iPad (Safari)";
  if (/Android/.test(ua)) return "Android phone";
  if (/Mac OS X/.test(ua)) return "Mac";
  if (/Linux/.test(ua)) return "Linux";
  return "a browser";
}
function uptime() { const m = Math.floor((Date.now() - state.started) / 60000); return m < 1 ? "less than a minute" : `${m} min`; }

// ---------------- theme + layout ----------------
function applyConfig(opts = {}) {
  const t = allThemes(config)[config.theme] || THEMES["tokyo-night"];
  const r = document.documentElement.style;
  for (const k of ["bg", "surface", "fg", "muted", "accent", "alt", "green", "red", "yellow"]) r.setProperty("--" + k, t[k]);
  r.setProperty("--gap", config.gaps + "px");
  r.setProperty("--radius", config.radius + "px");
  r.setProperty("--border", config.border + "px");
  r.setProperty("--fs", 14 * config.fontScale + "px");
  document.body.classList.toggle("light", !!t.light);
  document.querySelector('meta[name="theme-color"]').content = t.bg;
  $("#wallpaper").style.background = wallpaperCSS(config.wallpaper, t);
  while (state.spaces.length < config.workspaces) state.spaces.push([]);
  // Fewer workspaces than before: move windows from the removed ones to a workspace with room, else close them
  for (const w of state.spaces.splice(config.workspaces).flat()) {
    const dest = state.spaces.find((s) => s.length < MAX_WINDOWS);
    if (dest) dest.push(w);
    else { try { w.cleanup?.(); } catch {} w.el.remove(); }
  }
  if (state.ws >= config.workspaces) state.ws = config.workspaces - 1;
  renderBar();
  renderHome();
  layout();
  if (!opts.quiet) window.dispatchEvent(new CustomEvent("omaphone:config"));
}

function renderBar() {
  const ws = $("#ws");
  ws.replaceChildren(...Array.from({ length: config.workspaces }, (_, i) => h("button", {
    class: "ws" + (i === state.ws ? " on" : "") + (state.spaces[i]?.length ? " busy" : ""), type: "button",
    "aria-label": `Workspace ${i + 1}`, onclick: () => switchWs(i),
  }, String(i + 1))));
  tickClock();
}

function tickClock() {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: !config.clock24 });
  $("#clock").replaceChildren(h("span", { class: "wd", text: now.toLocaleDateString([], { weekday: "short" }) + " " }), time);
  bar.classList.toggle("many", config.workspaces > 5);
  $("#net").innerHTML = icon(navigator.onLine ? "wifi" : "offline");
  const hc = $("#home-clock");
  if (hc) { hc.textContent = time; $("#home-date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }); }
  const lc = $("#lock-time");
  if (lc) { lc.textContent = time; $("#lock-date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }); }
}

function favItem(f) {
  if (f.startsWith("web:")) {
    const a = config.webApps.find((x) => x.id === f.slice(4));
    return a && { name: a.name, icon: a.icon, web: true, run: () => openWeb(a.url) };
  }
  const a = APPS.find((x) => x.id === f);
  return a && { name: a.short || a.name, icon: a.icon, run: () => openApp(a.id) };
}

function renderHome() {
  home.replaceChildren(
    h("div", { class: "home-widget" }, h("div", { id: "home-clock" }), h("div", { id: "home-date", class: "muted" })),
    h("div", { class: "fav-grid" }, config.favorites.map(favItem).filter(Boolean).map((f) =>
      h("button", { class: "fav", type: "button", onclick: f.run }, h("span", { class: "fav-ic", html: icon(f.icon) }), h("span", { class: "fav-n", text: f.name + (f.web ? " ↗" : "") })))),
    h("div", { class: "home-hint muted small", text: `workspace ${state.ws + 1} · swipe ← → for more` }));
  tickClock();
}

function layout() {
  const W = desk.clientWidth, H = desk.clientHeight, g = config.gaps;
  const rect = { x: g, y: g, w: W - 2 * g, h: H - 2 * g };
  state.spaces.forEach((wins, i) => {
    const here = i === state.ws;
    const fullHere = here && wins.find((w) => w.id === state.full);
    const rects = fullHere ? null : dwindle(wins.length, rect, g);
    wins.forEach((w, k) => {
      const el = w.el;
      el.classList.toggle("focus", w.id === state.focus);
      if (!here) { el.classList.add("away"); el.style.transform = `translateX(${(i < state.ws ? -1 : 1) * 40}px)`; return; }
      el.classList.remove("away");
      el.style.transform = "";
      const r = fullHere ? (w === fullHere ? rect : null) : rects[k];
      el.classList.toggle("hidden", !r);
      if (r) Object.assign(el.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
    });
  });
  home.classList.toggle("hidden", state.spaces[state.ws].length > 0);
}

// ---------------- windows ----------------
function openApp(id) {
  closeOverlays();
  const app = APPS.find((a) => a.id === id);
  if (!app) return toast(`No app "${id}"`);
  const wins = state.spaces[state.ws];
  if (app.single) {
    for (let i = 0; i < state.spaces.length; i++) {
      const w = state.spaces[i].find((x) => x.app === id);
      if (w) { switchWs(i); focusWin(w.id); return; }
    }
  }
  if (wins.length >= MAX_WINDOWS) return toast(`Workspace ${state.ws + 1} is full. Swipe to another one.`);
  const wid = "w" + ++state.seq;
  const body = h("div", { class: "win-body" });
  const el = h("section", { class: "win opening", "data-id": wid },
    h("header", { class: "win-h" },
      h("span", { class: "win-ic", html: icon(app.icon) }), h("span", { class: "win-t", text: app.name }),
      h("button", { class: "win-b", type: "button", "aria-label": "Fullscreen", html: icon("expand"), onclick: (e) => { e.stopPropagation(); state.full = state.full === wid ? null : wid; focusWin(wid); } }),
      h("button", { class: "win-b", type: "button", "aria-label": "Close", html: icon("close"), onclick: (e) => { e.stopPropagation(); closeWin(wid); } })),
    body);
  el.addEventListener("pointerdown", () => focusWin(wid));
  desk.append(el);
  const w = { id: wid, app: id, el, cleanup: null };
  wins.push(w);
  w.cleanup = app.mount(body, Object.assign(Object.create(shell), { close: () => closeWin(wid) })) || null; // prototype keeps the live config getter
  state.focus = wid;
  requestAnimationFrame(() => { layout(); renderBar(); setTimeout(() => el.classList.remove("opening"), 20); });
}

function focusWin(id) { state.focus = id; layout(); }

function closeWin(id) {
  for (const wins of state.spaces) {
    const i = wins.findIndex((w) => w.id === id);
    if (i < 0) continue;
    const [w] = wins.splice(i, 1);
    try { w.cleanup?.(); } catch {}
    w.el.classList.add("closing");
    setTimeout(() => w.el.remove(), 180);
    if (state.full === id) state.full = null;
    if (state.focus === id) state.focus = wins[wins.length - 1]?.id || null;
  }
  layout(); renderBar();
}

function switchWs(i) {
  if (i < 0 || i >= config.workspaces || i === state.ws) return;
  state.ws = i;
  state.focus = state.spaces[i][state.spaces[i].length - 1]?.id || null;
  renderBar(); renderHome(); layout();
}

function openWeb(url) {
  window.open(url, "_blank", "noopener,noreferrer");
}

// ---------------- launcher (fuzzy search) ----------------
function launcherItems() {
  const t = allThemes(config);
  return [
    ...APPS.map((a) => ({ name: a.name, kind: "app", icon: a.icon, run: () => openApp(a.id) })),
    ...config.webApps.map((a) => ({ name: a.name, kind: "web app ↗", icon: a.icon, run: () => { closeOverlays(); openWeb(a.url); } })),
    ...Object.entries(t).map(([id, th]) => ({ name: "Theme: " + th.name, kind: "style", icon: "palette", run: () => { shell.setConfig({ theme: id }); toast(th.name); } })),
    { name: "Next wallpaper", kind: "style", icon: "image", run: () => shell.setConfig({ wallpaper: WALLPAPERS[(WALLPAPERS.indexOf(config.wallpaper) + 1) % WALLPAPERS.length] }) },
    { name: "New text message", kind: "phone", icon: "chat", run: () => { closeOverlays(); location.href = "sms:"; } },
    { name: "Call", kind: "phone", icon: "chat", run: () => { closeOverlays(); location.href = "tel:"; } },
    { name: "Lock", kind: "system", icon: "lock", run: () => { closeOverlays(); showLock(true); } },
    { name: "Reboot", kind: "system", icon: "power", run: shell.reboot },
  ];
}

function openLauncher() {
  closeOverlays();
  const input = h("input", { class: "launch-in", placeholder: "Search apps, web apps, themes…", autocapitalize: "off", autocomplete: "off", spellcheck: "false", enterkeyhint: "go" });
  const list = h("div", { class: "launch-list" });
  const items = launcherItems();
  let shown = [];
  const draw = () => {
    const q = input.value.trim();
    shown = q ? items.map((it) => [fuzzyScore(q, it.name), it]).filter(([s]) => s < Infinity).sort((a, b) => a[0] - b[0]).map(([, it]) => it) : items.filter((i) => i.kind !== "style");
    list.replaceChildren(...shown.slice(0, 40).map((it, n) => h("button", { class: "launch-item" + (n === 0 && q ? " first" : ""), type: "button", onclick: () => { it.run(); closeOverlays(); } },
      h("span", { html: icon(it.icon) }), h("span", { class: "li-n", text: it.name }), h("span", { class: "li-k muted small", text: it.kind }))));
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && shown[0]) { shown[0].run(); closeOverlays(); } if (e.key === "Escape") closeOverlays(); });
  const sheet = h("div", { class: "sheet launcher" }, h("div", { class: "launch-bar" }, h("span", { html: icon("search") }), input), list);
  overlay(sheet);
  draw();
  setTimeout(() => input.focus(), 60);
}

// ---------------- menu (Omarchy-style) ----------------
const MENU = () => ({
  title: "Menu",
  items: [
    { name: "Apps", icon: "search", run: openLauncher },
    { name: "Learn", icon: "info", sub: { title: "Learn", items: [
      { name: "Gestures & about", icon: "info", run: () => openApp("about") },
      { name: "Terminal commands", icon: "terminal", run: () => openApp("terminal") },
    ] } },
    { name: "Style", icon: "palette", sub: { title: "Style", items: [
      { name: "Theme", icon: "palette", run: () => openApp("themes") },
      { name: "Next wallpaper", icon: "image", run: () => shell.setConfig({ wallpaper: WALLPAPERS[(WALLPAPERS.indexOf(config.wallpaper) + 1) % WALLPAPERS.length] }) },
      { name: config.gaps ? "Gaps off" : "Gaps on", icon: "layers", run: () => shell.setConfig({ gaps: config.gaps ? 0 : 8 }) },
    ] } },
    { name: "Setup", icon: "globe", sub: { title: "Setup", items: [
      { name: "Web apps", icon: "globe", run: () => openApp("webapps") },
      { name: "Customize with AI", icon: "spark", run: () => openApp("ai") },
    ] } },
    { name: "System", icon: "power", sub: { title: "System", items: [
      { name: "Lock", icon: "lock", run: () => showLock(true) },
      { name: "Reboot", icon: "power", run: shell.reboot },
      { name: "Reset to stock", icon: "trash", run: shell.reset },
    ] } },
  ],
});

function openMenu(level = MENU(), stack = []) {
  closeOverlays();
  const sheet = h("div", { class: "sheet menu" },
    h("div", { class: "menu-head" },
      stack.length ? h("button", { class: "icon-btn", type: "button", html: icon("back"), "aria-label": "Back", onclick: () => openMenu(stack[stack.length - 1], stack.slice(0, -1)) }) : h("span", { class: "menu-logo", html: icon("logo") }),
      h("span", { text: level.title })),
    ...level.items.map((it) => h("button", { class: "menu-item", type: "button", onclick: () => { if (it.sub) openMenu(it.sub, [...stack, level]); else { closeOverlays(); it.run(); } } },
      h("span", { html: icon(it.icon) }), h("span", { class: "li-n", text: it.name }), it.sub ? h("span", { class: "muted", html: icon("chevron") }) : null)));
  overlay(sheet);
}

// ---------------- overlays, toast, lock, boot ----------------
function overlay(sheet) {
  const ov = h("div", { class: "overlay", onclick: (e) => { if (e.target === ov) closeOverlays(); } }, sheet);
  $("#phone").append(ov);
  requestAnimationFrame(() => ov.classList.add("show"));
}
function closeOverlays() { document.querySelectorAll(".overlay").forEach((o) => o.remove()); }

function confirmSheet(title, text, yes) {
  closeOverlays();
  overlay(h("div", { class: "sheet confirm" }, h("div", { class: "menu-head" }, h("span", { text: title })), h("p", { class: "muted", text }),
    h("div", { class: "row end" }, h("button", { class: "btn chip", type: "button", onclick: closeOverlays }, "Cancel"),
      h("button", { class: "btn warn", type: "button", onclick: () => { closeOverlays(); yes(); } }, "Reset"))));
  return true;
}

let toastT;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 2600);
}

function showLock(on) {
  const l = $("#lock");
  l.classList.toggle("show", on);
  tickClock();
}

function boot() {
  const b = $("#boot");
  if (sessionStorage.getItem("omaphone.booted")) { b.remove(); return; }
  sessionStorage.setItem("omaphone.booted", "1");
  const lines = ["Starting tiling session…", "[  OK  ] Mounted /home/" + config.user, "[  OK  ] Started Bar.", "[  OK  ] Started Launcher.", "[  OK  ] Loaded theme " + (allThemes(config)[config.theme]?.name || ""), "[  OK  ] Reached target Graphical Interface."];
  let i = 0;
  const step = setInterval(() => {
    if (i < lines.length) b.append(h("div", { class: lines[i].includes("OK") ? "ok" : "", text: lines[i] }));
    if (++i > lines.length + 1) { clearInterval(step); b.classList.add("done"); setTimeout(() => b.remove(), 400); }
  }, 170);
  b.addEventListener("click", () => { clearInterval(step); b.remove(); });
}

// ---------------- gestures ----------------
function swipe(el, filter, onSwipe) {
  let x0 = 0, y0 = 0, t0 = 0, on = false;
  el.addEventListener("pointerdown", (e) => { if (!filter(e)) return; on = true; x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); }, { passive: true });
  el.addEventListener("pointerup", (e) => {
    if (!on) return; on = false;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Date.now() - t0 < 600 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 1 : -1, "x");
    else if (Date.now() - t0 < 600 && dy < -60 && Math.abs(dy) > Math.abs(dx) * 1.5) onSwipe(0, "up");
  }, { passive: true });
  el.addEventListener("pointercancel", () => (on = false));
}

// ---------------- start ----------------
$("#menu-btn").innerHTML = icon("logo");
$("#menu-btn").addEventListener("click", () => openMenu());
$("#dock-menu").innerHTML = icon("logo");
$("#dock-menu").addEventListener("click", () => openMenu());
$("#search").prepend(h("span", { html: icon("search") }));
$("#search").addEventListener("click", openLauncher);
$("#dock-close").innerHTML = icon("home");
$("#dock-close").addEventListener("click", () => {
  // Home button: jump to the first empty workspace, or close the focused window if all are full
  const empty = state.spaces.findIndex((w, i) => i < config.workspaces && w.length === 0);
  if (state.spaces[state.ws].length === 0) return;
  if (empty >= 0) switchWs(empty); else if (state.focus) closeWin(state.focus);
});
$("#clock").addEventListener("click", () => openApp("clock"));
$("#lock").addEventListener("click", () => showLock(false));
swipe(desk, (e) => !e.target.closest(".win-body"), (d, axis) => axis === "x" ? switchWs(state.ws + d) : openLauncher());
swipe(bar, () => true, (d, axis) => axis === "x" && switchWs(state.ws + d));
swipe($("#dock"), () => true, (d, axis) => axis === "up" && openLauncher());
addEventListener("resize", () => layout());
addEventListener("online", tickClock);
addEventListener("offline", tickClock);
addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === " ") { e.preventDefault(); openLauncher(); }
  if (e.key === "Escape") closeOverlays();
});
setInterval(tickClock, 10000);
applyConfig();
boot();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
window.omaphone = { state, shell, openApp, switchWs }; // handy for debugging and tests
