// Terminal commands. Pure: takes a line and a context, returns output lines and an optional action
// for the shell to perform (open an app, switch theme, ...). Output is plain text, never HTML.
// A line is {text, cls} or {segs: [{text, cls}]} for several colors on one line.
import { fmtAge } from "./monitor.js";
import { MINI_TXT } from "./omarchy-assets.js";
import { ASSISTANTS } from "./catalog.js";

export const HELP = [
  ["help", "this list (also: man <command>)"],
  ["fastfetch", "system info"],
  ["apps / open <app>", "list apps / open one (or just type its name)"],
  ["themes / theme <name>", "list / switch (omarchy-theme-set, omarchy-theme-next)"],
  ["bg [next|logo|photo]", "wallpaper (omarchy-theme-bg-next)"],
  ["set <key> <value>", "radius, border, gaps, user, host, clock24"],
  ["web <site> / ask <question>", "open a site / ask your AI"],
  ["weather / cal / date", "forecast, this month, the time"],
  ["top", "what's running"],
  ["btop", "the activity monitor (also htop)"],
  ["fortune / omasay <text>", "words of wisdom"],
  ["screensaver / lock / menu", "omarchy-launch-screensaver, omarchy-lock-screen, omarchy-menu"],
  ["cat notes / history / clear", "the usual"],
  ["config / ai / reset", "print config / customize with AI / back to stock"],
  ["reboot / exit", "restart the phone / close this window"],
];

const COMMANDS = ["help", "man", "fastfetch", "neofetch", "apps", "ls", "open", "themes", "theme", "omarchy-theme-set", "omarchy-theme-next",
  "omarchy-theme-list", "bg", "omarchy-theme-bg-next", "set", "web", "ask", "weather", "cal", "date", "top", "btop", "htop", "fortune", "omasay",
  "screensaver", "omarchy-launch-screensaver", "lock", "omarchy-lock-screen", "menu", "omarchy-menu", "cat", "history", "clear", "config",
  "ai", "reset", "reboot", "exit", "whoami", "hostname", "uname", "uptime", "echo", "sudo", "omarchy-version", "omarchy-update", "pwd"];

const FORTUNES = [
  "The best config is the one you understand.",
  "Keyboard first. Mouse when it's faster. Thumbs on a phone.",
  "A tidy workspace is a quiet mind.",
  "Small sharp tools, joined well.",
  "Ship it, then make it nice.",
  "Read the error message. All of it.",
  "Write it down. Future you is busy.",
  "If it's tedious, script it.",
  "Rest is part of the work.",
  "Fewer tabs, more focus.",
];

const SET_KEYS = { radius: [0, 16], border: [0, 4], gaps: [0, 16] };

function bubble(msg) {
  const words = msg.split(/\s+/);
  const rows = [];
  let row = "";
  for (const w of words) {
    if ((row + " " + w).trim().length > 28) { if (row) rows.push(row); row = w.slice(0, 28); } else row = (row + " " + w).trim();
  }
  if (row) rows.push(row);
  const width = Math.max(...rows.map((r) => r.length), 1);
  const lines = [" " + "_".repeat(width + 2)];
  rows.forEach((r, i) => {
    const [a, b] = rows.length === 1 ? ["<", ">"] : i === 0 ? ["/", "\\"] : i === rows.length - 1 ? ["\\", "/"] : ["|", "|"];
    lines.push(`${a} ${r.padEnd(width)} ${b}`);
  });
  lines.push(" " + "-".repeat(width + 2));
  return lines;
}

function calendar(now) {
  const y = now.getFullYear(), m = now.getMonth();
  const title = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  const out = [{ text: title.padStart(Math.floor((20 + title.length) / 2)), cls: "accent" }, { text: "Su Mo Tu We Th Fr Sa", cls: "muted" }];
  let cells = Array(first).fill("  ");
  for (let d = 1; d <= days; d++) cells.push(String(d).padStart(2));
  for (let i = 0; i < cells.length; i += 7) {
    const week = cells.slice(i, i + 7);
    out.push({ segs: week.map((c, k) => ({ text: c + (k < 6 ? " " : ""), cls: Number(c) === now.getDate() ? "hl" : "" })) });
  }
  return out;
}

