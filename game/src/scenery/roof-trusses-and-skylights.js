// The ceiling: evenly spaced open-web trusses with bright skylight panels between them.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';

const TRUSS_SPACING = 13;
const TRUSS_BOTTOM = 12.3;
const TRUSS_TOP = 14.1;
const WEB_PITCH = 3.2;
const ROOF = 14.4;

function addTruss(mesh, bounds, z) {
  const frame = { x: bounds.x, z, rightX: 1, rightZ: 0, outX: 0, outZ: 1 };
  mesh.box(frame, [0, TRUSS_BOTTOM, 0], [bounds.width, 0.34, 0.6], HEX.wood);
  mesh.box(frame, [0, TRUSS_TOP, 0], [bounds.width, 0.3, 0.6], HEX.wood);
  const webs = Math.floor(bounds.width / WEB_PITCH);
  const left = bounds.x - bounds.width / 2;
  for (let i = 0; i < webs; i++) {
    const x = left + i * WEB_PITCH;
    const [from, to] = i % 2 === 0 ? [TRUSS_BOTTOM, TRUSS_TOP] : [TRUSS_TOP, TRUSS_BOTTOM];
    const corners = [[x, from], [x + 0.28, from], [x + WEB_PITCH + 0.28, to], [x + WEB_PITCH, to]];
    const seen = i % 2 === 0 ? corners : [corners[3], corners[2], corners[1], corners[0]];
    mesh.quad(...seen.map(([px, py]) => [px, py, z + 0.05]), HEX.orangeMuted);
    mesh.quad(...seen.reverse().map(([px, py]) => [px, py, z - 0.05]), HEX.orangeMuted);
  }
}

export function buildRoof(bounds, theme) {
  const group = new THREE.Group();
  const trusses = createFlyerMesh({ sunLift: 0.8 });
  const panels = createFlyerMesh();
  const left = bounds.x - bounds.width / 2;
  const top = bounds.z - bounds.depth / 2;
  const down = (x0, z0, x1, z1, y, hex) => panels.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], hex);

  down(left, top, left + bounds.width, top + bounds.depth, ROOF, theme.ceiling);
  const rows = Math.floor(bounds.depth / TRUSS_SPACING);
  const columns = Math.floor(bounds.width / 20);
  for (let row = 0; row < rows; row++) {
    const z = top + (row + 0.5) * TRUSS_SPACING;
    addTruss(trusses, bounds, z);
    for (let col = 0; col < columns; col++) {
      const x = left + (col + 0.5) * 20;
      down(x - 6.3, z + 3.2, x + 6.3, z + TRUSS_SPACING - 3.2, ROOF - 0.1, HEX.orangeMuted);
      down(x - 6, z + 3.5, x - 0.2, z + TRUSS_SPACING - 3.5, ROOF - 0.2, theme.skylight);
      down(x + 0.2, z + 3.5, x + 6, z + TRUSS_SPACING - 3.5, ROOF - 0.2, theme.skylight);
    }
  }
  group.add(
    trusses.toMesh(createFlyerMaterial()),
    panels.toMesh(new THREE.MeshBasicMaterial({ vertexColors: true }))
  );
  return group;
}
