// The burst sack of frozen peas on the floor of the Frozen Vault: a red sack with its label to the shoppers, and
// green peas all over the aisle as far as the slip reaches. Sack and peas are one mesh, so the spill is three draws.

import * as THREE from 'three';
import { createPrintMaterial } from './halftone-print.js';
import { addInkOutline, castBigShapesOnly, getToyMaterial } from './ink-outline.js';
import { PEA_SPILL } from './pea-spill.js';
import { css, paintTexture, paintWord } from './scenery/sign-painter.js';
import { ball, flatCutout, mergePainted, painted, roundedBox, tube } from './toy-shapes.js';
import { HEX } from './tuning.js';

const PEA_GREEN = 0xa9c93f; // fresher than the avocado of the EXPRESS lane, which lies under them as their shade
const PEAS = 84;
const GOLDEN_ANGLE = 2.39996;
const SACK = { w: 2.1, h: 1.2, d: 1.1, z: -0.75 };
const LABEL = { w: 1.62, h: 0.78 };

// Laid out in a spiral, so that they look thrown about but are the same in every race.
function scatterPeas() {
  const peas = [];
  for (let i = 0; i < PEAS; i++) {
    const reach = 0.25 + (PEA_SPILL.radius + 0.35) * Math.sqrt(i / PEAS);
    const angle = i * GOLDEN_ANGLE;
    const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    if (Math.abs(x) < SACK.w / 2 && Math.abs(z - SACK.z) < SACK.d / 2) continue;
    const radius = 0.13 + ((i * 7) % 5) * 0.016;
    const isOnHeap = i < 26 && z > 0;
    peas.push(painted(ball(radius, 8), PEA_GREEN, [x, radius + (isOnHeap ? 0.2 : 0.02), z], { ink: 0.8 }));
  }
  return peas;
}

function buildSpill() {
  const pool = (radius, hex, x, y, z) => painted(tube(radius, radius, 0.02, 18), hex, [x, y, z], { ink: 0 });
  const lobes = [[0, 0.25, 1.35], [1.05, 0.55, 0.75], [-1.1, 0.4, 0.8], [0.35, 1.25, 0.7], [-0.6, -1.1, 0.75], [0.85, -1, 0.65]];
  // The torn end: a ragged paper collar where the peas ran out
  const ragged = [[-0.5, -0.45], [-0.2, -0.6], [0, -0.42], [0.25, -0.62], [0.5, -0.4], [0.62, 0.05], [0.42, 0.28], [0.55, 0.6], [0.1, 0.42], [-0.15, 0.66], [-0.42, 0.4], [-0.62, 0.1]];
  return mergePainted([
    ...lobes.map(([x, z, r]) => pool(r + 0.1, HEX.ink, x, 0.03, z)),
    ...lobes.map(([x, z, r]) => pool(r, HEX.avocado, x, 0.045, z)),
    painted(roundedBox(SACK.w, SACK.h, SACK.d, 0.24, 2), HEX.tomato, [0, SACK.h / 2, SACK.z]),
    painted(flatCutout(ragged, 0.1), HEX.paper, [-SACK.w / 2 - 0.05, SACK.h / 2, SACK.z], { turn: [0, Math.PI / 2, 0.12] }),
    painted(tube(0.42, 0.14, 0.4, 8), HEX.tomato, [SACK.w / 2 + 0.24, SACK.h / 2, SACK.z], { turn: [0, 0, -Math.PI / 2] }),
    painted(tube(0.2, 0.2, 0.14, 8), HEX.mustard, [SACK.w / 2 + 0.08, SACK.h / 2, SACK.z], { turn: [0, 0, -Math.PI / 2] }),
    painted(ball(0.95, 12), HEX.avocado, [0, 0, 0.2], { size: [1, 0.26, 0.8] }),
    ...scatterPeas(),
  ]);
}

function paintLabel() {
  return paintTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.paper);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(HEX.avocado);
    ctx.fillRect(0, 0, w, 60);
    paintWord(ctx, 'FROZEN', w / 2, 30, 46, HEX.paper, w - 60);
    paintWord(ctx, 'PEAS', w / 2, 158, 170, HEX.ink, w - 50);
  });
}

let parts = null;

export function createPeaSpillMesh() {
  parts ??= {
    spill: buildSpill(),
    label: new THREE.PlaneGeometry(LABEL.w, LABEL.h).translate(0, SACK.h / 2, SACK.z + SACK.d / 2 + 0.02),
    print: createPrintMaterial({ color: 0xffffff, map: paintLabel() }),
  };
  const toy = new THREE.Mesh(parts.spill, getToyMaterial());
  addInkOutline(toy);
  castBigShapesOnly(toy);
  const spill = new THREE.Group();
  spill.add(toy, new THREE.Mesh(parts.label, parts.print));
  return spill;
}
