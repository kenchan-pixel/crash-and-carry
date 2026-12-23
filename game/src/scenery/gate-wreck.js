// What is left of an EXPRESS gate a heavy cart went through: crates, ramp boards and the two halves of the bar burst
// out of its way, tumble once or twice and come to rest along both sides of the lane, which stays free. Worked out
// from the seconds since the crash alone, so a still picture of any tick shows the same.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { pointInLane, rampOf } from '../ramp-jump.js';
import { createSeededRandom } from '../seeded-random.js';
import { LOCAL_FRAME, createFlyerMaterial, createFlyerMesh, placeInFrame } from './flyer-mesh.js';
import { LABEL_COUNT, labelOf, printGoodsSheet } from './goods-print-sheet.js';

const CRATE = { w: 1.86, h: 1.08, d: 1.7 };
const CRATES = 28;
const BOARDS = 6;
const INK_LINE = 0.15;
const CRASH_PER_SEC = 55; // metres of lane the crash runs through every second
const GRAVITY = 17;
const EYE_BEHIND = 6; // metres from the player's cart to the eye
const WIDE_OF_MARK = 2.6; // metres
const CLEAR_OF_EYE = [4, 8]; // a piece this near the eye shrinks away, so none ever fills the screen

function crateMesh(material, colour, plain, label) {
  const mesh = createFlyerMesh({ sunLift: 2 });
  const cell = labelOf(colour, label);
  mesh.box(LOCAL_FRAME, [0, 0, 0], [CRATE.w, CRATE.h, CRATE.d], plain, cell);
  const lid = (x, z) => placeInFrame(LOCAL_FRAME, x * CRATE.w * 0.44, CRATE.h / 2 + 0.01, z * CRATE.d * 0.44);
  mesh.quad(lid(-1, 1), lid(1, 1), lid(1, -1), lid(-1, -1), 0xffffff, cell);
  return mesh.toMesh(material, { castShadow: true });
}

// The printed line round a flying piece: the same box a little larger, seen from inside.
function inkBox(ink, [w, h, d]) {
  return new THREE.Mesh(new THREE.BoxGeometry(w + INK_LINE, h + INK_LINE, d + INK_LINE), ink);
}

function boardMesh(material, size, stripes) {
  const mesh = createFlyerMesh({ sunLift: 1.6 });
  const [w, h, d] = size;
  for (let i = 0; i < stripes; i++) {
    mesh.box(LOCAL_FRAME, [((i + 0.5) / stripes - 0.5) * w, 0, 0], [w / stripes, h, d], i % 2 ? HEX.paper : HEX.tomato);
  }
  return mesh.toMesh(material, { castShadow: true });
}

// `colours` maps the names on the goods sheet to plain inks, in the order the pile is stacked.
export function buildGateWreck(lane, colours) {
  const ramp = rampOf(lane);
  const roll = createSeededRandom(Math.round(lane.startS * 10) + 7).next;
  const group = new THREE.Group();
  const pieces = [];
  const names = Object.keys(colours);
  const goodsPaper = createFlyerMaterial(printGoodsSheet());
  const paint = createFlyerMaterial();
  const ink = new THREE.MeshBasicMaterial({ color: HEX.ink, side: THREE.BackSide });

  function add(mesh, size, { from, across, up, to, aside, rest, height }) {
    const start = pointInLane(lane, from);
    const end = pointInLane(lane, Math.max(ramp.footAt, Math.min(ramp.landAt - 1, to)));
    const [rightX, rightZ] = [-Math.cos(end.heading), Math.sin(end.heading)];
    const fall = height + roll() * 1.6;
    pieces.push({
      mesh,
      aside: Math.sign(aside),
      rightX,
      rightZ,
      delay: Math.max(0, from - ramp.gateAt) / CRASH_PER_SEC,
      flight: Math.sqrt((2 * fall) / GRAVITY) + Math.sqrt((2 * Math.max(0.2, fall - up + rest)) / GRAVITY),
      from: [start.x - Math.cos(start.heading) * across, up, start.z + Math.sin(start.heading) * across],
      to: [end.x + rightX * aside, rest, end.z + rightZ * aside],
      arch: fall,
      heading: start.heading,
      turns: [Math.round(1 + roll() * 2) * (roll() < 0.5 ? -1 : 1), roll() * 2.4 - 1.2, Math.round(roll() * 2 - 1)],
    });
    mesh.add(inkBox(ink, size));
    group.add(mesh);
  }

  const roomBeside = lane.halfWidth + CRATE.w * 0.62;
  for (let i = 0; i < CRATES; i++) {
    const side = i % 2 ? 1 : -1;
    const row = Math.floor(i / 4);
    const from = ramp.footAt + 0.5 + row * 3.6;
    const name = names[i % names.length];
    add(crateMesh(goodsPaper, name, colours[name], i % LABEL_COUNT), [CRATE.w, CRATE.h, CRATE.d], {
      from, across: side * (0.5 + (i % 4 > 1 ? 1.4 : 0)), up: CRATE.h * (0.5 + (i % 3)), to: from + 5 + roll() * 9,
      aside: side * (roomBeside + roll() * 0.7), rest: CRATE.h / 2, height: 2.6,
    });
  }
  for (let i = 0; i < BOARDS; i++) {
    const side = i % 2 ? 1 : -1;
    const from = ramp.footAt + 1 + i * 1.3;
    add(boardMesh(paint, [2.1, 0.16, 0.9], 3), [2.1, 0.16, 0.9], { from, across: side * 1.2, up: 0.3 + i * 0.22, to: from + 9 + roll() * 9, aside: side * (roomBeside + 0.2 + roll()), rest: 0.1 + (i % 3) * 0.05, height: 3.4 });
  }
  for (const side of [-1, 1]) {
    add(boardMesh(paint, [lane.halfWidth, 0.34, 0.2], 4), [lane.halfWidth, 0.34, 0.2], { from: ramp.gateAt, across: side * 1.2, up: 1.35, to: ramp.gateAt + 15 + side * 2, aside: side * (roomBeside + 0.3), rest: 0.2, height: 4.6 });
  }

  group.visible = false;

  function update(sinceSec, player) {
    group.visible = sinceSec !== null;
    if (sinceSec === null) return;
    const [eyeX, eyeZ] = player ? [player.x - Math.sin(player.heading) * EYE_BEHIND, player.z - Math.cos(player.heading) * EYE_BEHIND] : [Infinity, Infinity];
    for (const { mesh, delay, flight, from, to, arch, heading, turns, aside, rightX, rightZ } of pieces) {
      const share = Math.max(0, Math.min(1, (sinceSec - delay) / flight));
      const level = from[1] + (to[1] - from[1]) * share;
      // Sideways first, so that the middle of the lane is clear at once: wide of the mark on the way, back at the end
      const wide = aside * 4 * share * (1 - share) * WIDE_OF_MARK;
      const out = 1 - (1 - share) ** 2;
      mesh.position.set(
        from[0] + (to[0] - from[0]) * out + rightX * wide,
        level + 4 * (arch - Math.max(from[1], to[1]) * 0.5) * share * (1 - share),
        from[2] + (to[2] - from[2]) * out + rightZ * wide
      );
      mesh.scale.setScalar(Math.max(0.001, THREE.MathUtils.smoothstep(Math.hypot(mesh.position.x - eyeX, mesh.position.z - eyeZ), ...CLEAR_OF_EYE)));
      mesh.rotation.set(turns[0] * Math.PI * 2 * share, heading + Math.PI + turns[1] * share, turns[2] * Math.PI * 2 * share);
    }
  }

  return { group, update };
}
