// The two cart parts at the very back, where the chase camera looks: the push handle and the bumpers.
// Level 0 is what every cart comes with; levels 1 to 3 are bought with loyalty stamps.

import { HEX } from './tuning.js';
import { bentTube, block, dome, flatCutout, painted, pill, roundedBox, tube } from './toy-shapes.js';

const SIDEWAYS = [0, 0, Math.PI / 2];
const FORWARD = [Math.PI / 2, 0, 0];

function brassBell([x, y, z]) {
  return [
    painted(tube(0.05, 0.05, 0.16, 6), HEX.ink, [x, y + 0.06, z], { ink: 0.4 }),
    painted(dome(0.21, 12), HEX.gold, [x, y + 0.12, z]),
    painted(pill(0.045, 0.02, 6), HEX.tomato, [x, y + 0.36, z], { ink: 0.7 }),
  ];
}

function roundLamp([x, y, z], glassHex) {
  return [
    painted(tube(0.23, 0.15, 0.26, 12), HEX.tomato, [x, y + 0.26, z], { turn: [-Math.PI / 2, 0, 0] }),
    painted(tube(0.17, 0.17, 0.03, 12), glassHex, [x, y + 0.26, z - 0.14], { turn: FORWARD, ink: 0 }),
  ];
}

function gripStreamers([x, y, z]) {
  const side = Math.sign(x);
  return [HEX.tomato, HEX.mustard, HEX.teal].map((hex, i) =>
    painted(flatCutout([[-0.05, 0], [0.05, 0], [0.09, -0.62], [0, -0.52], [-0.06, -0.66]], 0.03), hex, [x + side * 0.06, y, z - 0.03], {
      turn: [0.16 * (i - 1), 0, side * (0.16 + i * 0.26)],
      ink: 0.6,
    })
  );
}

// Level 1 brings the bell, level 2 the lamp, level 3 tall chopper bars with a second lamp and streamers.
export function buildPushHandle(gripHex, { rimY, backZ, rimX }, level) {
  const x = rimX - 0.12;
  const rise = level === 3 ? 0.52 : 0.12;
  const spread = level === 3 ? 0.2 : 0;
  const y = rimY + rise;
  const z = backZ - 0.24;
  const foot = backZ + 0.06;
  const grips = level === 0 ? gripHex : HEX.gold;
  const parts = [];
  if (level === 3) {
    for (const side of [-1, 1]) {
      const tip = [side * (x + spread), y, z];
      parts.push(
        painted(bentTube([[side * 0.3, rimY, foot], [side * 0.42, rimY + 0.14, z], [side * x, y - 0.06, z], tip], 0.05, { segments: 8, sides: 5 }), HEX.ink),
        painted(pill(0.095, 0.3, 9), grips, tip, { turn: SIDEWAYS }),
        ...gripStreamers([side * (x + spread + 0.16), y, z])
      );
    }
    parts.push(painted(tube(0.05, 0.05, 0.84, 6), HEX.ink, [0, rimY + 0.14, z], { turn: SIDEWAYS }));
  } else {
    parts.push(
      painted(bentTube([[-x, rimY, foot], [-x, y, z], [x, y, z], [x, rimY, foot]], 0.045, { segments: 12, sides: 5 }), HEX.ink),
      painted(pill(0.085, x * 1.5, 9), grips, [0, y, z], { turn: SIDEWAYS })
    );
  }
  const barY = level === 3 ? rimY + 0.14 : y;
  if (level >= 1) parts.push(...brassBell([level === 3 ? 0 : 0.42, barY, z]));
  if (level >= 2) parts.push(...roundLamp([-0.34, barY, z], HEX.mustard));
  if (level === 3) parts.push(...roundLamp([0.34, barY, z], HEX.mustard));
  return parts;
}

function plank(width, height, hex, [y, z]) {
  return painted(roundedBox(width, height, 0.17, 0.05), hex, [0, y, z]);
}

function bolts(halfWidth, y, z, outward) {
  return [-1, 1].map((side) =>
    painted(tube(0.065, 0.065, 0.06, 8), HEX.gold, [side * halfWidth, y, z + outward * 0.1], { turn: FORWARD, ink: 0.5 })
  );
}

// One end of the cart; `outward` is +1 at the nose and -1 at the tail.
function buildBumper(stripeHex, level, outward) {
  const z = outward * 1.5;
  const board = outward * 1.58;
  if (level === 0) return [painted(pill(0.15, 1.22, 10), stripeHex, [0, 0.42, z], { turn: SIDEWAYS })];
  if (level === 1) return [plank(1.62, 0.3, HEX.wood, [0.4, board]), ...bolts(0.6, 0.4, board, outward)];
  if (level === 2) {
    return [
      plank(1.86, 0.25, HEX.floorB, [0.55, board]),
      plank(1.86, 0.25, HEX.wood, [0.27, board]),
      ...bolts(0.72, 0.55, board, outward),
      ...bolts(0.72, 0.27, board, outward),
    ];
  }
  const slants = [-0.6, -0.2, 0.2, 0.6].map((x) =>
    painted(flatCutout([[-0.17, -0.24], [0.03, -0.24], [0.17, 0.24], [-0.03, 0.24]], 0.27), HEX.tomato, [x, 0.42, board], { ink: 0 })
  );
  const buffers = [-1, 1].flatMap((side) => [
    painted(tube(0.33, 0.33, 0.24, 12), HEX.ink, [side * 0.94, 0.42, board], { turn: FORWARD }),
    painted(tube(0.17, 0.17, 0.28, 10), HEX.mustard, [side * 0.94, 0.42, board], { turn: FORWARD, ink: 0 }),
  ]);
  return [painted(block(1.72, 0.48, 0.24), HEX.paper, [0, 0.42, board]), ...slants, ...buffers];
}

export function buildBumpers(stripeHex, level) {
  const overriders = [-0.44, 0.44].map((x) =>
    painted(tube(0.17, 0.17, 0.1, 10), HEX.ink, [x, 0.42, 1.5], { turn: SIDEWAYS, ink: 0 })
  );
  return [...buildBumper(stripeHex, level, 1), ...buildBumper(stripeHex, level, -1), ...(level === 0 ? overriders : [])];
}