function fastfetch(ctx) {
  const c = ctx.config, me = `${c.user}@${c.host}`;
  const info = [
    { segs: [{ text: c.user, cls: "accent b" }, { text: "@" }, { text: c.host, cls: "accent b" }] },
    { text: "-".repeat(me.length) },
    ["OS", "Omarchy-style Phone (web)"],
    ["Host", ctx.device || "a browser"],
    ["Kernel", "web 2.0"],
    ["Uptime", ctx.uptime || "just now"],
    ["Packages", `${ctx.apps.length} (apps), ${c.webApps.length} (web)`],
    ["Shell", "omash"],
    ["Display", ctx.screen ? `${ctx.screen.w}x${ctx.screen.h}` : "?"],
    ["Theme", ctx.themeName || c.theme],
    ["Icons", c.iconStyle || "papercraft"],
    ["Font", "JetBrains Mono"],
    ...(ctx.battery ? [["Battery", ctx.battery]] : []),
    { segs: ["red", "yellow", "green", "cyan", "blue", "magenta", "fg", "muted"].map((k) => ({ text: "███", cls: k })) },
  ].map((l) => (Array.isArray(l) ? { segs: [{ text: l[0] + ": ", cls: "accent" }, { text: l[1] }] } : l));
  // The terminal draws {art: "logo"} as Omarchy's icon (an SVG, so block characters can't leave seams)
  return [{ art: "logo", side: (ctx.cols || 60) >= 48, lines: info }];
}

/** Tab completion: returns {line, options}. */
export function complete(line, ctx) {
  const m = line.match(/^(\s*)(\S*)(\s+)?(.*)$/);
  const [, lead, cmd, space, rest] = m;
  let pool, prefix, base;
  if (!space) { pool = [...COMMANDS, ...ctx.apps.map((a) => a.id)]; prefix = cmd; base = lead; }
  else {
    const c = cmd.toLowerCase();
    base = lead + cmd + " ";
    prefix = rest;
    if (c === "open") pool = ctx.apps.map((a) => a.id);
    else if (c === "theme" || c === "omarchy-theme-set") pool = Object.keys(ctx.themes);
    else if (c === "set") pool = [...Object.keys(SET_KEYS), "user", "host", "clock24"];
    else if (c === "bg") pool = ["next", "logo", "photo", "auto"];
    else if (c === "man") pool = COMMANDS;
    else if (c === "cat") pool = ["notes"];
    else return { line, options: [] };
  }
  const options = [...new Set(pool)].filter((p) => p.startsWith(prefix.toLowerCase())).sort();
  if (!options.length) return { line, options };
  let common = options[0];
  for (const o of options) while (!o.startsWith(common)) common = common.slice(0, -1);
  const done = options.length === 1;
  return { line: base + (common.length > prefix.length ? common : prefix) + (done ? " " : ""), options: done ? [] : options };
}

