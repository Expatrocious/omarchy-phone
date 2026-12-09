// Home-screen widgets. A widget mounts into a box and returns {update, every (seconds), cleanup}.
// Custom (AI-made) widgets are plain data checked by validateWidget; they render with textContent only.
import { h, btn, ico, omarchyMark, appIcon, cssVar, fmtTime } from "./dom.js";
import { store } from "./store.js";
import { APP_META } from "./catalog.js";

// Weather codes (WMO) to words and a text glyph (︎ asks for the plain, not emoji, look)
const T = (s) => s + "︎";
export const WMO = {
  0: ["clear", T("☀")], 1: ["mostly clear", T("☀")], 2: ["partly cloudy", T("⛅")], 3: ["cloudy", T("☁")], 45: ["fog", "≡"], 48: ["fog", "≡"],
  51: ["drizzle", T("☂")], 53: ["drizzle", T("☂")], 55: ["drizzle", T("☂")], 56: ["freezing drizzle", T("☂")], 57: ["freezing drizzle", T("☂")],
  61: ["light rain", T("☂")], 63: ["rain", T("☂")], 65: ["heavy rain", T("☂")], 66: ["freezing rain", T("☂")], 67: ["freezing rain", T("☂")],
  71: ["light snow", "⁂"], 73: ["snow", "⁂"], 75: ["heavy snow", "⁂"], 77: ["snow grains", "⁂"], 80: ["showers", T("☂")], 81: ["showers", T("☂")],
  82: ["heavy showers", T("☂")], 85: ["snow showers", "⁂"], 86: ["snow showers", "⁂"], 95: ["thunderstorm", T("⛈")], 96: ["thunderstorm", T("⛈")], 99: ["thunderstorm", T("⛈")],
};
export const wx = (code) => WMO[code] || ["", "·"];
const dayShort = (iso) => new Date(iso + "T12:00").toLocaleDateString([], { weekday: "short" }).toLowerCase();
const hm = (iso, c24) => fmtTime(new Date(iso), c24);

// ---------------- fetch ----------------
function fetchW(el, shell) {
  const lines = h("div", { class: "ff-lines" });
  el.append(h("div", { class: "ff" }, omarchyMark("ff-logo"), lines));
  const update = () => {
    const c = shell.config;
    const rows = [["os", "omarchy-style"], ["host", shell.device()], ["uptime", shell.uptime()],
      ["apps", `${APP_META.length} + ${c.webApps.length} web`], ["theme", shell.theme.name.toLowerCase()]];
    const bat = shell.battery();
    if (bat) rows.push(["battery", bat]);
    lines.replaceChildren(
      h("div", { class: "ff-me" }, h("span", { class: "accent", text: c.user }), "@", h("span", { class: "accent", text: c.host })),
      ...rows.map(([k, v]) => h("div", { class: "ff-l ff-" + k }, h("span", { class: "ff-k", text: k }), h("span", { text: v }))),
      h("div", { class: "ff-blocks" }, ["red", "yellow", "green", "cyan", "blue", "magenta", "fg", "muted"].map((k) => h("i", { style: { background: `var(--${k})` } }))));
  };
  update();
  return { update, every: 20 };
}

