// Graphic flyer faces: one head with three swappable expressions (calm, shocked, cheering), plus hair.
// Each expression hangs on its own joint, which the animation shrinks to nothing when unused.

import { HEX } from './tuning.js';
import { ball, block, dome, hoop, painted, pill, roundedBox, tube } from './toy-shapes.js';
import { HEAD_LIFT, HEAD_RADIUS } from './shopper-hats.js';

const FACE_FRONT = [Math.PI / 2, 0, 0];

// Places a flat feature on the front of the head ball, looking the way the skin does.
function onFace(x, y, lift = 0.02) {
  const reach = HEAD_RADIUS + lift;
  const depth = Math.sqrt(Math.max(0.01, reach * reach - x * x - y * y));
  return { at: [x, HEAD_LIFT + y, depth], turn: [-Math.asin(y / reach), Math.asin(x / reach), 0] };
}

function feature(geo, colorHex, x, y, { size = [1, 1, 1], roll = 0, lift, ink = 0, bone } = {}) {
  const spot = onFace(x, y, lift);
  return painted(geo, colorHex, spot.at, { turn: [spot.turn[0], spot.turn[1], roll], size, ink, bone });
}

function calmFace(browHex) {
  const bone = 'calmFace';
  return [-1, 1].flatMap((side) => [
    feature(ball(0.075, 7), HEX.ink, side * 0.15, -0.0, { size: [0.85, 1.25, 0.4], bone }),
    feature(ball(0.026, 4), HEX.paper, side * 0.15 + 0.02, 0.035, { size: [1, 1, 0.5], lift: 0.05, bone }),
    feature(block(0.052, 0.18, 0.05), browHex, side * 0.16, 0.13, { roll: Math.PI / 2 + side * 0.18, bone }),
  ]).concat(feature(hoop(0.12, 0.026, 10, Math.PI), HEX.ink, 0, -0.13, { roll: Math.PI, bone }));
}

function shockedFace(browHex) {
  const bone = 'shockedFace';
  return [-1, 1].flatMap((side) => [
    feature(ball(0.14, 8), HEX.paper, side * 0.16, 0.02, { size: [0.9, 1.15, 0.4], ink: 0.8, bone }),
    feature(ball(0.045, 5), HEX.ink, side * 0.15, 0.0, { size: [1, 1, 0.5], lift: 0.07, bone }),
    feature(block(0.060, 0.18, 0.05), browHex, side * 0.18, 0.24, { roll: Math.PI / 2 + side * 0.5, lift: 0.05, bone }),
  ]).concat(
    feature(ball(0.13, 8), HEX.ink, 0, -0.22, { size: [0.85, 1.05, 0.35], bone }),
    feature(ball(0.08, 6), HEX.tomato, 0, -0.26, { size: [0.9, 0.7, 0.4], lift: 0.05, bone })
  );
}

function cheeringFace(browHex) {
  const bone = 'cheeringFace';
  return [-1, 1].flatMap((side) => [
    feature(hoop(0.075, 0.028, 8, Math.PI), HEX.ink, side * 0.16, 0.0, { bone }),
    feature(block(0.052, 0.18, 0.05), browHex, side * 0.17, 0.16, { roll: Math.PI / 2 + side * 0.3, bone }),
  ]).concat(
    feature(dome(0.17, 10, 0.5), HEX.ink, 0, -0.1, { roll: Math.PI, size: [1, 1.05, 0.35], bone }),
    feature(dome(0.12, 6, 0.4), HEX.paper, 0, -0.11, { roll: Math.PI, size: [1, 0.35, 0.5], lift: 0.05, bone })
  );
}

const HAIR = {
  shag: (hex) => [
    painted(ball(0.45, 12), hex, [0, HEAD_LIFT, -0.13]),
    painted(roundedBox(0.7, 0.26, 0.26, 0.12), hex, [0, HEAD_LIFT - 0.27, -0.28], { turn: [-0.3, 0, 0] }),
  ],
  bun: (hex) => [painted(ball(0.44, 12), hex, [0, HEAD_LIFT + 0.02, -0.1]), painted(ball(0.23, 10), hex, [0, HEAD_LIFT - 0.22, -0.46])],
  bob: (hex) => [
    painted(ball(0.49, 12), hex, [0, HEAD_LIFT + 0.02, -0.08]),
    painted(roundedBox(0.98, 0.34, 0.62, 0.15), hex, [0, HEAD_LIFT - 0.2, -0.2]),
  ],
  plaits: (hex) => [
    painted(ball(0.44, 12), hex, [0, HEAD_LIFT + 0.02, -0.1]),
    painted(ball(0.17, 8), hex, [-0.5, HEAD_LIFT - 0.14, -0.1]),
    painted(ball(0.17, 8), hex, [0.5, HEAD_LIFT - 0.14, -0.1]),
  ],
  crop: (hex) => [painted(ball(0.445, 12), hex, [0, HEAD_LIFT + 0.02, -0.06])],
};

const EXTRAS = {
  beard: (hex) => [
    painted(ball(0.36, 10), hex, [0, HEAD_LIFT - 0.27, 0.16], { size: [1.05, 0.72, 0.85] }),
    feature(pill(0.055, 0.2, 6), hex, 0, -0.1, { roll: Math.PI / 2, lift: 0.05, ink: 0.4 }),
  ],
  spectacles: () => [-0.16, 0.16].map((x) => feature(hoop(0.13, 0.028, 12), HEX.tomato, x, 0.0, { lift: 0.04, ink: 0.3 })),
  goggles: () => [-0.17, 0.17].map((x) => feature(hoop(0.14, 0.035, 12), HEX.mustard, x, 0.0, { lift: 0.04, ink: 0.4 })),
  moustache: (hex) => [feature(pill(0.05, 0.26, 6), hex, 0, -0.09, { roll: Math.PI / 2, lift: 0.05, ink: 0.4 })],
  lipstick: () => [feature(ball(0.07, 8), HEX.tomato, 0, -0.235, { size: [1.2, 0.6, 0.4] })],
};

export function buildHead({ skinHex, hairHex, hair, extra }) {
  return [
    painted(ball(HEAD_RADIUS, 14), skinHex, [0, HEAD_LIFT, 0]),
    painted(ball(0.09, 6), skinHex, [-HEAD_RADIUS, HEAD_LIFT - 0.02, 0]),
    painted(ball(0.09, 6), skinHex, [HEAD_RADIUS, HEAD_LIFT - 0.02, 0]),
    painted(ball(0.055, 6), skinHex, [0, HEAD_LIFT - 0.05, HEAD_RADIUS + 0.03], { ink: 0.7 }),
    painted(tube(0.05, 0.05, 0.02, 8), HEX.rivalPink, onFace(-0.26, -0.13).at, { turn: [FACE_FRONT[0], 0, 0.7], ink: 0 }),
    painted(tube(0.05, 0.05, 0.02, 8), HEX.rivalPink, onFace(0.26, -0.13).at, { turn: [FACE_FRONT[0], 0, -0.7], ink: 0 }),
    ...HAIR[hair](hairHex),
    ...(extra ? EXTRAS[extra](hairHex) : []),
    ...calmFace(hairHex),
    ...shockedFace(hairHex),
    ...cheeringFace(hairHex),
  ];
}
