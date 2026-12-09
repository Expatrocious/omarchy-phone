// Built-in apps. Each app gets a body element and the shell API; user/AI text is always set with
// textContent (never innerHTML), so imported configs can't inject markup.
import { icon } from "./icons.js";
import { run } from "./terminal.js";
import { evaluate } from "./calc.js";
import { allThemes, WALLPAPERS, wallpaperCSS } from "./themes.js";
import { aiPrompt, extractJSON, validateConfig, ICONS, DEFAULT_CONFIG } from "./config.js";

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "html") el.innerHTML = v; // only ever used with icon() constants
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const btn = (label, onclick, cls = "btn") => h("button", { class: cls, type: "button", onclick }, label);

// ---------------- Terminal ----------------
function terminal(body, shell) {
  const out = h("div", { class: "term-out" });
  const input = h("input", { class: "term-input", autocapitalize: "off", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "send", "aria-label": "command" });
  const prompt = h("span", { class: "prompt" });
  const form = h("form", { class: "term-in" }, prompt, input);
  const wrap = h("div", { class: "term", onclick: () => input.focus() }, out, form);
  body.append(wrap);
  const hist = [];
  let hi = 0;
  const setPrompt = () => (prompt.textContent = `${shell.config.user}@${shell.config.host} ~ $`);
  const print = (text, cls = "") => out.append(h("div", { class: "tl " + cls, text }));
  setPrompt();
  print(shell.config.motd, "muted");
  for (const l of run("fastfetch", shell.termContext()).lines) print(l.text, l.cls);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const line = input.value;
    input.value = "";
    print(`${prompt.textContent} ${line}`, "cmd");
    if (line.trim()) { hist.push(line); hi = hist.length; }
    const res = run(line, shell.termContext());
    for (const l of res.lines) print(l.text, l.cls);
    const a = res.action;
    if (a?.type === "clear") out.replaceChildren();
    else if (a?.type === "open") shell.openApp(a.id);
    else if (a?.type === "set") { shell.setConfig({ [a.key]: a.value }); setPrompt(); }
    else if (a?.type === "web") shell.openWeb(a.url);
    else if (a?.type === "lock") shell.lock();
    else if (a?.type === "reboot") setTimeout(shell.reboot, 400);
    else if (a?.type === "reset") shell.reset();
    else if (a?.type === "close") shell.close();
    out.scrollTop = out.scrollHeight;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" && hi > 0) { input.value = hist[--hi]; e.preventDefault(); }
    if (e.key === "ArrowDown") { hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ""; e.preventDefault(); }
  });
}

// ---------------- Notes ----------------
function notes(body) {
  const KEY = "omaphone.notes";
  const status = h("span", { class: "muted small" });
  const ta = h("textarea", { class: "notes", placeholder: "Write anything. It saves on this device as you type.", spellcheck: "true" });
  ta.value = localStorage.getItem(KEY) || "";
  let t;
  ta.addEventListener("input", () => {
    clearTimeout(t);
    status.textContent = "…";
    t = setTimeout(() => { localStorage.setItem(KEY, ta.value); status.textContent = "saved"; }, 300);
  });
  body.append(h("div", { class: "notes-wrap" }, ta, h("div", { class: "row end" }, status)));
}

// ---------------- Calculator ----------------
function calculator(body) {
  const expr = h("div", { class: "calc-expr" });
  const res = h("div", { class: "calc-res", text: "0" });
  let s = "";
  const show = () => {
    expr.textContent = s || " ";
    try { res.textContent = s ? String(evaluate(s)) : "0"; res.classList.remove("muted"); } catch { res.classList.add("muted"); }
  };
  const keys = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "⌫", "="];
  const pad = h("div", { class: "calc-pad" }, keys.map((k) => btn(k, () => {
    if (k === "C") s = "";
    else if (k === "⌫") s = s.slice(0, -1);
    else if (k === "=") { try { s = String(evaluate(s)); } catch { res.textContent = "error"; return; } }
    else s += k;
    show();
  }, "calc-k" + ("÷×−+=".includes(k) ? " op" : "") + (k === "C" ? " warn" : ""))));
  body.append(h("div", { class: "calc" }, h("div", { class: "calc-screen" }, expr, res), pad));
}

