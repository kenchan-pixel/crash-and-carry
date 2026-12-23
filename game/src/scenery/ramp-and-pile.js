// The jump in an EXPRESS lane: a striped ramp, the pile of stock a light cart flies over, and a landing target.
// Once a heavy cart has been through, all that is gone and its wreck lies along the lane.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { heightInLane, pointInLane, rampOf } from '../ramp-jump.js';
import { createFlyerMaterial, createFlyerMesh, placeInFrame } from './flyer-mesh.js';
import { buildGateWreck } from './gate-wreck.js';
import { LABEL_COUNT, labelOf, printGoodsSheet } from './goods-print-sheet.js';
import { css, paintDisc, paintTexture, paintWord } from './sign-painter.js';

const HALF = 3.1;
const RAMP_STEPS = 12;
const CRATE = { w: 1.86, h: 1.08, d: 1.7 };
const CRATE_SPOTS = [-1.95, 0, 1.95];
const HEADROOM = 0.75; // metres kept free under the wheels
const TARGET_SIZE = 6.4;

// Colours of the stock piled up in the lanes of each department.
const PILE_COLOURS = {
  'fresh-hall': ['orange', 'avocado', 'mustard'],
  'frozen-vault': ['teal', 'tomato', 'teal'],
  'loading-bay': ['mustard', 'orange', 'teal'],
  'closing-bell': ['tomato', 'mustard', 'orange'],
};
const PLAIN = { orange: HEX.orange, mustard: HEX.mustard, tomato: HEX.tomato, teal: HEX.teal, avocado: HEX.avocado };

// Frame standing in the lane, its front facing the oncoming cart.
function frameInLane(lane, along) {
  const { x, z, heading } = pointInLane(lane, along);
  const [fwdX, fwdZ] = [Math.sin(heading), Math.cos(heading)];
  return { x, z, rightX: -fwdZ, rightZ: fwdX, outX: -fwdX, outZ: -fwdZ };
}

function addRamp(mesh, lane, ramp) {
  const length = ramp.lipAt - ramp.footAt;
  const edge = (step) => {
    const along = ramp.footAt + (length * step) / RAMP_STEPS;
    return { frame: frameInLane(lane, along), y: Math.max(0.06, heightInLane(ramp, along)) };
  };
  const at = ({ frame, y }, x, drop = 0) => placeInFrame(frame, x, Math.max(0, y - drop), 0);
  for (let step = 0; step < RAMP_STEPS; step++) {
    const [near, far] = [edge(step), edge(step + 1)];
    const ink = step % 4 < 2 ? HEX.tomato : HEX.paper;
    // Two slanted halves make each band an arrow that points up the ramp
    const tilt = 0.55;
    const [nearMiddle, farMiddle] = [edge(Math.min(RAMP_STEPS, step + tilt)), edge(Math.min(RAMP_STEPS, step + 1 + tilt))];
    mesh.quad(at(near, -HALF), at(nearMiddle, 0), at(farMiddle, 0), at(far, -HALF), ink);
    mesh.quad(at(nearMiddle, 0), at(near, HALF), at(far, HALF), at(farMiddle, 0), ink);
    for (const side of [-1, 1]) {
      const [a, b] = side < 0 ? [far, near] : [near, far];
      mesh.quad(at(a, side * HALF, 9), at(b, side * HALF, 9), at(b, side * HALF), at(a, side * HALF), HEX.mustard);
    }
  }
  const lip = edge(RAMP_STEPS);
  mesh.quad(at(lip, HALF, 9), at(lip, -HALF, 9), at(lip, -HALF), at(lip, HALF), HEX.wood);
  mesh.box(lip.frame, [0, lip.y - 0.06, 0], [HALF * 2 + 0.2, 0.22, 0.24], HEX.mustard);
}

