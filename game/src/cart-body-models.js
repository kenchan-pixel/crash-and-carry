// The cart itself: a bathtub-shaped toy car with a racing stripe and a flared wire basket behind the
// driver. Forward is +Z, the floor is y = 0.

import { HEX } from './tuning.js';
import { buildBumpers, buildPushHandle } from './cart-handlebar-and-bumpers.js';
import { bentTube, block, painted, roundedBox, tube, wireBetween } from './toy-shapes.js';

const FORWARD = [Math.PI / 2, 0, 0];

export const BASKET = Object.freeze({ floorY: 0.76, pileY: 1.08, rimY: 1.5, centreZ: -0.72, halfWidth: 0.6, halfLength: 0.58 });

function buildTub(mainHex, stripeHex) {
  return [
    painted(roundedBox(1.36, 0.46, 2.9, 0.18), mainHex, [0, 0.52, 0]),
    painted(roundedBox(1.18, 0.4, 0.98, 0.19, 2), mainHex, [0, 0.78, 1.02], { turn: [0.16, 0, 0] }),
    // Bonnet stripe, side flashes and a dark belly
    painted(roundedBox(0.36, 0.46, 1.03, 0.2, 2), stripeHex, [0, 0.795, 1.02], { turn: [0.16, 0, 0], ink: 0.35 }),
    painted(roundedBox(1.4, 0.13, 2.1, 0.06), stripeHex, [0, 0.55, 0], { ink: 0.35 }),
    painted(block(1.1, 0.2, 2.5), HEX.ink, [0, 0.27, 0]),
    // Mudguards
    ...[-1, 1].flatMap((side) => [
      painted(roundedBox(0.5, 0.17, 0.98, 0.08), mainHex, [side * 0.76, 0.97, -0.98]),
      painted(roundedBox(0.42, 0.14, 0.76, 0.07), mainHex, [side * 0.75, 0.77, 1.0]),
    ]),
  ];
}

function buildLampsAndPipes() {
  const parts = [];
  for (const side of [-1, 1]) {
    parts.push(
      // Round headlamps like surprised eyes
      painted(tube(0.17, 0.19, 0.16, 12), HEX.ink, [side * 0.42, 0.86, 1.44], { turn: FORWARD }),
      painted(tube(0.14, 0.14, 0.2, 12), HEX.paper, [side * 0.42, 0.86, 1.45], { turn: FORWARD, ink: 0 }),
      // Round tail lamps
      painted(tube(0.13, 0.13, 0.12, 12), HEX.tomato, [side * 0.52, 0.64, -1.44], { turn: FORWARD }),
      painted(tube(0.06, 0.06, 0.16, 8), HEX.mustard, [side * 0.52, 0.64, -1.45], { turn: FORWARD, ink: 0 }),
      // Exhausts
      painted(tube(0.09, 0.07, 0.4, 9), HEX.paperLight, [side * 0.24, 0.27, -1.5], { turn: [Math.PI / 2 - 0.2, 0, 0] }),
      painted(tube(0.055, 0.055, 0.42, 8), HEX.ink, [side * 0.24, 0.27, -1.51], { turn: [Math.PI / 2 - 0.2, 0, 0], ink: 0 })
    );
  }
  return parts;
}

function buildSeatAndSteering(mainHex, stripeHex) {
  return [
    painted(roundedBox(0.86, 0.22, 0.56, 0.1), stripeHex, [0, 0.86, 0.42]),
    painted(roundedBox(0.9, 0.62, 0.18, 0.09), mainHex, [0, 1.12, 0.12], { turn: [-0.12, 0, 0] }),
    painted(tube(0.05, 0.06, 0.66, 8), HEX.ink, [0, 1.12, 1.02], { turn: [-0.35, 0, 0], ink: 0 }),
    painted(bentTube([[-0.42, 1.44, 0.78], [-0.24, 1.42, 0.9], [0.24, 1.42, 0.9], [0.42, 1.44, 0.78]], 0.05, { segments: 6, sides: 5 }), HEX.ink, [0, 0, 0]),
  ];
}

const basketCorner = (sideX, sideZ, lift) => [
  sideX * (BASKET.halfWidth + lift * 0.22),
  BASKET.floorY + lift * (BASKET.rimY - BASKET.floorY),
  BASKET.centreZ + sideZ * (BASKET.halfLength + lift * 0.17),
];

const between = (a, b, t) => a.map((value, axis) => value + (b[axis] - value) * t);

function basketHoop(lift, thickness) {
  const [x, y, front] = basketCorner(1, 1, lift);
  const back = basketCorner(1, -1, lift)[2];
  const bend = 0.16;
  const corners = [
    [-x + bend, y, back], [x - bend, y, back], [x, y, back + bend], [x, y, front - bend],
    [x - bend, y, front], [-x + bend, y, front], [-x, y, front - bend], [-x, y, back + bend],
  ];
  return bentTube(corners, thickness, { closed: true, segments: 24, sides: 7 });
}

// Every basket level adds a storey: taller wires and one more bright hoop around them.
function buildWireBasket(mainHex, stripeHex, level) {
  const lift = 1 + level * 0.24;
  const parts = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  corners.forEach(([x, z], i) => {
    const [nextX, nextZ] = corners[(i + 1) % 4];
    const low = [basketCorner(x, z, 0), basketCorner(nextX, nextZ, 0)];
    const high = [basketCorner(x, z, lift), basketCorner(nextX, nextZ, lift)];
    const uprights = 5;
    for (let n = 0; n < uprights; n++) {
      const t = n / uprights;
      parts.push(painted(wireBetween(between(...low, t), between(...high, t), n === 0 ? 0.05 : 0.026), HEX.paper, undefined, { ink: 0.75 }));
    }
    for (const height of [0.36, 0.68]) {
      parts.push(painted(wireBetween(basketCorner(x, z, height * lift), basketCorner(nextX, nextZ, height * lift), 0.024), HEX.paper, undefined, { ink: 0.7 }));
    }
  });

  // The thick rim is the cart's colour banner, seen from every side
  parts.push(painted(basketHoop(lift, 0.095), mainHex));
  for (let storey = 0; storey < level; storey++) parts.push(painted(basketHoop(1 + storey * 0.24, 0.07), stripeHex));
  const [rimX, rimY] = basketCorner(1, 1, lift);
  return { parts, rimY, backZ: basketCorner(1, -1, lift)[2], rimX };
}

export function buildCartBody({ mainHex, stripeHex }, levels) {
  const basket = buildWireBasket(mainHex, stripeHex, levels.basket);
  return [
    ...buildTub(mainHex, stripeHex),
    ...buildBumpers(stripeHex, levels.bumper),
    ...buildLampsAndPipes(),
    ...buildSeatAndSteering(mainHex, stripeHex),
    ...basket.parts,
    ...buildPushHandle(mainHex, basket, levels.handlebar),
  ];
}
