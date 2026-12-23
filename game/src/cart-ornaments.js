// Toys for the bonnet, between the headlamps. Each stands on y = 0 and looks forward along +Z.

import { HEX } from './store-palette.js';
import { ball, bentTube, block, hoop, painted, pill, roundedBox, tube } from './toy-shapes.js';

const BONNET = [0, 0.93, 1.24];

const eyes = (y, z, apart, size = 0.035) => [-1, 1].map((side) => painted(ball(size, 6), HEX.ink, [side * apart, y, z], { ink: 0 }));

const ORNAMENTS = {
  duck: () => [
    painted(ball(0.23, 12), HEX.gold, [0, 0.17, -0.02], { size: [1, 0.8, 1.25] }),
    painted(ball(0.08, 8), HEX.gold, [0, 0.28, -0.3], { size: [1, 0.7, 1.5], turn: [0.7, 0, 0] }),
    painted(ball(0.17, 12), HEX.gold, [0, 0.47, 0.1]),
    painted(roundedBox(0.19, 0.06, 0.16, 0.03), HEX.orange, [0, 0.44, 0.29]),
    ...eyes(0.52, 0.24, 0.085),
  ],
  pineapple: () => [
    painted(ball(0.23, 12), HEX.mustard, [0, 0.29, 0], { size: [1, 1.25, 1] }),
    ...[0.15, 0.29, 0.43].map((y) => painted(hoop(y === 0.29 ? 0.225 : 0.2, 0.018, 16), HEX.wood, [0, y, 0], { turn: [Math.PI / 2, 0, 0], ink: 0 })),
    ...[0, 1, 2, 3, 4].map((i) => painted(tube(0.005, 0.07, 0.34, 5), HEX.avocado, [Math.sin(i * 1.26) * 0.09, 0.7, Math.cos(i * 1.26) * 0.09], { turn: [Math.cos(i * 1.26) * 0.45, 0, -Math.sin(i * 1.26) * 0.45] })),
  ],
  gnome: () => [
    painted(tube(0.14, 0.22, 0.34, 10), HEX.teal, [0, 0.17, 0]),
    painted(tube(0.205, 0.215, 0.06, 10), HEX.ink, [0, 0.12, 0], { ink: 0 }),
    painted(ball(0.15, 10), HEX.floorB, [0, 0.42, 0.01]),
    painted(tube(0.14, 0.02, 0.26, 8), HEX.paper, [0, 0.31, 0.12], { size: [1, 1, 0.6] }),
    painted(ball(0.045, 6), HEX.rivalPink, [0, 0.42, 0.17], { ink: 0.5 }),
    ...eyes(0.47, 0.14, 0.06, 0.025),
    painted(tube(0.01, 0.17, 0.4, 10), HEX.tomato, [0, 0.7, -0.03], { turn: [-0.14, 0, 0] }),
  ],
  toaster: () => [
    painted(roundedBox(0.58, 0.36, 0.34, 0.1), HEX.frostFloorB, [0, 0.21, 0]),
    painted(block(0.5, 0.05, 0.36), HEX.tomato, [0, 0.12, 0], { ink: 0 }),
    ...[-0.13, 0.13].map((x) => painted(roundedBox(0.2, 0.26, 0.08, 0.03), HEX.floorB, [x, 0.46, 0])),
    ...[-0.13, 0.13].map((x) => painted(block(0.13, 0.15, 0.09), HEX.mustard, [x, 0.48, 0], { ink: 0 })),
    painted(pill(0.035, 0.07, 6), HEX.ink, [0.34, 0.26, 0], { turn: [0, 0, Math.PI / 2] }),
  ],
  horns: () => [
    painted(roundedBox(0.36, 0.22, 0.2, 0.08), HEX.wood, [0, 0.13, 0.04]),
    ...[-1, 1].flatMap((side) => [
      painted(bentTube([[side * 0.12, 0.16, 0.04], [side * 0.42, 0.18, 0.06], [side * 0.62, 0.36, 0.1]], 0.075, { segments: 8 }), HEX.paper),
      painted(tube(0.005, 0.078, 0.26, 7), HEX.ink, [side * 0.65, 0.48, 0.11], { turn: [0.12, 0, side * -0.15] }),
    ]),
    painted(hoop(0.075, 0.022, 10), HEX.gold, [0, 0.06, 0.17], { ink: 0.5 }),
  ],
};

export function buildOrnament(name) {
  const parts = ORNAMENTS[name]?.() ?? [];
  for (const { geo } of parts) geo.translate(...BONNET);
  return parts;
}
