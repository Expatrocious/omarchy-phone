// The games: Snake, Mines and Bricks, drawn in the current theme. Rules live in games-core.js.
// Each pauses itself whenever its window isn't on screen, and keeps its best score on this device.
import { h, btn, ico, cssVar, onSwipe } from "./dom.js";
import { store } from "./store.js";
import * as G from "./games-core.js";

const bestOf = (k) => store.get("scores", {})[k];
function setBest(k, v) { const s = store.get("scores", {}); s[k] = v; store.set("scores", s); }
const fmtSecs = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function palette() {
  const v = (n) => cssVar("--" + n);
  return { bg: v("bg"), dark: v("bg-dark"), darker: v("bg-darker"), light: v("bg-light"), fg: v("fg"), bright: v("fg-bright"), dim: v("fg-dim"),
    muted: v("muted"), sel: v("sel"), accent: v("accent"), red: v("red"), orange: v("orange"), yellow: v("yellow"), green: v("green"),
    cyan: v("cyan"), blue: v("blue"), magenta: v("magenta") };
}
function fitCanvas(cv, w, hh) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(w * dpr));
  cv.height = Math.max(1, Math.round(hh * dpr));
  cv.style.width = w + "px";
  cv.style.height = hh + "px";
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}
function keys(shell, map) {
  const on = (e) => {
    if (!shell.visible() || e.target.closest?.("input, textarea")) return;
    const f = map[e.key];
    if (f) { e.preventDefault(); f(e); }
  };
  addEventListener("keydown", on);
  return () => removeEventListener("keydown", on);
}

