// Local storage helpers. Everything the phone keeps stays in this browser on this device.
const P = "omaphone.";

export const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(P + key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(P + key, JSON.stringify(value)); return true; } catch { return false; }
  },
  del(key) { try { localStorage.removeItem(P + key); } catch {} },
  // plain strings (the notes, kept from version 1 as raw text)
  getText(key) { try { return localStorage.getItem(P + key) || ""; } catch { return ""; } },
  setText(key, value) { try { localStorage.setItem(P + key, value); return true; } catch { return false; } },
};

// IndexedDB for things too big for localStorage: the user's own wallpaper and the photos the camera takes
function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("omaphone", 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains("files")) d.createObjectStore("files");
      if (!d.objectStoreNames.contains("photos")) d.createObjectStore("photos", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(storeName, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(storeName, mode);
    const r = fn(t.objectStore(storeName));
    t.oncomplete = () => { resolve(r?.result); d.close(); };
    t.onerror = () => { reject(t.error); d.close(); };
  });
}
export const files = {
  get: (key) => tx("files", "readonly", (s) => s.get(key)).catch(() => undefined),
  set: (key, value) => tx("files", "readwrite", (s) => s.put(value, key)),
  del: (key) => tx("files", "readwrite", (s) => s.delete(key)).catch(() => {}),
};
/** Photos from the camera app: {id, t, blob}, newest first. They never leave this device unless shared. */
export const photos = {
  all: () => tx("photos", "readonly", (s) => s.getAll()).then((a) => (a || []).sort((x, y) => y.t - x.t)).catch(() => []),
  add: (blob) => { const t = Date.now(); return tx("photos", "readwrite", (s) => s.put({ id: t + "-" + Math.random().toString(36).slice(2, 7), t, blob })); },
  del: (id) => tx("photos", "readwrite", (s) => s.delete(id)).catch(() => {}),
};

/** A photo picked by the user, scaled to at most 1300px tall and stored as a JPEG blob. */
export async function shrinkPhoto(file, maxH = 1300) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxH / bmp.height, (maxH * 0.75) / Math.max(1, bmp.width) * 2);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
}
