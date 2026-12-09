# Omarchy-style Phone (unofficial)

A tiling-desktop phone that runs in your browser. It brings the look and feel of a keyboard-first Linux setup like [Omarchy](https://omarchy.org/) to any phone: workspaces, tiling windows, a fuzzy launcher, themes, a terminal, and a "customize with AI" flow that works with the AI chat you already use.

**Try it:** https://expatrocious.github.io/omarchy-phone/

> Unofficial fan project. Not affiliated with or endorsed by Omarchy, DHH or 37signals. No code, logos or artwork from Omarchy are used; the color schemes belong to their authors (credited below).

## Put it on your home screen

- **iPhone:** open the link in Safari, tap **Share**, then **Add to Home Screen**. It opens full screen like an app.
- **Android:** open it in Chrome, tap **⋮**, then **Install app**.

After the first visit it works offline (except weather and web apps).

## What's inside

| | |
|---|---|
| **Tiling windows** | Up to 4 apps per workspace, laid out like a dwindle tiling window manager. Tap ⤢ for fullscreen, × to close. |
| **Workspaces** | 3 to 9 of them in the top bar. Swipe left/right on the bar or empty space, or tap a number. |
| **Launcher** | The search pill at the bottom (or swipe up). Fuzzy search over apps, web apps, themes and actions. |
| **Menu** | The tile button: Apps, Learn, Style, Setup, System. |
| **Apps** | Terminal, Notes, Calculator, Clock (stopwatch + timer), Weather, Themes, Web Apps, Customize with AI, About. |
| **Terminal** | `help`, `fastfetch`, `theme nord`, `wallpaper grid`, `set gaps 12`, `open notes`, `web https://…` and more. |
| **Themes** | Tokyo Night, Catppuccin (Mocha + Latte), Gruvbox, Nord, Everforest, Rosé Pine, Kanagawa, Jade, plus your own. Gaps, corners, borders and text size are adjustable. |
| **Web apps** | Gmail, Google Messages, Calendar, Drive, Photos, Maps, YouTube, Keep, Meet, Claude, ChatGPT, Grok. Add any site. |

### Google services and texting

Web apps open on the real sites in your browser, so you sign in to Google (or anything else) on Google's own page. This app never sees passwords and stores nothing on a server.

Texting, honestly: a web page can't send SMS or iMessage by itself. Search **"text"** in the launcher to jump into your phone's own Messages app. **Google Messages for Web** works too, but only paired with an Android phone that runs Google Messages.

## Customize it with AI (no API key)

1. Open **Customize with AI** and describe what you want ("a warm sunset theme, bigger gaps, add Duolingo, call me Sam").
2. Tap **Copy prompt** and paste it into Claude, ChatGPT, Gemini or Grok.
3. Paste the reply back and tap **Apply**.

The reply is a JSON config. Everything in it is checked before use: only known settings are kept, numbers are clamped, links must be `https://`, colors must be hex, and text never becomes markup. **Export config** / **Import file** back it up or move it to another phone. **Reset to stock** undoes everything except your notes.

Building a bigger change (a new app, a new widget)? See [AGENTS.md](AGENTS.md); it's written for AI coding agents.

## Privacy

Everything stays in your browser's local storage on that device. The only outside request the app itself makes is Weather: it sends the place you pick to [Open-Meteo](https://open-meteo.com/) (free, no account). No analytics, no tracking, no cookies.

## Make your own copy

It's plain HTML, CSS and JavaScript modules: no build step, no dependencies.

```bash
git clone https://github.com/Expatrocious/omarchy-phone
cd omarchy-phone
python3 -m http.server 8000   # then open http://localhost:8000
node --test tests/            # logic tests (Node 20+)
```

To host your own for free: fork the repo, then **Settings → Pages → Deploy from a branch → main / (root)**. When you change files, bump `VERSION` in `sw.js` so installed phones pick up the update.

```
index.html             page shell
css/app.css            all styles (themes are CSS variables)
js/main.js             window manager, bar, launcher, menu, gestures, lock, boot
js/apps.js             the built-in apps
js/config.js           default config, validation, AI prompt
js/themes.js           color schemes and wallpapers
js/layout.js           dwindle tiling + fuzzy search
js/terminal.js         terminal commands
js/calc.js             calculator parser (no eval)
js/icons.js            inline SVG icons
sw.js                  offline cache
```

## Credits

Inspired by [Omarchy](https://omarchy.org/) and by phone-as-desktop experiments. Color schemes: [Tokyo Night](https://github.com/folke/tokyonight.nvim), [Catppuccin](https://catppuccin.com/), [Gruvbox](https://github.com/morhetz/gruvbox), [Nord](https://www.nordtheme.com/), [Everforest](https://github.com/sainnhe/everforest), [Rosé Pine](https://rosepinetheme.com/), [Kanagawa](https://github.com/rebelot/kanagawa.nvim). Weather by [Open-Meteo](https://open-meteo.com/).

MIT licensed. See [LICENSE](LICENSE).
