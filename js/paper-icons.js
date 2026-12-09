// App icons drawn in the style of Omarchy's papercraft set (icons/papercraft in Omarchy, MIT) for the phone's
// own apps that Omarchy has no icon for. Same rules as Omarchy's: flat pieces seen from the front, each with
// one hard shadow straight down, in the theme's icon roles ({{icon_main}} and the rest), so every theme
// recolors them exactly like Omarchy's own icons.

const SH = "{{icon_shadow}}", MAIN = "main", PAPER = "{{icon_paper}}", BODY = "{{icon_body}}", EDGE = "{{icon_edge}}",
  INK = "{{icon_ink}}", MARK = "{{icon_mark}}", RED = "{{icon_red}}", ORANGE = "{{icon_orange}}";
const rot = (deg, cx = 256, cy = 256) => `transform="rotate(${deg} ${cx} ${cy})"`;

/** Builds one icon. Main-colored pieces are one gradient (main to main_end, top left to bottom right) seen
 *  through a mask of their shapes, so turned and scaled shapes share the same smooth gradient. */
function draw(build) {
  const defs = [];
  const api = {
    // shapes (no fill of their own) drawn twice: a hard shadow dy below, then in fill
    piece(shapes, fill, dy = 8) {
      const shadow = `<g fill="${SH}" transform="translate(0 ${dy})">${shapes}</g>`;
      if (fill !== MAIN) return shadow + `<g fill="${fill}">${shapes}</g>`;
      const id = "k" + defs.length;
      defs.push(`<mask id="${id}"><g fill="#fff">${shapes}</g></mask>`);
      return shadow + `<rect width="512" height="512" fill="url(#m)" mask="url(#${id})"/>`;
    },
    // a dark body with Omarchy's edge line, as its terminal and calculator
    body: (shapes, dy = 8) => `<g fill="${SH}" transform="translate(0 ${dy})">${shapes}</g><g fill="${BODY}" stroke="${EDGE}" stroke-width="3">${shapes}</g>`,
    // a round-capped stroke, shadow first
    line: (d, stroke, w, dy = 8) => [[SH, `transform="translate(0 ${dy})"`], [stroke === MAIN ? "url(#m)" : stroke, ""]].map(([c, t]) =>
      `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${t}/>`).join(""),
    def: (s) => { defs.push(s); return ""; },
  };
  const body = build(api);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs>' +
    '<linearGradient id="m" gradientUnits="userSpaceOnUse" x1="96" y1="96" x2="416" y2="416"><stop stop-color="{{icon_main}}"/><stop offset="1" stop-color="{{icon_main_end}}"/></linearGradient>' +
    defs.join("") + `</defs><g transform="translate(256 256) scale(1.2) translate(-256 -256)">${body}</g></svg>`;
}

const SCREEN = '<rect x="92" y="104" width="328" height="304" rx="28"/>';

