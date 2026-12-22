// Oversized hats: each shopper is recognised by hat and hair first, from behind and from far away.
// Heads are balls of radius HEAD_RADIUS centred on the head joint's own origin plus HEAD_LIFT.

import { HEX } from './tuning.js';
import { ball, dome, painted, pill, roundedBox, tube } from './toy-shapes.js';

export const HEAD_RADIUS = 0.42;
export const HEAD_LIFT = 0.4;

const onHead = (x, y, z) => [x, HEAD_LIFT + y, z];

function cap(hatHex, trimHex) {
  return [
    painted(dome(0.47, 14, 0.52), hatHex, onHead(0, 0.12, -0.01)),
    painted(roundedBox(0.68, 0.09, 0.42, 0.045), hatHex, onHead(0, 0.2, 0.5), { turn: [-0.12, 0, 0] }),
    painted(roundedBox(0.4, 0.26, 0.1, 0.05), trimHex, onHead(0, 0.37, 0.36), { turn: [-0.6, 0, 0], ink: 0.5 }),
    painted(ball(0.08, 8), trimHex, onHead(0, 0.6, 0)),
  ];
}

const HATS = {
  cap: (hatHex) => cap(hatHex, HEX.tomato),
  sunhat: (hatHex) => [
    painted(tube(0.86, 0.94, 0.09, 18), hatHex, onHead(0, 0.17, 0), { turn: [0.08, 0, 0] }),
    painted(dome(0.47, 14, 0.5), hatHex, onHead(0, 0.17, 0)),
    painted(tube(0.475, 0.485, 0.14, 16), HEX.tomato, onHead(0, 0.27, 0), { ink: 0.3 }),
    painted(ball(0.13, 8), HEX.mustard, onHead(0.36, 0.32, -0.36)),
    painted(ball(0.13, 8), HEX.tomato, onHead(0.18, 0.32, -0.46)),
  ],
  ushanka: (hatHex) => [
    painted(roundedBox(1.0, 0.46, 0.94, 0.18, 2), hatHex, onHead(0, 0.36, -0.02)),
    painted(roundedBox(0.24, 0.56, 0.42, 0.1), hatHex, onHead(-0.47, 0, -0.04), { turn: [0, 0, -0.16] }),
    painted(roundedBox(0.24, 0.56, 0.42, 0.1), hatHex, onHead(0.47, 0, -0.04), { turn: [0, 0, 0.16] }),
    painted(roundedBox(0.62, 0.32, 0.12, 0.06), HEX.paperLight, onHead(0, 0.38, 0.45)),
    painted(tube(0.1, 0.1, 0.08, 8), HEX.tomato, onHead(0, 0.38, 0.53), { turn: [Math.PI / 2, 0, 0], ink: 0.3 }),
  ],
  visor: (hatHex) => [
    // The afro is the silhouette; the visor cuts across it
    painted(ball(0.62, 14), HEX.ink, onHead(0, 0.24, -0.12)),
    painted(tube(0.6, 0.58, 0.14, 16), hatHex, onHead(0, 0.24, -0.06), { ink: 0.5 }),
    painted(roundedBox(0.78, 0.08, 0.4, 0.04), hatHex, onHead(0, 0.24, 0.6), { turn: [-0.1, 0, 0] }),
    painted(ball(0.09, 6), HEX.mustard, onHead(0.4, 0.66, -0.3), { ink: 0.4 }),
  ],
  beanie: (hatHex) => [
    painted(dome(0.48, 14, 0.55), hatHex, onHead(0, 0.08, -0.02), { size: [1, 1.15, 1] }),
    painted(tube(0.51, 0.51, 0.2, 14), HEX.paper, onHead(0, 0.12, -0.02)),
    painted(ball(0.2, 8), HEX.mustard, onHead(0, 0.72, -0.02)),
  ],
  beret: (hatHex) => [
    painted(ball(0.62, 14), hatHex, onHead(-0.12, 0.33, -0.04), { size: [1, 0.36, 1], turn: [0, 0, 0.24] }),
    painted(pill(0.04, 0.12, 6), HEX.ink, onHead(-0.18, 0.58, -0.04), { turn: [0, 0, 0.24] }),
  ],
  helmet: (hatHex) => [
    painted(dome(0.54, 16, 0.62), hatHex, onHead(0, 0.03, -0.03)),
    painted(roundedBox(0.2, 0.3, 1.06, 0.1), HEX.tomato, onHead(0, 0.44, -0.05), { ink: 0.7 }),
    painted(roundedBox(0.8, 0.12, 0.16, 0.05), HEX.ink, onHead(0, 0.2, 0.42), { ink: 0.4 }),
    painted(tube(0.12, 0.12, 0.1, 10), HEX.mustard, onHead(-0.54, 0, 0), { turn: [0, 0, Math.PI / 2] }),
    painted(tube(0.12, 0.12, 0.1, 10), HEX.mustard, onHead(0.54, 0, 0), { turn: [0, 0, Math.PI / 2] }),
  ],
  'twin-caps': (hatHex) => cap(hatHex, HEX.rivalPink),
};

export function buildHat(hatStyle, hatHex) {
  return HATS[hatStyle](hatHex);
}
