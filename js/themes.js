// Color themes. Palettes follow each scheme's published colors (Tokyo Night, Catppuccin, Gruvbox, Nord,
// Everforest, Rosé Pine, Kanagawa); "Jade" is this project's own.
export const THEMES = {
  "tokyo-night": { name: "Tokyo Night", bg: "#1a1b26", surface: "#24283b", fg: "#c0caf5", muted: "#565f89", accent: "#7aa2f7", alt: "#bb9af7", green: "#9ece6a", red: "#f7768e", yellow: "#e0af68" },
  "catppuccin": { name: "Catppuccin", bg: "#1e1e2e", surface: "#313244", fg: "#cdd6f4", muted: "#6c7086", accent: "#b4befe", alt: "#f5c2e7", green: "#a6e3a1", red: "#f38ba8", yellow: "#f9e2af" },
  "catppuccin-latte": { name: "Catppuccin Latte", light: true, bg: "#eff1f5", surface: "#e6e9ef", fg: "#4c4f69", muted: "#8c8fa1", accent: "#1e66f5", alt: "#8839ef", green: "#40a02b", red: "#d20f39", yellow: "#df8e1d" },
  "gruvbox": { name: "Gruvbox", bg: "#282828", surface: "#3c3836", fg: "#ebdbb2", muted: "#928374", accent: "#d79921", alt: "#d3869b", green: "#b8bb26", red: "#fb4934", yellow: "#fabd2f" },
  "nord": { name: "Nord", bg: "#2e3440", surface: "#3b4252", fg: "#eceff4", muted: "#616e88", accent: "#88c0d0", alt: "#b48ead", green: "#a3be8c", red: "#bf616a", yellow: "#ebcb8b" },
  "everforest": { name: "Everforest", bg: "#2d353b", surface: "#343f44", fg: "#d3c6aa", muted: "#859289", accent: "#a7c080", alt: "#d699b6", green: "#a7c080", red: "#e67e80", yellow: "#dbbc7f" },
  "rose-pine": { name: "Rosé Pine", bg: "#191724", surface: "#1f1d2e", fg: "#e0def4", muted: "#6e6a86", accent: "#ebbcba", alt: "#c4a7e7", green: "#9ccfd8", red: "#eb6f92", yellow: "#f6c177" },
  "kanagawa": { name: "Kanagawa", bg: "#1f1f28", surface: "#2a2a37", fg: "#dcd7ba", muted: "#727169", accent: "#7e9cd8", alt: "#957fb8", green: "#98bb6c", red: "#c34043", yellow: "#e6c384" },
  "jade": { name: "Jade", bg: "#0f1714", surface: "#17231e", fg: "#d7e8df", muted: "#6f8a7e", accent: "#8bcbb1", alt: "#e5b567", green: "#8bcbb1", red: "#e07a7a", yellow: "#e5b567" },
};

export const THEME_KEYS = ["bg", "surface", "fg", "muted", "accent", "alt", "green", "red", "yellow"];

export const WALLPAPERS = ["aurora", "grid", "dots", "horizon", "solid"];

/** All themes: built-in plus the user's custom ones (custom ids win). */
export function allThemes(config) {
  const out = { ...THEMES };
  for (const t of config?.customThemes || []) out[t.id] = t;
  return out;
}

/** CSS background for a wallpaper style in a theme. */
export function wallpaperCSS(style, t) {
  switch (style) {
    case "grid":
      return `linear-gradient(${t.bg}00, ${t.bg}),
        repeating-linear-gradient(0deg, ${t.muted}22 0 1px, transparent 1px 32px),
        repeating-linear-gradient(90deg, ${t.muted}22 0 1px, transparent 1px 32px), ${t.bg}`;
    case "dots":
      return `radial-gradient(${t.muted}55 1.2px, transparent 1.6px) 0 0/22px 22px, ${t.bg}`;
    case "horizon":
      return `radial-gradient(120% 60% at 50% 105%, ${t.accent}55, transparent 60%),
        radial-gradient(80% 40% at 50% 100%, ${t.alt}44, transparent 70%),
        linear-gradient(180deg, ${t.bg}, ${t.surface})`;
    case "solid":
      return t.bg;
    case "aurora":
    default:
      return `radial-gradient(90% 55% at 15% 10%, ${t.accent}40, transparent 60%),
        radial-gradient(70% 50% at 90% 35%, ${t.alt}38, transparent 60%),
        radial-gradient(80% 45% at 40% 95%, ${t.green}30, transparent 65%), ${t.bg}`;
  }
}
