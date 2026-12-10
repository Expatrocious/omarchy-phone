// Logic tests: everything that doesn't need a browser. Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateConfig, validateWidget, DEFAULT_CONFIG, DEFAULT_PAGES, DEFAULT_DOCK, DEFAULT_FOLDERS, aiPrompt, widgetPrompt, extractJSON, safeUrl, itemSize } from "../js/config.js";
import { dwindle, fuzzyScore, packPage, homeGrid, flowPage } from "../js/layout.js";
import { evaluate } from "../js/calc.js";
import { run, complete } from "../js/terminal.js";
import { allThemes, getTheme, completePalette, resolveWallpaper, themeVars, REQUIRED_KEYS, PALETTE_KEYS } from "../js/themes.js";
import { OMARCHY_THEMES, THEME_ORDER } from "../js/omarchy-themes.js";
import { iconRoles } from "../js/icon-palette.js";
import { ICON_SETS, ICON_STYLES, iconSVG } from "../js/pixel-icons.js";
import { PAPERCRAFT } from "../js/omarchy-assets.js";
import { APP_META, WIDGET_META, drawnWebIcon, WEB_ICON_STYLES } from "../js/catalog.js";
import { detectDevice, androidModelFromUA, IPHONE_SCREENS, ALL_IPHONES } from "../js/device.js";
import * as G from "../js/games-core.js";
import * as M from "../js/monitor.js";

const base = () => JSON.parse(JSON.stringify(DEFAULT_CONFIG));
const ctx = (over = {}) => ({ config: base(), apps: APP_META, themes: allThemes(base()), running: [], cols: 40, ...over });

// ---------------- config ----------------
test("default config validates to itself", () => {
  const { config, errors } = validateConfig(base());
  assert.deepEqual(errors, []);
  assert.deepEqual(config, base());
});

test("numbers are clamped, unknown keys dropped", () => {
  const { config } = validateConfig({ ...base(), gaps: 999, radius: -5, border: 9, fontScale: 9, screensaver: 7, evil: "<script>" });
  assert.equal(config.gaps, 16);
  assert.equal(config.radius, 0);
  assert.equal(config.border, 4);
  assert.equal(config.fontScale, 1.3);
  assert.equal(config.screensaver, 0);
  assert.equal("evil" in config, false);
});

test("unsafe links and markup never survive", () => {
  const { config, errors } = validateConfig({ ...base(), webApps: [
    { id: "x", name: "<img src=x onerror=alert(1)>", url: "https://ok.example/" },
    { id: "y", name: "Bad", url: "javascript:alert(1)" },
    { id: "z", name: "Plain http", url: "http://example.com" },
    { id: "w", name: "Creds", url: "https://user:pass@example.com" },
  ] });
  assert.equal(config.webApps.length, 1);
  assert.equal(config.webApps[0].name.includes("<"), false);
  assert.equal(errors.length, 3);
  assert.equal(safeUrl("data:text/html,hi"), "");
});

