// Which phone this is, for fastfetch's "host" line and Settings > About. Plain data and logic, no DOM.
// Browsers don't tell pages the model. An iPhone is known by its screen: the size in points and the pixel ratio.
// Some sizes belong to one model (the iPhone Air's 420x912), others to several (the 6.3-inch iPhone 16 Pro,
// 17, 17 Pro and 18 Pro), so then the size is shown and the user can pick their model once (kept on this device).
// Android's Chrome shares the model name itself (navigator.userAgentData), other Android browsers sometimes in the UA.

// [width, height, pixel ratio, what to call the size, models newest first] (Apple's specs, checked Dec 2026)
export const IPHONE_SCREENS = [
  [440, 956, 3, "iPhone 6.9-inch", ["iPhone 18 Pro Max", "iPhone 17 Pro Max", "iPhone 16 Pro Max"]],
  [420, 912, 3, "iPhone Air", ["iPhone Air"]],
  [402, 874, 3, "iPhone 6.3-inch", ["iPhone 18 Pro", "iPhone 17 Pro", "iPhone 17", "iPhone 16 Pro"]],
  [430, 932, 3, "iPhone 6.7-inch", ["iPhone 16 Plus", "iPhone 15 Pro Max", "iPhone 15 Plus", "iPhone 14 Pro Max"]],
  [393, 852, 3, "iPhone 6.1-inch", ["iPhone 16", "iPhone 15 Pro", "iPhone 15", "iPhone 14 Pro"]],
  [428, 926, 3, "iPhone 6.7-inch", ["iPhone 14 Plus", "iPhone 13 Pro Max", "iPhone 12 Pro Max"]],
  [390, 844, 3, "iPhone 6.1-inch", ["iPhone 17e", "iPhone 16e", "iPhone 14", "iPhone 13", "iPhone 13 Pro", "iPhone 12", "iPhone 12 Pro"]],
  [375, 812, 3, "iPhone 5.8-inch", ["iPhone 13 mini", "iPhone 12 mini", "iPhone 11 Pro", "iPhone XS", "iPhone X"]],
  [414, 896, 3, "iPhone 6.5-inch", ["iPhone 11 Pro Max", "iPhone XS Max"]],
  [414, 896, 2, "iPhone 6.1-inch", ["iPhone 11", "iPhone XR"]],
  [414, 736, 3, "iPhone 5.5-inch", ["iPhone 8 Plus", "iPhone 7 Plus", "iPhone 6s Plus", "iPhone 6 Plus"]],
  [375, 667, 2, "iPhone 4.7-inch", ["iPhone SE (3rd generation)", "iPhone SE (2nd generation)", "iPhone 8", "iPhone 7", "iPhone 6s", "iPhone 6"]],
  [320, 568, 2, "iPhone 4-inch", ["iPhone SE (1st generation)", "iPhone 5s", "iPhone 5c", "iPhone 5"]],
];
export const ALL_IPHONES = [...new Set(IPHONE_SCREENS.flatMap((s) => s[4]))];

/** The model name an Android browser shares in its user agent ("Pixel 9 Pro", "SM-S928U"), or "". Chrome's reduced UA says "K". */
export function androidModelFromUA(ua) {
  const m = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?\)/.exec(ua || "");
  const model = m ? m[1].trim() : "";
  return !model || model === "K" || /^(Mobile|Tablet|wv|U|[a-z]{2}(-[a-z]{2})?)$/i.test(model) ? "" : model.slice(0, 40);
}

/**
 * info: { ua, w, h, dpr, touch (maxTouchPoints), model (from userAgentData, Android), picked (the user's pick, or "") }
 * Returns { name, exact, choices, size }: the name to show, whether it is certain, the models that share this
 * screen (for a picker; empty when there is nothing to pick), and the size's name.
 */
export function detectDevice(info) {
  const ua = info.ua || "";
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && (info.touch || 0) > 1);
  if (/iPhone|iPod/.test(ua) && !ipad) {
    const w = Math.min(info.w, info.h), h = Math.max(info.w, info.h), dpr = Math.round(info.dpr || 0);
    const hit = IPHONE_SCREENS.find((s) => s[0] === w && s[1] === h && s[2] === dpr);
    const choices = hit && hit[4].length > 1 ? hit[4] : [];
    if (info.picked && ALL_IPHONES.includes(info.picked)) return { name: info.picked, exact: true, choices, size: hit ? hit[3] : "" };
    if (!hit) return { name: "iPhone", exact: false, choices: [], size: "" };
    return hit[4].length === 1 ? { name: hit[4][0], exact: true, choices, size: hit[3] } : { name: hit[3], exact: false, choices, size: hit[3] };
  }
  const one = (name, exact = false) => ({ name, exact, choices: [], size: "" });
  if (ipad) return one("iPad");
  if (/Android/.test(ua)) {
    const model = (info.model || androidModelFromUA(ua)).trim().slice(0, 40);
    if (!model) return one("Android phone");
    return one(/^SM-/i.test(model) ? "Samsung " + model : model, true);
  }
  if (/Mac OS X/.test(ua)) return one("Mac");
  if (/Windows/.test(ua)) return one("Windows PC");
  if (/CrOS/.test(ua)) return one("Chromebook");
  if (/Linux/.test(ua)) return one("Linux");
  return one("a browser");
}
