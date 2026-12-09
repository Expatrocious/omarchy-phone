// Activity: a btop-style monitor (Omarchy's "Activity" is btop). Boxes with dotted graphs and meters,
// and a process list of the apps open in this phone, which can be switched to or closed from here.
//
// Honest numbers only: a web app can't read the phone's real CPU, memory or other apps (iOS and
// Android keep those private), so cpu is how busy this app's thread is, mem is this app's memory
// and storage, net is a ping to this app's server and the data it downloads. See js/monitor.js.
import { h, btn, box } from "./dom.js";
import { history, busyShare, refreshRate, niceMax, meterCells, fmtBytes, fmtCount, fmtAge, localBytes, procRows } from "./monitor.js";

const SAMPLE_MS = 1000;
const LAG_MS = 100;
const PING_MS = 3000;
const STORAGE_MS = 10000;
const KEEP = 240;
const SORTS = ["pid", "name", "age", "nodes"];

export function activity(body, shell) {
  const cpu = history(KEEP), ping = history(KEEP), down = history(KEEP), fpsSeen = history(10);
  let C = palette();
  let frames = 0, lag = 0, windowStart = performance.now(), raf = 0, lagTimer = 0, due = 0, running = false;
  let fps = null, busy = null, lastPing = null, online = navigator.onLine, bytes = 0, totalDown = 0;
  let disk = null, sort = "pid", picked = null;

  // ---- what's on screen ----
  const clockEl = h("span", { class: "box-r" });
  const cpuGraph = h("canvas", { class: "act-graph", "aria-label": "cpu graph" });
  const cpuTop = h("span", { class: "act-scale", text: "100%" });
  const cpuStats = h("div", { class: "act-stats" });
  const meters = {};
  const meterRow = (key, label) => {
    const cv = h("canvas", { class: "act-meter" }), val = h("span", { class: "act-v" });
    meters[key] = { cv, val, row: h("div", { class: "act-m" }, h("span", { class: "act-k", text: label }), cv, val) };
    return meters[key].row;
  };
  const pingGraph = h("canvas", { class: "act-graph small", "aria-label": "ping graph" });
  const pingTop = h("span", { class: "act-scale" });
  const netStats = h("div", { class: "act-stats" });
  const procList = h("div", { class: "act-procs", role: "listbox", "aria-label": "processes" });
  const sortChips = h("div", { class: "row wrap act-sorts" });
  const goBtn = btn("go to", () => act("go"), "chip");
  const killBtn = btn("kill", () => act("kill"), "chip act-kill");

  const cpuBox = box("¹cpu", "act-box", clockEl, h("div", { class: "act-plot" }, cpuGraph, cpuTop), cpuStats);
  const memBox = box("²mem", "act-box", meterRow("heap", "heap"), meterRow("dom", "dom"), meterRow("disk", "disk"), meterRow("local", "local"), meterRow("bat", "bat"));
  const netBox = box("³net", "act-box", h("div", { class: "act-plot" }, pingGraph, pingTop), netStats);
  const procBox = box("⁴proc", "act-box act-proc-box",
    h("div", { class: "act-ph" }, ...["pid", "name", "ws", "age", "nodes"].map((c) => h("span", { class: "act-c-" + c, text: c }))),
    procList, h("div", { class: "row wrap act-actions" }, goBtn, killBtn, h("span", { class: "grow" }), sortChips));
  const root = h("div", { class: "act" }, cpuBox, h("div", { class: "act-pair" }, memBox, netBox), procBox,
    h("p", { class: "muted small act-note", text: "What a web app can see: how hard this app works, its frames, memory, storage and network, and the apps open here. The phone keeps its real CPU, memory and other apps private." }));
  body.append(root);

  // ---- measuring ----
  const onFrame = () => { frames++; raf = requestAnimationFrame(onFrame); };
  const onLag = () => {
    const now = performance.now();
    lag += Math.max(0, now - due);
    due = now + LAG_MS;
    lagTimer = setTimeout(onLag, LAG_MS);
  };
  const start = () => {
    if (running) return;
    running = true;
    frames = 0; lag = 0; windowStart = performance.now(); due = windowStart + LAG_MS;
    raf = requestAnimationFrame(onFrame);
    lagTimer = setTimeout(onLag, LAG_MS);
  };
  const stop = () => {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    clearTimeout(lagTimer);
  };

  let observer = null;
  try {
    observer = new PerformanceObserver((list) => { for (const e of list.getEntries()) bytes += e.transferSize || 0; });
    observer.observe({ type: "resource", buffered: false });
  } catch { observer = null; }

  const sample = () => {
    if (!shell.visible()) { stop(); return; }
    if (!running) { start(); return; } // the first second after coming back is only a start
    const now = performance.now(), span = now - windowStart;
    if (span < SAMPLE_MS * 0.5) return;
    fps = Math.round(frames * 1000 / span);
    fpsSeen.push(fps);
    const rate = refreshRate(fpsSeen.max());
    busy = busyShare({ lagMs: lag, windowMs: span, frames, expected: rate * span / 1000 });
    cpu.push(busy);
    down.push(bytes * 1000 / span);
    totalDown += bytes;
    frames = 0; lag = 0; bytes = 0; windowStart = now;
    online = navigator.onLine;
    draw();
  };

  const pingOnce = async () => {
    if (!shell.visible()) return;
    const t0 = performance.now();
    try {
      // HEAD skips the service worker (it only answers GET), so this reaches the server every time.
      const res = await fetch("manifest.webmanifest?ping=" + Date.now(), { method: "HEAD", cache: "no-store" });
      lastPing = res.ok ? Math.round(performance.now() - t0) : null;
    } catch { lastPing = null; }
    ping.push(lastPing);
    drawNet();
  };

  const readDisk = async () => {
    try { disk = navigator.storage?.estimate ? await navigator.storage.estimate() : null; } catch { disk = null; }
    drawMem();
  };

  // ---- drawing ----
  function draw() {
    clockEl.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: !shell.config.clock24 });
    drawCpu(); drawMem(); drawNet(); drawProcs();
  }
  function drawCpu() {
    dotGraph(cpuGraph, cpu.values(), 1, [C.green, C.yellow, C.red], C.soft);
    const cores = navigator.hardwareConcurrency;
    cpuStats.replaceChildren(
      stat("busy", busy === null ? "…" : Math.round(busy * 100) + "%", busy > 0.6 ? "red" : busy > 0.3 ? "yellow" : "green"),
      stat("fps", fps === null ? "…" : String(fps)),
      cores ? stat("cores", String(cores)) : null,
      stat("up", shell.uptime()),
      stat("on", shell.device()));
  }
  function drawMem() {
    const pm = performance.memory;
    meter("heap", pm ? pm.usedJSHeapSize / pm.jsHeapSizeLimit : null, pm ? fmtBytes(pm.usedJSHeapSize) : "private", [C.cyan, C.blue, C.magenta]);
    const nodes = document.getElementsByTagName("*").length;
    meter("dom", nodes / 6000, fmtCount(nodes), [C.green, C.yellow, C.red]);
    meter("disk", disk && disk.quota ? disk.usage / disk.quota : null, disk ? fmtBytes(disk.usage) : "…", [C.blue, C.cyan, C.green]);
    const local = localBytes(window.localStorage);
    meter("local", local === null ? null : local / (5 * 1024 * 1024), local === null ? "-" : fmtBytes(local), [C.green, C.yellow, C.red]);
    const b = shell.batteryInfo();
    meters.bat.row.hidden = !b;
    if (b) meter("bat", b.level, Math.round(b.level * 100) + "%" + (b.charging ? " +" : ""), [C.red, C.yellow, C.green]);
  }
  function drawNet() {
    const top = niceMax(ping.max(), 50);
    pingTop.textContent = top + "ms";
    dotGraph(pingGraph, ping.values(), top, [C.cyan, C.blue, C.magenta], C.soft);
    const conn = navigator.connection;
    netStats.replaceChildren(
      stat("ping", lastPing === null ? (ping.values().length ? "lost" : "…") : lastPing + "ms", lastPing === null && ping.values().length ? "red" : ""),
      stat("↓", fmtBytes(down.last() ?? 0) + "/s"),
      stat("total", fmtBytes(totalDown)),
      stat("link", online ? (conn?.effectiveType || "online") : "offline", online ? "" : "red"));
  }
  function drawProcs() {
    const wins = shell.processes();
    const rows = procRows(wins, { now: Date.now(), started: Date.now() - shell.uptimeMs(), shellNodes: document.getElementsByTagName("*").length - wins.reduce((n, w) => n + w.nodes, 0), sort });
    if (picked && !rows.some((r) => r.wid === picked)) picked = null;
    procList.replaceChildren(...rows.map((r) => h("button", {
      class: "act-pr" + (r.wid && r.wid === picked ? " on" : "") + (r.focused ? " focused" : "") + (r.wid ? "" : " sys"),
      type: "button", role: "option", "aria-selected": r.wid && r.wid === picked ? "true" : "false",
      onclick: () => { if (!r.wid) return; picked = picked === r.wid ? null : r.wid; drawProcs(); },
      ondblclick: () => { if (r.wid) { picked = r.wid; act("go"); } },
    }, h("span", { class: "act-c-pid", text: String(r.pid) }), h("span", { class: "act-c-name", text: r.name }),
      h("span", { class: "act-c-ws", text: String(r.ws) }), h("span", { class: "act-c-age", text: fmtAge(r.age) }),
      h("span", { class: "act-c-nodes", text: fmtCount(r.nodes) }))));
    goBtn.disabled = killBtn.disabled = !picked;
    sortChips.replaceChildren(...SORTS.map((s) => btn(s, () => { sort = s; drawProcs(); }, "chip" + (s === sort ? " on" : ""))));
  }
  function act(what) {
    if (!picked) return shell.toast("Tap an app in the list first");
    const wid = picked;
    if (what === "kill") { picked = null; shell.kill(wid); }
    else shell.goTo(wid);
    setTimeout(drawProcs, 200);
  }
  function meter(key, share, text, colors) {
    const m = meters[key];
    m.val.textContent = text;
    const cv = m.cv, { ctx, w, hh } = fit(cv);
    if (!ctx) return;
    const cell = 3, gap = 1.5, cells = Math.max(1, Math.floor((w + gap) / (cell + gap)));
    const lit = share === null ? 0 : meterCells(Math.min(1, share), cells);
    for (let i = 0; i < cells; i++) {
      ctx.fillStyle = i < lit ? mix(colors, cells > 1 ? i / (cells - 1) : 0) : C.soft;
      ctx.fillRect(i * (cell + gap), 0, cell, hh);
    }
  }
  const stat = (k, v, cls = "") => h("span", { class: "act-s" }, h("span", { class: "muted", text: k + " " }), h("b", { class: cls, text: v }));

  // ---- keys: arrows pick, Enter goes, k kills (btop's keys) ----
  const onKey = (e) => {
    if (!shell.visible() || e.target.closest?.("input, textarea")) return;
    const ids = procRowsIds();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!ids.length) return;
      const i = ids.indexOf(picked), next = e.key === "ArrowDown" ? Math.min(ids.length - 1, i + 1) : Math.max(0, i < 0 ? 0 : i - 1);
      picked = ids[next]; drawProcs(); e.preventDefault();
    } else if (e.key === "k" && picked) act("kill");
    else if (e.key === "Enter" && picked) act("go");
  };
  const procRowsIds = () => procRows(shell.processes(), { sort }).map((r) => r.wid).filter(Boolean);
  document.addEventListener("keydown", onKey);

  const offTheme = shell.onTheme(() => { C = palette(); draw(); });
  const ro = new ResizeObserver(() => draw());
  ro.observe(root);
  const ticker = setInterval(sample, SAMPLE_MS);
  const pinger = setInterval(pingOnce, PING_MS);
  const disker = setInterval(readDisk, STORAGE_MS);
  start();
  readDisk();
  pingOnce();
  draw();

  return () => {
    stop();
    clearInterval(ticker); clearInterval(pinger); clearInterval(disker);
    observer?.disconnect();
    ro.disconnect();
    offTheme();
    document.removeEventListener("keydown", onKey);
  };
}