test("themes: all 23 Omarchy themes, custom ones need a new id and hex colors", () => {
  assert.equal(THEME_ORDER.length, 23);
  assert.equal(THEME_ORDER.includes("anduril-bluechip"), false);
  const good = { id: "sunset", name: "Sunset", mode: "dark", background: "#101010", foreground: "#eeeeee", accent: "#ff8800",
    red: "#ff4444", green: "#66cc66", yellow: "#ffcc00", blue: "#4488ff", magenta: "#cc66ff", cyan: "#44cccc" };
  const { config, errors } = validateConfig({ ...base(), theme: "sunset", customThemes: [good, { ...good, id: "nord" }, { ...good, id: "bad", background: "red" }] });
  assert.equal(config.theme, "sunset");
  assert.equal(config.customThemes.length, 1);
  assert.equal(errors.length, 2);
  const t = getTheme(config);
  assert.equal(t.custom, true);
  for (const k of PALETTE_KEYS) assert.match(t.colors[k], /^#[0-9a-f]{6}$/, k);
  assert.ok(t.missing.includes("orange") && !t.missing.includes("red"));
  assert.equal(validateConfig({ ...base(), theme: "nope" }).config.theme, "tokyo-night");
});

test("every Omarchy palette is complete and gives CSS variables", () => {
  for (const id of THEME_ORDER) {
    const t = OMARCHY_THEMES[id];
    for (const k of [...REQUIRED_KEYS, "muted", "selection"]) assert.match(t.colors[k], /^#[0-9a-f]{6}$/i, `${id} ${k}`);
    const vars = themeVars({ ...t, id });
    assert.equal(vars["--bg"], t.colors.background);
    assert.equal(Object.values(vars).every((v) => /^#[0-9a-f]{6}$/i.test(v)), true, id);
  }
  const { colors, missing } = completePalette({ background: "#000000", foreground: "#ffffff", accent: "#ff0000", red: "#ff0000", green: "#00ff00", yellow: "#ffff00",
    blue: "#0000ff", magenta: "#ff00ff", cyan: "#00ffff" }, "dark");
  assert.equal(colors.muted.length, 7);
  assert.ok(missing.includes("selection"));
});

test("wallpapers: the theme's own by default, the wordmark when a theme has none", () => {
  const c = base();
  assert.deepEqual(resolveWallpaper(c, getTheme(c)), { kind: "image", file: "tokyo-night-1.webp" });
  assert.deepEqual(resolveWallpaper({ ...c, wallpaper: "logo" }, getTheme(c)), { kind: "logo" });
  assert.deepEqual(resolveWallpaper({ ...c, wallpaper: "photo" }, getTheme(c)), { kind: "photo" });
  assert.equal(validateConfig({ ...c, wallpaper: "../../etc/passwd" }).config.wallpaper, "auto");
  for (const id of THEME_ORDER) for (const w of OMARCHY_THEMES[id].wallpapers) assert.ok(readFileSync(new URL(`../wallpapers/${w.file}`, import.meta.url)).length > 1000, w.file);
});

test("home pages: unknown items dropped, overflow spills to a new page, at most 6 pages", () => {
  const { config } = validateConfig({ ...base(), pages: [["a:terminal", "a:web:gmail", "a:web:nope", "rm -rf", "w:nope", "w:clock"]] });
  assert.deepEqual(config.pages, [["a:terminal", "a:web:gmail", "w:clock"]]);
  const big = Array(5).fill("w:calendar"); // 4x3 each: two fit on a page
  const spilled = validateConfig({ ...base(), pages: [big] }).config.pages;
  assert.deepEqual(spilled.map((p) => p.length), [2, 2, 1]);
  assert.ok(validateConfig({ ...base(), pages: Array(9).fill(["a:notes"]) }).config.pages.length <= 6);
  assert.deepEqual(validateConfig({ ...base(), dock: ["phone", "web:gmail", "nope", "a:notes", "clock", "notes", "snake"] }).config.dock, ["phone", "web:gmail", "clock", "notes", "snake"]);
  for (const p of DEFAULT_PAGES) assert.ok(packPage(p.map(itemSize(base()))).every(Boolean));
});

test("folders: apps and web apps only, on pages and in the dock as f:<id>, bad ones dropped", () => {
  const { config } = validateConfig({ ...base(),
    folders: [{ id: "work", name: "<b>Work</b> stuff that is far too long", items: ["terminal", "web:gmail", "web:nope", "f:games", "rm -rf", "terminal"] },
      { id: "work", name: "Twin", items: [] }, { name: "No Id", items: ["notes"] }, { id: "", name: "" }],
    pages: [["f:work", "f:ghost", "a:notes"]], dock: ["f:work", "f:ghost", "phone", "phone"] });
  assert.deepEqual(config.folders, [{ id: "work", name: "bWork/b stuff th", items: ["terminal", "web:gmail"] }, { id: "no-id", name: "No Id", items: ["notes"] }]);
  assert.deepEqual(config.pages, [["f:work", "a:notes"]]);
  assert.deepEqual(config.dock, ["f:work", "phone"]);
  assert.deepEqual(itemSize(config)("f:work"), [1, 1]);
  // the stock dock is Messages, two folders and Settings, and every stock folder item is real
  assert.deepEqual(base().dock, DEFAULT_DOCK);
  assert.deepEqual(validateConfig(base()).config.folders, DEFAULT_FOLDERS);
  assert.equal(validateConfig({ ...base(), folders: Array(20).fill(0).map((_, i) => ({ id: "f" + i, items: Array(30).fill("notes") })) }).config.folders.length, 12);
});

test("a phone still on the version 2 stock layout gets the new one; a changed layout is kept; version 1 is gone", () => {
  const v2 = { ...base(), version: 2, theme: "nord", dock: ["phone", "messages", "terminal", "notes"],
    pages: [["w:fetch", "w:weather", "a:snake", "a:themes", "a:ai", "a:settings"], ["w:clock", "w:pet", "w:calendar", "w:toggles"],
      ["w:games", "a:mines", "a:bricks", "a:calculator", "a:clock", "w:life", "w:note", "a:weather", "a:webapps", "a:about", "a:web:claude"]] };
  delete v2.folders;
  delete v2.iconStyle;
  const { config } = validateConfig(v2);
  assert.equal(config.version, 3);
  assert.equal(config.theme, "nord");
  assert.deepEqual(config.pages, DEFAULT_PAGES);
  assert.deepEqual(config.dock, DEFAULT_DOCK);
  assert.equal(config.iconStyle, "papercraft");
  const mine = validateConfig({ ...v2, pages: [["a:notes"]], dock: ["notes"] }).config;
  assert.deepEqual([mine.pages, mine.dock], [[["a:notes"]], ["notes"]]);
  // a version 1 config is no longer translated: its old keys are simply dropped
  const v1 = validateConfig({ version: 1, favorites: ["terminal"], workspaces: 4, theme: "nord" }).config;
  assert.equal("favorites" in v1 || "workspaces" in v1, false);
  assert.deepEqual(v1.pages, DEFAULT_PAGES);
});

test("custom widgets: every kind checks its fields", () => {
  const errors = [];
  assert.equal(validateWidget({ id: "t", name: "Hi", kind: "text", text: "<b>hello</b>", size: "2x1" }, errors).text, "bhello/b");
  assert.equal(validateWidget({ id: "c", kind: "countdown", date: "2027-13-45" }, errors), null);
  assert.equal(validateWidget({ id: "c", kind: "countdown", date: "2027-06-01" }, errors).date, "2027-06-01");
  assert.equal(validateWidget({ id: "n", kind: "counter", max: 1e9, value: -4 }, errors).max, 1e6);
  assert.equal(validateWidget({ id: "l", kind: "checklist", items: [] }, errors), null);
  assert.deepEqual(validateWidget({ id: "k", kind: "links", links: [{ label: "x", url: "javascript:alert(1)" }, { label: "ok", url: "https://example.com" }] }, errors).links,
    [{ label: "ok", url: "https://example.com/" }]);
  assert.equal(validateWidget({ id: "a", kind: "ascii", art: "<script>\n /\\_/\\ " }, errors).art.includes("<"), false);
  assert.equal(validateWidget({ id: "p", kind: "progress", value: 50, max: 10 }, errors).value, 10);
  assert.equal(validateWidget({ id: "x", kind: "html" }, errors), null);
  assert.equal(validateWidget({ id: "t", kind: "text", size: "1x1" }, errors).size, "4x1");
  const { config } = validateConfig({ ...base(), widgets: [{ id: "water", kind: "counter", max: 8 }], pages: [["c:water", "c:ghost"]] });
  assert.deepEqual(config.pages, [["c:water"]]);
});

test("AI round trip: prompt contains config, reply JSON is extracted", () => {
  const p = aiPrompt(base(), "make it pink");
  assert.ok(p.includes('"theme": "tokyo-night"') && p.includes("make it pink") && p.includes("catppuccin-latte"));
  assert.ok(p.includes('"f:<folder id>"') && p.includes("iconStyle") && p.includes('"papercraft"'));
  assert.ok(widgetPrompt("a countdown to summer").includes("a countdown to summer"));
  const reply = "Sure!\n```json\n" + JSON.stringify({ ...base(), theme: "rose-pine" }) + "\n```";
  assert.equal(validateConfig(extractJSON(reply)).config.theme, "rose-pine");
  assert.equal(extractJSON("no json here"), null);
  assert.equal(validateConfig(null).errors.length, 1);
});

// ---------------- layout ----------------
test("dwindle tiles a portrait phone like Hyprland", () => {
  const r = { x: 0, y: 0, w: 400, h: 800 };
  assert.deepEqual(dwindle(1, r, 10), [r]);
  const two = dwindle(2, r, 10);
  assert.equal(two[0].w, 400); assert.equal(two[0].h + two[1].h + 10, 800);
  const three = dwindle(3, r, 10);
  assert.equal(three[1].y, three[2].y); // bottom half split side by side
  assert.equal(three[1].w + three[2].w + 10, 400);
});

test("home grid packing: first fit on a 4x6 grid, null when full", () => {
  assert.deepEqual(packPage([[4, 2], [1, 1], [2, 2]]), [{ x: 0, y: 0, w: 4, h: 2 }, { x: 0, y: 2, w: 1, h: 1 }, { x: 1, y: 2, w: 2, h: 2 }]);
  const full = packPage([[4, 3], [4, 3], [1, 1]]);
  assert.equal(full[2], null);
  assert.equal(Object.values(WIDGET_META).every((m) => /^\dx\d$/.test(m.size)), true);
});

test("home pages flow onto the sideways grid", () => {
  assert.deepEqual(homeGrid(390, 844), { cols: 4, rows: 6, land: false });
  assert.deepEqual(homeGrid(844, 390), { cols: 8, rows: 3, land: true });
  assert.deepEqual(homeGrid(1180, 820), { cols: 8, rows: 6, land: true });
  assert.equal(homeGrid(700, 700).land, false); // square: upright
  const size = itemSize(validateConfig({}).config);
  for (const [w, h] of [[844, 390], [932, 430], [667, 375], [1024, 600], [1366, 1024]]) {
    const { cols, rows } = homeGrid(w, h);
    for (const items of DEFAULT_PAGES) {
      const pages = flowPage(items.map(size), cols, rows);
      const seen = pages.flat().map((p) => p.i).sort((a, b) => a - b);
      assert.deepEqual(seen, items.map((_, i) => i), `every item shows once at ${w}x${h}`);
      for (const page of pages) {
        const cells = new Set();
        for (const p of page) {
          assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= cols && p.y + p.h <= rows, "inside the grid");
          for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) {
            assert.ok(!cells.has(x + "," + y), "no overlap");
            cells.add(x + "," + y);
          }
        }
      }
    }
  }
  // the stock first page fits one sideways screen exactly: two 4x2 widgets side by side and the 8 apps below
  const first = flowPage(DEFAULT_PAGES[0].map(size), 8, 3);
  assert.equal(first.length, 1);
  // something taller or wider than the grid is shrunk to it, and order is kept across the extra pages
  assert.deepEqual(flowPage([[4, 6], [1, 1]], 8, 3), [[{ i: 0, x: 0, y: 0, w: 4, h: 3 }, { i: 1, x: 4, y: 0, w: 1, h: 1 }]]);
  assert.equal(flowPage(Array(30).fill([1, 1]), 8, 3).length, 2);
  assert.deepEqual(flowPage([], 8, 3), [[]]);
});

test("fuzzy search matching", () => {
  assert.ok(fuzzyScore("term", "Terminal") < fuzzyScore("term", "Customize theme"));
  assert.equal(fuzzyScore("zzz", "Notes"), Infinity);
  assert.ok(fuzzyScore("sn", "Snake") < fuzzyScore("sn", "Screensaver"));
});

test("calculator", () => {
  assert.equal(evaluate("2+3×4"), 14);
  assert.equal(evaluate("(2+3)×4"), 20);
  assert.equal(evaluate("-3+5"), 2);
  assert.equal(evaluate("10÷4"), 2.5);
  assert.equal(evaluate("0.1+0.2"), 0.3);
  assert.throws(() => evaluate("2+"));
  assert.throws(() => evaluate("alert(1)"));
});

test("scientific calculator (the sideways keypad)", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
  assert.equal(evaluate("2^3^2"), 512); // powers group from the right
  assert.equal(evaluate("-2^2"), -4); // and bind tighter than a minus sign
  assert.equal(evaluate("2^-1"), 0.5);
  assert.equal(evaluate("3!"), 6);
  assert.equal(evaluate("2^3!"), 64);
  assert.equal(evaluate("√(16)+1"), 5);
  near(evaluate("2π"), 2 * Math.PI);
  assert.equal(evaluate("3(4)"), 12);
  assert.equal(evaluate("(1+1)(2+2)"), 8);
  assert.equal(evaluate("sin(30)", { deg: true }), 0.5);
  assert.equal(evaluate("cos(90)", { deg: true }), 0);
  assert.equal(evaluate("2sin(30)", { deg: true }), 1);
  assert.equal(evaluate("sin(30)^2", { deg: true }), 0.25);
  assert.equal(evaluate("sin(π/2)"), 1);
  assert.equal(evaluate("atan(1)", { deg: true }), 45);
  assert.equal(evaluate("ln(e)"), 1);
  assert.equal(evaluate("log(1000)"), 3);
  assert.equal(evaluate("ans×2", { ans: 5 }), 10);
  assert.equal(evaluate("ans"), 0); // no answer yet
  assert.equal(evaluate("7%3"), 1);
  for (const bad of ["tan(90)", "(-1)!", "2.5!", "171!", "sqrt(-1)", "1/0", "foo(2)", "1..2", "sin", "2^", "()", "constructor", "__proto__"])
    assert.throws(() => evaluate(bad, { deg: true }), bad);
});

// ---------------- terminal ----------------
test("terminal commands", () => {
  const c = ctx();
  assert.equal(run("theme nord", c).action.id, "nord");
  assert.equal(run("omarchy-theme-set Rosé Pine", c).action.id, "rose-pine");
  assert.equal(run("omarchy-theme-set rose-pine", c).action.id, "rose-pine");
  assert.equal(run("theme beige", c).action, undefined);
  assert.equal(run("omarchy-theme-next", c).action.type, "theme");
  assert.equal(run("open notes", c).action.id, "notes");
  assert.equal(run("snake", c).action.id, "snake");
  assert.equal(run("set gaps 99", c).action, undefined);
  assert.equal(run("set gaps 4", c).action.value, 4);
  assert.equal(run("set host <b>", c).action, undefined);
  assert.equal(run("bg logo", c).action.value, "logo");
  assert.equal(run("web example.com", c).action.url, "https://example.com/");
  assert.equal(run("web javascript:alert(1)", c).action, undefined);
  assert.ok(run("ask why is the sky blue", c).action.url.startsWith("https://claude.ai/new?q=why%20is"));
  assert.equal(run("reset", c).action, undefined);
  assert.equal(run("reset --yes", c).action.type, "reset");
  assert.equal(run("weather", c).action.id, "weather");
  assert.equal(run("weather", ctx({ weather: ["Lisbon", "☀ 20°"] })).lines.length, 2);
  assert.match(run("nope", c).lines[0].text, /command not found/);
  const ff = run("fastfetch", c).lines;
  assert.equal(ff[0].art, "logo");
  assert.ok(ff[0].lines.length >= 10);
  assert.equal(run("cal", { ...c, now: new Date(2026, 11, 9) }).lines[0].text.trim(), "December 2026");
});

test("terminal tab completion", () => {
  const c = ctx();
  assert.deepEqual(complete("omarchy-theme-se", c), { line: "omarchy-theme-set ", options: [] });
  const r = complete("theme ro", c);
  assert.equal(r.line, "theme rose-pine ");
  const many = complete("theme c", c);
  assert.ok(many.options.includes("catppuccin") && many.options.includes("catppuccin-latte"));
  assert.equal(many.line, "theme catppuccin");
  assert.deepEqual(complete("open calc", c), { line: "open calculator ", options: [] });
  assert.deepEqual(complete("open ca", c).options, ["calculator", "camera"]);
});

// ---------------- icons ----------------
test("app icon colors match Omarchy's own omarchy-theme-icon-palette for every theme", () => {
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/icon-roles.json", import.meta.url), "utf8"));
  let checked = 0;
  for (const [id, roles] of Object.entries(fixture)) {
    const t = OMARCHY_THEMES[id];
    const got = iconRoles(t.colors, t.mode, t.missing);
    for (const [k, v] of Object.entries(roles)) { assert.equal(got[k]?.toLowerCase(), v, `${id} ${k}`); checked++; }
  }
  assert.ok(checked > 200);
});

test("every app has an icon in both styles that renders with no leftover placeholders", () => {
  const roles = iconRoles(OMARCHY_THEMES["tokyo-night"].colors, "dark");
  assert.deepEqual(ICON_STYLES, ["papercraft", "arcade"]);
  for (const style of ICON_STYLES) {
    for (const a of APP_META) {
      assert.ok(ICON_SETS[style][a.icon], `${style} ${a.icon}`);
      const svg = iconSVG(a.icon, roles, style);
      assert.ok(svg.startsWith("<svg") && !svg.includes("{{") && !svg.includes("#888888"), `${style} ${a.icon}`);
    }
  }
  // Omarchy's own apps keep Omarchy's own papercraft drawings; ids inside one icon are unique
  for (const n of ["omarchy", "omarchy-terminal", "omacalc", "omawrite", "omaview"]) assert.equal(ICON_SETS.papercraft[n], PAPERCRAFT[n]);
  for (const [n, svg] of Object.entries(ICON_SETS.papercraft)) {
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, n);
    for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(ref), `${n} uses #${ref}`);
  }
  assert.equal(validateConfig({ ...base(), iconStyle: "neon" }).config.iconStyle, "papercraft");
  assert.equal(validateConfig({ ...base(), iconStyle: "arcade" }).config.iconStyle, "arcade");
});

