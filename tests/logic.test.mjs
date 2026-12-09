// Logic tests: everything that doesn't need a browser. Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateConfig, validateWidget, DEFAULT_CONFIG, DEFAULT_PAGES, aiPrompt, widgetPrompt, extractJSON, safeUrl, itemSize } from "../js/config.js";
import { dwindle, fuzzyScore, packPage } from "../js/layout.js";
import { evaluate } from "../js/calc.js";
import { run, complete } from "../js/terminal.js";
import { allThemes, getTheme, completePalette, resolveWallpaper, themeVars, REQUIRED_KEYS, PALETTE_KEYS } from "../js/themes.js";
import { OMARCHY_THEMES, THEME_ORDER } from "../js/omarchy-themes.js";
import { iconRoles } from "../js/icon-palette.js";
import { ICON_TEMPLATES, iconSVG } from "../js/pixel-icons.js";
import { APP_META, WIDGET_META } from "../js/catalog.js";
import * as G from "../js/games-core.js";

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

test("a v1 config migrates: favorites become a page, the old look is dropped", () => {
  const v1 = { version: 1, theme: "jade", radius: 12, gaps: 10, border: 3, workspaces: 4, favorites: ["terminal", "web:gmail", "web:nope"], user: "sam",
    customThemes: [{ id: "sunset", name: "Sunset", bg: "#101010", surface: "#202020", fg: "#eeeeee", muted: "#888888", accent: "#ff8800", alt: "#cc66ff", green: "#66cc66", red: "#ff4444", yellow: "#ffcc00" }],
    webApps: base().webApps };
  const { config } = validateConfig(v1);
  assert.equal(config.version, 2);
  assert.equal(config.theme, "jade-horse");
  assert.equal(config.radius, 0);
  assert.equal(config.user, "sam");
  assert.deepEqual(config.pages[config.pages.length - 1], ["a:terminal", "a:web:gmail"]);
  assert.equal(config.customThemes[0].id, "sunset");
  assert.equal("favorites" in config || "workspaces" in config, false);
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
  assert.deepEqual(complete("open ca", c), { line: "open calculator ", options: [] });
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

test("every app has an icon that renders with no leftover placeholders", () => {
  const roles = iconRoles(OMARCHY_THEMES["tokyo-night"].colors, "dark");
  for (const a of APP_META) {
    assert.ok(ICON_TEMPLATES[a.icon], a.icon);
    const svg = iconSVG(a.icon, roles);
    assert.ok(svg.startsWith("<svg") && !svg.includes("{{"), a.icon);
  }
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