// ---------------- date & weather ----------------
function weatherW(el, shell) {
  const day = h("div", { class: "dw-day" }), wd = h("div", { class: "dw-wd" }), my = h("div", { class: "dw-my muted" });
  const right = h("div", { class: "dw-wx" });
  el.append(h("div", { class: "dw" }, h("div", { class: "dw-date" }, day, wd, my), right));
  el.addEventListener("click", () => shell.openApp("weather"));
  const update = (now = new Date()) => {
    day.textContent = String(now.getDate()).padStart(2, "0");
    wd.textContent = now.toLocaleDateString([], { weekday: "long" }).toLowerCase();
    my.textContent = now.toLocaleDateString([], { month: "long", year: "numeric" }).toLowerCase();
    const w = shell.weather.cached(), c = shell.config;
    if (!c.weather.lat && c.weather.lat !== 0) {
      right.replaceChildren(h("div", { class: "muted small", text: "weather" }), h("div", { class: "dw-set", text: "Set your place ›" }));
      return;
    }
    if (!w) { right.replaceChildren(h("div", { class: "muted small", text: "loading…" })); shell.weather.get(); return; }
    const [desc, glyph] = wx(w.current.weather_code), u = w.units;
    right.replaceChildren(
      h("div", { class: "dw-now" }, h("span", { class: "dw-glyph", text: glyph }), h("span", { class: "dw-temp", text: `${Math.round(w.current.temperature_2m)}°` })),
      h("div", { class: "dw-desc", text: `${desc}` }),
      h("div", { class: "small muted", text: `h ${Math.round(w.daily.temperature_2m_max[0])}° l ${Math.round(w.daily.temperature_2m_min[0])}° · feels ${Math.round(w.current.apparent_temperature)}°` }),
      h("div", { class: "small dw-city", text: c.weather.city.toLowerCase() }),
      h("div", { class: "dw-next small" }, [1, 2].map((i) => h("span", { text: `${dayShort(w.daily.time[i])} ${wx(w.daily.weather_code[i])[1]} ${Math.round(w.daily.temperature_2m_max[i])}°` })),
        h("span", { class: "muted", text: `↑${hm(w.daily.sunrise[0], c.clock24)} ↓${hm(w.daily.sunset[0], c.clock24)}` })));
    void u;
  };
  update();
  const off = shell.weather.listen(() => update());
  return { update, every: 60, cleanup: off };
}

// ---------------- clock ----------------
function clockW(el, shell) {
  const t = h("div", { class: "ck-t" }), ap = h("span", { class: "ck-ap" }), d = h("div", { class: "ck-d muted" }), bar = h("i");
  el.append(h("div", { class: "ck" }, h("div", { class: "ck-row" }, t, ap), d, h("div", { class: "ck-bar" }, bar)));
  el.addEventListener("click", () => shell.openApp("clock"));
  const update = (now = new Date()) => {
    const s = fmtTime(now, shell.config.clock24).split(" ");
    t.textContent = s[0];
    ap.textContent = (s[1] || "").toLowerCase();
    d.textContent = now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }).toLowerCase();
    bar.style.width = `${(now.getSeconds() / 59) * 100}%`;
  };
  update();
  return { update, every: 1 };
}

// ---------------- calendar ----------------
function calendarW(el, shell) {
  const title = h("div", { class: "cal-h" }), grid = h("div", { class: "cal-g" });
  el.append(h("div", { class: "cal" }, title, grid));
  el.addEventListener("click", () => {
    const cal = shell.config.webApps.find((a) => a.id === "calendar");
    if (cal) shell.openWeb(cal.url);
  });
  let shown = "";
  const update = (now = new Date()) => {
    const key = now.toDateString();
    if (key === shown) return;
    shown = key;
    const y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    title.replaceChildren(h("span", { class: "accent", text: now.toLocaleDateString([], { month: "long" }).toLowerCase() }), h("span", { class: "muted", text: " " + y }));
    const cells = ["s", "m", "t", "w", "t", "f", "s"].map((x) => h("span", { class: "cal-wd", text: x }));
    for (let i = 0; i < first; i++) cells.push(h("span"));
    for (let dd = 1; dd <= days; dd++) cells.push(h("span", { class: dd === now.getDate() ? "today" : new Date(y, m, dd).getDay() % 6 === 0 ? "we" : "", text: String(dd) }));
    grid.replaceChildren(...cells);
  };
  update();
  return { update, every: 60 };
}

// ---------------- note ----------------
function noteW(el, shell) {
  const body = h("div", { class: "nt-b" });
  el.append(body);
  el.addEventListener("click", () => shell.openApp("notes"));
  const update = () => {
    const txt = store.getText("notes").trim();
    body.textContent = txt ? txt.split("\n").slice(0, 8).join("\n") : "Tap to write a note.";
    body.classList.toggle("muted", !txt);
  };
  update();
  return { update, every: 3 };
}