// ---------------- games ----------------
test("snake: no reversing, eating grows, walls end the game", () => {
  const s = G.snakeNew(15, 20, G.rng(1));
  assert.equal(G.snakeTurn(s, "left"), false); // straight back into itself
  assert.equal(G.snakeTurn(s, "up"), true);
  assert.equal(G.snakeTurn(s, "up"), false); // same way twice
  G.snakeStep(s, G.rng(2));
  assert.deepEqual(s.dir, [0, -1]);
  s.food = [s.body[0][0], s.body[0][1] - 1];
  assert.equal(G.snakeStep(s, G.rng(3)), "eat");
  assert.equal(s.score, 1);
  const len = s.body.length;
  G.snakeStep(s, G.rng(4));
  assert.equal(s.body.length, len + 1);
  let what;
  for (let i = 0; i < 40 && s.alive; i++) { s.food = null; what = G.snakeStep(s, G.rng(5)); }
  assert.equal(what, "dead");
  assert.ok(G.snakeSpeed({ eaten: 100 }) <= 15.5);
});

test("mines: the first tap is always safe and opens an area; flags and chords work", () => {
  for (let seed = 1; seed < 40; seed++) {
    const b = G.minesNew(9, 9, 10);
    G.minesOpen(b, 40, G.rng(seed));
    assert.equal(b.over && !b.won, false, "seed " + seed);
    assert.equal(b.cells.filter((c) => c.mine).length, 10);
    assert.ok(b.cells[40].adj === 0 && b.opened > 1);
  }
  const b = G.minesNew(3, 1, 1);
  b.cells[2].mine = true; b.laid = true;
  b.cells.forEach((c, i) => { c.adj = G.neighbors(b, i).filter((j) => b.cells[j].mine).length; });
  G.minesFlag(b, 2);
  assert.equal(G.minesLeft(b), 0);
  G.minesOpen(b, 0, Math.random);
  assert.equal(b.won, true);
});

