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
};
