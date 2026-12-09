// End-to-end check: serves the app, drives headless Chromium over the DevTools protocol at phone sizes,
// walks through every app and overlay, and fails on any page error. Screenshots are optional.
//   node tools/e2e.mjs [--shots DIR] [--viewports 375x553,375x667,390x844,430x932] [--only name,name]
// Needs Node 22+ (global WebSocket) and a Chromium/Chrome binary (CHROME=/path to pick one).
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith("--") ? [...a, [v.slice(2), all[i + 1]?.startsWith("--") ? true : all[i + 1] ?? true]] : a), []));
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const VIEWPORTS = String(args.viewports || "375x553,375x667,390x844,430x932").split(",").map((v) => v.split("x").map(Number));
const ONLY = args.only ? new Set(String(args.only).split(",")) : null;
const SHOTS = typeof args.shots === "string" ? path.resolve(args.shots) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- static server ----------
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain" };
const served = [], overrides = new Map(); // overrides: path -> body, to stage a new release
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  if (overrides.has(p)) { served.push([p, 200]); res.writeHead(200, { "content-type": MIME[path.extname(p)], "cache-control": "no-store" }); return res.end(overrides.get(p)); }
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    served.push([p, err ? 404 : 200]);
    if (err) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

// ---------- browser ----------
const profile = fs.mkdtempSync(path.join(SHOTS || os.tmpdir(), "e2e-profile-"));
const bin = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome-stable"].find((b) => fs.existsSync(b));
const chrome = spawn(bin, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--disable-extensions", "--disable-sync", "--disable-background-networking", "--mute-audio", "--hide-scrollbars", "--force-color-profile=srgb",
  "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "about:blank"],
{ stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((resolve, reject) => {
  let buf = "";
  chrome.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) resolve(m[1]); });
  setTimeout(() => reject(new Error("Chromium did not start:\n" + buf.slice(-800))), 20000);
});
const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map(), listeners = new Set();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
  else for (const f of listeners) f(m);
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

let failures = 0, warnings = 0;
const ok = (cond, what) => { if (cond) console.log("  ok   " + what); else { failures++; console.log("  FAIL " + what); } };
const warn = (what) => { warnings++; console.log("  warn " + what); };

async function session([W, H]) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  const errors = [];
  const onMsg = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(m.params.type)) errors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
      const u = m.params.entry.url || "";
      if (!u || u.startsWith(BASE)) errors.push("log: " + m.params.entry.text + " " + u);
    }
  };
  listeners.add(onMsg);
  await S("Page.enable");
  await S("Runtime.enable");
  await S("Log.enable");
  await S("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true });
  await S("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await S("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" });
  const js = async (expr) => {
    const r = await S("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await sleep(60);
    const { data } = await S("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, `${W}x${H}-${name}.png`), Buffer.from(data, "base64"));
  };
  const until = async (expr, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(`return !!(${expr})`)) return true; await sleep(60); } return false; };
  const touchSwipe = async (x0, y0, x1, y1) => {
    await S("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 6; i++) await S("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 6, y: y0 + ((y1 - y0) * i) / 6 }] });
    await S("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  return { S, js, shot, until, errors, touchSwipe, close: async () => { listeners.delete(onMsg); await send("Target.disposeBrowserContext", { browserContextId }); } };
}

