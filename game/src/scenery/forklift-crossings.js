// Loading Bay's timed hazard: forklifts that cross the aisle, their striped crossing and flashing signs.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh, LOCAL_FRAME } from './flyer-mesh.js';
import { css, paintTexture, paintWord } from './sign-painter.js';

const HIT_REACH = 2.2; // how close a forklift has to come to spin a cart

function buildForkliftBody() {
  const mesh = createFlyerMesh({ sunLift: 1 });
  const box = (w, h, d, hex, at) => mesh.box(LOCAL_FRAME, at, [w, h, d], hex);
  box(1.6, 1.2, 2.2, HEX.mustard, [0, 0.9, -0.25]);
  box(1.64, 0.26, 2.24, HEX.ink, [0, 0.44, -0.25]);
  for (const [x, z] of [[-0.65, -0.95], [0.65, -0.95], [-0.65, 0.4], [0.65, 0.4]]) box(0.14, 1.4, 0.14, HEX.ink, [x, 2.1, z]);
  box(1.5, 0.16, 1.6, HEX.tomato, [0, 2.85, -0.28]);
  for (const x of [-0.46, 0.46]) box(0.18, 2.8, 0.18, HEX.ink, [x, 1.5, 0.96]);
  for (const x of [-0.36, 0.36]) box(0.18, 0.1, 1.35, HEX.paper, [x, 0.22, 1.68]);
  box(1.3, 0.9, 1.1, HEX.orange, [0, 0.76, 1.66]);
  box(1.34, 0.18, 1.14, HEX.paper, [0, 0.76, 1.66]);
  for (const [x, z] of [[-0.82, 0.55], [0.82, 0.55], [-0.82, -0.88], [0.82, -0.88]]) box(0.3, 0.74, 0.74, HEX.ink, [x, 0.37, z]);
  return mesh;
}

// Idle board above, warning board below; flashing only slides the UV window.
function paintWarningBoards() {
  const texture = paintTexture(512, 384, (ctx) => {
    [['FORKLIFT', HEX.mustard, HEX.ink], ['STOP!', HEX.tomato, HEX.paper]].forEach(([word, ground, ink], i) => {
      ctx.fillStyle = css(HEX.ink);
      ctx.fillRect(0, i * 192, 512, 192);
      ctx.fillStyle = css(ground);
      ctx.fillRect(14, i * 192 + 14, 484, 164);
      paintWord(ctx, word, 256, i * 192 + 96, 88, ink, 450);
    });
  });
  texture.repeat.set(1, 0.5);
  texture.offset.set(0, 0.5);
  return texture;
}

function buildCrossingPaint(crossings) {
  const mesh = createFlyerMesh({ sunLift: 1 });
  for (const c of crossings) {
    const [fwdX, fwdZ] = [Math.sin(c.heading), Math.cos(c.heading)];
    const at = (lateral, ahead) => [c.x + c.rightX * lateral + fwdX * ahead, 0.045, c.z + c.rightZ * lateral + fwdZ * ahead];
    const bars = 14;
    const width = (c.halfWidth * 2) / bars;
    for (let i = 0; i < bars; i++) {
      const x = -c.halfWidth + i * width;
      mesh.quad(at(x, -HIT_REACH), at(x + width, -HIT_REACH), at(x + width, HIT_REACH), at(x, HIT_REACH), i % 2 === 0 ? HEX.mustard : HEX.ink);
    }
    for (const side of [-1, 1]) {
      const x = c.x + c.rightX * side * (c.halfWidth + 1.25);
      const z = c.z + c.rightZ * side * (c.halfWidth + 1.25);
      mesh.box({ x, z, rightX: c.rightX, rightZ: c.rightZ, outX: -fwdX, outZ: -fwdZ }, [0, 2, 0], [0.26, 4, 0.26], HEX.ink);
    }
  }
  return mesh.toMesh(createFlyerMaterial(), { receiveShadow: true });
}

// Tomato bars that blink over the crossing while a forklift is about to come or is on its way.
function buildWarningBars(crossing) {
  const mesh = createFlyerMesh({ sunLift: 1 });
  const [fwdX, fwdZ] = [Math.sin(crossing.heading), Math.cos(crossing.heading)];
  const { x, z, rightX, rightZ, halfWidth } = crossing;
  const at = (lateral, ahead) => [x + rightX * lateral + fwdX * ahead, 0.06, z + rightZ * lateral + fwdZ * ahead];
  for (const from of [-HIT_REACH - 1.5, HIT_REACH + 0.3]) {
    mesh.quad(at(-halfWidth, from), at(halfWidth, from), at(halfWidth, from + 1.2), at(-halfWidth, from + 1.2), HEX.tomato);
  }
  return mesh.toMesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
}

function moveForklift({ crossing, unit, beaconMaterial, boards, warningBars }, forklift, time) {
  unit.position.set(forklift.x, 0, forklift.z);
  unit.rotation.y = Math.atan2(crossing.rightX * forklift.dir, crossing.rightZ * forklift.dir);
  const flash = (forklift.warning || forklift.active) && Math.floor(time * 6) % 2 === 0;
  boards.offset.y = flash ? 0 : 0.5;
  warningBars.visible = flash;
  beaconMaterial.color.setHex(flash ? HEX.tomato : HEX.mustard);
}

export function buildForkliftCrossings(crossings) {
  const forkliftGroup = new THREE.Group();
  forkliftGroup.add(buildCrossingPaint(crossings));
  const boardGeometry = new THREE.PlaneGeometry(3.6, 1.35);
  const beaconGeometry = new THREE.CylinderGeometry(0.22, 0.26, 0.34, 8);

  const forklifts = crossings.map((crossing) => {
    const boards = paintWarningBoards();
    const boardMaterial = new THREE.MeshBasicMaterial({ map: boards, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(boardGeometry, boardMaterial);
      const out = side * (crossing.halfWidth + 1.25);
      board.position.set(crossing.x + crossing.rightX * out, 4.4, crossing.z + crossing.rightZ * out);
      board.rotation.y = crossing.heading + Math.PI;
      forkliftGroup.add(board);
    }
    const unit = new THREE.Group();
    const beaconMaterial = new THREE.MeshBasicMaterial({ color: HEX.mustard });
    const beacon = new THREE.Mesh(beaconGeometry, beaconMaterial);
    beacon.position.set(0, 3.1, -0.28);
    unit.add(buildForkliftBody().toMesh(createFlyerMaterial(), { castShadow: true }), beacon);
    const warningBars = buildWarningBars(crossing);
    forkliftGroup.add(unit, warningBars);
    return { crossing, unit, beaconMaterial, boards, warningBars };
  });

  function updateForklifts(states, time) {
    forklifts.forEach((forklift, i) => moveForklift(forklift, states[i], time));
  }
  return { forkliftGroup, updateForklifts };
}
