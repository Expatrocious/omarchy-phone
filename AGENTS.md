# Notes for AI coding agents

This repo is a no-build, dependency-free web app (ES modules). Keep it that way: no bundlers, no frameworks, no npm packages at runtime.

## Run and test

```bash
python3 -m http.server 8000     # open http://localhost:8000 at a phone-sized viewport (390x844)
node --test tests/              # must pass before every commit
```

`window.omaphone` exposes `{ state, shell, openApp, switchWs }` for quick checks in the browser console.

## Rules

- **Never use `innerHTML` with user, config or AI text.** Use `textContent` (the `h()` helper's `text:` attribute). `html:` is only for the trusted SVG strings from `icons.js`.
- **Every config change goes through `validateConfig()`** (`js/config.js`). If you add a setting, add it to `DEFAULT_CONFIG`, validate and clamp it there, describe it in `aiPrompt()`, and add a test.
- Links in config must stay `https://` only (`safeUrl`). The `sms:`/`tel:` launcher actions are hard-coded, not configurable.
- No eval, no `new Function`, no remote scripts. The calculator has its own parser.
- Apps get the shell API as their second argument. Read config through `shell.config` every time (it's a live getter); don't keep your own copy.
- Bump `VERSION` in `sw.js` and add new files to its `FILES` list when you ship.
- Don't use Omarchy's logo, artwork or code. This project is unofficial and says so.

## Add an app

In `js/apps.js`, write `function myApp(body, shell) { ... }`, build its UI into `body` with `h()`, and optionally return a cleanup function (clear timers there). Then add it to `APPS`:

```js
{ id: "myapp", name: "My App", short: "Mine", icon: "star", mount: myApp, single: true }
```

`single: true` focuses the existing window instead of opening a second one. Add the id to the `known` set in `validateConfig` so it can be a home-screen favorite, and to the list in `aiPrompt()`.

## Shell API

`shell.config`, `shell.setConfig(patch, {quiet})`, `shell.replaceConfig(config)`, `shell.openApp(id)`, `shell.openWeb(url)`, `shell.toast(text)`, `shell.lock()`, `shell.reboot()`, `shell.reset()`, `shell.close()` (closes this window).

## Style

Use the CSS variables (`--bg --surface --fg --muted --accent --alt --green --red --yellow --gap --radius --border`) so every theme works, including the light one (Catppuccin Latte). Reuse `.btn`, `.chip`, `.card`, `.label`, `.field`, `.row`.