test("bricks: levels get taller and tougher; the ball bounces off the right side", () => {
  assert.equal(G.bricksLevel(1).length, 5 * 8);
  assert.ok(G.bricksLevel(3).some((b) => b.hp === 2));
  assert.ok(G.bricksLevel(9).every((b) => b.r < 9));
  assert.equal(G.hitBox(5, 12, 3, 0, 0, 100, 10), "y");
  assert.equal(G.hitBox(102, 5, 3, 0, 0, 100, 10), "x");
  assert.equal(G.hitBox(200, 200, 3, 0, 0, 100, 10), null);
});

// ---------------- web app icons ----------------
test("Google's apps and YouTube get drawn icons in both styles; other sites keep their own", () => {
  const roles = iconRoles(OMARCHY_THEMES["tokyo-night"].colors, "dark");
  const google = DEFAULT_CONFIG.folders.find((f) => f.id === "google").items.map((it) => DEFAULT_CONFIG.webApps.find((a) => "web:" + a.id === it));
  assert.equal(google.length, 9);
  for (const a of google) {
    const name = drawnWebIcon(a.url);
    assert.match(name, /^g-/, a.url);
    for (const style of ICON_STYLES) {
      assert.ok(ICON_SETS[style][name], `${style} ${name}`);
      const svg = iconSVG(name, roles, style);
      assert.ok(svg.startsWith("<svg") && !svg.includes("{{") && !svg.includes("#888888"), `${style} ${name}`);
    }
  }
  for (const [url, want] of [["https://www.youtube.com/watch?v=x", "g-youtube"], ["https://youtu.be/x", "g-youtube"], ["https://docs.google.com/spreadsheets/d/1", "g-sheets"],
    ["https://docs.google.com/presentation/", "g-slides"], ["https://docs.google.com/document/d/1", "g-docs"], ["https://www.google.com/maps/place/x", "g-maps"],
    ["https://gemini.google.com/app", "g-gemini"], ["https://claude.ai/", ""], ["https://music.youtube.com/", ""], ["https://www.google.com/", ""],
    ["http://mail.google.com/", ""], ["https://mail.google.com.evil.example/", ""], ["not a url", ""]]) assert.equal(drawnWebIcon(url), want, url);
  for (const n of Object.keys(ICON_SETS.papercraft).filter((k) => k.startsWith("g-"))) assert.ok(ICON_SETS.arcade[n], "arcade " + n);
  assert.deepEqual(WEB_ICON_STYLES, ["themed", "original"]);
  assert.equal(DEFAULT_CONFIG.webIcons, "themed");
  assert.equal(validateConfig({ ...base(), webIcons: "original" }).config.webIcons, "original");
  assert.equal(validateConfig({ ...base(), webIcons: "<b>" }).config.webIcons, "themed");
  assert.ok(aiPrompt(base(), "").includes("webIcons"));
});