export const PAPER_ICONS = {
  // A wall clock: a bezel in the main color, a pale face, ink ticks, a dark hour hand and a minute hand in the highlight
  clock: draw((d) => d.piece('<circle cx="256" cy="256" r="156"/>', MAIN) +
    `<circle cx="256" cy="256" r="124" fill="${PAPER}"/>` +
    `<g fill="${INK}"><rect x="248" y="146" width="16" height="30" rx="8"/><rect x="248" y="336" width="16" height="30" rx="8"/>` +
    '<rect x="146" y="248" width="30" height="16" rx="8"/><rect x="336" y="248" width="30" height="16" rx="8"/></g>' +
    d.piece(`<rect x="243" y="188" width="26" height="84" rx="13" ${rot(-52)}/>`, BODY, 5) +
    d.piece(`<rect x="247" y="158" width="18" height="114" rx="9" ${rot(64)}/>`, MARK, 5) +
    `<circle cx="256" cy="256" r="20" fill="${BODY}"/><circle cx="256" cy="256" r="8" fill="${MARK}"/>`),

  // A sun with short rays, half behind a pale cloud
  weather: draw((d) => d.piece([-90, -45, 0, 45, 90].map((a) => `<rect x="196" y="74" width="22" height="40" rx="11" ${rot(a, 207, 196)}/>`).join(""), ORANGE, 5) +
    d.piece('<circle cx="207" cy="196" r="80"/>', ORANGE) +
    `<circle cx="180" cy="168" r="20" fill="${PAPER}" opacity=".45"/>` +
    d.piece('<circle cx="232" cy="300" r="66"/><circle cx="306" cy="266" r="84"/><circle cx="374" cy="314" r="52"/><rect x="170" y="300" width="256" height="74" rx="37"/>', PAPER) +
    `<rect x="214" y="338" width="150" height="16" rx="8" fill="${INK}" opacity=".35"/>`),

  // A handset in the main color with two call waves in the highlight
  phone: draw((d) => d.piece('<path transform="translate(81 95) scale(14)" d="M6 3h3l1.5 4-2 1.5a11 11 0 0 0 7 7l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>', MAIN) +
    d.line("M277 186A49 49 0 0 1 326 235", MARK, 22, 6) + d.line("M277 137A98 98 0 0 1 375 235", MARK, 22, 6)),

  // Two speech bubbles: a dark one behind, the main one in front with three pale dots
  chat: draw((d) => d.body('<path d="M248 112h130a42 42 0 0 1 42 42v68a42 42 0 0 1-30 40l6 40-48-38h-100a42 42 0 0 1-42-42v-68a42 42 0 0 1 42-42z"/>') +
    d.piece('<rect x="92" y="186" width="262" height="176" rx="48"/><path d="M144 340l-26 62 86-44z"/>', MAIN) +
    `<g fill="${PAPER}"><circle cx="164" cy="274" r="20"/><circle cx="223" cy="274" r="20"/><circle cx="282" cy="274" r="20"/></g>`),

  // An address card: a pale card, a person in a main-colored disc, two lines of ink and a bookmark in the highlight
  contacts: draw((d) => d.def('<clipPath id="av"><circle cx="256" cy="222" r="74"/></clipPath>') +
    d.piece('<rect x="108" y="112" width="296" height="292" rx="28"/>', PAPER) +
    d.piece('<circle cx="256" cy="222" r="74"/>', MAIN, 6) +
    `<g clip-path="url(#av)" fill="${PAPER}"><circle cx="256" cy="204" r="28"/><ellipse cx="256" cy="284" rx="54" ry="38"/></g>` +
    `<rect x="172" y="322" width="168" height="20" rx="10" fill="${INK}"/><rect x="200" y="356" width="112" height="16" rx="8" fill="${INK}" opacity=".55"/>` +
    d.piece('<path d="M346 98h40v80l-20-16-20 16z"/>', MARK, 5)),

  // A camera: main-colored body with its hump, a pale lens ring around dark glass, a flash and a shutter button
  camera: draw((d) => d.body('<rect x="114" y="144" width="56" height="34" rx="10"/>', 5) +
    d.piece('<rect x="92" y="168" width="328" height="220" rx="42"/><rect x="186" y="132" width="132" height="76" rx="20"/>', MAIN) +
    `<rect x="92" y="238" width="328" height="24" fill="${SH}" opacity=".22"/>` +
    d.piece('<circle cx="256" cy="282" r="90"/>', PAPER, 6) +
    `<circle cx="256" cy="282" r="64" fill="${BODY}" stroke="${EDGE}" stroke-width="3"/>` +
    `<circle cx="256" cy="282" r="34" fill="${EDGE}"/><circle cx="234" cy="260" r="13" fill="${PAPER}" opacity=".85"/>` +
    d.piece('<rect x="346" y="192" width="46" height="26" rx="9"/>', PAPER, 4)),

  // A gear in the main color around a dark hub with a highlight
  settings: draw((d) => d.piece(`<circle cx="256" cy="256" r="118"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="226" y="90" width="60" height="76" rx="14" ${rot(a)}/>`).join("")}`, MAIN) +
    `<circle cx="256" cy="256" r="58" fill="${BODY}" stroke="${EDGE}" stroke-width="3"/><circle cx="256" cy="256" r="22" fill="${MARK}"/>`),

  // A fan of three color swatches on a dark pin
  themes: draw((d) => d.piece(`<rect x="212" y="104" width="88" height="236" rx="24" ${rot(-30, 256, 322)}/>`, ORANGE, 6) +
    d.piece(`<rect x="212" y="104" width="88" height="236" rx="24"/>`, MARK, 6) +
    d.piece(`<rect x="212" y="104" width="88" height="236" rx="24" ${rot(30, 256, 322)}/>`, MAIN, 6) +
    `<g fill="${PAPER}" opacity=".75" ${rot(30, 256, 322)}><rect x="232" y="130" width="48" height="16" rx="8"/><rect x="232" y="158" width="30" height="16" rx="8"/></g>` +
    `<circle cx="256" cy="316" r="26" fill="${BODY}" stroke="${EDGE}" stroke-width="3"/><circle cx="256" cy="316" r="10" fill="${PAPER}"/>`),

  // A dark screen with a snake in the main color, its head in the highlight, and red food
  snake: draw((d) => d.body(SCREEN) +
    d.line("M164 334H276V258H180V182H296", MAIN, 42) +
    d.piece('<rect x="276" y="160" width="62" height="44" rx="18"/>', MARK, 5) + `<circle cx="318" cy="176" r="7" fill="${BODY}"/>` +
    d.piece('<circle cx="356" cy="322" r="22"/>', RED, 5) + `<rect x="352" y="282" width="14" height="24" rx="7" fill="${MARK}" ${rot(30, 359, 300)}/>`),

  // A raised main-colored cell with a dark mine and a pale glint
  mines: draw((d) => d.piece('<rect x="104" y="104" width="304" height="304" rx="44"/>', MAIN) +
    d.piece(`<circle cx="256" cy="262" r="70"/>${[0, 45, 90, 135].map((a) => `<rect x="243" y="160" width="26" height="204" rx="13" ${rot(a, 256, 262)}/>`).join("")}`, BODY, 6) +
    `<circle cx="230" cy="236" r="17" fill="${PAPER}"/>`),

  // A dark screen with a wall of bricks in the theme's colors, a pale ball and paddle
  bricks: draw((d) => d.body(SCREEN) +
    `<g fill="${MARK}"><rect x="120" y="134" width="82" height="34" rx="10"/><rect x="215" y="134" width="82" height="34" rx="10"/><rect x="310" y="134" width="82" height="34" rx="10"/></g>` +
    d.piece('<rect x="120" y="180" width="36" height="34" rx="10"/><rect x="168" y="180" width="82" height="34" rx="10"/><rect x="262" y="180" width="82" height="34" rx="10"/><rect x="356" y="180" width="36" height="34" rx="10"/>', MAIN, 0) +
    `<g fill="${ORANGE}"><rect x="120" y="226" width="82" height="34" rx="10"/><rect x="310" y="226" width="82" height="34" rx="10"/></g>` +
    d.piece('<circle cx="282" cy="300" r="17"/>', PAPER, 5) +
    d.piece('<rect x="196" y="352" width="120" height="22" rx="11"/>', PAPER, 5)),
  // ---- Google's apps, drawn in Omarchy's papercraft style (generic shapes in the theme's colors, not Google's logos) ----

  // An envelope: a pale body, main-colored sides and a main-colored fold
  "g-gmail": draw((d) => d.piece('<rect x="92" y="146" width="328" height="230" rx="30"/>', PAPER) +
    d.piece('<path d="M92 176a30 30 0 0 1 30-30h14l120 96 120-96h14a30 30 0 0 1 30 30v170a30 30 0 0 1-30 30h-34V232l-100 78-100-78v144h-34a30 30 0 0 1-30-30z"/>', MAIN, 6)),

  // A calendar page: a main-colored top with two dark rings, a pale page with a grid of days, today in the highlight
  "g-calendar": draw((d) => d.piece('<rect x="100" y="118" width="312" height="290" rx="34"/>', MAIN) +
    d.piece('<rect x="120" y="196" width="272" height="192" rx="18"/>', PAPER, 0) +
    d.body('<rect x="160" y="88" width="30" height="66" rx="15"/><rect x="322" y="88" width="30" height="66" rx="15"/>', 5) +
    `<g fill="${INK}" opacity=".45">${[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => (r === 1 && c === 2 ? "" : `<rect x="${146 + c * 60}" y="${218 + r * 54}" width="40" height="34" rx="8"/>`))).join("")}</g>` +
    d.piece('<rect x="266" y="272" width="40" height="34" rx="8"/>', MARK, 4)),

  // A triangle of three folded bands: main on the left, highlight on the right, orange along the bottom
  "g-drive": draw((d) => d.piece('<path d="M108 330l54 92h188l54-92z"/>', ORANGE, 6) +
    d.piece('<path d="M206 96h100L196 286l-54 94-60-104z"/>', MAIN, 6) +
    d.piece('<path d="M306 96l124 214H312L210 132l46-36z"/>', MARK, 6)),

  // A pinwheel of four petals in four theme colors
  "g-photos": draw((d) => [[MAIN, 0], [MARK, 90], [ORANGE, 180], [RED, 270]].map(([c, a]) =>
    d.piece(`<path d="M256 256V96a80 80 0 0 1 0 160z" ${rot(a)}/>`, c, 5)).join("")),

  // A folded map in three pale panels with a main-colored pin
  "g-maps": draw((d) => d.piece('<path d="M92 146l108-36 112 36 108-36v258l-108 36-112-36-108 36z"/>', PAPER) +
    `<path d="M200 110v258l112 36V146z" fill="${INK}" opacity=".14"/>` +
    `<path d="M128 334c40-22 72 8 114-8" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 22" opacity=".6"/>` +
    d.piece('<path d="M256 352c-46-62-88-104-88-150a88 88 0 0 1 176 0c0 46-42 88-88 150z"/>', MAIN, 8) +
    `<circle cx="256" cy="202" r="32" fill="${PAPER}"/>`),

  // A video player: a red rounded screen with a pale play triangle
  "g-youtube": draw((d) => d.piece('<rect x="84" y="148" width="344" height="230" rx="70"/>', RED) +
    d.piece('<path d="M222 210c0-12 13-19 23-13l78 46c10 6 10 20 0 26l-78 46c-10 6-23-1-23-13z"/>', PAPER, 5)),

  // A note card with a folded corner and a pale light bulb
  "g-keep": draw((d) => d.piece('<path d="M134 92h176l68 68v228a28 28 0 0 1-28 28H134a28 28 0 0 1-28-28V120a28 28 0 0 1 28-28z"/>', MAIN) +
    `<path d="M310 92v48a20 20 0 0 0 20 20h48z" fill="${SH}" opacity=".35"/>` +
    d.piece('<circle cx="242" cy="236" r="62"/><rect x="214" y="270" width="56" height="44" rx="8"/>', PAPER, 5) +
    `<rect x="218" y="324" width="48" height="16" rx="8" fill="${BODY}"/><rect x="226" y="346" width="32" height="14" rx="7" fill="${BODY}"/>`),

  // A video camera: a main-colored body and a lens hood in the highlight
  "g-meet": draw((d) => d.piece('<path d="M318 226l92-58c10-6 22 1 22 13v150c0 12-12 19-22 13l-92-58z"/>', MARK, 6) +
    d.piece('<rect x="80" y="158" width="256" height="196" rx="40"/>', MAIN) +
    `<circle cx="146" cy="214" r="16" fill="${PAPER}" opacity=".8"/>`),

  // One round speech bubble in the main color with pale lines of text
  "g-messages": draw((d) => d.piece('<path d="M256 104c92 0 160 60 160 138s-68 138-160 138c-22 0-42-3-60-9l-74 30 18-66c-28-24-44-58-44-93 0-78 68-138 160-138z"/>', MAIN) +
    `<g fill="${PAPER}"><rect x="170" y="200" width="172" height="24" rx="12"/><rect x="170" y="252" width="118" height="24" rx="12"/></g>`),

  // A page with a folded corner and pale lines of text
  "g-docs": draw((d) => d.piece('<path d="M140 84h156l88 88v240a28 28 0 0 1-28 28H140a28 28 0 0 1-28-28V112a28 28 0 0 1 28-28z"/>', MAIN) +
    `<path d="M296 84v62a26 26 0 0 0 26 26h62z" fill="${PAPER}" opacity=".55"/>` +
    `<g fill="${PAPER}"><rect x="160" y="224" width="176" height="20" rx="10"/><rect x="160" y="270" width="176" height="20" rx="10"/><rect x="160" y="316" width="176" height="20" rx="10"/><rect x="160" y="362" width="110" height="20" rx="10"/></g>`),

  // A page with a pale table
  "g-sheets": draw((d) => d.piece('<path d="M140 84h156l88 88v240a28 28 0 0 1-28 28H140a28 28 0 0 1-28-28V112a28 28 0 0 1 28-28z"/>', MARK) +
    `<path d="M296 84v62a26 26 0 0 0 26 26h62z" fill="${PAPER}" opacity=".55"/>` +
    `<path d="M164 220h184v164H164zM164 274h184M164 330h184M240 220v164" fill="none" stroke="${PAPER}" stroke-width="20" stroke-linejoin="round"/>`),

  // A page with a pale slide on it
  "g-slides": draw((d) => d.piece('<path d="M140 84h156l88 88v240a28 28 0 0 1-28 28H140a28 28 0 0 1-28-28V112a28 28 0 0 1 28-28z"/>', ORANGE) +
    `<path d="M296 84v62a26 26 0 0 0 26 26h62z" fill="${PAPER}" opacity=".55"/>` +
    `<rect x="164" y="232" width="184" height="128" rx="12" fill="none" stroke="${PAPER}" stroke-width="22"/>`),

  // A four-pointed spark in the main color with a small one in the highlight
  "g-gemini": draw((d) => d.piece('<path d="M240 92c10 90 50 132 140 148-90 16-130 58-140 148-10-90-50-132-140-148 90-16 130-58 140-148z"/>', MAIN) +
    d.piece('<path d="M372 104c4 30 16 42 46 46-30 4-42 16-46 46-4-30-16-42-46-46 30-4 42-16 46-46z"/>', MARK, 5)),
};
