// Procedural playing-card artwork (SVG). This is the built-in fallback for every card face:
// drop assets/skin/img/cards/<code>.png (e.g. AS.png, TH.png, QD.png) to replace any card with your own art.
import { rankOf, suitOf, cardCode } from '../engine/cards.js';

const INK = '#17141c';
const CREAM_TOP = '#fffdf7', CREAM_BOT = '#f5ead2';
const SUIT_COLORS_2 = ['#1a1a22', '#d4202c', '#d4202c', '#1a1a22'];
const SUIT_COLORS_4 = ['#1a1a22', '#d4202c', '#2563eb', '#15a34a'];

// Suit glyphs drawn in a 100x100 box.
const SUIT_PATHS = [
  // spade
  'M50 3 C50 3 6 36 6 62 C6 77 18 86 31 86 C39 86 45 82 48 77 C47 88 43 94 35 98 L65 98 C57 94 53 88 52 77 C55 82 61 86 69 86 C82 86 94 77 94 62 C94 36 50 3 50 3 Z',
  // heart
  'M50 94 C18 68 4 50 4 31 C4 15 16 5 30 5 C40 5 47 11 50 19 C53 11 60 5 70 5 C84 5 96 15 96 31 C96 50 82 68 50 94 Z',
  // diamond
  'M50 2 C58 24 76 40 94 50 C76 60 58 76 50 98 C42 76 24 60 6 50 C24 40 42 24 50 2 Z',
  // club
  'M50 4 C37 4 28 14 28 26 C28 32 31 38 35 42 C32 41 29 40 25 40 C13 40 4 49 4 61 C4 73 13 82 25 82 C35 82 42 77 46 70 C46 80 43 90 36 97 L64 97 C57 90 54 80 54 70 C58 77 65 82 75 82 C87 82 96 73 96 61 C96 49 87 40 75 40 C71 40 68 41 65 42 C69 38 72 32 72 26 C72 14 63 4 50 4 Z'
];
const suitPath = (s, x, y, size, color, rot = 0) => {
  const k = size / 100;
  return `<path d="${SUIT_PATHS[s]}" fill="${color}" transform="translate(${x - size / 2} ${y - size / 2}) scale(${k})${rot ? ` rotate(${rot} 50 50)` : ''}"/>`;
};

// pip layouts for 2..10: [col(0..2), row(0..6)]
const PIPS = {
  2: [[1, 0], [1, 6]], 3: [[1, 0], [1, 3], [1, 6]], 4: [[0, 0], [2, 0], [0, 6], [2, 6]],
  5: [[0, 0], [2, 0], [1, 3], [0, 6], [2, 6]], 6: [[0, 0], [2, 0], [0, 3], [2, 3], [0, 6], [2, 6]],
  7: [[0, 0], [2, 0], [1, 1.5], [0, 3], [2, 3], [0, 6], [2, 6]],
  8: [[0, 0], [2, 0], [1, 1.5], [0, 3], [2, 3], [1, 4.5], [0, 6], [2, 6]],
  9: [[0, 0], [2, 0], [0, 2], [2, 2], [1, 3], [0, 4], [2, 4], [0, 6], [2, 6]],
  10: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [0, 4], [2, 4], [1, 5], [0, 6], [2, 6]]
};
const COLX = [90, 125, 160];
const rowY = (r) => 84 + r * 31;

const LABEL = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const FONT = "font-family=\"'Arial Rounded MT Bold','Helvetica Neue',Arial,Roboto,sans-serif\" font-weight=\"900\"";

function corner(rank, suit, color) {
  const lab = LABEL[rank - 1];
  const fs = lab.length > 1 ? 46 : 62;
  return `<text x="${lab.length > 1 ? 35 : 35}" y="66" text-anchor="middle" font-size="${fs}" ${FONT} fill="${color}"${lab.length > 1 ? ' letter-spacing="-3"' : ''}>${lab}</text>` +
    suitPath(suit, 35, 98, 36, color);
}

