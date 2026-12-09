# Notes for AI coding agents

This repo is a no-build, dependency-free web app (ES modules). Keep it that way: no bundlers, no frameworks, no npm packages at runtime.

## Run and test

```bash
python3 -m http.server 8000     # open http://localhost:8000 at a phone-sized viewport (390x844)
node --test tests/              # must pass before every commit
node tools/e2e.mjs              # headless Chromium at 375x667, 390x844, 430x932, then offline and a staged update; must pass too
node tools/e2e.mjs --shots /tmp/shots --viewports 390x844 --only terminal   # screenshots for a look
```

`window.omaphone` exposes `{ state, shell, openApp, switchTo, openDrawer, openMenu, openShade, openSwitcher, showLock, tryUnlock, screensaver, stopSaver, editHome, widgetSheet, placeOnHome, notify, closeOverlays, setTheme, config }` for checks in the console.

## Rules

- **Never use `innerHTML` with user, config or AI text.** Use the `h()` helper's `text:` attribute. `html:` is only for constant SVG strings (`icons.js`, `omarchy-assets.js`).
- **Every config change goes through `validateConfig()`** (`js/config.js`). A new setting goes in `DEFAULT_CONFIG`, is validated and clamped there, is described in `aiPrompt()`, and gets a test.
- Links in config stay `https://` only (`safeUrl`). The `tel:` and `sms:` actions are hard-coded, not configurable.
- No eval, no `new Function`, no remote scripts. The calculator has its own parser.
- Read config through `shell.config` every time (it's a live getter); don't keep a copy.
- Colors only through the theme variables (`--bg --bg-dark --bg-darker --bg-light --fg --fg-dim --fg-light --fg-bright --muted --sel --accent --on-accent --red --orange --yellow --green --cyan --blue --magenta --brown`), so all 23 themes work, including the light ones (Catppuccin Latte, Flexoki Light). Canvas code reads them with `cssVar()` and redraws on `shell.onTheme()`.
- Look: square corners by default (`--radius`), `--border` wide lines, titled boxes (`box(title, cls, ...kids)`), JetBrains Mono, lowercase labels. Reuse `.btn`, `.chip`, `.icon-btn`, `.field`, `.row`, `.box`.
- Omarchy's assets are MIT (see NOTICE.md): keep the credits and the "unofficial, not affiliated" line. Don't use Omarchy's brand or character artwork beyond what's listed there, and never theme-recolor a third-party web app's icon.
- Games are genres (snake, minefield, brick wall), never copies of a named game's look, levels or characters.
- Bump `VERSION` in `sw.js` and list new files in it when you ship. Installed phones reload into the new version within seconds of opening the app (`watchUpdates` in `main.js`); the service worker only runs over https, or on localhost with `?sw`.

## Add an app

1. In `js/apps.js`, write `function myApp(body, shell, opts) { ... }`. Build the UI into `body` with `h()`; return a cleanup function if you start timers or listeners. Add it to `MOUNTS`.
2. In `js/catalog.js`, add `{ id: "myapp", name: "My App", short: "Mine", icon: "<icon>" }` to `APP_META` (`game: true` puts it under games).
3. The icon is a template name: one of Omarchy's arcade icons (`ARCADE` in `omarchy-assets.js`) or a pixel icon you draw in `js/pixel-icons.js` (`DRAW`), colored by the theme's icon roles.

Each app opens in its own workspace; opening it again focuses it. Pause animations when `shell.visible()` is false.

## Add a widget

Add a function to `BUILTIN` in `js/widgets.js` that fills the element and returns `{ update(now), every: seconds, cleanup }`, add its entry (name, size, description) to `WIDGET_META` in `js/catalog.js`, and optionally a title in `TITLES`. Sizes are columns x rows on the 4x6 home grid. Size text with container units (`cqh`, `cqw`); a widget is a size container.

## Shell API (second argument of every app, widget and game)

`config`, `quick`, `theme`, `setConfig(patch, {quiet})`, `replaceConfig(config)`, `setTheme(id)`, `setWallpaper(value)`, `setQuick(patch)`, `onTheme(fn)`, `onQuick(fn)`,
`openApp(id, opts)`, `openWeb(url)`, `toast(text)`, `notify(title, body, {app, sound})`, `sfx(kind)`, `vibrate(ms)`, `weather.{cached,get,listen,setPlace}`, `timer.{start,stop,left}`,
`lock()`, `reboot()`, `reset()`, `close()`, `visible()`, `homeVisible()`, `menu()`, `screensaver()`, `editHome()`, `widgetSheet()`, `placeOnHome(item)`,
`hasPin()`, `clearPin()`, `pinSetup(done)`, `dial(number)`, `text(number, body)`, `device()`, `uptime()`, `battery()`, `batteryInfo()`, `running()`, `termContext(cols, history)`.