// ---------------- Clock ----------------
function clock(body, shell) {
  const big = h("div", { class: "clock-big" });
  const date = h("div", { class: "muted" });
  const sw = h("div", { class: "clock-mid", text: "00:00.0" });
  const tm = h("div", { class: "clock-mid", text: "--:--" });
  let swStart = 0, swAcc = 0, swOn = false, tEnd = 0;
  const fmt = (ms) => { const s = Math.max(0, ms) / 1000; return `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0")}`; };
  const beep = () => {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((d) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(0.2, ac.currentTime + d); o.start(ac.currentTime + d); o.stop(ac.currentTime + d + 0.2); });
    } catch {}
    navigator.vibrate?.([200, 100, 200]);
  };
  const tick = setInterval(() => {
    const now = new Date();
    big.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: !shell.config.clock24 });
    date.textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    sw.textContent = fmt(swAcc + (swOn ? Date.now() - swStart : 0));
    if (tEnd) {
      const left = tEnd - Date.now();
      tm.textContent = fmt(left).slice(0, 5);
      if (left <= 0) { tEnd = 0; tm.textContent = "done"; beep(); shell.toast("Timer done"); }
    }
  }, 100);
  const swBtn = btn("Start", () => {
    if (swOn) { swAcc += Date.now() - swStart; swOn = false; swBtn.textContent = "Start"; }
    else { swStart = Date.now(); swOn = true; swBtn.textContent = "Stop"; }
  });
  body.append(h("div", { class: "clock" },
    big, date,
    h("div", { class: "card" }, h("div", { class: "label", text: "Stopwatch" }), sw, h("div", { class: "row" }, swBtn, btn("Reset", () => { swAcc = 0; swOn = false; swBtn.textContent = "Start"; }))),
    h("div", { class: "card" }, h("div", { class: "label", text: "Timer" }), tm,
      h("div", { class: "row wrap" }, [1, 3, 5, 10, 25].map((m) => btn(`${m}m`, () => { tEnd = Date.now() + m * 60000; })), btn("Stop", () => { tEnd = 0; tm.textContent = "--:--"; })))));
  return () => clearInterval(tick);
}

// ---------------- Weather (Open-Meteo, no key) ----------------
const WMO = { 0: ["Clear", "☀"], 1: ["Mostly clear", "🌤"], 2: ["Partly cloudy", "⛅"], 3: ["Cloudy", "☁"], 45: ["Fog", "🌫"], 48: ["Fog", "🌫"], 51: ["Drizzle", "🌦"], 53: ["Drizzle", "🌦"], 55: ["Drizzle", "🌦"], 61: ["Rain", "🌧"], 63: ["Rain", "🌧"], 65: ["Heavy rain", "🌧"], 66: ["Freezing rain", "🌧"], 67: ["Freezing rain", "🌧"], 71: ["Snow", "🌨"], 73: ["Snow", "🌨"], 75: ["Heavy snow", "❄"], 77: ["Snow", "🌨"], 80: ["Showers", "🌦"], 81: ["Showers", "🌦"], 82: ["Storm showers", "⛈"], 85: ["Snow showers", "🌨"], 86: ["Snow showers", "🌨"], 95: ["Thunderstorm", "⛈"], 96: ["Thunderstorm", "⛈"], 99: ["Thunderstorm", "⛈"] };

