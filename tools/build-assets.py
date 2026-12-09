#!/usr/bin/env python3
"""Build the phone's Omarchy assets from an installed Omarchy (4.x) system.

Reads /usr/share/omarchy (MIT, (c) David Heinemeier Hansson) and the JetBrains Mono
font (OFL 1.1) and writes, inside this repo:
  js/omarchy-themes.js         every theme's palette from its colors.toml, plus its wallpapers
  wallpapers/*.webp            portrait crops of selected theme backgrounds (+ thumbs/)
  icons/omarchy-icon.svg       the Omarchy icon, traced cell by cell from icon.txt
  icons/omarchy-logo.svg       the OMARCHY wordmark (logo.svg), recolorable
  icons/icon-*.png             home-screen icons (the arcade Omarchy icon in Tokyo Night)
  js/omarchy-assets.js         the icon and wordmark as inline SVG, the ASCII art, Omarchy's arcade and papercraft app icons
  tests/fixtures/icon-roles.json  icon colors per theme from Omarchy's own omarchy-theme-icon-palette (test oracle)
  fonts/jbm-*.woff2            JetBrains Mono, subset (Latin, Cyrillic, box/block, braille)

Run on an Omarchy machine:  uv run --with fonttools --with brotli python3 tools/build-assets.py
Only js/omarchy-assets.js (icons, logo, ASCII art):  python3 tools/build-assets.py --assets-only
Wallpapers with third-party characters, brands or unclear photo licenses are left out on purpose.
"""
import json, re, subprocess, sys, tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OMA = Path("/usr/share/omarchy")
FONT_DIR = Path("/usr/share/fonts/TTF")

# theme -> [(background file stem, focal x 0..1)]; empty list = the wordmark wallpaper only
PICKS = {
    "tokyo-night": [("0-liftoff", .52), ("1-winding-road", .55), ("4-sunset-lake", .5), ("3-swirl-buck", .5)],
    "catppuccin": [("2-waves", .5), ("3-blue-eye", .5)],
    "catppuccin-latte": [("1-color-fade", .5)],
    "ethereal": [("1-cosmic", .5), ("2-meadow", .42)],
    "everforest": [("1-tree-tops", .5)],
    "flexoki-light": [("1-orb", .45)],
    "gruvbox": [("1-the-backwater", .45), ("5-leaves", .5)],
    "hackerman": [("1-synth-scape", .5), ("2-geometric", .62)],
    "jade-horse": [("01-mountain-horses", .5), ("03-carved-jade-horse", .42)],
    "kanagawa": [("1-kanagawa", .34)],
    "last-horizon": [("4-new-horizons", .27), ("3-bokeh", .5)],
    "lumon": [],
    "lupine": [("01-cherry-blossom-bokeh", .4), ("03-pastel-clouds", .5)],
    "matte-black": [("0-ship-at-sea", .5), ("1-dark-waters", .5)],
    "miasma": [("01-nature-of-fear", .32)],
    "nord": [("0-city-view", .35), ("1-black-moon", .45)],
    "retro-82": [("1-in-the-groove", .45), ("7-the-journey", .5), ("2-dusk-guardian", .5)],
    "ristretto": [("0-launch", .5), ("3-industrial-moon", .62)],
    "rose-pine": [("1-funky-shapes", .5)],
    "solitude": [],
    "starship": [],
    "vantablack": [("1-twisted-stairs", .5), ("2-layers-deep", .5)],
    "white": [("1-white", .5), ("2-white", .5)],
}
ORDER = ["tokyo-night", "catppuccin", "catppuccin-latte", "ethereal", "everforest", "flexoki-light", "gruvbox",
         "hackerman", "jade-horse", "kanagawa", "last-horizon", "lumon", "lupine", "matte-black", "miasma", "nord",
         "retro-82", "ristretto", "rose-pine", "solitude", "starship", "vantablack", "white"]
NAMES = {"rose-pine": "Rosé Pine", "retro-82": "Retro 82", "catppuccin-latte": "Catppuccin Latte"}
W, H = 750, 1624          # portrait wallpaper (fits iPhone aspect, ~2x on a 390pt screen)
TW, TH = 150, 325         # thumbnail

KEYS = ["accent", "selection", "muted", "background", "dark_background", "darker_background", "lighter_background",
        "foreground", "dark_foreground", "light_foreground", "bright_foreground", "red", "yellow", "orange", "green",
        "cyan", "blue", "magenta", "brown", "bright_red", "bright_yellow", "bright_green", "bright_cyan", "bright_blue",
        "bright_magenta"]
