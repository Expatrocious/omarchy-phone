// Terminal commands. Pure: takes a line and a context, returns output lines and an optional action
// for the shell to perform (open an app, switch theme, ...). Output is plain text, never HTML.
import { allThemes, WALLPAPERS } from "./themes.js";

const LOGO = [
  "  ┏━━━━┓┏━━━━┓ ",
  "  ┃    ┃┃    ┃ ",
  "  ┗━━━━┛┗━━━━┛ ",
  "  ┏━━━━┓┏━━━━┓ ",
  "  ┃    ┃┃    ┃ ",
  "  ┗━━━━┛┗━━━━┛ ",
];

export const HELP = [
  ["help", "this list"],
  ["fastfetch", "system info"],
  ["apps", "list apps"],
  ["open <app>", "open an app (e.g. open notes)"],
  ["themes", "list themes"],
  ["theme <name>", "switch theme (also omarchy-theme-set)"],
  ["wallpaper [style]", "next wallpaper or one of: " + WALLPAPERS.join(", ")],
  ["set <key> <value>", "gaps, radius, border, workspaces, user, host, clock24"],
  ["web <url>", "open a website"],
  ["date / whoami / uname", "the usual"],
  ["lock / reboot", "lock screen / restart the phone"],
  ["config", "print your config"],
  ["ai", "customize the phone with your AI"],
  ["reset", "back to stock (asks first)"],
  ["clear", "clear the screen"],
];

function fastfetch(ctx) {
  const t = allThemes(ctx.config)[ctx.config.theme];
  const info = [
    `${ctx.config.user}@${ctx.config.host}`,
    "─".repeat(`${ctx.config.user}@${ctx.config.host}`.length),
    "OS: Omarchy-style Phone (web, unofficial)",
    `Host: ${ctx.device || "a browser"}`,
    `WM: dwindle tiling, ${ctx.config.workspaces} workspaces`,
    `Theme: ${t ? t.name : ctx.config.theme}`,
    `Wallpaper: ${ctx.config.wallpaper}`,
    `Resolution: ${ctx.screen ? `${ctx.screen.w}x${ctx.screen.h}` : "?"}`,
    `Uptime: ${ctx.uptime || "just now"}`,
  ];
  const rows = Math.max(LOGO.length, info.length);
  const lines = [];
  for (let i = 0; i < rows; i++) lines.push({ text: (LOGO[i] || " ".repeat(LOGO[0].length)) + "  " + (info[i] || ""), cls: i < 1 ? "accent" : "" });
  return lines;
}

export function run(line, ctx) {
  const raw = line.trim();
  if (!raw) return { lines: [] };
  const [cmd0, ...args] = raw.split(/\s+/);
  const cmd = cmd0.toLowerCase();
  const arg = args.join(" ");
  const themes = allThemes(ctx.config);
  const L = (text, cls = "") => ({ text, cls });

  switch (cmd) {
    case "help":
    case "?":
      return { lines: HELP.map(([c, d]) => L(`  ${c.padEnd(22)} ${d}`)) };
    case "fastfetch":
    case "neofetch":
      return { lines: fastfetch(ctx) };
    case "apps":
    case "ls":
      return { lines: ctx.apps.map((a) => L(`  ${a.id.padEnd(14)} ${a.name}`)) };
    case "open": {
      const want = arg.toLowerCase();
      const app = ctx.apps.find((a) => a.id === want || a.name.toLowerCase() === want);
      if (!app) return { lines: [L(`open: no app called "${arg}". Try: apps`, "red")] };
      return { lines: [L(`opening ${app.name}…`, "muted")], action: { type: "open", id: app.id } };
    }
    case "themes":
      return { lines: Object.entries(themes).map(([id, t]) => L(`  ${id === ctx.config.theme ? "●" : "○"} ${id.padEnd(18)} ${t.name}`, id === ctx.config.theme ? "accent" : "")) };
    case "theme":
    case "omarchy-theme-set": {
      const want = arg.toLowerCase().replace(/\s+/g, "-");
      const id = Object.keys(themes).find((k) => k === want || themes[k].name.toLowerCase().replace(/\s+/g, "-") === want);
      if (!id) return { lines: [L(`theme: unknown "${arg}". Try: themes`, "red")] };
      return { lines: [L(`theme set to ${themes[id].name}`, "green")], action: { type: "set", key: "theme", value: id } };
    }
    case "wallpaper": {
      const want = arg.toLowerCase();
      if (want && !WALLPAPERS.includes(want)) return { lines: [L(`wallpaper: one of ${WALLPAPERS.join(", ")}`, "red")] };
      const next = want || WALLPAPERS[(WALLPAPERS.indexOf(ctx.config.wallpaper) + 1) % WALLPAPERS.length];
      return { lines: [L(`wallpaper: ${next}`, "green")], action: { type: "set", key: "wallpaper", value: next } };
    }
    case "set": {
      const [key, ...rest] = args;
      const val = rest.join(" ");
      const nums = { gaps: [0, 24], radius: [0, 28], border: [0, 6], workspaces: [3, 9] };
      if (nums[key]) {
        const n = Number(val);
        if (!Number.isFinite(n) || n < nums[key][0] || n > nums[key][1]) return { lines: [L(`set ${key}: a number from ${nums[key][0]} to ${nums[key][1]}`, "red")] };
        return { lines: [L(`${key} = ${n}`, "green")], action: { type: "set", key, value: Math.round(n) } };
      }
      if (key === "clock24") {
        const v = /^(1|true|on|yes)$/i.test(val);
        return { lines: [L(`clock24 = ${v}`, "green")], action: { type: "set", key, value: v } };
      }
      if (key === "user" || key === "host") {
        if (!/^[a-z0-9-]{1,20}$/i.test(val)) return { lines: [L(`set ${key}: letters, numbers and dashes`, "red")] };
        return { lines: [L(`${key} = ${val}`, "green")], action: { type: "set", key, value: val } };
      }
      return { lines: [L("set: gaps | radius | border | workspaces | clock24 | user | host", "red")] };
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
    case "date":
      return { lines: [L((ctx.now || new Date()).toString())] };
    case "whoami":
      return { lines: [L(ctx.config.user)] };
    case "hostname":
      return { lines: [L(ctx.config.host)] };
    case "uname":
      return { lines: [L(args[0] === "-a" ? `Omaphone ${ctx.config.host} web-1.0 #1 SMP PREEMPT_DYNAMIC browser` : "Omaphone")] };
    case "echo":
      return { lines: [L(arg)] };
    case "clear":
      return { lines: [], action: { type: "clear" } };
    case "lock":
      return { lines: [], action: { type: "lock" } };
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
    default:
      return { lines: [L(`${cmd0}: command not found. Type help.`, "red")] };
  }
}