// ---- canvas helpers ----
// Theme colors as the browser resolves them (rgb), since some variables are color-mix() of others.
function palette() {
  const probe = h("span", { style: { display: "none" } });
  document.body.append(probe);
  const v = (n) => { probe.style.color = `var(--${n})`; return getComputedStyle(probe).color; };
  const c = { green: v("green"), yellow: v("yellow"), red: v("red"), cyan: v("cyan"), blue: v("blue"), magenta: v("magenta"), soft: v("soft") };
  probe.remove();
  return c;
}

function fit(cv) {
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return {};
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, r.width, r.height);
  return { ctx, w: r.width, hh: r.height };
}

/** btop draws its graphs in braille dots: one column of dots per sample, newest on the right. */
function dotGraph(cv, values, top, colors, faint) {
  const { ctx, w, hh } = fit(cv);
  if (!ctx) return;
  const pitch = 4, dot = 2.4, cols = Math.floor(w / pitch), rows = Math.max(1, Math.floor(hh / pitch));
  const shown = values.slice(-cols);
  const tint = Array.from({ length: rows }, (_, r) => mix(colors, rows > 1 ? r / (rows - 1) : 0));
  ctx.fillStyle = faint;
  for (let c = 0; c < cols; c++) ctx.fillRect(w - (c + 1) * pitch + (pitch - dot) / 2, hh - pitch + (pitch - dot) / 2, dot, dot);
  shown.forEach((v, i) => {
    if (v === null || v === undefined) return;
    const x = w - (shown.length - i) * pitch + (pitch - dot) / 2;
    const n = meterCells(Math.min(1, v / top), rows);
    for (let r = 0; r < n; r++) {
      ctx.fillStyle = tint[r];
      ctx.fillRect(x, hh - (r + 1) * pitch + (pitch - dot) / 2, dot, dot);
    }
  });
}

/** A color along a gradient of theme colors, 0..1. */
function mix(colors, t) {
  const rgb = colors.map(rgbOf).filter(Boolean);
  if (rgb.length < 2) return colors[0] || "#888";
  const span = t * (rgb.length - 1), i = Math.min(rgb.length - 2, Math.floor(span)), f = span - i;
  const [a, b] = [rgb[i], rgb[i + 1]];
  return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * f)).join(",")})`;
}
function rgbOf(c) {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(String(c));
  if (m) return [+m[1], +m[2], +m[3]];
  const x = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c).trim());
  if (!x) return null;
  const s = x[1].length === 3 ? [...x[1]].map((y) => y + y).join("") : x[1];
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
