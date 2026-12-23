// From lap two the freezers spill mist: banks of flat paper-cut cloud creep up along both kerbs while the
// far end of the hall fades. The road itself stays clear.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { distanceToExpressLane } from './aisle-edges.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingAisle, placeInFrame } from './flyer-mesh.js';

const BANK_SPACING = 6.5;
const BANK_OUT = 0.75;
const PUFFS = [[-2.1, 0.55], [-1.15, 0.95], [0, 1.2], [1.2, 0.9], [2.15, 0.6]];
const FOG_DENSITY = 0.0075;
const RISE_PER_SEC = 0.35;

function addMistBank(mesh, frame, size) {
  // Inked shape behind, paper shape in front, cool shade along the bottom.
  for (const [grow, z, hex] of [[0.1, 0, HEX.teal], [0, 0.04, HEX.paper], [-0.3, 0.08, HEX.frostGlow]]) {
    for (const [x, r] of PUFFS) {
      const radius = Math.max(0.12, r * size + grow);
      const rim = Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * Math.PI;
        return placeInFrame(frame, x * size + Math.cos(a) * radius, Math.sin(a) * radius, z);
      });
      const foot = placeInFrame(frame, x * size, 0, z);
      for (let i = 0; i < 8; i++) mesh.tri(foot, rim[i], rim[i + 1], hex);
    }
  }
}

export function buildFreezerMist(circuit, scene) {
  const { spline, totalLength } = circuit;
  const mesh = createFlyerMesh({ sunLift: Infinity });
  const count = Math.round(totalLength / BANK_SPACING);
  for (let i = 0; i < count; i++) {
    for (const side of [-1, 1]) {
      const frame = frameFacingAisle(spline, ((i + (side > 0 ? 0.5 : 0)) / count) * totalLength, side, BANK_OUT);
      if (distanceToExpressLane(circuit, frame.x, frame.z) < 6) continue;
      addMistBank(mesh, frame, 0.75 + ((i * 5 + side) % 4) * 0.12);
    }
  }
  const mist = mesh.toMesh(createFlyerMaterial());
  // Fog is present from the start with no strength, so lap two never waits for a new shader.
  scene.fog = new THREE.FogExp2(HEX.frostFloorB, 0);
  let risen = -1;

  function updateMist(lap, dt) {
    const target = lap >= circuit.fogStartLap ? 1 : 0;
    risen = risen < 0 ? target : risen + Math.max(-1, Math.min(1, (target - risen) * 100)) * Math.min(Math.abs(target - risen), dt * RISE_PER_SEC);
    mist.visible = risen > 0;
    mist.scale.y = Math.max(0.001, risen);
    scene.fog.density = FOG_DENSITY * risen;
  }
  return { mist, updateMist };
}