// ---------------- quick toggles ----------------
export const TOGGLES = [
  ["dnd", "dnd", "Do not disturb", "quiet"], ["torch", "torch", "Torch", "torch"], ["night", "moon", "Night light", "night"], ["awake", "eye", "Stay awake", "awake"],
  ["sound", "sound", "Sounds", "sound"],
];
function togglesW(el, shell) {
  const row = h("div", { class: "tg" });
  el.append(row);
  const update = () => {
    const q = shell.quick;
    row.replaceChildren(...TOGGLES.slice(0, 4).map(([k, ic, name, short]) => btn([ico(ic), h("span", { text: short })], (e) => {
      e.stopPropagation();
      shell.setQuick({ [k]: !q[k] });
    }, "tg-b" + (q[k] ? " on" : ""), { "aria-pressed": q[k] ? "true" : "false", "aria-label": name })));
  };
  update();
  const off = shell.onQuick(update);
  return { update, every: 0, cleanup: off };
}

// ---------------- pixel pet ----------------
const PET = [
  "....k......k....",
  ".....k....k.....",
  "...mmmmmmmmmm...",
  "..mmmmmmmmmmmm..",
  "..mmEEmmmmEEmm..",
  "..mmEEmmmmEEmm..",
  "..mmmmmmmmmmmm..",
  "..mmmmMMMMmmmm..",
  "..mmmmmmmmmmmm..",
  "...mmmmmmmmmm...",
  "....mm....mm....",
];
function petW(el, shell) {
  const cv = h("canvas", { class: "pet-cv", width: 32, height: 26 });
  const line = h("div", { class: "pet-l small" });
  el.append(h("div", { class: "pet" }, cv, line));
  let pet = store.get("pet", null);
  if (!pet) { pet = { born: Date.now(), fed: Date.now() - 3 * 3600e3, love: 0 }; store.set("pet", pet); }
  let hearts = 0, frame = 0;
  const ctx = cv.getContext("2d");
  const draw = () => {
    const hungry = Date.now() - pet.fed > 8 * 3600e3, bob = frame % 2, blink = frame % 7 === 0;
    const col = { m: cssVar("--accent"), k: cssVar("--magenta"), E: cssVar("--bg-darker"), M: hungry ? cssVar("--bg-darker") : cssVar("--red") };
    ctx.clearRect(0, 0, 32, 26);
    PET.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === ".") return;
      if (blink && ch === "E" && y === 4) { ctx.fillStyle = col.m; } else ctx.fillStyle = col[ch];
      ctx.fillRect(x + 8, y + 10 + bob - (hearts ? 1 : 0), 1, 1);
    }));
    if (hungry) { ctx.fillStyle = cssVar("--yellow"); ctx.fillRect(27, 8, 1, 3); ctx.fillRect(27, 12, 1, 1); }
    if (hearts > 0) {
      ctx.fillStyle = cssVar("--red");
      for (const [hx, hy] of [[4, 8 - (hearts % 4)], [26, 6 - ((hearts + 2) % 4)]]) {
        ctx.fillRect(hx, hy, 1, 1); ctx.fillRect(hx + 2, hy, 1, 1); ctx.fillRect(hx - 1, hy + 1, 5, 1); ctx.fillRect(hx, hy + 2, 3, 1); ctx.fillRect(hx + 1, hy + 3, 1, 1);
      }
    }
  };
  const text = () => {
    const days = Math.floor((Date.now() - pet.born) / 864e5) + 1, ago = Math.floor((Date.now() - pet.fed) / 3600e3);
    line.textContent = `bit · day ${days} · fed ${ago ? ago + "h" : "just now"} ago · ♥${pet.love}`;
  };
  el.addEventListener("click", () => {
    pet.fed = Date.now();
    pet.love++;
    store.set("pet", pet);
    hearts = 8;
    shell.sfx("eat");
    text();
  });
  const update = () => { frame++; if (hearts > 0) hearts--; draw(); if (frame % 10 === 0) text(); };
  text();
  draw();
  return { update, every: 1 };
}