const STEPS = [
  ["boot", async ({ js, until, shot }) => {
    ok(await until("window.omaphone && !document.querySelector('#boot')", 6000), "boots and the splash goes away");
    await js("await document.fonts.ready");
    ok(await js("return document.fonts.check('13px JBM')"), "JetBrains Mono loaded");
    ok(await js("return document.querySelectorAll('.page').length === 3"), "three home pages");
    ok(await js("return document.querySelectorAll('.page[data-page=\"0\"] .home-item').length === 10"), "page 1 has its ten items");
    ok(await js("return !!document.querySelector('#bar-menu svg') && /\\d:\\d\\d/.test(document.querySelector('#bar-clock .bt').textContent) && !!document.querySelector('#bar-r .ic')"),
      "status bar: the Omarchy icon, the time and the status icons");
    ok(await js("return document.querySelectorAll('#dock .tile').length === 4 && document.querySelectorAll('#dock .folder .mini-ic').length >= 6"), "dock: Messages, two folders with their icons, Settings");
    ok(await js("return [...document.querySelectorAll('img[data-icon]')].every((i) => i.complete && i.naturalWidth > 0)"), "every app icon renders");
    ok(await js("return decodeURIComponent(document.querySelector('img[data-icon=\"omarchy-terminal\"]').src).includes('linearGradient')"), "icons are Omarchy's papercraft set by default");
    ok(await js("const s = document.getElementById('search').getBoundingClientRect(), d = document.getElementById('dots').getBoundingClientRect(), k = document.getElementById('dock').getBoundingClientRect(); return s.bottom <= d.top + 1 && d.bottom <= k.top + 1 && s.height > 0"),
      "the search pill sits above the page dots, the dock below them");
    ok(await js("return document.documentElement.scrollWidth <= innerWidth"), "nothing overflows sideways");
    await sleep(1200);
    await shot("home1");
  }],
  ["pages", async ({ js, shot }) => {
    for (const i of [1, 2]) {
      await js(`document.getElementById('pages').scrollTo({ left: ${i} * innerWidth, behavior: 'instant' })`);
      await sleep(400);
      await shot("home" + (i + 1));
    }
    const clipped = await js(`return [...document.querySelectorAll('.widget')].filter((w) => { const c = w.querySelector(':scope > :not(.w-t):not(.ed)'); return c && c.scrollHeight > c.clientHeight + 2; }).map((w) => w.className)`);
    if (clipped.length) warn("widgets with clipped content: " + clipped.join(", "));
    await js("document.getElementById('pages').scrollTo({ left: 0, behavior: 'instant' })");
  }],
  ["menu", async ({ js, shot }) => {
    await js("document.getElementById('bar-menu').click()");
    await sleep(250);
    ok(await js("return document.querySelectorAll('.menu-item').length >= 7"), "Omarchy menu lists its entries");
    await shot("menu");
    await js("[...document.querySelectorAll('.menu-item')].find((b) => b.textContent.includes('Style')).click()");
    await sleep(200);
    ok(await js("return document.querySelector('.menu-head').textContent.includes('Style')"), "menu opens a submenu");
    await js("omaphone.closeOverlays()");
  }],
  ["drawer", async ({ js, shot }) => {
    await js("document.getElementById('search').click() || omaphone.openDrawer()");
    await sleep(300);
    await shot("drawer");
    await js("const i = document.querySelector('.drawer-in'); i.value = 'sna'; i.dispatchEvent(new Event('input'))");
    await sleep(100);
    ok(await js("return document.querySelector('.result')?.textContent.includes('Snake')"), "search finds Snake");
    await shot("drawer-search");
    await js("omaphone.closeOverlays()");
  }],
  ["folders", async ({ js, shot }) => {
    await js("document.querySelector('#dock .folder[data-folder=\"games\"]').click()");
    await sleep(300);
    ok(await js("return document.querySelectorAll('.folder-panel .folder-grid .tile').length === 3"), "the Games folder opens with its three games");
    await shot("folder");
    await js("document.querySelector('.folder-panel .folder-h .icon-btn').click()");
    await sleep(200);
    await js("const r = [...document.querySelectorAll('.pick-row')].find((l) => l.textContent.includes('Calculator')); r.querySelector('input').click()");
    ok(await js("return omaphone.config.folders.find((f) => f.id === 'games').items.includes('calculator')"), "a folder takes another app");
    await shot("folder-edit");
    await js("const r = [...document.querySelectorAll('.pick-row')].find((l) => l.textContent.includes('Calculator')); r.querySelector('input').click()");
    ok(await js("return !omaphone.config.folders.find((f) => f.id === 'games').items.includes('calculator')"), "and gives it back");
    await js("omaphone.closeOverlays(); omaphone.editHome(true)");
    await sleep(200);
    await js("document.getElementById('edit-folder').click()");
    await sleep(300);
    const id = await js("return omaphone.config.folders.at(-1).id");
    ok(await js(`return omaphone.config.folders.length === 3 && omaphone.config.pages.some((p) => p.includes('f:${id}')) && !!document.querySelector('.folder-panel .pick-row')`), "+ folder adds a new folder to home and opens it to fill");
    await js("[...document.querySelectorAll('.folder-panel .chip')].find((b) => b.textContent === 'delete folder').click()");
    await sleep(250);
    await js("[...document.querySelectorAll('.sheet-panel .btn')].find((b) => b.textContent === 'delete').click()");
    await sleep(250);
    ok(await js(`return omaphone.config.folders.length === 2 && !omaphone.config.pages.some((p) => p.includes('f:${id}'))`), "deleting a folder takes it off home too");
    await js("omaphone.editHome(false)");
  }],
  ["shade", async ({ js, shot }) => {
    await js("document.getElementById('bar-clock').click()");
    await sleep(300);
    ok(await js("return document.querySelectorAll('.qs').length === 6"), "quick settings show six tiles");
    await shot("shade");
    await js("omaphone.closeOverlays()");
  }],
  ["terminal", async ({ js, shot }) => {
    await js("omaphone.openApp('terminal')");
    await sleep(400);
    ok(await js("return !!document.querySelector('.term-out .tl-fetch svg') && document.querySelector('.term-out').textContent.includes('Omarchy')"), "terminal starts with fastfetch and the logo");
    await js("const i = document.querySelector('.term-input'); i.value = 'help'; i.form.requestSubmit()");
    await sleep(120);
    ok(await js("return document.querySelector('.term-out').textContent.includes('Commands')"), "help lists commands");
    await js("const i = document.querySelector('.term-input'); i.value = 'clear'; i.form.requestSubmit(); i.value = 'fastfetch'; i.form.requestSubmit(); i.blur()");
    await sleep(150);
    ok(await js("return omaphone.state.cur === 0 && omaphone.state.spaces[0].wins[0].app === 'terminal' && document.getElementById('phone').classList.contains('in-app')"), "the terminal is in workspace 1, on screen");
    await shot("terminal");
  }],
  ["activity", async ({ js, shot, until }) => {
    await js("omaphone.openApp('notes'); omaphone.openApp('activity')");
    const A = `document.querySelector('.win[data-app="activity"]:not(.away)')`;
    ok(await until(`${A} && ${A}.querySelectorAll('.act-pr').length >= 3`, 4000), "Activity lists the shell and the open apps");
    ok(await until(`/busy \\d+%/.test(${A}.querySelector('.act-stats').textContent)`, 5000), "Activity measures how busy the app is");
    ok(await until(`/ping \\d+ms/.test(${A}.querySelectorAll('.act-stats')[1].textContent)`, 8000), "Activity pings the server");
    ok(await js(`const c = ${A}.querySelector('.act-graph'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n > 40`), "the cpu graph draws dots");
    ok(await js(`return [...${A}.querySelectorAll('.act-meter')].some((c) => c.width > 0)`), "memory meters are drawn");
    await js(`[...${A}.querySelectorAll('.act-pr')].find((b) => b.textContent.includes('Notes')).click()`);
    await sleep(60);
    await sleep(2500);
    await shot("activity");
    await js("omaphone.setTheme('catppuccin-latte')");
    await sleep(400);
    await shot("activity-light");
    await js("omaphone.setTheme('tokyo-night')");
    await js("omaphone.openApp('clock', { split: true })");
    await sleep(1200);
    ok(await js(`return ${A}.querySelector('.act').scrollWidth <= ${A}.querySelector('.act').clientWidth + 1`), "Activity fits beside another app");
    await shot("activity-split");
    await js("omaphone.state.spaces.flatMap((s) => s.wins).filter((w) => w.app === 'clock').forEach((w) => omaphone.shell.kill(w.id))");
    await sleep(200);
    await js(`${A}.querySelector('.act-kill').click()`);
    ok(await until("!omaphone.state.spaces.some((s) => s.wins.some((w) => w.app === 'notes'))", 2000), "kill closes the picked app");
    await js("omaphone.openApp('terminal')");
    await sleep(200);
    await js("const i = document.querySelector('.term-input'); i.value = 'btop'; i.form.requestSubmit()");
    ok(await until(`document.querySelector('.win[data-app="activity"]:not(.away)')`, 2000), "btop in the terminal opens Activity");
    await js("omaphone.state.spaces.flatMap((s) => s.wins).filter((w) => w.app === 'activity').forEach((w) => omaphone.shell.kill(w.id))");
  }],
  ["apps", async ({ js, shot }) => {
    for (const id of ["notes", "calculator", "clock", "weather", "messages", "themes", "settings", "webapps", "ai", "about"]) {
      await js(`omaphone.openApp('${id}')`);
      await sleep(id === "themes" ? 700 : 350);
      ok(await js(`const w = document.querySelector('.win[data-app="${id}"]:not(.away)'); return !!w && w.querySelector('.win-body').children.length > 0`), `${id} opens`);
      if (id === "calculator") {
        await js("for (const k of ['1','2','×','3','=']) [...document.querySelectorAll('.calc-pad .key')].find((b) => b.textContent === k).click()");
        ok(await js("return document.querySelector('.calc-res').textContent === '36'"), "calculator: 12×3 = 36");
      }
      await shot(id);
    }
    ok(await js("return omaphone.state.spaces.length === 9"), "nine workspaces at most");
  }],
  ["phone", async ({ js, shot }) => {
    await js("omaphone.openApp('phone')");
    await sleep(350);
    const tab = (name) => js(`[...document.querySelectorAll('.win[data-app="phone"] .ph-tab')].find((b) => b.textContent === '${name}').click()`);
    await tab("Keypad");
    await js("for (const k of ['5','5','5','0','1','2','3']) [...document.querySelectorAll('.dial-k')].find((b) => b.querySelector('b').textContent === k).click()");
    ok(await js("return document.querySelector('.dial-num').value === '5550123'"), "keypad types a number");
    await shot("phone-keypad");
    await tab("Contacts");
    await js("document.querySelector('.ct-bar .icon-btn').click()");
    await sleep(150);
    await js("const f = document.querySelectorAll('.ct-edit .field'); f[0].value = 'Sam Example'; f[1].value = '555 0123'; [...document.querySelectorAll('.ct-edit .btn')].find((b) => b.textContent.includes('Save')).click()");
    await sleep(150);
    ok(await js("return JSON.parse(localStorage.getItem('omaphone.contacts')).length === 1 && document.querySelector('.ct-name').textContent === 'Sam Example'"), "a new contact is saved and shown");
    await js("[...document.querySelectorAll('.ct-act')].find((b) => b.textContent.includes('Favorite')).click()");
    await sleep(100);
    await shot("contact");
    await tab("Favorites");
    ok(await js("return document.querySelectorAll('.fav').length === 1"), "the favorite shows under Favorites");
    await shot("phone-favorites");
    await tab("Keypad");
    await js("for (const k of ['5','5','5','0','1','2','3']) [...document.querySelectorAll('.dial-k')].find((b) => b.querySelector('b').textContent === k).click()");
    ok(await js("return document.querySelector('.dial-who').textContent === 'Sam Example'"), "the keypad shows whose number it is");
    await js("omaphone.openApp('contacts')");
    await sleep(300);
    ok(await js("return document.querySelectorAll('.win[data-app=\"contacts\"] .ct-row').length === 1"), "Contacts opens on the list");
    await shot("contacts");
    await js("localStorage.removeItem('omaphone.contacts'); localStorage.removeItem('omaphone.phoneTab')");
  }],
  ["camera", async ({ js, shot, until }) => {
    await js("omaphone.openApp('camera')");
    ok(await until("document.querySelector('.cam-v')?.videoWidth > 0", 8000), "the camera shows a picture");
    await js("document.querySelector('.cam-shutter').click()");
    ok(await until("document.querySelector('.cam-thumb img')", 5000), "a photo is taken and saved");
    await shot("camera");
    await js("omaphone.switchTo(-1)");
    ok(await until("!document.querySelector('.cam-v').srcObject", 3000), "the camera turns off when it's not on screen");
    await js("omaphone.openApp('photos')");
    ok(await until("document.querySelector('.ph-cell img')?.naturalWidth > 0", 4000), "Photos shows the photo");
    await js("document.querySelector('.ph-cell').click()");
    await sleep(300);
    ok(await js("return document.querySelector('.ph-one img').naturalWidth > 0"), "a photo opens large");
    await shot("photos");
  }],
  ["games", async ({ js, shot }) => {
    await js("omaphone.openApp('snake')");
    await sleep(400);
    await js("document.querySelector('.win[data-app=snake] .game-stage').click()");
    await sleep(1500);
    await shot("snake");
    await js("omaphone.openApp('mines')");
    await sleep(300);
    await js("const g = document.querySelector('.mines-grid'); const c = g.children[40]; c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); c.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))");
    await sleep(200);
    ok(await js("return document.querySelectorAll('.mc.open').length > 1"), "mines: first tap opens a safe area");
    await shot("mines");
    await js("omaphone.openApp('bricks')");
    await sleep(500);
    await shot("bricks");
  }],
  ["tiling", async ({ js, shot }) => {
    await js("for (const s of [...omaphone.state.spaces]) for (const w of [...s.wins]) w.el.querySelector('.win-x').click()");
    await sleep(300);
    ok(await js("return omaphone.state.spaces.length === 0 && omaphone.state.cur === -1 && !document.getElementById('phone').classList.contains('in-app')"), "closing every window goes home");
    await js("omaphone.openApp('terminal'); omaphone.openApp('notes', { split: true }); omaphone.openApp('calculator', { split: true })");
    await sleep(400);
    const r = await js("return [...document.querySelectorAll('.win:not(.away)')].map((w) => w.getBoundingClientRect().toJSON())");
    const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    ok(r.length === 3 && !overlap(r[0], r[1]) && !overlap(r[0], r[2]) && !overlap(r[1], r[2]), "three tiled windows share one workspace without overlapping");
    await shot("tiling");
    await js("omaphone.openSwitcher()");
    await sleep(300);
    await shot("switcher");
    await js("omaphone.closeOverlays()");
  }],
  ["themes", async ({ js, shot }) => {
    await js("omaphone.switchTo(-1)");
    for (const t of ["catppuccin-latte", "gruvbox", "rose-pine", "matte-black"]) {
      await js(`omaphone.setTheme('${t}')`);
      await sleep(700);
      await shot("theme-" + t);
    }
    ok(await js("return getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().length > 0"), "theme variables set");
    const icon = "return document.querySelector('#pages img[data-icon=\"omarchy-terminal\"]').src";
    const paper = await js(icon);
    await js("omaphone.shell.setConfig({ iconStyle: 'arcade' })");
    await sleep(300);
    ok((await js(icon)) !== paper && await js("return [...document.querySelectorAll('img[data-icon]')].every((i) => i.complete && i.naturalWidth > 0)"), "Settings can switch every icon to the arcade style");
    await shot("icons-arcade");
    await js("omaphone.shell.setConfig({ iconStyle: 'papercraft' })");
    await sleep(200);
    ok((await js(icon)) === paper, "and back to papercraft");
    await js("omaphone.shell.setWallpaper('logo')");
    await sleep(300);
    await shot("wallpaper-logo");
    await js("omaphone.setTheme('tokyo-night'); omaphone.shell.setWallpaper('auto')");
  }],
  ["edit", async ({ js, shot }) => {
    await js("omaphone.editHome(true)");
    await sleep(300);
    ok(await js("return document.querySelectorAll('.ed').length > 0"), "edit mode shows move/remove controls");
    await shot("edit");
    await js("omaphone.editHome(false); omaphone.widgetSheet()");
    await sleep(300);
    await shot("widgets");
    await js("omaphone.closeOverlays()");
  }],
  ["lock", async ({ js, shot }) => {
    await js("omaphone.notify('Timer done', 'Your 5 minute timer is up.', { app: 'clock' })");
    await sleep(600);
    await shot("banner");
    await js("omaphone.showLock()");
    await sleep(500);
    ok(await js("return getComputedStyle(document.getElementById('main')).opacity === '0' && getComputedStyle(document.getElementById('banner')).opacity === '0'"),
      "only the wallpaper shows behind the lock screen");
    await shot("lock");
    await js("omaphone.tryUnlock()");
    await sleep(500);
    ok(await js("return document.getElementById('lock').hidden"), "lock screen unlocks without a PIN");
    // PIN: set 1234 through the real pad, then a wrong PIN must keep it locked and the right one must open it
    // digits, then Enter when the pad has one (choosing a PIN); the lock screen knows the length and opens on the last digit
    const pin = (keys) => js(`const ks = () => [...document.querySelectorAll(".pin-k")].filter((b) => b.offsetParent);
      for (const k of ${JSON.stringify([...keys])}) ks().find((b) => b.textContent === k).click();
      ks().find((b) => b.getAttribute("aria-label") === "Enter")?.click()`);
    await js("omaphone.shell.pinSetup()");
    await sleep(300);
    await pin("1234"); await sleep(150); await pin("1234"); await sleep(400);
    const saved = await js("return JSON.parse(localStorage.getItem('omaphone.pin') || 'null')");
    ok(saved && /^[0-9a-f]{64}$/.test(saved.hash) && !JSON.stringify(saved).includes("1234") && saved.len === 4, "PIN is stored only as a salted hash (and its length)");
    await js("omaphone.showLock()"); await sleep(400);
    await js("omaphone.tryUnlock()"); await sleep(300);
    ok(await js("return document.querySelectorAll('#lock-pin .pin-dots i').length === 4 && !document.querySelector('#lock-pin .pin-k.eq')"), "the lock screen shows four square dots and no Enter key");
    await pin("0000"); await sleep(400);
    ok(await js("return !document.getElementById('lock').hidden && document.querySelector('#lock-pin .pin-label').textContent === 'Wrong PIN'"), "a wrong PIN keeps the phone locked");
    await shot("lock-pin");
    await pin("1234"); await sleep(600);
    ok(await js("return document.getElementById('lock').hidden && !omaphone.state.locked"), "the right PIN unlocks");
    await js("omaphone.shell.clearPin()");
    await js("omaphone.screensaver()");
    await sleep(2500);
    await shot("screensaver");
    await js("omaphone.stopSaver()");
  }],
];