// As many crates on top of each other as the flight leaves room for; every other row stands a little askew.
function addPile(crates, lane, ramp, colours) {
  const pitch = CRATE.d + 0.34;
  let row = 0;
  for (let along = ramp.lipAt + 2.4; along < ramp.landAt - 3; along += pitch, row++) {
    const frame = frameInLane(lane, along);
    const room = Math.min(heightInLane(ramp, along - 1), heightInLane(ramp, along + 1)) - HEADROOM;
    const layers = Math.floor(room / CRATE.h);
    CRATE_SPOTS.forEach((x, column) => {
      for (let layer = 0; layer < Math.max(1, layers); layer++) {
        const colour = colours[(row + column + layer) % colours.length];
        const height = layers < 1 ? Math.max(0.5, Math.min(CRATE.h, room)) : CRATE.h;
        const sway = ((row * 7 + column * 3 + layer * 5) % 5) * 0.05 - 0.1;
        const spot = [x + sway, height / 2 + layer * CRATE.h, sway];
        const label = labelOf(colour, (row * 2 + column + layer) % LABEL_COUNT);
        crates.box(frame, spot, [CRATE.w, height - 0.05, CRATE.d], PLAIN[colour], label);
        const lid = (px, pz) => placeInFrame(frame, spot[0] + px * CRATE.w * 0.44, spot[1] + height / 2 - 0.005, spot[2] + pz * CRATE.d * 0.44);
        crates.quad(lid(-1, 1), lid(1, 1), lid(1, -1), lid(-1, -1), 0xffffff, label);
      }
    });
  }
}

function paintTarget() {
  return paintTexture(512, 512, (ctx) => {
    ctx.fillStyle = css(HEX.mustard);
    ctx.fillRect(0, 0, 512, 512);
    [[236, HEX.paper], [188, HEX.tomato], [134, HEX.paper]].forEach(([r, hex]) => paintDisc(ctx, 256, 256, r, hex));
    paintWord(ctx, 'LAND', 256, 256, 104, HEX.ink, 240);
  });
}

function buildTarget(lane, { landAt }) {
  const mesh = createFlyerMesh();
  const at = (x, along) => placeInFrame(frameInLane(lane, along), x, 0.075, 0);
  const [from, to] = [landAt - 1.5, landAt - 1.5 + TARGET_SIZE];
  mesh.quad(at(-HALF + 0.3, from), at(HALF - 0.3, from), at(HALF - 0.3, to), at(-HALF + 0.3, to), 0xffffff, { u0: 0, v0: 0, u1: 1, v1: 1 });
  return mesh.toMesh(createFlyerMaterial(paintTarget()), { receiveShadow: true });
}

// Where the jump used to land, arrows on a tomato runner shoot every cart out of the open lane.
function buildExitArrows(lane, { landAt }) {
  const mesh = createFlyerMesh();
  const at = (x, along, y) => placeInFrame(frameInLane(lane, along), x, y, 0);
  const runner = (half, from, to, y, hex) => mesh.quad(at(-half, from, y), at(half, from, y), at(half, to, y), at(-half, to, y), hex);
  runner(2.4, landAt - 1, landAt + 7, 0.075, HEX.ink);
  runner(2.2, landAt - 0.8, landAt + 6.8, 0.08, HEX.tomato);
  for (let i = 0; i < 3; i++) {
    const tail = landAt - 0.2 + i * 2.3;
    for (const [half, thick, y, hex] of [[1.9, 1.5, 0.09, HEX.ink], [1.6, 1.1, 0.1, HEX.mustard]]) {
      const from = tail + (1.5 - thick) / 2;
      mesh.quad(at(-half, from, y), at(0, from + 1.1, y), at(0, from + 1.1 + thick, y), at(-half, from + thick, y), hex);
      mesh.quad(at(0, from + 1.1, y), at(half, from, y), at(half, from + thick, y), at(0, from + 1.1 + thick, y), hex);
    }
  }
  return mesh.toMesh(createFlyerMaterial(), { receiveShadow: true });
}

export function buildRampAndPile(lane, departmentId) {
  const ramp = rampOf(lane);
  const wood = createFlyerMesh({ sunLift: 1.4 });
  const crates = createFlyerMesh({ sunLift: 2 });
  addRamp(wood, lane, ramp);
  addPile(crates, lane, ramp, PILE_COLOURS[departmentId]);
  const names = PILE_COLOURS[departmentId];
  const wreck = buildGateWreck(lane, Object.fromEntries(names.map((name) => [name, PLAIN[name]])));
  const jump = new THREE.Group();
  jump.add(
    wood.toMesh(createFlyerMaterial(), { castShadow: true, receiveShadow: true }),
    crates.toMesh(createFlyerMaterial(printGoodsSheet()), { castShadow: true, receiveShadow: true }),
    buildTarget(lane, ramp)
  );
  const group = new THREE.Group();
  const exitArrows = buildExitArrows(lane, ramp);
  group.add(jump, wreck.group, exitArrows);

  // Seconds since the crash, or null while the gate stands.
  function showCrash(sinceSec, player = null) {
    jump.visible = sinceSec === null;
    exitArrows.visible = sinceSec !== null;
    wreck.update(sinceSec, player);
  }
  showCrash(null);
  return { group, showCrash };
}