function weather(body, shell) {
  const box = h("div", { class: "weather" });
  body.append(box);
  const useF = () => { const u = shell.config.weather.units; if (u !== "auto") return u === "f"; return /-(US|LR|MM)\b/.test(navigator.language || ""); };
  const setPlace = (city, lat, lon) => { shell.setConfig({ weather: { ...shell.config.weather, city, lat, lon } }); show(); };
  function picker(msg) {
    const inp = h("input", { class: "field", placeholder: "City, e.g. Irvine", enterkeyhint: "search" });
    const note = h("div", { class: "muted small", text: msg || "" });
    const go = async () => {
      if (!inp.value.trim()) return;
      note.textContent = "Searching…";
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(inp.value.trim())}`);
        const j = await r.json();
        const p = j.results?.[0];
        if (!p) { note.textContent = "No place found."; return; }
        setPlace([p.name, p.admin1, p.country_code].filter(Boolean).join(", "), p.latitude, p.longitude);
      } catch { note.textContent = "Couldn't reach the weather service."; }
    };
    inp.addEventListener("keydown", (e) => e.key === "Enter" && go());
    box.replaceChildren(h("div", { class: "card" },
      h("div", { class: "label", text: "Where are you?" }), inp,
      h("div", { class: "row" }, btn("Search", go), btn("Use my location", () => {
        note.textContent = "Asking for your location…";
        navigator.geolocation?.getCurrentPosition(
          (pos) => setPlace("My location", +pos.coords.latitude.toFixed(3), +pos.coords.longitude.toFixed(3)),
          () => (note.textContent = "Location not allowed. Search a city instead."));
      })), note,
      h("div", { class: "muted small", text: "Forecasts by Open-Meteo. Only the place you pick is sent." })));
  }
  async function show() {
    const w = shell.config.weather;
    if (w.lat === null || w.lon === null) return picker();
    box.replaceChildren(h("div", { class: "muted", text: "Loading weather…" }));
    const unit = useF() ? "fahrenheit" : "celsius";
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5&temperature_unit=${unit}&wind_speed_unit=${unit === "fahrenheit" ? "mph" : "kmh"}`);
      const j = await r.json();
      const c = j.current, deg = unit === "fahrenheit" ? "°F" : "°C";
      const [desc, em] = WMO[c.weather_code] || ["", ""];
      box.replaceChildren(
        h("div", { class: "weather-now" }, h("div", { class: "weather-em", text: em }),
          h("div", {}, h("div", { class: "weather-temp", text: `${Math.round(c.temperature_2m)}${deg}` }),
            h("div", { text: desc }), h("div", { class: "muted small", text: `Feels ${Math.round(c.apparent_temperature)}${deg} · wind ${Math.round(c.wind_speed_10m)} ${unit === "fahrenheit" ? "mph" : "km/h"}` }))),
        h("div", { class: "muted", text: w.city }),
        h("div", { class: "weather-days" }, j.daily.time.map((d, i) => h("div", { class: "wday" },
          h("div", { class: "muted small", text: new Date(d + "T12:00").toLocaleDateString([], { weekday: "short" }) }),
          h("div", { text: (WMO[j.daily.weather_code[i]] || ["", "·"])[1] }),
          h("div", { class: "small", text: `${Math.round(j.daily.temperature_2m_max[i])}°` }), h("div", { class: "small muted", text: `${Math.round(j.daily.temperature_2m_min[i])}°` })))),
        h("div", { class: "row" }, btn("Change place", () => picker()), btn(unit === "fahrenheit" ? "Use °C" : "Use °F", () => { shell.setConfig({ weather: { ...w, units: unit === "fahrenheit" ? "c" : "f" } }); show(); })));
    } catch { picker("Couldn't load the forecast. Check your connection."); }
  }
  show();
}

// ---------------- Themes & look ----------------
function themes(body, shell) {
  const wrap = h("div", { class: "themes" });
  body.append(wrap);
  function draw() {
    const c = shell.config, all = allThemes(c);
    const slider = (label, key, min, max, step = 1) => {
      const val = h("span", { class: "muted", text: String(c[key]) });
      const inp = h("input", { type: "range", min, max, step, value: c[key] });
      inp.addEventListener("input", () => { val.textContent = inp.value; shell.setConfig({ [key]: Number(inp.value) }, { quiet: true }); });
      return h("label", { class: "slider" }, h("span", { text: label }), inp, val);
    };
    wrap.replaceChildren(
      h("div", { class: "label", text: "Theme" }),
      h("div", { class: "theme-grid" }, Object.entries(all).map(([id, t]) => h("button", {
        class: "theme-card" + (id === c.theme ? " on" : ""), type: "button", onclick: () => { shell.setConfig({ theme: id }); draw(); },
        style: `background:${wallpaperCSS("aurora", t)};color:${t.fg};border-color:${id === c.theme ? t.accent : t.muted}`,
      }, h("span", { class: "theme-name", text: t.name }), h("span", { class: "swatches" }, ["accent", "alt", "green", "yellow", "red"].map((k) => h("i", { style: `background:${t[k]}` })))))),
      h("div", { class: "label", text: "Wallpaper" }),
      h("div", { class: "row wrap" }, WALLPAPERS.map((w) => btn(w, () => { shell.setConfig({ wallpaper: w }); draw(); }, "chip" + (w === c.wallpaper ? " on" : "")))),
      h("div", { class: "label", text: "Windows" }),
      slider("Gaps", "gaps", 0, 24), slider("Corners", "radius", 0, 28), slider("Border", "border", 0, 6),
      slider("Text size", "fontScale", 0.85, 1.3, 0.05), slider("Workspaces", "workspaces", 3, 9),
      h("label", { class: "slider" }, h("span", { text: "24-hour clock" }), h("input", { type: "checkbox", checked: c.clock24, onchange: (e) => shell.setConfig({ clock24: e.target.checked }) })),
      h("div", { class: "muted small", text: "Want a theme that isn't here? Open Customize with AI and describe it." }));
  }
  draw();
}

