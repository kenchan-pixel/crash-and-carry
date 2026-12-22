// Bought gear hangs on the cart, because a seated shopper hides their own feet and hands:
// spare high-tops by their laces, mitts pegged beside the number plate and, at the top, a foam hand.

import { HEX } from './tuning.js';
import { block, flatCutout, painted, roundedBox, wireBetween } from './toy-shapes.js';

export const GLOVE_HEXES = Object.freeze([HEX.wood, HEX.teal, HEX.tomato, HEX.gold]);
export const KICKS_HEXES = Object.freeze([HEX.paper, HEX.teal, HEX.mustard, HEX.tomato]);

const LACE_KNOT = [0.88, 1.5, -1.3];
const KICKS_SIZE = [0, 0.85, 1.08, 1.25];

function hangingKick(hex, level, [x, y, z], tilt) {
  const s = KICKS_SIZE[level];
  const pose = { turn: [0, 0, tilt] };
  const at = (dx, dy, dz = 0) => [x + Math.cos(tilt) * dx * s - Math.sin(tilt) * dy * s, y + Math.sin(tilt) * dx * s + Math.cos(tilt) * dy * s, z + dz * s];
  const parts = [
    painted(wireBetween(LACE_KNOT, at(-0.02, 0.2), 0.018), HEX.ink, undefined, { ink: 0 }),
    painted(roundedBox(0.27 * s, 0.4 * s, 0.24 * s, 0.07), hex, at(-0.07, 0.02), pose),
    painted(roundedBox(0.5 * s, 0.2 * s, 0.24 * s, 0.08), hex, at(0.05, -0.14), pose),
    painted(block(0.54 * s, 0.09 * s, 0.27 * s), HEX.paper, at(0.05, -0.27), pose),
    painted(block(0.1 * s, 0.24 * s, 0.26 * s), level === 1 ? HEX.paper : HEX.ink, at(-0.02, -0.02), { ...pose, ink: 0 }),
  ];
  if (level === 3) {
    const wing = [[-0.1, -0.04], [-0.3, 0.52], [-0.16, 0.42], [-0.14, 0.66], [0.0, 0.46], [0.08, 0.6], [0.14, 0.02]];
    parts.push(painted(flatCutout(wing.map(([a, b]) => [a * s, b * s]), 0.05), HEX.gold, at(-0.02, 0.0, -0.17), pose));
  }
  return parts;
}

function peggedMitt(level, x) {
  const s = level === 1 ? 1 : 1.2;
  const hex = GLOVE_HEXES[level];
  const z = -1.56;
  const thumbSide = Math.sign(x);
  return [
    painted(roundedBox(0.27 * s, 0.32 * s, 0.13, 0.06), hex, [x, 1.1, z], { turn: [-0.16, 0, thumbSide * 0.08] }),
    painted(roundedBox(0.1 * s, 0.19 * s, 0.12, 0.05), hex, [x + thumbSide * 0.17 * s, 1.16, z], { turn: [0, 0, thumbSide * -0.6] }),
    painted(block(0.29 * s, 0.13, 0.15), level === 1 ? HEX.paper : HEX.mustard, [x, 1.1 + 0.22 * s, z + 0.04]),
  ];
}

// A stadium foam hand: one giant finger pointing at the ceiling.
function foamHand() {
  const [x, y, z] = [0.6, 2.2, -0.3];
  const hand = [
    [-0.24, -0.4], [0.24, -0.4], [0.3, 0.12], [0.12, 0.2], [0.1, 0.84], [-0.02, 0.92], [-0.13, 0.84],
    [-0.15, 0.16], [-0.4, 0.2], [-0.46, 0.06], [-0.26, -0.08],
  ];
  return [
    painted(wireBetween([x, 1.0, z], [x, y, z], 0.045, 6), HEX.wood),
    painted(flatCutout(hand, 0.2), HEX.gold, [x, y, z], { turn: [0, 0, -0.14] }),
    painted(block(0.52, 0.14, 0.24), HEX.tomato, [x - 0.05, y - 0.36, z], { turn: [0, 0, -0.14], ink: 0.5 }),
  ];
}

export function buildSpareGear({ sneakers, gloves }) {
  const parts = [];
  if (sneakers > 0) {
    const hex = KICKS_HEXES[sneakers];
    parts.push(...hangingKick(hex, sneakers, [1.0, 1.02, -1.42], 0.5), ...hangingKick(hex, sneakers, [1.14, 0.94, -1.12], 0.15));
  }
  if (gloves > 0) parts.push(...peggedMitt(gloves, -0.62));
  if (gloves > 1) parts.push(...peggedMitt(gloves, 0.62));
  if (gloves > 2) parts.push(...foamHand());
  return parts;
}
