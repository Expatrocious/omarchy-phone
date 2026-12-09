import { test } from "node:test";
import assert from "node:assert/strict";
import { validateConfig, DEFAULT_CONFIG, aiPrompt, extractJSON, safeUrl } from "../js/config.js";
import { dwindle, fuzzyScore } from "../js/layout.js";
import { evaluate } from "../js/calc.js";
import { run } from "../js/terminal.js";

const base = () => JSON.parse(JSON.stringify(DEFAULT_CONFIG));

test("default config validates to itself", () => {
  const { config, errors } = validateConfig(base());
  assert.deepEqual(errors, []);
  assert.deepEqual(config, base());
});

test("numbers are clamped, unknown keys dropped", () => {
  const { config } = validateConfig({ ...base(), gaps: 999, radius: -5, fontScale: 9, workspaces: 2, evil: "<script>" });
  assert.equal(config.gaps, 24);
  assert.equal(config.radius, 0);
  assert.equal(config.fontScale, 1.3);
  assert.equal(config.workspaces, 3);
  assert.equal("evil" in config, false);
});

test("unsafe links and markup never survive", () => {
  const { config, errors } = validateConfig({ ...base(), webApps: [
    { id: "x", name: "<img src=x onerror=alert(1)>", url: "https://ok.example/" },
    { id: "y", name: "Bad", url: "javascript:alert(1)" },
    { id: "z", name: "Plain http", url: "http://example.com" },
  ] });
  assert.equal(config.webApps.length, 1);
  assert.equal(config.webApps[0].name.includes("<"), false);
  assert.equal(errors.length, 2);
  assert.equal(safeUrl("data:text/html,hi"), "");
});

test("custom themes need a fresh id and hex colors", () => {
  const good = { id: "sunset", name: "Sunset", bg: "#101010", surface: "#202020", fg: "#eeeeee", muted: "#888888", accent: "#ff8800", alt: "#cc66ff", green: "#66cc66", red: "#ff4444", yellow: "#ffcc00" };
  const { config, errors } = validateConfig({ ...base(), theme: "sunset", customThemes: [good, { ...good, id: "nord" }, { ...good, id: "bad", bg: "red" }] });
  assert.equal(config.theme, "sunset");
  assert.equal(config.customThemes.length, 1);
  assert.equal(errors.length, 2);
});

test("favorites only keep real apps", () => {
  const { config } = validateConfig({ ...base(), favorites: ["terminal", "web:gmail", "web:nope", "rm -rf"] });
  assert.deepEqual(config.favorites, ["terminal", "web:gmail"]);
});

test("AI round trip: prompt contains config, reply JSON is extracted", () => {
  const p = aiPrompt(base(), "make it pink");
  assert.ok(p.includes('"theme": "tokyo-night"') && p.includes("make it pink"));
  const reply = "Sure!\n```json\n" + JSON.stringify({ ...base(), theme: "rose-pine" }) + "\n```";
  assert.equal(validateConfig(extractJSON(reply)).config.theme, "rose-pine");
  assert.equal(extractJSON("no json here"), null);
});

test("dwindle tiles a portrait phone like Hyprland", () => {
  const r = { x: 0, y: 0, w: 400, h: 800 };
  assert.deepEqual(dwindle(1, r, 10), [r]);
  const two = dwindle(2, r, 10);
  assert.equal(two[0].w, 400); assert.equal(two[0].h + two[1].h + 10, 800);
  const three = dwindle(3, r, 10);
  assert.equal(three[1].y, three[2].y); // bottom half split side by side
  assert.equal(three[1].w + three[2].w + 10, 400);
});

test("fuzzy launcher matching", () => {
  assert.ok(fuzzyScore("term", "Terminal") < fuzzyScore("term", "Customize theme"));
  assert.equal(fuzzyScore("zzz", "Notes"), Infinity);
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

test("terminal commands", () => {
  const ctx = { config: base(), apps: [{ id: "notes", name: "Notes" }] };
  assert.equal(run("theme nord", ctx).action.value, "nord");
  assert.equal(run("omarchy-theme-set Rosé Pine", ctx).action.value, "rose-pine");
  assert.equal(run("open notes", ctx).action.id, "notes");
  assert.equal(run("set gaps 99", ctx).action, undefined);
  assert.equal(run("set gaps 4", ctx).action.value, 4);
  assert.equal(run("web example.com", ctx).action.url, "https://example.com/");
  assert.equal(run("web javascript:alert(1)", ctx).action, undefined);
  assert.equal(run("reset", ctx).action, undefined);
  assert.equal(run("reset --yes", ctx).action.type, "reset");
  assert.match(run("nope", ctx).lines[0].text, /command not found/);
  assert.ok(run("fastfetch", ctx).lines.length >= 6);
});