FALLBACK = {"orange": "bright_yellow", "brown": "dark_foreground", "bright_red": "red", "bright_yellow": "yellow",
            "bright_green": "green", "bright_cyan": "cyan", "bright_blue": "blue", "bright_magenta": "magenta"}
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def palette(theme):
    c = tomllib.loads((OMA / "themes" / theme / "colors.toml").read_text())
    out, missing = {}, []
    for k in KEYS:
        if not HEX.match(c.get(k) or ""):
            missing.append(k)  # filled in below; the icon colors are computed without it, as Omarchy does
        v = c.get(k) or c.get(FALLBACK.get(k, ""), "")
        if not HEX.match(v or ""):
            v = c.get("foreground", "#888888")
        out[k] = v.lower()
    for k, v in c.items():  # a theme may choose its own icon colors (Catppuccin sets icon_mark)
        if k.startswith("icon_") and HEX.match(v):
            out[k] = v.lower()
    return c.get("mode", "dark"), out, missing


def crop(src, dst, focal, w, h, quality):
    # scale to cover h, then cut a w-wide window centred on the focal point
    info = subprocess.run(["magick", "identify", "-format", "%w %h", f"{src}[0]"], capture_output=True, text=True, check=True)
    sw, sh = map(int, info.stdout.split())
    scale = max(w / sw, h / sh)
    nw, nh = round(sw * scale), round(sh * scale)
    x = min(max(round(nw * focal - w / 2), 0), nw - w)
    y = max(round((nh - h) / 2), 0)
    subprocess.run(["magick", f"{src}[0]", "-resize", f"{nw}x{nh}!", "-crop", f"{w}x{h}+{x}+{y}", "+repage",
                    "-strip", "-quality", str(quality), str(dst)], check=True)


def trace_icon():
    rows = (OMA / "icon.txt").read_text().rstrip("\n").split("\n")
    width = max(len(r) for r in rows)
    rects = []
    for y, row in enumerate(rows):
        x = 0
        while x < len(row):
            if row[x] == "█":
                start = x
                while x < len(row) and row[x] == "█":
                    x += 1
                rects.append(f'<rect x="{start}" y="{y * 2}" width="{x - start}" height="2"/>')
            else:
                x += 1
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {len(rows) * 2}" fill="currentColor" '
            f'shape-rendering="crispEdges">{"".join(rects)}</svg>\n')


# Omarchy's own app icons the phone uses, in both of Omarchy's recolorable sets (same names, same color roles)
ARCADE = ["omarchy", "omarchy-terminal", "omacalc", "omawrite", "omarchy-browser", "omarchy-agent-logo", "omarchy-game-vibes", "omaview", "folio", "btop"]
PAPERCRAFT = ARCADE


def icon_roles(theme):
    """Icon colors exactly as Omarchy computes them (bin/omarchy-theme-icon-palette)."""
    c = tomllib.loads((OMA / "themes" / theme / "colors.toml").read_text())
    lines = "".join(f"{k}\t{v}\n" for k, v in c.items()) + "".join(f"raw_{k}\t{v}\n" for k, v in c.items() if k != "mode")
    out = subprocess.run([str(OMA / "bin" / "omarchy-theme-icon-palette")], input=lines, capture_output=True, text=True, check=True).stdout
    return {k: v.lower() for k, v in sorted(l.split("\t") for l in out.strip().split("\n"))}


def template(name, style="arcade"):
    """An Omarchy icon template, cleaned: no title, description or comments, placeholders as {{role}}."""
    t = (OMA / "icons" / style / f"{name}.svg.tpl").read_text()
    t = re.sub(r"<title>.*?</title>|<desc>.*?</desc>|<!--.*?-->", "", t, flags=re.S)
    t = re.sub(r"\{\{\s*(\w+)\s*\}\}", r"{{\1}}", t)
    return re.sub(r"\s+", " ", t).replace("> <", "><").strip()


def compact(txt):
    """Half-size ASCII: every other column and row, so the icon fits a phone terminal."""
    rows = txt.rstrip("\n").split("\n")
    return "\n".join(r[::2].rstrip() for r in rows[::2])


def mini_logo():
    """The Omarchy mark at 15x15 units drawn with half blocks: 15 columns by 8 rows, for fastfetch."""
    d = re.search(r'd="([^"]+)"', template("omarchy")).group(1)
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="15" height="16" viewBox="0 0 15 16"><path fill="#fff" d="{d}"/></svg>'
    png = subprocess.run(["magick", "-background", "black", "svg:-", "-threshold", "50%", "-depth", "8", "gray:-"],
                         input=svg.encode(), capture_output=True, check=True).stdout
    px = [[png[y * 15 + x] > 127 for x in range(15)] for y in range(16)]
    glyph = {(True, True): "█", (True, False): "▀", (False, True): "▄", (False, False): " "}
    return "\n".join("".join(glyph[(px[y][x], px[y + 1][x])] for x in range(15)).rstrip() for y in range(0, 16, 2))