// ---------------- games ----------------
function gamesW(el, shell) {
  const row = h("div", { class: "gm" });
  el.append(row);
  const update = () => {
    const sc = store.get("scores", {});
    const mines = ["easy", "medium", "hard"].map((k) => sc["mines-" + k]).filter(Boolean);
    const best = { snake: sc.snake || 0, mines: mines.length ? `${Math.floor(Math.min(...mines) / 60)}:${String(Math.min(...mines) % 60).padStart(2, "0")}` : "–", bricks: sc.bricks || 0 };
    row.replaceChildren(...["snake", "mines", "bricks"].map((id) => btn([appIcon(APP_META.find((a) => a.id === id).icon, "gm-ic"),
      h("span", { class: "gm-t" }, h("span", { text: id }), h("b", { class: "accent", text: String(best[id]) }))], (e) => { e.stopPropagation(); shell.openApp(id); }, "gm-b")));
  };
  update();
  return { update, every: 10 };
}

// ---------------- life ----------------
function lifeW(el, shell) {
  const N = 26, cv = h("canvas", { class: "life-cv", width: N, height: N });
  el.append(cv);
  const ctx = cv.getContext("2d");
  let cells = new Uint8Array(N * N), age = new Uint8Array(N * N), history = [];
  const seed = () => { for (let i = 0; i < cells.length; i++) cells[i] = Math.random() < 0.3 ? 1 : 0; history = []; };
  seed();
  el.addEventListener("click", seed);
  const step = () => {
    const next = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += cells[((y + dy + N) % N) * N + ((x + dx + N) % N)];
      const i = y * N + x;
      next[i] = n === 3 || (n === 2 && cells[i]) ? 1 : 0;
      age[i] = next[i] ? 0 : Math.min(255, age[i] + 1);
    }
    cells = next;
    const sig = cells.join("");
    if (history.includes(sig) || cells.reduce((a, b) => a + b, 0) < 6) seed();
    history = [sig, ...history].slice(0, 6);
  };
  const draw = () => {
    const live = cssVar("--accent"), ghost = cssVar("--sel");
    ctx.clearRect(0, 0, N, N);
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) ctx.fillStyle = live;
      else if (age[i] < 3) ctx.fillStyle = ghost;
      else continue;
      ctx.fillRect(i % N, Math.floor(i / N), 1, 1);
    }
  };
  let raf = 0, last = 0;
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    if (t - last < 160 || !shell.homeVisible()) return;
    last = t;
    step();
    draw();
  };
  raf = requestAnimationFrame(loop);
  return { update: () => {}, every: 0, cleanup: () => cancelAnimationFrame(raf) };
}

// ---------------- battery ----------------
function batteryW(el, shell) {
  const pct = h("b", { class: "bt-p" }), bar = h("i"), state = h("span", { class: "muted small" });
  el.append(h("div", { class: "bt" }, h("div", { class: "bt-row" }, ico("battery"), pct, state), h("div", { class: "bt-bar" }, bar)));
  const update = () => {
    const b = shell.batteryInfo();
    if (!b) { pct.textContent = "n/a"; state.textContent = "not shared"; bar.style.width = "0"; return; }
    pct.textContent = Math.round(b.level * 100) + "%";
    state.textContent = b.charging ? "charging" : "";
    bar.style.width = b.level * 100 + "%";
    bar.className = b.level < 0.2 && !b.charging ? "low" : "";
  };
  update();
  return { update, every: 30 };
}