// ---------------- Web apps ----------------
function webapps(body, shell) {
  const wrap = h("div", { class: "webapps" });
  body.append(wrap);
  function draw() {
    const c = shell.config;
    const name = h("input", { class: "field", placeholder: "Name" });
    const url = h("input", { class: "field", placeholder: "https://…", inputmode: "url", autocapitalize: "off" });
    const ic = h("select", { class: "field" }, ICONS.map((i) => h("option", { value: i, text: i })));
    ic.value = "globe";
    wrap.replaceChildren(
      h("div", { class: "muted small", text: "Web apps open in your browser with your own sign-in (Google, etc.). This phone never sees passwords." }),
      ...c.webApps.map((a) => {
        const fav = c.favorites.includes("web:" + a.id);
        return h("div", { class: "wa-row" },
          h("button", { class: "wa-open", type: "button", onclick: () => shell.openWeb(a.url) }, h("span", { html: icon(a.icon) }), h("span", { text: a.name }), h("span", { class: "muted small", text: new URL(a.url).host })),
          h("button", { class: "icon-btn" + (fav ? " on" : ""), type: "button", title: "Show on home", html: icon("star"), onclick: () => {
            shell.setConfig({ favorites: fav ? c.favorites.filter((f) => f !== "web:" + a.id) : [...c.favorites, "web:" + a.id] }); draw();
          } }),
          h("button", { class: "icon-btn", type: "button", title: "Remove", html: icon("trash"), onclick: () => {
            shell.setConfig({ webApps: c.webApps.filter((x) => x.id !== a.id), favorites: c.favorites.filter((f) => f !== "web:" + a.id) }); draw();
          } }));
      }),
      h("div", { class: "card" }, h("div", { class: "label", text: "Add a web app" }), name, url, ic,
        btn("Add", () => {
          let u = url.value.trim();
          if (u && !/^https?:\/\//i.test(u)) u = "https://" + u;
          const before = c.webApps.length;
          shell.setConfig({ webApps: [...c.webApps, { id: name.value || u, name: name.value || u, url: u, icon: ic.value }] });
          if (shell.config.webApps.length === before) shell.toast("Needs a name and an https:// link");
          draw();
        })));
  }
  draw();
}

// ---------------- Customize with AI ----------------
function ai(body, shell) {
  const want = h("textarea", { class: "field tall", placeholder: "e.g. Make a warm sunset theme with bigger gaps, add Duolingo as a web app, and call me Adam" });
  const reply = h("textarea", { class: "field tall", placeholder: "Paste your AI's reply here (the JSON)" });
  const msg = h("div", { class: "small" });
  const copy = async () => {
    const p = aiPrompt(shell.config, want.value.trim());
    try { await navigator.clipboard.writeText(p); shell.toast("Prompt copied. Paste it into your AI."); }
    catch { reply.value = p; shell.toast("Couldn't copy: the prompt is in the box below, copy it by hand."); }
  };
  const apply = () => {
    const obj = extractJSON(reply.value);
    if (!obj) { msg.textContent = "No JSON found in that reply."; msg.className = "small red"; return; }
    const { config, errors } = validateConfig(obj);
    shell.replaceConfig(config);
    msg.textContent = errors.length ? "Applied, with fixes: " + errors.join(" ") : "Applied. Enjoy your new phone.";
    msg.className = "small " + (errors.length ? "yellow" : "green");
  };
  const exportCfg = () => {
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(shell.config, null, 2)], { type: "application/json" })), download: "omaphone-config.json" });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const file = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: async (e) => { reply.value = await e.target.files[0].text(); apply(); } });
  body.append(h("div", { class: "ai" },
    h("div", { class: "muted small", text: "Works with any AI chat you already use (Claude, ChatGPT, Gemini, Grok). No API key, nothing sent from here." }),
    h("div", { class: "label", text: "1. Say what you want" }), want,
    h("div", { class: "row wrap" }, btn("Copy prompt", copy),
      ...[["Claude", "https://claude.ai/new"], ["ChatGPT", "https://chatgpt.com/"], ["Gemini", "https://gemini.google.com/"], ["Grok", "https://grok.com/"]].map(([n, u]) => btn(n + " ↗", () => shell.openWeb(u), "chip"))),
    h("div", { class: "label", text: "2. Paste the reply" }), reply,
    h("div", { class: "row wrap" }, btn("Apply", apply), btn("Export config", exportCfg, "chip"), btn("Import file", () => file.click(), "chip"),
      btn("Reset to stock", () => shell.reset(), "chip warn")), msg, file));
}