for (const vp of VIEWPORTS) {
  console.log(`\n${vp[0]}x${vp[1]}`);
  const s = await session(vp);
  await s.S("Page.navigate", { url: BASE });
  for (const [name, fn] of STEPS) {
    if (ONLY && !ONLY.has(name) && name !== "boot") continue;
    try { await fn(s); } catch (e) { failures++; console.log(`  FAIL ${name}: ${e.message}`); }
  }
  ok(!s.errors.length, "no page errors" + (s.errors.length ? ":\n    " + [...new Set(s.errors)].join("\n    ") : ""));
  await s.close();
}
// ---------- an iPhone Air home-screen app ----------
// iOS starts a home-screen app one status bar short of the screen (844 of 912 points on an Air) and grows it to the
// whole screen only when the page's root is 100vh tall. Chromium can't grow the window by itself, so both states
// are checked: the short start (nothing may hang below it, the root asks for the full height) and the full screen
// iOS then gives (wallpaper and nav to the bottom edge, iOS's status bar over the wallpaper, iOS 27's blur cleared).
if (!ONLY || ONLY.has("iphone")) {
  console.log("\niPhone Air home-screen app (iOS 27, 420x912)");
  const s = await session([420, 912]);
  const { S, js, until } = s;
  const metrics = (h, sw = 420, sh = 912) => S("Emulation.setDeviceMetricsOverride", { width: 420, height: h, deviceScaleFactor: 3, mobile: true, screenWidth: sw, screenHeight: sh });
  await S("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1" });
  await metrics(844);
  let insets = true;
  try { await S("Emulation.setSafeAreaInsetsOverride", { insets: { top: 68, bottom: 34 } }); } catch { insets = false; warn("this Chromium can't emulate safe areas; the safe-area checks are skipped"); }
  await S("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true })" });
  await S("Page.navigate", { url: BASE });
  ok(await until("window.omaphone && !document.querySelector('#boot')", 6000), "boots as a home-screen app");
  await sleep(300);
  ok(await js(`const rules = [...document.styleSheets].flatMap((sh) => [...sh.cssRules]);
    const root = rules.some((r) => r.selectorText && r.selectorText.includes("html.ios-app") && r.style.height === "100vh");
    const media = rules.some((r) => r.media && /display-mode: standalone/.test(r.media.mediaText) && [...r.cssRules].some((x) => x.style.height === "100vh"));
    return root && media && document.documentElement.classList.contains("ios-app")`), "the root asks for the full screen height (100vh), which makes iOS grow the app");
  ok(await js("const r = document.getElementById('phone').getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect(), d = document.getElementById('dock').getBoundingClientRect(); return r.height === innerHeight && n.bottom === innerHeight && d.bottom <= n.top + 1"),
    "while iOS keeps it short, nothing hangs below the window (the dock and nav stay whole)");
  await metrics(912); // what iOS gives a moment later (with a resize event)
  await sleep(500);
  ok(await js("const r = document.getElementById('phone').getBoundingClientRect(); return r.top === 0 && r.height === 912"), "then the phone fills the whole 912-point screen");
  ok(await js("return document.getElementById('nav').getBoundingClientRect().bottom === 912 && document.getElementById('wall').getBoundingClientRect().bottom === 912"),
    "the wallpaper and the nav reach the bottom edge (no empty band)");
  if (insets) {
    ok(await js("return document.getElementById('phone').classList.contains('sys-home') && !document.querySelector('#nav-home .pill').offsetWidth && document.querySelector('#nav-home .ic').getBoundingClientRect().width > 0"),
      "with the phone's own home bar below, the nav shows a home button instead of a second pill");
    ok(await js("return document.documentElement.classList.contains('ios-blur') && Math.round(document.getElementById('bar').getBoundingClientRect().height) === 68 + 20 + 28"),
      "the Omarchy bar sits below iOS's status bar and clear of iOS 27's blur");
  }
  ok(await js(`const vis = (q) => { const e = document.querySelector(q); return !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0; };
    return !vis("#bar .bt") && !vis("#bar .net") && !vis("#bar .bat") && vis("#bar .bd") && vis("#bar-menu svg")`), "no second clock, Wi-Fi or battery under iOS's own: the menu and the date stay");
  ok(await js("return getComputedStyle(document.getElementById('bar')).backgroundImage.includes('gradient')"), "the wallpaper shows behind the status bar (no dark band)");
  ok(await js("return document.querySelector('.ff-host span:last-child')?.textContent === 'iPhone Air'"), "fastfetch says iPhone Air");
  ok(await js("return omaphone.shell.device() === 'iPhone Air' && omaphone.shell.deviceInfo().exact"), "the model is exact, nothing to pick");
  ok(await js("return document.querySelectorAll('#dock [data-folder=\"google\"] img.mini-ic[data-icon^=\"g-\"]').length === 4"), "the Google folder in the dock shows drawn icons");
  await js("document.querySelector('#dock [data-folder=\"google\"]').click()");
  await sleep(400);
  ok(await js("const i = [...document.querySelectorAll('.folder-grid img[data-icon^=\"g-\"]')]; return i.length === 9 && i.every((x) => x.complete && x.naturalWidth > 0)"), "all nine Google apps have drawn icons that render");
  await s.shot("google-folder");
  await js("omaphone.closeOverlays(); omaphone.shell.setConfig({ webIcons: 'original' })");
  await sleep(300);
  ok(await js("return document.querySelectorAll('#dock [data-folder=\"google\"] .site-ic').length === 4 && !document.querySelector('#dock [data-folder=\"google\"] img[data-icon^=\"g-\"]')"), "Settings can switch them back to the sites' own icons");
  await js("omaphone.shell.setConfig({ webIcons: 'themed' })");
  await sleep(200);
  ok(await js("return !!document.querySelector('[data-app=\"web:youtube\"] img[data-icon=\"g-youtube\"]')"), "YouTube on page 3 uses the drawn icon");
  await sleep(800);
  await s.shot("home");
  await js("omaphone.openApp('settings')");
  await sleep(500);
  ok(await js("return [...document.querySelectorAll('.kv-row')].some((r) => r.textContent.includes('iOS 27.1'))"), "Settings > About reads iOS 27.1, not the 18.6 Safari keeps in its user agent");
  await s.shot("settings");
  await js("omaphone.switchTo(-1)");
  // a size several models share: the size until the user picks theirs in Settings > About
  await metrics(874, 402, 874);
  await S("Page.reload");
  ok(await until("window.omaphone && !document.querySelector('#boot')", 6000), "reopens on a 6.3-inch iPhone");
  ok(await js("return omaphone.shell.device() === 'iPhone 6.3-inch'"), "a 6.3-inch iPhone shows its size until the user picks");
  await js("omaphone.openApp('settings')");
  await sleep(500);
  ok(await js("const s = document.querySelector('.kv-sel'); return !!s && [...s.options].some((o) => o.value === 'iPhone 17 Pro')"), "Settings > About offers the models with that screen");
  await js("const s = document.querySelector('.kv-sel'); s.value = 'iPhone 17 Pro'; s.dispatchEvent(new Event('change'))");
  await sleep(300);
  ok(await js("return omaphone.shell.device() === 'iPhone 17 Pro' && localStorage.getItem('omaphone.deviceModel') === '\"iPhone 17 Pro\"'"), "picking one names the phone (kept on the device)");
  await js("omaphone.shell.setDevice('')");
  ok(!s.errors.length, "no page errors" + (s.errors.length ? ":\n    " + [...new Set(s.errors)].join("\n    ") : ""));
  await s.close();
}