export function run(line, ctx) {
  const raw = line.trim();
  if (!raw) return { lines: [] };
  const [cmd0, ...args] = raw.split(/\s+/);
  const cmd = cmd0.toLowerCase();
  const arg = args.join(" ");
  const themes = ctx.themes;
  const L = (text, cls = "") => ({ text, cls });
  const findApp = (want) => ctx.apps.find((a) => a.id === want || a.name.toLowerCase() === want || a.short?.toLowerCase() === want);

  switch (cmd) {
    case "help":
    case "?":
      return { lines: [L("Commands (Tab completes, ↑ ↓ for history):", "muted"), ...HELP.map(([c, d]) => ({ segs: [{ text: "  " + c.padEnd(27), cls: "accent" }, { text: d }] }))] };
    case "man": {
      const hit = HELP.find(([c]) => c.split(/[\s/]+/).includes(args[0]));
      return { lines: [hit ? L(`${hit[0]}: ${hit[1]}`) : L(`No manual entry for ${args[0] || "nothing"}. Try help.`, "yellow")] };
    }
    case "fastfetch":
    case "neofetch":
      return { lines: fastfetch(ctx) };
    case "apps":
    case "ls":
      return { lines: ctx.apps.map((a) => ({ segs: [{ text: "  " + a.id.padEnd(12), cls: "accent" }, { text: a.name }] })) };
    case "pwd":
      return { lines: [L(`/home/${ctx.config.user}`)] };
    case "open": {
      const app = findApp(arg.toLowerCase());
      if (!app) return { lines: [L(`open: no app called "${arg}". Try: apps`, "red")] };
      return { lines: [L(`opening ${app.name}…`, "muted")], action: { type: "open", id: app.id } };
    }
    case "themes":
    case "omarchy-theme-list":
      return { lines: Object.entries(themes).map(([id, t]) => L(`  ${id === ctx.config.theme ? "●" : "○"} ${id.padEnd(18)} ${t.name}`, id === ctx.config.theme ? "accent" : "")) };
    case "theme":
    case "omarchy-theme-set": {
      const want = arg.toLowerCase().replace(/\s+/g, "-");
      const id = Object.keys(themes).find((k) => k === want || themes[k].name.toLowerCase().replace(/\s+/g, "-") === want);
      if (!id) return { lines: [L(`theme: unknown "${arg}". Try: themes`, "red")] };
      return { lines: [L(`Theme set to ${themes[id].name}`, "green")], action: { type: "theme", id } };
    }
    case "omarchy-theme-next": {
      const ids = Object.keys(themes);
      const id = ids[(ids.indexOf(ctx.config.theme) + 1) % ids.length];
      return { lines: [L(`Theme set to ${themes[id].name}`, "green")], action: { type: "theme", id } };
    }
    case "bg":
    case "omarchy-theme-bg-next": {
      const want = cmd === "bg" ? (args[0] || "next").toLowerCase() : "next";
      if (!["next", "logo", "photo", "auto"].includes(want)) return { lines: [L("bg: next, logo, photo or auto", "red")] };
      return { lines: [L(`wallpaper: ${want}`, "green")], action: { type: "bg", value: want } };
    }
    case "set": {
      const [key, ...rest] = args;
      const val = rest.join(" ");
      if (SET_KEYS[key]) {
        const n = Number(val), [lo, hi] = SET_KEYS[key];
        if (!Number.isFinite(n) || n < lo || n > hi) return { lines: [L(`set ${key}: a number from ${lo} to ${hi}`, "red")] };
        return { lines: [L(`${key} = ${Math.round(n)}`, "green")], action: { type: "set", key, value: Math.round(n) } };
      }
      if (key === "clock24") {
        const v = /^(1|true|on|yes)$/i.test(val);
        return { lines: [L(`clock24 = ${v}`, "green")], action: { type: "set", key, value: v } };
      }
      if (key === "user" || key === "host") {
        if (!/^[a-z0-9-]{1,20}$/i.test(val)) return { lines: [L(`set ${key}: letters, numbers and dashes`, "red")] };
        return { lines: [L(`${key} = ${val}`, "green")], action: { type: "set", key, value: val } };
      }
      return { lines: [L("set: radius | border | gaps | clock24 | user | host", "red")] };
    }
    case "web": {
      let u = arg;
      if (u && !/^https?:\/\//i.test(u)) u = "https://" + u;
      try {
        const url = new URL(u);
        if (url.protocol !== "https:") throw new Error();
        return { lines: [L(`opening ${url.host}…`, "muted")], action: { type: "web", url: url.href } };
      } catch {
        return { lines: [L("web: give a site, e.g. web wikipedia.org", "red")] };
      }
    }
    case "ask": {
      if (!arg) return { lines: [L("ask: what do you want to know? e.g. ask how far is the moon", "red")] };
      const a = ASSISTANTS[ctx.config.assistant] || ASSISTANTS.claude;
      return { lines: [L(`asking ${a.name}…`, "muted")], action: { type: "web", url: a.url + encodeURIComponent(arg) } };
    }
    case "weather":
      if (!ctx.weather) return { lines: [L("No forecast yet. Opening Weather so you can pick a place…", "muted")], action: { type: "open", id: "weather" } };
      return { lines: ctx.weather.map((t, i) => L(t, i === 0 ? "accent" : "")) };
    case "cal":
      return { lines: calendar(ctx.now || new Date()) };
    case "date":
      return { lines: [L((ctx.now || new Date()).toString())] };
    case "uptime":
      return { lines: [L(`up ${ctx.uptime || "just now"}, 1 user`)] };
    case "top": {
      // Real numbers only: the shell and each open window, with its workspace and how long it's been open.
      const now = ctx.now ? +ctx.now : Date.now();
      const row = (pid, ws, age, name) => L(`${String(pid).padStart(5)}  ${String(ws).padStart(2)}  ${age.padEnd(6)}  ${name}`);
      return { lines: [L("  PID  WS  AGE     COMMAND", "accent"), row(1, "-", ctx.uptime || "-", "omash"),
        ...ctx.running.map((r, i) => row(r.pid ?? 1001 + i, r.ws ?? "-", r.opened ? fmtAge(now - r.opened) : "-", r.name)),
        L(`${ctx.running.length + 1} processes · ${ctx.running.length} windows open · btop for the live monitor`, "muted")] };
    }
    case "btop":
    case "htop":
      return { lines: [L("Opening Activity…", "muted")], action: { type: "open", id: "activity" } };
    case "fortune":
      return { lines: [L(FORTUNES[Math.floor((ctx.rand ?? Math.random()) * FORTUNES.length)], "yellow")] };
    case "omasay": {
      const msg = arg || FORTUNES[Math.floor((ctx.rand ?? Math.random()) * FORTUNES.length)];
      return { lines: [...bubble(msg).map((t) => L(t)), ...["   \\", "    \\"].map((t) => L(t)), ...MINI_TXT.split("\n").slice(0, 8).map((t) => L("      " + t, "accent"))] };
    }
    case "screensaver":
    case "omarchy-launch-screensaver":
      return { lines: [], action: { type: "screensaver" } };
    case "lock":
    case "omarchy-lock-screen":
      return { lines: [], action: { type: "lock" } };
    case "menu":
    case "omarchy-menu":
      return { lines: [], action: { type: "menu" } };
    case "cat":
      if (args[0] !== "notes") return { lines: [L(`cat: ${args[0] || ""}: try "cat notes"`, "red")] };
      return { lines: (ctx.notes || "(your notes are empty)").split("\n").slice(0, 200).map((t) => L(t)) };
    case "history":
      return { lines: (ctx.history || []).map((h, i) => L(`${String(i + 1).padStart(4)}  ${h}`)) };
    case "whoami":
      return { lines: [L(ctx.config.user)] };
    case "hostname":
      return { lines: [L(ctx.config.host)] };
    case "uname":
      return { lines: [L(args[0] === "-a" ? `Omaphone ${ctx.config.host} web-2.0 #1 SMP PREEMPT_DYNAMIC browser` : "Omaphone")] };
    case "omarchy-version":
      return { lines: [L("Omarchy-style Phone 2.0 (unofficial, runs in your browser)")] };
    case "omarchy-update":
      return { lines: [L("Already up to date. Updates arrive by themselves when you reopen the app.", "green")] };
    case "echo":
      return { lines: [L(arg)] };
    case "clear":
      return { lines: [], action: { type: "clear" } };
    case "reboot":
      return { lines: [L("rebooting…", "muted")], action: { type: "reboot" } };
    case "reset":
      return { lines: [L("This puts everything back to stock (your notes stay). Type: reset --yes", "yellow")], action: args[0] === "--yes" ? { type: "reset" } : undefined };
    case "config":
      return { lines: JSON.stringify(ctx.config, null, 2).split("\n").map((t) => L(t)) };
    case "ai":
      return { lines: [L("Opening Customize with AI…", "muted")], action: { type: "open", id: "ai" } };
    case "sudo":
      return { lines: [L("Nice try. This phone runs in your browser, so there's nothing to sudo.", "yellow")] };
    case "exit":
      return { lines: [], action: { type: "close" } };
    default: {
      const app = findApp(cmd);
      if (app) return { lines: [L(`opening ${app.name}…`, "muted")], action: { type: "open", id: app.id } };
      return { lines: [L(`${cmd0}: command not found. Type help.`, "red")] };
    }
  }
}
