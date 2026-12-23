// Everything that can be printed on the pennant of a cart. Each print is a list of flat shapes in
// pennant metres (x runs from the pole to the tip, y up), so the same print is cut for the cart (flag-on-pole.js) and drawn on the MY CART card.

import { HEX, PALETTE } from './store-palette.js';

const LENGTH = 1.12;
const HALF_HEIGHT = 0.34;

// A spot on the cloth: `along` from pole to tip, `up` from the lower edge (-1) to the upper edge (1).
const onCloth = (along, up) => [along * LENGTH, up * HALF_HEIGHT * (1 - along)];
const patch = (from, to, low, high) => [onCloth(from, high), onCloth(to, high), onCloth(to, low), onCloth(from, low)];

function starAt(x, y, radius, points = 5) {
  return Array.from({ length: points * 2 }, (_, i) => {
    const angle = (i / points) * Math.PI + Math.PI / 2;
    const reach = i % 2 ? radius * 0.45 : radius;
    return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
  });
}

const disc = (x, y, radius, corners = 10) =>
  Array.from({ length: corners }, (_, i) => [x + Math.cos((i / corners) * Math.PI * 2) * radius, y + Math.sin((i / corners) * Math.PI * 2) * radius]);

function checks() {
  const [columns, rows] = [5, 4];
  const cells = [];
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      if ((c + r) % 2 === 0) cells.push({ ink: 'stripe', shape: patch(c / columns, (c + 1) / columns, -1 + (r * 2) / rows, -1 + ((r + 1) * 2) / rows) });
    }
  }
  return cells;
}

function sunRays() {
  const rim = [onCloth(0, 1), onCloth(0.14, 1), onCloth(0.32, 1), onCloth(0.6, 1), onCloth(1, 0), onCloth(0.6, -1), onCloth(0.32, -1), onCloth(0.14, -1), onCloth(0, -1)];
  const rays = [0, 2, 5, 7].map((i) => ({ ink: 'stripe', shape: [[0, 0], rim[i], rim[i + 1]] }));
  return [...rays, { ink: HEX.tomato, shape: disc(0.09, 0, 0.13, 12) }];
}

// A trolley with a skull's grin, for those who mean business.
function jollyTrolley() {
  const [x, y] = [0.33, 0.02];
  const at = (points) => points.map(([dx, dy]) => [x + dx, y + dy]);
  const slots = [-0.09, 0, 0.09].map((dx) => ({ ink: HEX.ink, shape: at([[dx - 0.014, -0.04], [dx + 0.014, -0.04], [dx + 0.014, -0.105], [dx - 0.014, -0.105]]) }));
  return [
    { ink: HEX.paper, shape: at([[-0.24, 0.16], [0.2, 0.15], [0.15, -0.11], [-0.17, -0.11]]) },
    { ink: HEX.ink, shape: disc(x - 0.09, y + 0.055, 0.052) },
    { ink: HEX.ink, shape: disc(x + 0.08, y + 0.055, 0.052) },
    ...slots,
    { ink: HEX.paper, shape: disc(x - 0.12, y - 0.155, 0.04, 8) },
    { ink: HEX.paper, shape: disc(x + 0.1, y - 0.155, 0.04, 8) },
  ];
}

// ink: 'main' and 'stripe' follow the paint of the cart.
export const FLAG_PRINTS = Object.freeze({
  halves: [{ ink: 'stripe', shape: [[0.3, 0.255], [0.62, 0.155], [0.62, -0.155], [0.3, -0.255]] }],
  stripes: [[0.12, 0.26], [0.4, 0.54], [0.68, 0.82]].map(([from, to]) => ({ ink: 'stripe', shape: patch(from, to, -1, 1) })),
  star: [{ ink: 'stripe', shape: starAt(0.25, -0.01, 0.2) }, { ink: 'stripe', shape: starAt(0.61, 0, 0.1) }],
  checks: checks(),
  bolt: [{ ink: 'stripe', shape: [[0.08, 0.06], [0.42, 0.18], [0.38, 0.05], [0.82, 0.02], [0.4, -0.17], [0.44, -0.05]] }],
  sunburst: sunRays(),
  jolly: jollyTrolley(),
});

export const CLOTH = [[0, HALF_HEIGHT], [LENGTH, 0], [0, -HALF_HEIGHT]];

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const outline = (shape) => shape.map(([x, y]) => `${(8 + x * 78).toFixed(1)},${(34 - y * 78).toFixed(1)}`).join(' ');

// The same pennant, printed on the MY CART card.
export function flagPicture(print, { mainHex, stripeHex }) {
  const inks = { main: mainHex, stripe: stripeHex };
  const shapes = (FLAG_PRINTS[print] ?? []).map(({ ink, shape }) => `<polygon points="${outline(shape)}" fill="${css(inks[ink] ?? ink)}"/>`);
  const cloth = FLAG_PRINTS[print]
    ? `<polygon points="${outline(CLOTH)}" fill="${css(mainHex)}"/>${shapes.join('')}<polygon points="${outline(CLOTH)}" fill="none" stroke="${PALETTE.ink}" stroke-width="4" stroke-linejoin="round"/>`
    : '';
  return `<svg viewBox="0 0 100 68" aria-hidden="true">${cloth}<path d="M8 3V66" stroke="${PALETTE.ink}" stroke-width="5" stroke-linecap="round"/></svg>`;
}