// ---------------- Snake ----------------
export function snake(body, shell) {
  const COLS = 15;
  const score = h("b", { text: "0" });
  const bestEl = h("span", { class: "muted", text: `best ${bestOf("snake") || 0}` });
  const cv = h("canvas", { class: "game-cv", "aria-label": "Snake board" });
  const msg = h("div", { class: "game-msg" });
  const stage = h("div", { class: "game-stage" }, cv, msg);
  let s, state = "ready", acc = 0, last = 0, raf = 0, cell = 16, ctx = null, C = palette();
  const turn = (d) => () => { if (state !== "run") start(); G.snakeTurn(s, d); };
  const pad = h("div", { class: "dpad" },
    h("span"), btn(ico("up"), turn("up"), "pad-k", { "aria-label": "Up" }), h("span"),
    btn(ico("left"), turn("left"), "pad-k", { "aria-label": "Left" }), btn(ico("pause"), () => (state === "run" ? pause() : start()), "pad-k mid", { "aria-label": "Pause" }),
    btn(ico("right"), turn("right"), "pad-k", { "aria-label": "Right" }),
    h("span"), btn(ico("down"), turn("down"), "pad-k", { "aria-label": "Down" }), h("span"));
  pad.hidden = store.get("snakePad", true) === false;
  const padBtn = btn(ico("keypad"), () => { pad.hidden = !pad.hidden; store.set("snakePad", !pad.hidden); requestAnimationFrame(fit); }, "icon-btn", { "aria-label": "Show or hide the pad" });
  body.append(h("div", { class: "game snake" }, h("div", { class: "game-hud" }, h("span", {}, "score ", score), bestEl, h("span", { class: "grow" }), padBtn), stage, pad));

  const show = (t) => { msg.textContent = t; msg.hidden = !t; };
  // Upright the board is 15 wide and as tall as fits; in a wide window (the phone sideways) it's 10-16 rows and as
  // wide as fits, up to 32, so the board fills the screen either way
  function newGame() {
    const r = stage.getBoundingClientRect();
    let cols = COLS, rows;
    if (r.height && r.width > r.height * 1.15) {
      rows = Math.max(10, Math.min(16, Math.floor(r.height / 22)));
      cell = Math.max(8, Math.floor(r.height / rows));
      cols = Math.max(COLS, Math.min(32, Math.floor(r.width / cell)));
    } else {
      cell = Math.max(8, Math.floor(r.width / COLS));
      rows = Math.max(10, Math.min(32, Math.floor(r.height / cell) || 20));
    }
    s = G.snakeNew(cols, rows, Math.random);
    score.textContent = "0";
    fit();
  }
  function fit() {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height || !s) return;
    cell = Math.max(6, Math.floor(Math.min(r.width / s.cols, r.height / s.rows)));
    ctx = fitCanvas(cv, s.cols * cell, s.rows * cell);
    draw();
  }
  function start() {
    if (state === "over") { newGame(); }
    if (state !== "run") { state = "run"; show(""); last = performance.now(); acc = 0; }
  }
  function pause() { if (state === "run") { state = "paused"; show("Paused\nTap to go on"); } }
  function over(what) {
    state = "over";
    shell.sfx(what === "won" ? "win" : "die");
    shell.vibrate(140);
    const b = bestOf("snake") || 0, isBest = s.score > b;
    if (isBest) setBest("snake", s.score);
    bestEl.textContent = `best ${Math.max(b, s.score)}`;
    show(`${what === "won" ? "You filled the board!" : "Game over"}\nScore ${s.score}${isBest ? " · new best!" : ""}\nTap to play again`);
  }
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (state === "run" && !shell.visible()) pause();
    if (state !== "run") return;
    acc += Math.min(200, t - last);
    last = t;
    const stepMs = 1000 / G.snakeSpeed(s);
    let moved = false;
    while (acc >= stepMs && state === "run") {
      acc -= stepMs;
      moved = true;
      const what = G.snakeStep(s, Math.random);
      if (what === "eat") { shell.sfx("eat"); score.textContent = s.score; }
      if (what === "bonus") { shell.sfx("bonus"); shell.vibrate(30); score.textContent = s.score; }
      if (what === "dead" || what === "won") over(what);
    }
    if (moved) draw();
  }
  function draw() {
    if (!ctx || !s) return;
    const W = s.cols * cell, H = s.rows * cell, inset = Math.max(1, Math.round(cell * 0.08));
    ctx.fillStyle = C.darker; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.light;
    for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) ctx.fillRect(x * cell + cell / 2 - 1, y * cell + cell / 2 - 1, 2, 2);
    const sq = (x, y, col, pad = inset) => { ctx.fillStyle = col; ctx.fillRect(x * cell + pad, y * cell + pad, cell - 2 * pad, cell - 2 * pad); };
    if (s.food) { sq(s.food[0], s.food[1], C.red); ctx.fillStyle = C.bright; ctx.fillRect(s.food[0] * cell + cell * 0.25, s.food[1] * cell + cell * 0.25, Math.max(2, cell * 0.18), Math.max(2, cell * 0.18)); }
    if (s.bonus && (s.bonus.ttl > 12 || s.bonus.ttl % 2)) sq(s.bonus.at[0], s.bonus.at[1], C.yellow, inset * 2);
    s.body.forEach(([x, y], i) => {
      ctx.globalAlpha = 1 - (i / s.body.length) * 0.45;
      sq(x, y, i === 0 ? C.bright : C.accent);
    });
    ctx.globalAlpha = 1;
    const [hx, hy] = s.body[0], [dx, dy] = s.dir, e = Math.max(2, Math.round(cell * 0.16));
    ctx.fillStyle = C.darker;
    const cx = hx * cell + cell / 2 + dx * cell * 0.18, cy = hy * cell + cell / 2 + dy * cell * 0.18;
    ctx.fillRect(cx - dy * cell * 0.2 - e / 2, cy - dx * cell * 0.2 - e / 2, e, e);
    ctx.fillRect(cx + dy * cell * 0.2 - e / 2, cy + dx * cell * 0.2 - e / 2, e, e);
  }

  onSwipe(stage, (d) => { if (state !== "run") start(); G.snakeTurn(s, d); }, { min: 16 });
  stage.addEventListener("click", () => { if (state !== "run") start(); });
  const offKeys = keys(shell, {
    ArrowUp: turn("up"), ArrowDown: turn("down"), ArrowLeft: turn("left"), ArrowRight: turn("right"),
    w: turn("up"), s: turn("down"), a: turn("left"), d: turn("right"), " ": () => (state === "run" ? pause() : start()), Enter: () => start(),
  });
  const offTheme = shell.onTheme(() => { C = palette(); draw(); });
  // Turned before the first move: a fresh board in the new shape. Mid-game the board keeps its shape and scales.
  let shape = "";
  const ro = new ResizeObserver(() => {
    const r = stage.getBoundingClientRect(), now = r.width > r.height * 1.15 ? "wide" : "tall";
    if (!s || (state === "ready" && shape && now !== shape)) newGame(); else fit();
    shape = now;
  });
  ro.observe(stage);
  requestAnimationFrame(() => { newGame(); show("Swipe, use the arrow keys or the pad\nTap to start"); });
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); offKeys(); offTheme(); };
}