// ---------- offline cache and updates (the service worker runs on localhost only with ?sw) ----------
if (!ONLY || ONLY.has("offline")) {
  console.log("\noffline and updates");
  const s = await session([390, 844]);
  const { S, js } = s;
  const waitFor = async (expr, ms = 20000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { try { if (await js(expr)) return true; } catch { /* page is reloading */ } }
    return false;
  };
  const booted = "document.readyState === 'complete' && !!window.omaphone && document.querySelectorAll('.page').length >= 1";
  await S("Page.navigate", { url: BASE + "?sw" });
  ok(await waitFor("return !!navigator.serviceWorker.controller"), "the offline cache installs on the first visit");
  await S("Page.reload");
  ok(await waitFor(`return ${booted} && !!navigator.serviceWorker.controller`), "the second visit runs from the cache");
  const before = await js("return (await caches.keys()).join(',')");
  overrides.set("/sw.js", fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").replace(/const VERSION = "[^"]+"/, 'const VERSION = "omaphone-e2e-next"'));
  await js("window.__old = 1; await (await navigator.serviceWorker.getRegistration()).update()");
  ok(await waitFor(`return !window.__old && ${booted}`), "a new release reloads the app by itself right after opening");
  ok(await waitFor("return (await caches.keys()).join(',') === 'omaphone-e2e-next'"), `the new release's cache replaces ${before}`);
  await S("Network.enable");
  await S("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await js("window.__old = 1");
  await S("Page.reload");
  ok(await waitFor(`return !window.__old && ${booted} && !document.getElementById('boot')`), "works offline");
  await js("omaphone.openApp('snake')");
  ok(await waitFor("return !!document.querySelector('.win canvas')"), "a game opens offline");
  overrides.clear();
  ok(!s.errors.length, "no page errors offline" + (s.errors.length ? ":\n    " + [...new Set(s.errors)].join("\n    ") : ""));
  await s.close();
}

const missing = served.filter(([, c]) => c === 404).map(([p]) => p);
ok(!missing.length, "no missing files" + (missing.length ? ": " + [...new Set(missing)].join(", ") : ""));

ws.close();
chrome.kill();
server.close();
await sleep(300);
fs.rmSync(profile, { recursive: true, force: true });
console.log(`\n${failures ? failures + " failed" : "all passed"}${warnings ? `, ${warnings} warnings` : ""}`);
process.exit(failures ? 1 : 0);
