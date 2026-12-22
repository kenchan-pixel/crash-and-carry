// Loading Bay's timed hazard: forklifts that cross the aisle, their striped crossing and flashing signs.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh, LOCAL_FRAME } from './flyer-mesh.js';
import { css, paintTexture, paintWord } from './sign-painter.js';

const CROSSING_SEC = 2.4;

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
      mesh.quad(at(x, -1.8), at(x + width, -1.8), at(x + width, 1.8), at(x, 1.8), i % 2 === 0 ? HEX.mustard : HEX.ink);
    }
    for (const side of [-1, 1]) {
      const x = c.x + c.rightX * side * (c.halfWidth + 1.25);
      const z = c.z + c.rightZ * side * (c.halfWidth + 1.25);
      mesh.box({ x, z, rightX: c.rightX, rightZ: c.rightZ, outX: -fwdX, outZ: -fwdZ }, [0, 2, 0], [0.26, 4, 0.26], HEX.ink);
    }
  }
  return mesh.toMesh(createFlyerMaterial(), { receiveShadow: true });
}

// Moves one forklift: from the simulated state when the race supplies one, else on its own timetable.
function moveForklift({ crossing: c, unit, beaconMaterial, boards }, state, time, lap) {
  let warning = false;
  if (state) {
    if (typeof state.x === 'number') unit.position.set(state.x, 0, state.z);
    else if (typeof state.lateral === 'number') unit.position.set(c.x + c.rightX * state.lateral, 0, c.z + c.rightZ * state.lateral);
    const dir = state.dir ?? 1;
    unit.rotation.y = state.heading ?? Math.atan2(c.rightX * dir, c.rightZ * dir);
    warning = Boolean(state.warning || state.crossing || state.active);
  } else {
    const period = c.periodSec ?? 8;
    const warnSec = c.warnSec ?? 1.5;
    const idleSec = Math.max(0.5, period - warnSec - CROSSING_SEC);
    const clock = ((time % period) + period) % period;
    const dir = Math.floor(time / period) % 2 === 0 ? 1 : -1;
    warning = lap >= (c.activeFromLap ?? 1) && clock >= idleSec;
    const progress = warning ? Math.max(0, Math.min(1, (clock - idleSec - warnSec) / CROSSING_SEC)) : 0;
    const lateral = (-dir + 2 * dir * progress) * (c.halfWidth + 3.4);
    unit.position.set(c.x + c.rightX * lateral, 0, c.z + c.rightZ * lateral);
    unit.rotation.y = Math.atan2(c.rightX * dir, c.rightZ * dir);
  }
  const flash = warning && Math.floor(time * 8) % 2 === 0;
  boards.offset.y = flash ? 0 : 0.5;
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
    forkliftGroup.add(unit);
    return { crossing, unit, beaconMaterial, boards };
  });

  function updateForklifts(states, time, lap) {
    for (let i = 0; i < forklifts.length; i++) {
      const state = Array.isArray(states) ? states[i] : states?.[forklifts[i].crossing.id];
      moveForklift(forklifts[i], state, time, lap);
    }
  }
  return { forkliftGroup, updateForklifts };
}