def write_assets():
    """js/omarchy-assets.js: the Omarchy icon and wordmark, ASCII art, and the arcade and papercraft app icons."""
    logo = (OMA / "logo.svg").read_text().replace('fill="#000"', 'fill="currentColor"')
    assets = ("// Generated by tools/build-assets.py from Omarchy (MIT, (c) David Heinemeier Hansson). Do not edit by hand.\n"
              f"export const OMARCHY_ICON_SVG = {json.dumps(trace_icon().strip())};\n"
              f"export const OMARCHY_LOGO_SVG = {json.dumps(re.sub(r'\\s+', ' ', logo).strip())};\n"
              f"export const ICON_TXT = {json.dumps(compact((OMA / 'icon.txt').read_text()))};\n"
              f"export const MINI_TXT = {json.dumps(mini_logo())};\n"
              f"export const LOGO_TXT = {json.dumps((OMA / 'logo.txt').read_text().rstrip())};\n"
              f"export const ARCADE = {json.dumps({n: template(n) for n in ARCADE}, indent=1)};\n"
              f"export const PAPERCRAFT = {json.dumps({n: template(n, 'papercraft') for n in PAPERCRAFT}, indent=1)};\n")
    (ROOT / "js" / "omarchy-assets.js").write_text(assets)
    print("wrote js/omarchy-assets.js")


def main():
    if "--assets-only" in sys.argv:
        return write_assets()
    (ROOT / "wallpapers" / "thumbs").mkdir(parents=True, exist_ok=True)
    (ROOT / "icons").mkdir(exist_ok=True)
    (ROOT / "fonts").mkdir(exist_ok=True)
    themes = {}
    for t in ORDER:
        mode, colors, missing = palette(t)
        walls = []
        for i, (stem, focal) in enumerate(PICKS[t], 1):
            src = next((OMA / "themes" / t / "backgrounds").glob(stem + ".*"))
            name = f"{t}-{i}.webp"
            crop(src, ROOT / "wallpapers" / name, focal, W, H, 74)
            crop(src, ROOT / "wallpapers" / "thumbs" / name, focal, TW, TH, 60)
            walls.append({"file": name, "title": stem.split("-", 1)[1].replace("-", " ")})
        themes[t] = {"name": NAMES.get(t, t.replace("-", " ").title()), "mode": mode, "colors": colors, "missing": missing, "wallpapers": walls}
        print(f"{t:18} {mode:5} {len(walls)} wallpapers")
    js = ("// Generated by tools/build-assets.py from Omarchy's own themes (MIT, (c) David Heinemeier Hansson).\n"
          "// Palettes come from each theme's colors.toml. Do not edit by hand.\n"
          f"export const OMARCHY_THEMES = {json.dumps(themes, indent=1, ensure_ascii=False)};\n"
          f"export const THEME_ORDER = {json.dumps(ORDER)};\n")
    (ROOT / "js" / "omarchy-themes.js").write_text(js)
    (ROOT / "icons" / "omarchy-icon.svg").write_text(trace_icon())
    logo = (OMA / "logo.svg").read_text().replace('fill="#000"', 'fill="currentColor"')
    (ROOT / "icons" / "omarchy-logo.svg").write_text(logo)
    roles = {t: icon_roles(t) for t in ORDER}
    (ROOT / "tests" / "fixtures").mkdir(parents=True, exist_ok=True)
    (ROOT / "tests" / "fixtures" / "icon-roles.json").write_text(json.dumps(roles, indent=1) + "\n")
    write_assets()
    # Home-screen icons: Omarchy's arcade logo icon in Tokyo Night on the theme background
    tn = roles["tokyo-night"]
    svg = re.sub(r"\{\{(\w+)\}\}", lambda m: tn[m.group(1)], template("omarchy"))
    tmp = ROOT / "icons" / "_app.svg"
    tmp.write_text(svg)
    for size, name in ((512, "icon-512.png"), (192, "icon-192.png"), (180, "apple-touch-icon.png")):
        inner = round(size * 0.66)
        subprocess.run(["magick", "-background", "none", "-density", "300", str(tmp), "-resize", f"{inner}x{inner}",
                        "-gravity", "center", "-background", "#1a1b26", "-extent", f"{size}x{size}", str(ROOT / "icons" / name)], check=True)
    tmp.unlink()
    (ROOT / "icons" / "icon.svg").write_text(svg.replace('width="512" height="512"', 'width="512" height="512" style="background:#1a1b26"'))
    # JetBrains Mono, subset: Latin, Cyrillic, punctuation, arrows, math, box drawing, blocks, shapes, braille
    ranges = "U+0020-007E,U+00A0-017F,U+0400-045F,U+2010-2027,U+2030-205E,U+2190-21FF,U+2200-22FF,U+2300-23FF,U+2500-25FF,U+2600-26FF,U+2800-28FF"
    for style in ("Regular", "Bold"):
        subprocess.run([sys.executable, "-m", "fontTools.subset", str(FONT_DIR / f"JetBrainsMonoNerdFont-{style}.ttf"),
                        f"--unicodes={ranges}", "--flavor=woff2", "--layout-features=*", "--no-hinting",
                        f"--output-file={ROOT / 'fonts' / ('jbm-' + style.lower() + '.woff2')}"], check=True)
    print("done")


if __name__ == "__main__":
    main()