// ---------------- Mines ----------------
export function mines(body, shell) {
  let level = store.get("minesLevel", "easy");
  if (!G.MINE_LEVELS[level]) level = "easy";
  let b, elapsed = 0, lastTick = 0, flagMode = false;
  const left = h("b"), time = h("b", { text: "0:00" });
  const flagBtn = btn([ico("flag"), " flag"], () => { flagMode = !flagMode; flagBtn.classList.toggle("on", flagMode); }, "chip");
  const levelRow = h("div", { class: "row" });
  const grid = h("div", { class: "mines-grid", role: "grid" });
  const wrap = h("div", { class: "mines-wrap" }, grid);
  const note = h("div", { class: "game-note muted small" });
  body.append(h("div", { class: "game mines" }, levelRow,
    h("div", { class: "game-hud" }, h("span", {}, ico("flag"), " ", left), h("span", {}, "time ", time), h("span", { class: "grow" }), flagBtn,
      btn(ico("restart"), () => reset(), "icon-btn", { "aria-label": "New game" })), wrap, note));

  function reset() {
    const [w, hh, n] = G.MINE_LEVELS[level];
    b = G.minesNew(w, hh, n);
    elapsed = 0;
    lastTick = 0;
    time.textContent = "0:00";
    levelRow.replaceChildren(...Object.entries(G.MINE_LEVELS).map(([k, [ww, hhh, nn]]) =>
      btn(`${k} ${ww}×${hhh}`, () => { level = k; store.set("minesLevel", k); reset(); }, "chip" + (k === level ? " on" : ""), { title: `${nn} mines` })));
    grid.replaceChildren(...b.cells.map((_, i) => h("button", { class: "mc", type: "button", "data-i": i, "aria-label": "cell" })));
    const best = bestOf("mines-" + level);
    note.textContent = `Tap opens, long-press flags, tap a number to clear around it.${best ? ` Best: ${fmtSecs(best)}` : ""}`;
    size();
    render();
  }
  // A tall board in a wide space (medium and hard, with the phone sideways) is shown turned on its side: cells fill
  // the grid column by column, so row r of the board is column r on screen. Neighbors stay neighbors, so the game is
  // the same; only the view turns.
  function size() {
    const r = wrap.getBoundingClientRect();
    if (!r.width) return;
    const turn = b.w !== b.h && (r.width > r.height) !== (b.w > b.h);
    const cols = turn ? b.h : b.w, rows = turn ? b.w : b.h;
    Object.assign(grid.style, turn ? { gridAutoFlow: "column", gridTemplateColumns: `repeat(${cols}, var(--cell))`, gridTemplateRows: `repeat(${rows}, var(--cell))` }
      : { gridAutoFlow: "row", gridTemplateColumns: `repeat(${cols}, var(--cell))`, gridTemplateRows: "" });
    grid.classList.toggle("turned", turn);
    const cs = Math.floor(Math.min((r.width - 6 - (cols - 1) * 2) / cols, (r.height - 6 - (rows - 1) * 2) / rows, 44));
    grid.style.setProperty("--cell", Math.max(16, cs) + "px");
  }
  function render() {
    left.textContent = G.minesLeft(b);
    b.cells.forEach((c, i) => {
      const el = grid.children[i];
      el.className = "mc" + (c.open ? " open" : "") + (c.flag ? " flag" : "") + (c.open && c.mine ? " mine" : "") + (b.lost === i ? " boom" : "") + (b.over && c.mine && !c.flag && !c.open ? " mine shown" : "");
      el.textContent = c.flag && !(b.over && !b.won && !c.mine) ? "⚑" : (c.open || b.over) && c.mine ? "●" : c.open && c.adj ? c.adj : "";
      if (c.flag && b.over && !b.won && !c.mine) { el.textContent = "×"; el.classList.add("wrong"); }
      el.dataset.n = c.open && !c.mine ? c.adj : "";
    });
  }
  function act(i, flag) {
    if (b.over) return;
    const c = b.cells[i];
    if (flag) { if (c.open) return; G.minesFlag(b, i); shell.sfx("tick"); shell.vibrate(25); }
    else if (c.open) G.minesChord(b, i, Math.random);
    else {
      if (c.flag) return;
      if (!b.laid) lastTick = performance.now();
      G.minesOpen(b, i, Math.random);
      shell.sfx("pop");
    }
    if (b.over) end();
    render();
  }
  function end() {
    if (b.won) {
      const secs = Math.max(1, Math.round(elapsed / 1000)), prev = bestOf("mines-" + level), isBest = !prev || secs < prev;
      if (isBest) setBest("mines-" + level, secs);
      shell.sfx("win");
      note.textContent = `Cleared in ${fmtSecs(secs)}${isBest ? " · new best!" : ""} Tap ↻ for another.`;
    } else {
      shell.sfx("die");
      shell.vibrate(160);
      note.textContent = "Boom. Tap ↻ to try again.";
    }
  }
  let pressT = 0, pressI = -1, longDone = false;
  grid.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".mc");
    if (!el) return;
    pressI = +el.dataset.i;
    longDone = false;
    clearTimeout(pressT);
    pressT = setTimeout(() => { longDone = true; act(pressI, true); }, 420);
  });
  grid.addEventListener("pointerup", (e) => {
    clearTimeout(pressT);
    const el = e.target.closest(".mc");
    if (!el || longDone || +el.dataset.i !== pressI) return;
    act(pressI, flagMode);
  });
  grid.addEventListener("pointerleave", () => clearTimeout(pressT));
  grid.addEventListener("pointercancel", () => clearTimeout(pressT));
  grid.addEventListener("contextmenu", (e) => { e.preventDefault(); const el = e.target.closest(".mc"); if (el) act(+el.dataset.i, true); });
  const tick = setInterval(() => {
    const now = performance.now();
    if (lastTick && b.laid && !b.over && shell.visible()) elapsed += now - lastTick;
    lastTick = now;
    if (b.laid) time.textContent = fmtSecs(elapsed / 1000);
  }, 250);
  const ro = new ResizeObserver(() => b && size());
  ro.observe(wrap);
  reset();
  return () => { clearInterval(tick); ro.disconnect(); };
}

