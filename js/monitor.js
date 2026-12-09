// The numbers behind Activity (the btop-style monitor). Plain logic, no DOM, so it is tested in node.
//
// A web app can't read the phone's real CPU, memory or other apps: Safari and Chrome keep those
// private. Everything Activity shows is something the browser really measures for this app.

/** Ring buffer of samples for a graph, oldest first. */
export function history(size) {
  const values = [];
  return {
    push(v) { values.push(v); if (values.length > size) values.shift(); },
    values: () => values,
    last: () => (values.length ? values[values.length - 1] : null),
    max: () => values.reduce((m, v) => (v !== null && v > m ? v : m), 0),
    size,
  };
}

/**
 * How busy the app's main thread was over a window of time, 0..1.
 * lagMs: how late a steady timer fired, summed over the window (the thread was busy when it was due).
 * frames / expected: animation frames delivered vs. the display's rate over the same window
 * (frames the thread was too busy to draw). The larger of the two is the honest lower bound.
 */
export function busyShare({ lagMs = 0, windowMs = 1000, frames = null, expected = null } = {}) {
  const fromLag = windowMs > 0 ? lagMs / windowMs : 0;
  const fromFrames = frames !== null && expected > 0 ? 1 - frames / expected : 0;
  return clamp01(Math.max(fromLag, fromFrames));
}

/** The display's frame rate, from the best second seen: 60, 90, 120 or 144 (whichever is closest). */
export function refreshRate(bestFps) {
  const rates = [30, 60, 90, 120, 144];
  if (!(bestFps > 0)) return 60;
  return rates.reduce((a, b) => (Math.abs(b - bestFps) < Math.abs(a - bestFps) ? b : a));
}

/** A graph's top value: round numbers just above what's in view, never below the floor. */
export function niceMax(value, floor = 1) {
  const v = Math.max(floor, value * 1.15);
  const step = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= v) return m * step;
  return 10 * step;
}

/** How many cells of a meter are lit for a share 0..1 (a sliver still lights one). */
export function meterCells(share, cells) {
  if (!(share > 0)) return 0;
  return Math.min(cells, Math.max(1, Math.round(share * cells)));
}

export function fmtBytes(n) {
  if (!(n >= 0)) return "-";
  const units = ["B", "K", "M", "G", "T"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return (i === 0 ? String(Math.round(n)) : n < 10 ? n.toFixed(1) : String(Math.round(n))) + units[i];
}

export function fmtCount(n) {
  if (!(n >= 0)) return "-";
  return n < 1000 ? String(n) : n < 10000 ? (n / 1000).toFixed(1) + "k" : Math.round(n / 1000) + "k";
}

/** Short age like btop's: 45s, 12m, 3h4m, 2d5h. */
export function fmtAge(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60);
  if (m < 60) return m + "m";
  const hrs = Math.floor(m / 60);
  if (hrs < 24) return hrs + "h" + (m % 60 ? (m % 60) + "m" : "");
  return Math.floor(hrs / 24) + "d" + (hrs % 24 ? (hrs % 24) + "h" : "");
}

/** Bytes this app keeps in localStorage (keys and values, UTF-16). */
export function localBytes(storage) {
  let n = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      n += (k.length + (storage.getItem(k) || "").length) * 2;
    }
  } catch { return null; }
  return n;
}

/** Process rows for the list: the shell first, then each open window, sorted by a column. */
export function procRows(windows, { now = Date.now(), started = now, shellNodes = 0, sort = "pid" } = {}) {
  const rows = [{ pid: 1, name: "omash", ws: "-", age: now - started, nodes: shellNodes, wid: null }];
  const wins = windows.map((w) => ({ pid: w.pid, name: w.name, ws: w.ws, age: now - (w.opened || now), nodes: w.nodes || 0, wid: w.wid, focused: !!w.focused }));
  const by = {
    pid: (a, b) => a.pid - b.pid,
    name: (a, b) => a.name.localeCompare(b.name),
    age: (a, b) => b.age - a.age,
    nodes: (a, b) => b.nodes - a.nodes,
  }[sort] || ((a, b) => a.pid - b.pid);
  return [...rows, ...wins.sort(by)];
}

const clamp01 = (v) => (v > 1 ? 1 : v > 0 ? v : 0);