// ---------------- device name ----------------
test("the phone's model: exact when its screen is its own, a pick when a size is shared", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
  const air = detectDevice({ ua: iphone, w: 420, h: 912, dpr: 3 });
  assert.deepEqual(air, { name: "iPhone Air", exact: true, choices: [], size: "iPhone Air" });
  assert.equal(detectDevice({ ua: iphone, w: 912, h: 420, dpr: 3 }).name, "iPhone Air"); // turned sideways
  const pro = detectDevice({ ua: iphone, w: 402, h: 874, dpr: 3 });
  assert.equal(pro.exact, false);
  assert.equal(pro.name, "iPhone 6.3-inch");
  assert.ok(pro.choices.includes("iPhone 17 Pro") && pro.choices.includes("iPhone 17") && pro.choices.includes("iPhone 16 Pro"));
  assert.equal(detectDevice({ ua: iphone, w: 402, h: 874, dpr: 3, picked: "iPhone 17 Pro" }).name, "iPhone 17 Pro");
  assert.equal(detectDevice({ ua: iphone, w: 402, h: 874, dpr: 3, picked: "<script>" }).name, "iPhone 6.3-inch");
  assert.equal(detectDevice({ ua: iphone, w: 440, h: 956, dpr: 3 }).choices[0], "iPhone 18 Pro Max");
  assert.equal(detectDevice({ ua: iphone, w: 375, h: 667, dpr: 2 }).size, "iPhone 4.7-inch");
  assert.equal(detectDevice({ ua: iphone, w: 414, h: 896, dpr: 2 }).choices.join(), "iPhone 11,iPhone XR");
  assert.equal(detectDevice({ ua: iphone, w: 999, h: 999, dpr: 3 }).name, "iPhone");
  // every screen is a distinct size and every model is listed once
  assert.equal(new Set(IPHONE_SCREENS.map((s) => s.slice(0, 3).join("x"))).size, IPHONE_SCREENS.length);
  assert.equal(ALL_IPHONES.length, IPHONE_SCREENS.reduce((n, s) => n + s[4].length, 0));
  // iPad (iPadOS asks for desktop sites), Android
  assert.equal(detectDevice({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", touch: 5, w: 820, h: 1180, dpr: 2 }).name, "iPad");
  assert.equal(detectDevice({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", touch: 0 }).name, "Mac");
  const chrome = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
  assert.equal(detectDevice({ ua: chrome }).name, "Android phone");
  assert.equal(detectDevice({ ua: chrome, model: "Pixel 9 Pro" }).name, "Pixel 9 Pro");
  assert.equal(detectDevice({ ua: chrome, model: "SM-S928U" }).name, "Samsung SM-S928U");
  assert.equal(androidModelFromUA("Mozilla/5.0 (Linux; Android 14; SM-S921B Build/UP1A.231005.007) AppleWebKit/537.36"), "SM-S921B");
  assert.equal(androidModelFromUA("Mozilla/5.0 (Linux; Android 15; Pixel 8a) AppleWebKit/537.36"), "Pixel 8a");
  assert.equal(androidModelFromUA("Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0"), "");
  assert.equal(androidModelFromUA(chrome), "");
});

test("activity: honest measures, formats and the process list", () => {
  // busy: the larger of timer lag and missed frames; nothing measured is 0
  assert.equal(M.busyShare(), 0);
  assert.equal(M.busyShare({ lagMs: 100, windowMs: 1000 }), 0.1);
  assert.equal(M.busyShare({ lagMs: 0, windowMs: 1000, frames: 30, expected: 60 }), 0.5);
  assert.equal(M.busyShare({ lagMs: 5000, windowMs: 1000 }), 1);
  assert.equal(M.busyShare({ frames: 70, expected: 60 }), 0);
  assert.equal(M.refreshRate(119), 120);
  assert.equal(M.refreshRate(58), 60);
  assert.equal(M.refreshRate(0), 60);
  // graph tops are round and never below the floor
  assert.equal(M.niceMax(0, 50), 50);
  assert.equal(M.niceMax(42, 50), 50);
  assert.equal(M.niceMax(48, 50), 100);
  assert.equal(M.niceMax(130, 50), 200);
  assert.equal(M.meterCells(0, 10), 0);
  assert.equal(M.meterCells(0.001, 10), 1);
  assert.equal(M.meterCells(1, 10), 10);
  assert.equal(M.fmtBytes(0), "0B");
  assert.equal(M.fmtBytes(1536), "1.5K");
  assert.equal(M.fmtBytes(250 * 1024 * 1024), "250M");
  assert.equal(M.fmtCount(1234), "1.2k");
  assert.equal(M.fmtAge(45000), "45s");
  assert.equal(M.fmtAge(12 * 60000), "12m");
  assert.equal(M.fmtAge(3 * 3600000 + 4 * 60000), "3h4m");
  assert.equal(M.fmtAge(2 * 86400000), "2d");
  const h = M.history(3);
  for (const v of [1, 5, null, 2]) h.push(v);
  assert.deepEqual(h.values(), [5, null, 2]);
  assert.equal(h.max(), 5);
  const fake = { length: 2, key: (i) => ["a", "bb"][i], getItem: (k) => ({ a: "xyz", bb: "" })[k] };
  assert.equal(M.localBytes(fake), (1 + 3 + 2) * 2);
  // the shell is pid 1 and always first; windows sort by the chosen column
  const now = 1_000_000;
  const wins = [{ wid: "w2", pid: 1002, name: "Terminal", ws: 1, opened: now - 60000, nodes: 50 },
    { wid: "w5", pid: 1005, name: "Activity", ws: 2, opened: now - 1000, nodes: 300 }];
  const rows = M.procRows(wins, { now, started: now - 7200000, shellNodes: 900, sort: "nodes" });
  assert.deepEqual(rows.map((r) => r.name), ["omash", "Activity", "Terminal"]);
  assert.equal(rows[0].pid, 1);
  assert.equal(rows[0].wid, null);
  assert.equal(rows[2].age, 60000);
  assert.deepEqual(M.procRows(wins, { now, sort: "age" }).map((r) => r.pid), [1, 1002, 1005]);
});

test("terminal: top lists real windows, btop and htop open Activity", () => {
  const now = new Date(1_000_000);
  const out = run("top", ctx({ now, uptime: "2h 5m", running: [{ id: "notes", name: "Notes", pid: 1003, ws: 2, opened: 1_000_000 - 125000 }] }));
  const text = out.lines.map((l) => l.text ?? l.t ?? JSON.stringify(l)).join("\n");
  assert.match(text, /PID\s+WS\s+AGE\s+COMMAND/);
  assert.match(text, /1003\s+2\s+2m\s+Notes/);
  assert.match(text, /omash/);
  assert.doesNotMatch(text, /CPU%/);
  for (const cmd of ["btop", "htop"]) assert.deepEqual(run(cmd, ctx()).action, { type: "open", id: "activity" });
});
