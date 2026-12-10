# Notes for AI coding agents

This repo is a no-build, dependency-free web app (ES modules). Keep it that way: no bundlers, no frameworks, no npm packages at runtime.

## Run and test

```bash
python3 -m http.server 8000     # open http://localhost:8000 at a phone-sized viewport (390x844)
node --test tests/              # must pass before every commit
node tools/e2e.mjs              # headless Chromium at 375x553, 375x667, 390x844, 430x932, sideways at 844x390, 932x430, 667x375 and a 1180x820 tablet, an iPhone Air home-screen app upright and sideways, then offline and a staged update; must pass too
node tools/e2e.mjs --shots /tmp/shots --viewports 390x844 --only terminal   # screenshots for a look
```

`window.omaphone` exposes `{ state, shell, openApp, switchTo, openDrawer, openMenu, openShade, openSwitcher, showLock, tryUnlock, screensaver, stopSaver, editHome, widgetSheet, placeOnHome, notify, closeOverlays, setTheme, config }` for checks in the console.

## Rules

- **Never use `innerHTML` with user, config or AI text.** Use the `h()` helper's `text:` attribute. `html:` is only for constant SVG strings (`icons.js`, `omarchy-assets.js`).
- **Every config change goes through `validateConfig()`** (`js/config.js`). A new setting goes in `DEFAULT_CONFIG`, is validated and clamped there, is described in `aiPrompt()`, and gets a test.
- Links in config stay `https://` only (`safeUrl`). The `tel:` and `sms:` actions are hard-coded, not configurable.
- Contacts (`store` key `contacts`), call history and camera photos (IndexedDB store `photos`) stay on the device: never put them in the config, an export or an AI prompt.
- Home items: pages hold `a:<app>`, `a:web:<id>`, `w:<widget>`, `c:<custom widget>` and `f:<folder>`; the dock holds app ids, `web:<id>` and `f:<folder>`. Folders (`config.folders`) hold apps and web apps only.
- No eval, no `new Function`, no remote scripts. The calculator has its own parser.
- Read config through `shell.config` every time (it's a live getter); don't keep a copy.
- Colors only through the theme variables (`--bg --bg-dark --bg-darker --bg-light --fg --fg-dim --fg-light --fg-bright --muted --sel --accent --on-accent --red --orange --yellow --green --cyan --blue --magenta --brown`), so all 23 themes work, including the light ones (Catppuccin Latte, Flexoki Light). Canvas code reads them with `cssVar()` and redraws on `shell.onTheme()`.
- Look: square corners by default (`--radius`), `--border` wide lines, titled boxes (`box(title, cls, ...kids)`), JetBrains Mono, lowercase labels. Reuse `.btn`, `.chip`, `.icon-btn`, `.field`, `.row`, `.box`.
- Omarchy's assets are MIT (see NOTICE.md): keep the credits and the "unofficial, not affiliated" line. Don't use Omarchy's brand or character artwork beyond what's listed there. Third-party web apps keep their own icon, never theme-recolored, except the ones with a drawn icon: Google's apps and YouTube (`drawnWebIcon` in `catalog.js`, `g-*` icons in both styles, generic shapes, never Google's logos), which the user can switch back to the originals (`webIcons`).
- Games are genres (snake, minefield, brick wall), never copies of a named game's look, levels or characters.
- Bump `VERSION` in `sw.js` and list new files in it when you ship. Installed phones reload into the new version within seconds of opening the app (`watchUpdates` in `main.js`); the service worker only runs over https, or on localhost with `?sw`.

## Add an app

1. In `js/apps.js`, write `function myApp(body, shell, opts) { ... }`. Build the UI into `body` with `h()`; return a cleanup function if you start timers or listeners. Add it to `MOUNTS`.
2. In `js/catalog.js`, add `{ id: "myapp", name: "My App", short: "Mine", icon: "<icon>" }` to `APP_META` (`game: true` puts it under games).
3. The icon is a template name that must exist in both icon styles (a test checks it): papercraft (Omarchy's `PAPERCRAFT` in `omarchy-assets.js`, or one you draw with `draw()` in `js/paper-icons.js`) and arcade (Omarchy's `ARCADE`, or a pixel icon in `DRAW` in `js/pixel-icons.js`). Both are colored by the theme's icon roles (`{{icon_main}}` and the rest).