// ---------------- Bricks ----------------
export function bricks(body, shell) {
  const score = h("b", { text: "0" }), lives = h("b"), lvl = h("b", { text: "1" });
  const bestEl = h("span", { class: "muted", text: `best ${bestOf("bricks") || 0}` });
  const cv = h("canvas", { class: "game-cv", "aria-label": "Bricks board" });
  const msg = h("div", { class: "game-msg" });
  const stage = h("div", { class: "game-stage tall" }, cv, msg);
  body.append(h("div", { class: "game bricks" }, h("div", { class: "game-hud" }, h("span", {}, "score ", score), h("span", {}, "level ", lvl), lives, h("span", { class: "grow" }), bestEl), stage));

  let W = 0, H = 0, ctx = null, C = palette(), raf = 0, last = 0, state = "ready", keyDir = 0;
  const g = { level: 1, score: 0, lives: 3, paddle: { x: 0, w: 80, target: 0 }, ball: { x: 0, y: 0, vx: 0, vy: 0, r: 6, stuck: true }, bricks: [], parts: [] };
  const show = (t) => { msg.textContent = t; msg.hidden = !t; };
  const geo = () => {
    const cols = 8, pad = 8, gap = 4, bw = (W - 2 * pad - (cols - 1) * gap) / cols, bh = Math.max(10, Math.min(18, H * 0.024));
    return { cols, pad, gap, bw, bh, top: 34, py: H - 30, ph: 10 };
  };
  const speed = () => Math.min(H * 1.15, H * 0.62 * (1 + 0.09 * (g.level - 1)));
  function layout() {
    const k = geo();
    g.bricks = G.bricksLevel(g.level, k.cols).map((br) => ({ ...br, x: k.pad + br.c * (k.bw + k.gap), y: k.top + br.r * (k.bh + k.gap), w: k.bw, h: k.bh }));
  }
  function newGame() {
    Object.assign(g, { level: 1, score: 0, lives: 3, parts: [] });
    layout();
    resetBall();
    hud();
  }
  function resetBall() {
    g.paddle.w = Math.max(64, W * 0.22);
    g.ball.r = Math.max(5, W * 0.016);
    g.ball.stuck = true;
  }
  function hud() { score.textContent = g.score; lvl.textContent = g.level; lives.textContent = "♥".repeat(Math.max(0, g.lives)); }
  function launch() {
    if (state === "over") { newGame(); state = "ready"; }
    if (state !== "run") { state = "run"; show(""); last = performance.now(); }
    if (g.ball.stuck) {
      const a = (Math.random() * 40 - 20) * Math.PI / 180, v = speed();
      Object.assign(g.ball, { stuck: false, vx: v * Math.sin(a), vy: -v * Math.cos(a) });
    }
  }
  function fit() {
    // the board inside the stage's border; in a wide window no wider than 1.3x its height (a flat board is too easy)
    const r = { width: Math.min(stage.clientWidth, Math.max(300, stage.clientHeight * 1.3)), height: stage.clientHeight };
    if (!r.width || !r.height) return;
    const first = !W;
    const sx = W ? r.width / W : 1, sy = H ? r.height / H : 1;
    W = Math.floor(r.width); H = Math.floor(r.height);
    stage.classList.toggle("boxed", W < stage.clientWidth - 4);
    ctx = fitCanvas(cv, W, H);
    if (first) { newGame(); g.paddle.x = g.paddle.target = W / 2; show("Drag to move, tap to launch"); }
    else {
      g.paddle.x *= sx; g.paddle.target *= sx; g.ball.x *= sx; g.ball.y *= sy;
      const k = geo();
      for (const br of g.bricks) Object.assign(br, { x: k.pad + br.c * (k.bw + k.gap), y: k.top + br.r * (k.bh + k.gap), w: k.bw, h: k.bh });
      resetBall();
    }
    draw();
  }
  function burst(br) {
    for (let i = 0; i < 10; i++) g.parts.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, vx: (Math.random() - 0.5) * 240, vy: (Math.random() - 0.7) * 220, life: 0.6, color: C[br.color] });
  }
  function update(dt) {
    const k = geo(), p = g.paddle, ball = g.ball;
    if (keyDir) p.target = Math.max(p.w / 2, Math.min(W - p.w / 2, p.target + keyDir * W * 1.4 * dt));
    p.x += (p.target - p.x) * Math.min(1, dt * 22);
    if (ball.stuck) { ball.x = p.x; ball.y = k.py - ball.r - 1; return; }
    const v = Math.hypot(ball.vx, ball.vy), steps = Math.max(1, Math.ceil((v * dt) / (ball.r * 0.5)));
    for (let s = 0; s < steps; s++) {
      ball.x += (ball.vx * dt) / steps;
      ball.y += (ball.vy * dt) / steps;
      if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); shell.sfx("tick"); }
      if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); shell.sfx("tick"); }
      if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); shell.sfx("tick"); }
      if (ball.vy > 0 && G.hitBox(ball.x, ball.y, ball.r, p.x - p.w / 2, k.py, p.w, k.ph)) {
        const off = Math.max(-1, Math.min(1, (ball.x - p.x) / (p.w / 2))), a = off * 62 * Math.PI / 180, sp = speed();
        ball.vx = sp * Math.sin(a); ball.vy = -sp * Math.cos(a); ball.y = k.py - ball.r - 0.5;
        shell.sfx("pop");
      }
      for (let i = 0; i < g.bricks.length; i++) {
        const br = g.bricks[i], side = G.hitBox(ball.x, ball.y, ball.r, br.x, br.y, br.w, br.h);
        if (!side) continue;
        if (side === "x") ball.vx = -ball.vx; else ball.vy = -ball.vy;
        if (--br.hp <= 0) { g.bricks.splice(i, 1); burst(br); g.score += 10 * g.level; shell.sfx("eat"); } else shell.sfx("tick");
        hud();
        break;
      }
      if (ball.y > H + ball.r * 2) {
        g.lives--;
        hud();
        shell.vibrate(120);
        if (g.lives <= 0) return over();
        shell.sfx("die");
        resetBall();
        state = "ready";
        show(`${g.lives} ${g.lives === 1 ? "ball" : "balls"} left\nTap to launch`);
        return;
      }
    }
    if (!g.bricks.length) {
      g.level++;
      g.score += 100;
      layout();
      resetBall();
      hud();
      shell.sfx("win");
      state = "ready";
      show(`Level ${g.level}\nTap to launch`);
    }
  }
  function over() {
    state = "over";
    shell.sfx("die");
    const b = bestOf("bricks") || 0, isBest = g.score > b;
    if (isBest) setBest("bricks", g.score);
    bestEl.textContent = `best ${Math.max(b, g.score)}`;
    show(`Game over\nScore ${g.score}${isBest ? " · new best!" : ""}\nTap to play again`);
  }
  function draw() {
    if (!ctx) return;
    const k = geo();
    ctx.fillStyle = C.darker; ctx.fillRect(0, 0, W, H);
    for (const br of g.bricks) {
      ctx.fillStyle = C[br.color] || C.accent;
      ctx.fillRect(br.x, br.y, br.w, br.h);
      ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(br.x, br.y, br.w, 2);
      if (br.hp > 1) { ctx.strokeStyle = C.bright; ctx.lineWidth = 2; ctx.strokeRect(br.x + 1, br.y + 1, br.w - 2, br.h - 2); }
    }
    for (const q of g.parts) { ctx.globalAlpha = Math.max(0, q.life / 0.6); ctx.fillStyle = q.color; ctx.fillRect(q.x - 2, q.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.accent; ctx.fillRect(g.paddle.x - g.paddle.w / 2, k.py, g.paddle.w, k.ph);
    ctx.fillStyle = C.bright; ctx.fillRect(g.ball.x - g.ball.r, g.ball.y - g.ball.r, g.ball.r * 2, g.ball.r * 2);
  }
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (!ctx) return;
    if (state === "run" && !shell.visible()) { state = "ready"; show("Paused\nTap to go on"); }
    const dt = Math.min(0.033, (t - last) / 1000 || 0);
    last = t;
    for (const q of g.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 500 * dt; q.life -= dt; }
    g.parts = g.parts.filter((q) => q.life > 0);
    if (state === "run") update(dt);
    else if (g.ball.stuck) { const k = geo(); g.paddle.x += (g.paddle.target - g.paddle.x) * Math.min(1, dt * 22); g.ball.x = g.paddle.x; g.ball.y = k.py - g.ball.r - 1; }
    draw();
  }
  const aim = (e) => { const r = cv.getBoundingClientRect(); g.paddle.target = Math.max(g.paddle.w / 2, Math.min(W - g.paddle.w / 2, e.clientX - r.left)); };
  let downAt = null;
  stage.addEventListener("pointerdown", (e) => { aim(e); downAt = { x: e.clientX, t: Date.now() }; });
  stage.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || downAt) aim(e); });
  stage.addEventListener("pointerup", (e) => {
    if (downAt && Math.abs(e.clientX - downAt.x) < 12 && Date.now() - downAt.t < 350) launch();
    downAt = null;
  });
  const offKeys = keys(shell, { ArrowLeft: () => (keyDir = -1), ArrowRight: () => (keyDir = 1), " ": launch, Enter: launch });
  const keyUp = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") keyDir = 0; };
  addEventListener("keyup", keyUp);
  const offTheme = shell.onTheme(() => { C = palette(); draw(); });
  const ro = new ResizeObserver(fit);
  ro.observe(stage);
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); offKeys(); offTheme(); removeEventListener("keyup", keyUp); };
}
