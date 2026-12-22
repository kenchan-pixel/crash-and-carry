// Big fat toy tyres: brown tread blocks, paper-white hub caps and a bright wheel nut.
// One axle (two wheels) turns as one piece around its own X axis.

import { HEX } from './tuning.js';
import { block, painted, tube } from './toy-shapes.js';

const SIDEWAYS = [0, 0, Math.PI / 2];

export const FRONT_AXLE = Object.freeze({ radius: 0.37, tyreWidth: 0.34, trackHalf: 0.72, z: 1.0 });
export const REAR_AXLE = Object.freeze({ radius: 0.47, tyreWidth: 0.42, trackHalf: 0.74, z: -0.98 });

// Bought wheels are fatter, with painted treads and hubs the chase camera can see from behind.
const TYRE_GROWTH = [1, 1.18, 1.38, 1.6];
const TREAD_HEXES = [null, HEX.paper, HEX.mustard, HEX.tomato];
const HUB_HEXES = [HEX.paper, HEX.paper, HEX.mustard, HEX.gold];

export function buildAxle({ radius, tyreWidth, trackHalf }, { bone, nutHex, wheelsLevel }) {
  const width = tyreWidth * TYRE_GROWTH[wheelsLevel];
  const treadHex = TREAD_HEXES[wheelsLevel];
  const trackOut = trackHalf + (width - tyreWidth) * 0.75;
  const parts = [painted(tube(0.07, 0.07, trackOut * 2, 6), HEX.wood, [0, 0, 0], { turn: SIDEWAYS, ink: 0, bone })];
  for (const side of [-1, 1]) {
    const x = side * trackOut;
    parts.push(
      painted(tube(radius, radius, width * 0.62, 14), HEX.ink, [x, 0, 0], { turn: SIDEWAYS, bone }),
      painted(tube(radius * 0.86, radius * 0.86, width, 14), HEX.ink, [x, 0, 0], { turn: SIDEWAYS, bone }),
      painted(tube(radius * 0.6, radius * 0.6, width + 0.05, 14), HUB_HEXES[wheelsLevel], [x, 0, 0], { turn: SIDEWAYS, ink: 0, bone }),
      painted(tube(radius * 0.24, radius * 0.24, width + 0.12, 6), nutHex, [x, 0, 0], { turn: SIDEWAYS, ink: 0.4, bone })
    );
    if (treadHex) {
      const bandX = x + side * width * 0.2;
      parts.push(painted(tube(radius + 0.03, radius + 0.03, width * 0.24, 14), treadHex, [bandX, 0, 0], { turn: SIDEWAYS, ink: 0, bone }));
    }
    // Tread blocks round the tyre and four slots in the hub cap make the spin readable
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const at = [x + (i % 2 ? 1 : -1) * width * 0.17, Math.cos(angle) * radius, Math.sin(angle) * radius];
      parts.push(painted(block(width * 0.27, wheelsLevel ? 0.09 : 0.05, radius * 0.3), treadHex ?? HEX.wood, at, { turn: [angle, 0, 0], ink: 0, bone }));
    }
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const at = [x, Math.cos(angle) * radius * 0.42, Math.sin(angle) * radius * 0.42];
      parts.push(painted(block(width + 0.07, 0.09, 0.05), HEX.ink, at, { turn: [angle, 0, 0], ink: 0, bone }));
    }
  }
  return parts;
}
