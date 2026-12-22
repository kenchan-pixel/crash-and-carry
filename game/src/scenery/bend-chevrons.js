// Big arrow boards on the outside of every sharp bend, so the next turn reads long before you reach it.

import { HEX } from '../tuning.js';
import { bendAt, traceAisleEdge } from './aisle-edges.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingAisle } from './flyer-mesh.js';

const SHARP_BEND = 1 / 38;
const BOARD_SPACING = 3.4;
const BOARD_W = 2.7;
const BOARD_H = 1.5;
const BOARD_FOOT = 0.42;

function addBoard(mesh, frame, bendsRight) {
  mesh.box(frame, [0, BOARD_FOOT + BOARD_H / 2, 0], [BOARD_W + 0.16, BOARD_H + 0.16, 0.14], HEX.ink);
  mesh.box(frame, [0, BOARD_FOOT + BOARD_H / 2, 0.06], [BOARD_W, BOARD_H, 0.1], HEX.paper);
  const at = (x, y) => [
    frame.x + frame.rightX * x + frame.outX * 0.13,
    BOARD_FOOT + BOARD_H / 2 + y,
    frame.z + frame.rightZ * x + frame.outZ * 0.13,
  ];
  const h = BOARD_H / 2;
  const tip = bendsRight ? 1 : -1;
  for (const shift of [-0.95, 0.35]) {
    const x = shift * tip;
    for (const half of [1, -1]) {
      const corners = [at(x, half * h), at(x + 0.62 * tip, half * h), at(x + 1.18 * tip, 0), at(x + 0.56 * tip, 0)];
      mesh.quad(...(half * tip > 0 ? corners.reverse() : corners), HEX.tomato);
    }
  }
}

export function buildBendChevrons(circuit, isOpen) {
  const { spline, totalLength } = circuit;
  const mesh = createFlyerMesh({ sunLift: 1.5 });
  const count = Math.round(totalLength / BOARD_SPACING);
  for (const side of [-1, 1]) {
    traceAisleEdge(circuit, side, 0.95, count, 6).forEach((point) => {
      const bend = bendAt(spline, point.s);
      if (!point.clear || !isOpen(point.s, side) || bend * -side < SHARP_BEND) return;
      addBoard(mesh, frameFacingAisle(spline, point.s, side, 0.95), bend > 0);
    });
  }
  return mesh.toMesh(createFlyerMaterial(), { castShadow: true });
}
