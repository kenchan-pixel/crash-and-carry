// The ceiling: evenly spaced open-web trusses with bright skylight panels between them.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';

const TRUSS_SPACING = 20;
const TRUSS_BOTTOM = 12.4;
const TRUSS_TOP = 14.1;
const WEB_PITCH = 4.6;
const ROOF = 14.4;

function addTruss(mesh, bounds, z, chordHex) {
  const frame = { x: bounds.x, z, rightX: 1, rightZ: 0, outX: 0, outZ: 1 };
  mesh.box(frame, [0, TRUSS_BOTTOM, 0], [bounds.width, 0.5, 0.8], chordHex);
  mesh.box(frame, [0, TRUSS_TOP, 0], [bounds.width, 0.4, 0.8], chordHex);
  const webs = Math.floor(bounds.width / WEB_PITCH);
  const left = bounds.x - bounds.width / 2;
  for (let i = 0; i < webs; i++) {
    const x = left + i * WEB_PITCH;
    const [from, to] = i % 2 === 0 ? [TRUSS_BOTTOM, TRUSS_TOP] : [TRUSS_TOP, TRUSS_BOTTOM];
    const corners = [[x, from], [x + 0.6, from], [x + WEB_PITCH + 0.6, to], [x + WEB_PITCH, to]];
    const seen = i % 2 === 0 ? corners : [corners[3], corners[2], corners[1], corners[0]];
    mesh.quad(...seen.map(([px, py]) => [px, py, z + 0.05]), HEX.mustard);
    mesh.quad(...seen.reverse().map(([px, py]) => [px, py, z - 0.05]), HEX.mustard);
  }
}

export function buildRoof(bounds, theme) {
  const group = new THREE.Group();
  const trusses = createFlyerMesh({ sunLift: 0.8 });
  const panels = createFlyerMesh({ sunLift: Infinity });
  const left = bounds.x - bounds.width / 2;
  const top = bounds.z - bounds.depth / 2;
  const down = (x0, z0, x1, z1, y, hex) => panels.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], hex);

  down(left, top, left + bounds.width, top + bounds.depth, ROOF, theme.ceiling);
  const rows = Math.floor(bounds.depth / TRUSS_SPACING);
  const columns = Math.floor(bounds.width / 20);
  for (let row = 0; row < rows; row++) {
    const z = top + (row + 0.5) * TRUSS_SPACING;
    addTruss(trusses, bounds, z, theme.truss);
    for (let col = 0; col < columns; col++) {
      const x = left + (col + 0.5) * 20;
      down(x - 7.5, z + 4, x + 7.5, z + TRUSS_SPACING - 4, ROOF - 0.1, theme.skylight);
    }
  }
  const material = createFlyerMaterial();
  group.add(trusses.toMesh(material), panels.toMesh(material));
  return group;
}