Each app opens in its own workspace; opening it again focuses it. Pause animations when `shell.visible()` is false.

## Add a widget

Add a function to `BUILTIN` in `js/widgets.js` that fills the element and returns `{ update(now), every: seconds, cleanup }`, add its entry (name, size, description) to `WIDGET_META` in `js/catalog.js`, and optionally a title in `TITLES`. Sizes are columns x rows on the 4x6 home grid (sideways the same sizes sit on an 8-wide grid). Size text with container units (`cqh`, `cqw`); a widget is a size container.

## Shell API (second argument of every app, widget and game)

`config`, `quick`, `theme`, `setConfig(patch, {quiet})`, `replaceConfig(config)`, `setTheme(id)`, `setWallpaper(value)`, `setQuick(patch)`, `onTheme(fn)`, `onQuick(fn)`,
`openApp(id, opts)`, `openWeb(url)`, `toast(text)`, `notify(title, body, {app, sound})`, `sfx(kind)`, `vibrate(ms)`, `weather.{cached,get,listen,setPlace}`, `timer.{start,stop,left}`,
`lock()`, `reboot()`, `reset()`, `close()`, `visible()`, `homeVisible()`, `menu()`, `screensaver()`, `editHome()`, `widgetSheet()`, `placeOnHome(item)`,
`hasPin()`, `clearPin()`, `pinSetup(done)`, `dial(number)`, `text(number, body)`, `device()`, `uptime()`, `uptimeMs()`, `battery()`, `batteryInfo()`, `running()` / `processes()` (open windows: app id, name, `wid`, `pid`, workspace, opened, DOM nodes), `kill(wid)`, `goTo(wid)`, `termContext(cols, history)`.

Activity (`js/activity.js`, numbers in `js/monitor.js`) shows only what the browser really measures; never add made-up system numbers (the old terminal `top` printed fake CPU and memory).

## Screens and devices

- An iPhone home-screen app (`navigator.standalone`) starts one status bar short of the screen and grows to the full screen only when the root is `100vh` tall (`app.css`: the `display-mode: standalone` media query and `html.ios-app`). `100%`/`100dvh` keep it short, and nothing paints below the short height, so never force `#phone` taller than the window. iOS 27 blurs content under its status bar: `.ios-blur` adds 20 px to `--safe-t` (like Samsung's TryGalaxy). In that mode the Omarchy bar sits on the wallpaper and hides what iOS already shows (time, Wi-Fi, battery). Phones with their own home bar (`sys-home`) get a home button instead of a second pill. The e2e "iphone" step checks the short start and the grown screen (iOS 27 UA, 420x912, 68/34 safe areas, standalone).
- Sideways (wider than tall) `main.js` puts `.land` on `<html>` (`orient`, `updateOrient`; while typing, only a width change counts, so a keyboard never flips it). Home pages stay 4x6 in the config; `flowPage` in `js/layout.js` lays each one out on the window's grid (`homeGrid`: 8 wide, 3 rows on a phone) and flows extras on to more screens, so a screen index is not a config page: use `pageMap`, `toSrc`, `toRendered` and `pageOf`. The bar shows workspace buttons (`#bar-ws`), the nav becomes a right-edge rail (`--rail`), and everything stays inside `--safe-l`/`--safe-r`/`--safe-b` (iOS hides its status bar sideways, so `.ios-blur`'s 20 px is dropped there). Apps don't ask the orientation: each `.win-body` is a CSS size container (`win`), and the side-by-side layouts are `@container win (min-aspect-ratio: 6/5) and (min-width: 480px)` at the end of `app.css`, so they also apply to a wide tile, a tablet or a desktop window. Games watch their own size (ResizeObserver). The e2e "sideways" step checks home, the bar, every app, the overlays and a rotation; the iPhone sideways run checks nothing to tap sits in the 62/62/21 safe areas.
- The model name comes from `js/device.js`: iPhones by screen size (`IPHONE_SCREENS`; add new models there, newest first), Android by `navigator.userAgentData` or the UA. A size several iPhones share shows the size until the user picks a model in Settings > About (`store` key `deviceModel`, on the device only).
- `tools/icon-sheet.html` (serve the repo root) shows every icon in both styles and any themes, for drawing new ones.

