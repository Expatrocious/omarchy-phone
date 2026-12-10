# Omarchy-style Phone (unofficial)

A phone in the style of [Omarchy](https://omarchy.org/), running in your browser. It uses Omarchy's own logo, its 23 theme palettes and wallpapers, and its papercraft and arcade app icons, recolored per theme the way Omarchy does it. Add a phone with contacts, a camera, folders, tiling workspaces, a terminal, games, widgets and a "customize with AI" flow that works with the AI chat you already use.

**Try it:** https://expatrocious.github.io/omarchy-phone/

> Unofficial fan build. Not affiliated with or endorsed by Omarchy, DHH or 37signals. Omarchy's logo, palettes, wallpapers and icons are used under their MIT license; see [NOTICE.md](NOTICE.md).

## Put it on your home screen

- **iPhone:** open the link in Safari, tap **Share**, then **Add to Home Screen**. It opens full screen like an app.
- **Android:** open it in Chrome, tap **⋮**, then **Install app**.

After the first visit it works offline (except weather and web apps). New versions load by themselves when you open the app or come back to it.

## What's inside

| | |
|---|---|
| **Status bar** | The Omarchy menu, the day and time, notifications, Wi-Fi and battery. Pull it down for quick settings (two-column tiles, brightness) and your notifications. |
| **Home screens** | Up to 6 pages on a 4x6 grid of widgets, app icons and folders, a Search pill and a dock with folders. Hold an empty spot to edit. |
| **Folders** | Group apps and web apps (the dock starts with Games and Google). Tap to open, the pencil to rename or pick apps. |
| **Widgets** | fastfetch, date & weather, clock, calendar, notes, quick toggles, a pixel pet, game scores, Conway's Life, battery, a message of the day, plus your own made with AI. |
| **Workspaces** | Every app opens in its own numbered workspace, like Hyprland. The split button tiles up to 3 apps side by side (dwindle layout). |
| **Phone** | Favorites, Recents, Contacts and a keypad. Contacts stay on your phone. Calls and texts hand off to your phone's own apps. |
| **Camera & Photos** | Take photos with the front or back camera, then view, share, save, delete or set one as your wallpaper. Photos stay on your phone until you share them. |
| **Apps** | Terminal, Activity (a btop-style monitor), Notes, Calculator, Clock (world clock, stopwatch, timer), Weather, Messages, Contacts, Themes (live previews), Settings (with "about this phone"), Web Apps, Customize with AI, About. |
| **Games** | Snake, Mines and Bricks, drawn in your theme's colors, with best scores. |
| **Sideways** | Turn the phone and it becomes an Omarchy desktop: the bar turns into Omarchy's desktop bar (workspaces 1-5 you can tap, the clock in the middle), tiled apps sit side by side, home is 8 icons wide with the dock down the side, and the home buttons move to a rail on the right edge. Apps lay themselves out for a wide window: the dialer beside its keypad, a scientific calculator (sin, cos, tan and their inverses, ln, log, √, powers, factorial, π, e, degrees or radians), btop's full layout in Activity, the camera's shutter on the side, a wider Snake board, Mines turned on its side, and a StandBy-style lock screen with a huge clock. The same layouts show on a tablet or a wide desktop window. |
| **Terminal** | `fastfetch`, `omarchy-theme-set nord`, `omarchy-theme-next`, `bg next`, `top`, `btop` (opens Activity), `cal`, `weather`, `omasay`, `ask …`, Tab completion and history. Type `help`. |
| **Themes** | All 23 Omarchy themes with their wallpapers, the Omarchy wordmark as a wallpaper, or your own photo. App icons in Omarchy's papercraft or arcade style. Corners, borders, gaps and text size are adjustable. |
| **Lock & screensaver** | A lock screen with a big clock, your notifications and an optional PIN (stored as a salted hash), and Omarchy's screensaver: the logo decoding itself. |
| **Web apps** | Gmail, Google Messages, Calendar, Drive, Photos, Maps, YouTube, Keep, Meet, Claude, ChatGPT, Grok. Google's apps and YouTube (also Docs, Sheets, Slides and Gemini when you add them) get icons drawn in the papercraft or arcade style and your theme's colors, or their own icons if you prefer; other sites show their own icon at the sharpest size they offer. Add any site. |

Getting around: the **bottom bar** has back, the home bar (back to the first home page from anywhere; hold it for recent apps) and recent apps; swipe it sideways to change workspace (sideways, it's a rail on the right edge: swipe in for home, up or down to change workspace). **Swipe up** on home (or tap Search) for every app; anything that isn't an app becomes a question for your AI. Keyboard: Ctrl+Space search, Alt+Space menu, Alt+1-9 workspaces, Esc back.

### Google services and texting

Web apps open on the real sites in your browser, so you sign in to Google (or anything else) on Google's own page. This app never sees passwords and stores nothing on a server.

Calls and texts go through your phone's own Phone and Messages apps (`tel:` and `sms:` links): a web page can't send texts by itself.

## Activity (btop for your phone)

Boxes with dotted graphs and meters like btop: **cpu** (how busy the app's thread is, frame rate, cores, uptime), **mem** (the app's memory where the browser shares it, page size, storage, battery on Android), **net** (a ping to the app's server every 3 seconds while it's on screen, data downloaded) and **proc** (the apps open in the phone: pick one to go to it or kill it; arrows, Enter and `k` work on a keyboard). A web app can't see the phone's real CPU, memory or other apps, so every number is one the browser really measures for this app. Type `btop` in the terminal to open it.

## Customize it with AI (no API key)

1. Open **Customize with AI** and describe what you want ("a warm sunset theme, the Omarchy logo wallpaper, Snake on my dock, call me Sam"), or switch to **new widget** ("a countdown to my trip").
2. Tap **Copy prompt** and paste it into Claude, ChatGPT, Gemini or Grok.
3. Paste the reply back and tap **Apply**.

The phone never talks to the AI itself and has no account or key: you copy the prompt over to a chat you're already signed in to, and paste the answer back. Only what you paste leaves the phone (the prompt holds your current settings and your request, never contacts, notes or photos).

The reply is JSON. Everything in it is checked before use: only known settings are kept, numbers are clamped, links must be `https://`, colors must be hex, and text never becomes markup. Settings has **export**, **import** and **reset to stock**.

Building something bigger (a new app, widget or game)? See [AGENTS.md](AGENTS.md); it's written for AI coding agents.

## Privacy

Everything stays in your browser on that device, including your contacts and photos: no accounts, analytics, tracking or cookies. Outside requests: Weather sends only the place you pick to [Open-Meteo](https://open-meteo.com/), and web app icons load from those sites (or from Google's and DuckDuckGo's icon servers for sites without one). The phone's model comes from its screen size (iPhone) or what the browser shares (Android); nothing is sent.

## Make your own copy

Anyone can use the link above, read this code and copy it, but only the owner can change this repo or the site at that link. Your settings, contacts and photos live on your own phone, so nobody else's changes touch them.

To make a version that's yours to change:

1. Sign in to GitHub and tap **Fork** at the top of this repo. That makes your own copy under your account.
2. In your fork: **Settings → Pages → Deploy from a branch → main / (root) → Save**.
3. A minute later your copy is live at `https://<your-username>.github.io/omarchy-phone/`. Change anything there; it never changes this one.

Ideas and fixes for this one are welcome as an issue or a pull request; the owner decides what goes in.

Plain HTML, CSS and JavaScript modules: no build step, no runtime dependencies.

```bash
git clone https://github.com/Expatrocious/omarchy-phone
cd omarchy-phone
python3 -m http.server 8000   # then open http://localhost:8000
node --test tests/            # logic tests (Node 22+)
node tools/e2e.mjs            # drives headless Chromium through every screen at phone sizes, offline and through an update
```

The offline cache only runs over https, so it stays out of the way while you edit locally (add `?sw` to the local address to try it, then clear the site's data). When you change files, bump `VERSION` in `sw.js` so installed phones pick up the update.

```
index.html               page shell
css/app.css              all styles (every color is a theme variable)
js/main.js               the shell: status bar, home pages, folders, dock, workspaces and tiling, menu, search, shade, lock, screensaver
js/apps.js               the built-in apps (phone and contacts, camera, photos, terminal, settings and the rest)
js/activity.js           Activity, the btop-style monitor (its numbers come from js/monitor.js)
js/games.js              Snake, Mines, Bricks (rules in games-core.js)
js/widgets.js            home-screen widgets
js/config.js             default config, validation, AI prompts
js/themes.js             palettes, CSS variables, wallpapers
js/icon-palette.js       Omarchy's icon coloring rules
js/paper-icons.js        the papercraft icons drawn for this project, in Omarchy's papercraft style
js/pixel-icons.js        the pixel icons drawn for this project, and both icon sets
js/device.js             which phone this is (iPhone screen sizes, Android model names)
js/store.js              what stays on the device: settings, notes, the wallpaper photo, camera photos
js/omarchy-*.js          generated from Omarchy's files by tools/build-assets.py
js/terminal.js           terminal commands and Tab completion
sw.js                    offline cache
```

`tools/build-assets.py` regenerates the themes, wallpapers, icons and font subsets from an Omarchy install (`/usr/share/omarchy`).

## Credits

Logo, themes, wallpapers and the papercraft and arcade app icon designs: [Omarchy](https://github.com/omacom/omarchy) by David Heinemeier Hansson and contributors (MIT). Font: [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (SIL OFL 1.1). Ideas from the community Omamobile project and the people running Omarchy on real phones. Weather by [Open-Meteo](https://open-meteo.com/).

This project's own code is MIT licensed; see [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