// ---------------- About ----------------
function about(body, shell) {
  const standalone = window.navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  const li = (a, b) => h("li", {}, h("b", { text: a }), " " + b);
  body.append(h("div", { class: "about" },
    h("div", { class: "about-logo", html: icon("logo") }),
    h("h2", { text: "Omarchy-style Phone" }),
    h("p", { class: "muted", text: "An unofficial, open-source web app that brings the look and feel of a tiling Linux desktop like Omarchy to any phone. Not affiliated with Omarchy, DHH or 37signals." }),
    !standalone && h("div", { class: "card" }, h("div", { class: "label", text: "Put it on your home screen" }),
      h("p", { text: "iPhone: tap Share in Safari, then Add to Home Screen. Android: menu ⋮, then Install app." })),
    h("div", { class: "label", text: "Gestures" }),
    h("ul", {}, li("Swipe left/right", "on the top bar or empty space: next/previous workspace."), li("Tap a number", "in the bar: jump to that workspace."),
      li("Search pill", "at the bottom: the launcher. Type to find apps, web apps, themes."), li("Tile icon", "bottom left: the menu (style, setup, system)."),
      li("⤢ / ×", "on a window: fullscreen / close. Up to 4 windows tile per workspace."),
      li("Texting", "search \"text\" to open your phone's own Messages app. Google Messages for Web works if you pair it with an Android phone.")),
    h("div", { class: "label", text: "Privacy" }),
    h("p", { class: "small", text: "Everything stays in this browser (local storage). Weather sends only the place you choose to Open-Meteo. Web apps open on their own sites." }),
    h("div", { class: "row wrap" }, btn("Source on GitHub ↗", () => shell.openWeb("https://github.com/Expatrocious/omarchy-phone"), "chip"),
      btn("Omarchy (the real one) ↗", () => shell.openWeb("https://omarchy.org/"), "chip")),
    h("p", { class: "muted small", text: "Color schemes: Tokyo Night, Catppuccin, Gruvbox, Nord, Everforest, Rosé Pine, Kanagawa (their authors). MIT licensed." })));
}

export const APPS = [
  { id: "terminal", name: "Terminal", icon: "terminal", mount: terminal },
  { id: "notes", name: "Notes", icon: "note", mount: notes, single: true },
  { id: "calculator", name: "Calculator", icon: "calc", mount: calculator },
  { id: "clock", name: "Clock", icon: "clock", mount: clock, single: true },
  { id: "weather", name: "Weather", icon: "weather", mount: weather, single: true },
  { id: "themes", name: "Themes", icon: "palette", mount: themes, single: true },
  { id: "webapps", name: "Web Apps", icon: "globe", mount: webapps, single: true },
  { id: "ai", name: "Customize with AI", short: "Customize", icon: "spark", mount: ai, single: true },
  { id: "about", name: "About", icon: "info", mount: about, single: true },
];

export { DEFAULT_CONFIG };