function faceCenter(rank, suit, color) {
  // coloured plate + cream oval, echoing the Touch One card style
  const plate = color;
  let icon = '';
  if (rank === 13) icon = '<path d="M99 138 L104 112 L115 128 L125 106 L135 128 L146 112 L151 138 Z" fill="#f2b705" stroke="#8a5a00" stroke-width="3" stroke-linejoin="round"/><rect x="99" y="138" width="52" height="8" rx="3" fill="#f2b705" stroke="#8a5a00" stroke-width="3"/>';
  if (rank === 12) icon = '<path d="M100 140 Q125 98 150 140 Z" fill="#f2b705" stroke="#8a5a00" stroke-width="3" stroke-linejoin="round"/><circle cx="125" cy="108" r="6" fill="#e11d48" stroke="#8a5a00" stroke-width="2.5"/><rect x="100" y="139" width="50" height="7" rx="3" fill="#f2b705" stroke="#8a5a00" stroke-width="3"/>';
  if (rank === 11) icon = '<path d="M104 142 Q106 110 128 112 Q150 114 150 142 Z" fill="#2563eb" stroke="#12327a" stroke-width="3" stroke-linejoin="round"/><path d="M128 112 Q142 92 154 100" fill="none" stroke="#e11d48" stroke-width="5" stroke-linecap="round"/>';
  return `
  <rect x="64" y="62" width="122" height="226" rx="16" fill="${plate}"/>
  <rect x="64" y="62" width="122" height="226" rx="16" fill="url(#shine)"/>
  <rect x="64" y="62" width="122" height="226" rx="16" fill="none" stroke="${INK}" stroke-width="4"/>
  <ellipse cx="125" cy="175" rx="46" ry="82" fill="#fff6e0" stroke="${INK}" stroke-width="3"/>
  ${icon}
  <text x="125" y="212" text-anchor="middle" font-size="84" ${FONT} fill="${color}" stroke="${INK}" stroke-width="2.5" paint-order="stroke">${LABEL[rank - 1]}</text>
  ${suitPath(suit, 125, 246, 34, color)}
  ${suitPath(suit, 86, 80, 22, '#fff6e0')}${suitPath(suit, 164, 270, 22, '#fff6e0', 180)}`;
}

export function cardSVG(id, fourColor = false) {
  const r = rankOf(id), s = suitOf(id);
  const color = (fourColor ? SUIT_COLORS_4 : SUIT_COLORS_2)[s];
  let center = '';
  if (r === 1) center = suitPath(s, 125, 175, s === 0 ? 120 : 108, color);
  else if (r >= 11) center = faceCenter(r, s, color);
  else {
    center = PIPS[r].map(([c, row]) => suitPath(s, COLX[c], rowY(row), 47, color, row > 3 ? 180 : 0)).join('');
  }
  const corners = corner(r, s, color) +
    `<g transform="rotate(180 125 175)">${corner(r, s, color)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" width="250" height="350">
<defs>
<linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${CREAM_TOP}"/><stop offset="1" stop-color="${CREAM_BOT}"/></linearGradient>
<linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
</defs>
<rect x="1.5" y="1.5" width="247" height="347" rx="24" fill="${INK}"/>
<rect x="7" y="7" width="236" height="336" rx="19" fill="url(#paper)"/>
${center}${corners}
</svg>`;
}

/** Fallback card back (used only when img/card_back.png fails to load). */
export function backSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350" width="250" height="350">
<defs><radialGradient id="g" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#2b2535"/><stop offset="1" stop-color="#0f0d14"/></radialGradient></defs>
<rect x="1.5" y="1.5" width="247" height="347" rx="24" fill="#3a3544"/>
<rect x="7" y="7" width="236" height="336" rx="19" fill="url(#g)"/>
<g transform="translate(125 175)"><circle r="70" fill="#22c55e"/><path d="M0 0 L70 0 A70 70 0 0 0 0 -70 Z" fill="#8b3fd1"/><path d="M0 0 L0 70 A70 70 0 0 0 70 0 Z" fill="#e8318f"/><path d="M0 0 L-70 0 A70 70 0 0 0 0 70 Z" fill="#f47a1c"/><circle r="44" fill="#121016"/>
<text y="22" text-anchor="middle" font-size="64" ${FONT} fill="#fff">R</text></g></svg>`;
}

const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const cache = new Map();
export function proceduralFace(id, fourColor) {
  const k = id + (fourColor ? 'f' : 'c');
  if (!cache.has(k)) cache.set(k, svgUrl(cardSVG(id, fourColor)));
  return cache.get(k);
}
export const proceduralBack = () => svgUrl(backSVG());
export { cardCode };