// ---------------- message of the day ----------------
function motdW(el, shell) {
  const t = h("div", { class: "motd" });
  el.append(t);
  const update = () => { t.replaceChildren(h("span", { class: "accent", text: "› " }), shell.config.motd.replace(/`/g, "")); };
  update();
  return { update, every: 30 };
}

export const BUILTIN = { fetch: fetchW, weather: weatherW, clock: clockW, calendar: calendarW, note: noteW, toggles: togglesW, pet: petW,
  games: gamesW, life: lifeW, battery: batteryW, motd: motdW };
export const TITLES = { calendar: "", note: "notes", games: "games", life: "life", pet: "", battery: "power" };

// ---------------- custom widgets ----------------
export function customWidget(el, shell, w) {
  const all = store.get("wstate", {});
  const st = all[w.id] || {};
  const save = () => { const a = store.get("wstate", {}); a[w.id] = st; store.set("wstate", a); };
  el.style.setProperty("--wc", `var(--${w.color === "fg" ? "fg-bright" : w.color})`);
  const body = h("div", { class: "cw cw-" + w.kind });
  el.append(body);
  const big = (txt) => h("div", { class: "cw-big", text: txt });
  const sub = (txt) => (txt ? h("div", { class: "cw-sub muted", text: txt }) : "");
  const update = () => {
    if (w.kind === "text") body.replaceChildren(big(w.text || w.name), sub(w.sub));
    else if (w.kind === "countdown") {
      const days = Math.ceil((new Date(w.date + "T00:00:00") - new Date().setHours(0, 0, 0, 0)) / 864e5);
      body.replaceChildren(h("div", { class: "cw-row" }, big(String(Math.abs(days))), h("span", { class: "cw-unit", text: Math.abs(days) === 1 ? "day" : "days" })),
        sub(days === 0 ? `today: ${w.text || w.name}` : days > 0 ? (w.text || "until " + w.date) : `since ${w.text || w.date}`));
    } else if (w.kind === "counter") {
      const today = new Date().toDateString();
      if (st.day !== today) { st.day = today; st.value = w.value || 0; }
      body.replaceChildren(h("div", { class: "cw-row" }, big(`${st.value}`), h("span", { class: "cw-unit", text: `/ ${w.max} ${w.unit || ""}` }),
        h("span", { class: "grow" }),
        btn(ico("minus"), (e) => { e.stopPropagation(); st.value = Math.max(0, st.value - 1); save(); update(); }, "icon-btn", { "aria-label": "less" }),
        btn(ico("plus"), (e) => { e.stopPropagation(); st.value = Math.min(w.max, st.value + 1); save(); update(); if (st.value === w.max) shell.sfx("win"); }, "icon-btn", { "aria-label": "more" })),
      sub(w.text || w.name), h("div", { class: "cw-pips" }, Array.from({ length: Math.min(w.max, 24) }, (_, i) => h("i", { class: i < st.value ? "on" : "" }))));
    } else if (w.kind === "checklist") {
      st.done ||= [];
      body.replaceChildren(...w.items.map((it, i) => btn([h("span", { class: "cw-box", text: st.done[i] ? "■" : "□" }), h("span", { text: it })], (e) => {
        e.stopPropagation();
        st.done[i] = !st.done[i];
        save();
        update();
      }, "cw-item" + (st.done[i] ? " done" : ""))));
    } else if (w.kind === "links") {
      body.replaceChildren(...w.links.map((l) => btn(l.label + " ↗", (e) => { e.stopPropagation(); shell.openWeb(l.url); }, "chip")));
    } else if (w.kind === "ascii") {
      body.replaceChildren(h("pre", { class: "cw-art", text: w.art }));
    } else if (w.kind === "progress") {
      const p = Math.max(0, Math.min(1, (w.value || 0) / w.max));
      body.replaceChildren(h("div", { class: "cw-row" }, h("span", { text: w.text || w.name }), h("span", { class: "grow" }), h("b", { text: `${w.value}${w.unit ? " " + w.unit : ""} / ${w.max}` })),
        h("div", { class: "cw-bar" }, h("i", { style: { width: p * 100 + "%" } })), sub(w.sub));
    }
  };
  update();
  return { update, every: w.kind === "countdown" || w.kind === "counter" ? 60 : 0 };
}
