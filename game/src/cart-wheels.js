// Big fat toy tyres: brown tread blocks, paper-white hub caps and a bright wheel nut.
// One axle (two wheels) turns as one piece around its own X axis.

import { HEX } from './tuning.js';
import * as THREE from 'three';
import { painted, tube } from './toy-shapes.js';

const SIDEWAYS = [0, 0, Math.PI / 2];

export const FRONT_AXLE = Object.freeze({ radius: 0.37, tyreWidth: 0.34, trackHalf: 0.72, z: 1.0 });
export const REAR_AXLE = Object.freeze({ radius: 0.47, tyreWidth: 0.42, trackHalf: 0.74, z: -0.98 });

export function buildAxle({ radius, tyreWidth, trackHalf }, { bone, nutHex, wheelsLevel }) {
  const width = tyreWidth * (wheelsLevel >= 2 ? 1.2 : 1);
  const parts = [painted(tube(0.07, 0.07, trackHalf * 2, 6), HEX.wood, [0, 0, 0], { turn: SIDEWAYS, ink: 0, bone })];
  for (const side of [-1, 1]) {
    const x = side * trackHalf;
    parts.push(
      painted(tube(radius, radius, width * 0.62, 18), HEX.ink, [x, 0, 0], { turn: SIDEWAYS, bone }),
      painted(tube(radius * 0.86, radius * 0.86, width, 18), HEX.ink, [x, 0, 0], { turn: SIDEWAYS, bone }),
      painted(tube(radius * 0.6, radius * 0.6, width + 0.05, 16), HEX.paper, [x, 0, 0], { turn: SIDEWAYS, ink: 0, bone }),
      painted(tube(radius * 0.24, radius * 0.24, width + 0.12, 8), nutHex, [x, 0, 0], { turn: SIDEWAYS, ink: 0.4, bone })
    );
    // Tread blocks round the tyre and four slots in the hub cap make the spin readable
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const at = [x + (i % 2 ? 1 : -1) * width * 0.17, Math.cos(angle) * radius, Math.sin(angle) * radius];
      parts.push(painted(new THREE.BoxGeometry(width * 0.27, 0.05, radius * 0.24), HEX.wood, at, { turn: [angle, 0, 0], ink: 0, bone }));
    }
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const at = [x, Math.cos(angle) * radius * 0.42, Math.sin(angle) * radius * 0.42];
      parts.push(painted(tube(0.035, 0.035, width + 0.07, 6), HEX.ink, at, { turn: SIDEWAYS, ink: 0, bone }));
    }
  }
  return parts;
}
