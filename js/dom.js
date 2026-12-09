// DOM helpers shared by the shell, apps, widgets and games. User, config and AI text only ever goes in
// through textContent (the "text" attribute); "html" is reserved for the constant SVG strings in icons.js.
import { icon } from "./icons.js";
import { iconSVG } from "./pixel-icons.js";
import { OMARCHY_ICON_SVG } from "./omarchy-assets.js";

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "html") el.innerHTML = v; // only ever used with constant SVG strings
    else if (k === "style" && typeof v === "object") for (const [p, x] of Object.entries(v)) p.startsWith("--") ? el.style.setProperty(p, x) : (el.style[p] = x);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

export const btn = (label, onclick, cls = "btn", attrs = {}) => h("button", { class: cls, type: "button", onclick, ...attrs }, label);
export const ico = (name, cls = "") => h("span", { class: "li " + cls, html: icon(name) });
export const omarchyMark = (cls = "") => h("span", { class: "oma " + cls, html: OMARCHY_ICON_SVG });

// App icons are data URLs drawn in the current theme's icon colors and icon style; redrawn on a theme or style change.
let roles = {}, iconStyle = "papercraft";
const cache = new Map();
export function iconSrc(name) {
  if (!cache.has(name)) cache.set(name, iconSrcFor(name, roles, iconStyle));
  return cache.get(name);
}
/** An icon in any theme's colors and style (theme previews). */
export const iconSrcFor = (name, r, style = iconStyle) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(iconSVG(name, r, style));
export function setIconRoles(r, style = iconStyle) {
  roles = r || {};
  iconStyle = style;
  cache.clear();
  for (const img of document.querySelectorAll("img[data-icon]")) img.src = iconSrc(img.dataset.icon);
}
export const appIcon = (name, cls = "app-ic") => h("img", { class: cls, "data-icon": name, src: iconSrc(name), alt: "", draggable: "false" });

// Official icons for stock web apps whose sites have no /favicon.ico of their own (checked Dec 2026)
const G = "https://www.gstatic.com/images/branding/product/2x/";
const KNOWN_ICONS = {
  "mail.google.com": G + "gmail_2020q4_48dp.png", "calendar.google.com": G + "calendar_2020q4_48dp.png", "keep.google.com": G + "keep_2020q4_48dp.png",
  "meet.google.com": G + "meet_2020q4_48dp.png", "drive.google.com": G + "drive_2020q4_48dp.png", "messages.google.com": G + "messages_48dp.png",
};
const iconFound = new Map(); // host -> the icon address that worked, so a missing favicon isn't asked for again

/** A web app's own icon (never theme-colored): the site's favicon, else a known product icon or DuckDuckGo's copy, else its initial. */
export function siteIcon(app, cls = "app-ic") {
  const wrap = h("span", { class: cls + " site-ic" }, h("span", { class: "site-letter", text: (app.name || "?").slice(0, 1).toUpperCase() }));
  let u;
  try { u = new URL(app.url); } catch { return wrap; }
  const tries = iconFound.has(u.hostname) ? [iconFound.get(u.hostname)]
    : [KNOWN_ICONS[u.hostname], `${u.origin}/favicon.ico`, `https://icons.duckduckgo.com/ip3/${u.hostname}.ico`].filter(Boolean);
  const img = h("img", { alt: "", draggable: "false", referrerpolicy: "no-referrer", loading: "lazy" });
  let i = 0;
  const next = () => { if (i < tries.length) img.src = tries[i++]; else img.remove(); };
  img.addEventListener("load", () => {
    if (img.naturalWidth > 1) { wrap.classList.add("has-img"); iconFound.set(u.hostname, img.src); } else next();
  });
  img.addEventListener("error", next);
  wrap.append(img);
  next();
  return wrap;
}

export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** A titled box like a terminal UI panel: the title sits in the top border. */
export function box(title, cls = "", ...kids) {
  return h("section", { class: "box " + cls }, title ? h("span", { class: "box-t", text: title }) : null, ...kids);
}

export function fmtTime(d, clock24, seconds = false) {
  return d.toLocaleTimeString([], { hour: clock24 ? "2-digit" : "numeric", minute: "2-digit", second: seconds ? "2-digit" : undefined, hour12: !clock24 });
}

/** Long-press helper (also right click). Calls fn(event); returns a function that removes the listeners. */
export function onLongPress(el, fn, ms = 480) {
  let t = 0, x = 0, y = 0;
  const start = (e) => { x = e.clientX; y = e.clientY; clearTimeout(t); t = setTimeout(() => { t = 0; el.dataset.longpressed = "1"; fn(e); }, ms); };
  const move = (e) => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) { clearTimeout(t); t = 0; } };
  const end = () => { clearTimeout(t); t = 0; setTimeout(() => delete el.dataset.longpressed, 0); };
  const ctx = (e) => { e.preventDefault(); fn(e); };
  el.addEventListener("pointerdown", start);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("contextmenu", ctx);
  return () => { for (const [k, f] of [["pointerdown", start], ["pointermove", move], ["pointerup", end], ["pointercancel", end], ["contextmenu", ctx]]) el.removeEventListener(k, f); };
}

/** Swipe detector: calls fn("left"|"right"|"up"|"down", event). */
export function onSwipe(el, fn, { min = 40, filter = () => true } = {}) {
  let x0 = 0, y0 = 0, t0 = 0, on = false;
  el.addEventListener("pointerdown", (e) => { if (!filter(e)) return; on = true; x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); });
  el.addEventListener("pointerup", (e) => {
    if (!on) return;
    on = false;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Date.now() - t0 > 700 || Math.max(Math.abs(dx), Math.abs(dy)) < min) return;
    if (Math.abs(dx) > Math.abs(dy) * 1.3) fn(dx < 0 ? "left" : "right", e);
    else if (Math.abs(dy) > Math.abs(dx) * 1.3) fn(dy < 0 ? "up" : "down", e);
  });
  el.addEventListener("pointercancel", () => (on = false));
}
