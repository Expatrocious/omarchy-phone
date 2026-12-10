// Offline support: cache the app shell up front and wallpapers as they are first shown.
// Bump VERSION on every release (and list new files below) so installed phones pick up the update.
const VERSION = "omaphone-v3.3.0";
const JS = ["main", "apps", "activity", "monitor", "calc", "catalog", "config", "device", "dom", "games", "games-core", "icon-palette", "icons", "layout", "omarchy-assets",
  "omarchy-themes", "paper-icons", "pixel-icons", "store", "terminal", "themes", "widgets"].map((f) => `js/${f}.js`);
const FILES = ["./", "index.html", "css/app.css", ...JS, "manifest.webmanifest", "fonts/jbm-regular.woff2", "fonts/jbm-bold.woff2",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "wallpapers/tokyo-night-1.webp"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // weather, web app icons etc. go straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok && url.pathname.includes("/wallpapers/")) {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
    }
    return res;
  })));
});
