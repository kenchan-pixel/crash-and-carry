// Floor paint on the road before an EXPRESS lane: a printed panel and three big arrows that peel off to its mouth,
// so the short cut is seen before it is passed.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { css, paintBurst, paintTexture, paintWord } from './sign-painter.js';

const FLOOR_Y = 0.05;
const LAYER = 0.012; // metres between two layers of paint
const FROM_MIDDLE = 0.3; // share of the way to the lane's side where the panel lies
const PANEL = { before: 27, width: 5.2, length: 5.4 };
const ARROWS_BEFORE = [19.5, 13, 6.5]; // metres before the mouth
const ARROW = [[0, 2.7], [2.1, 0.1], [0.95, 0.1], [0.95, -2.3], [-0.95, -2.3], [-0.95, 0.1], [-2.1, 0.1]];
const ARROW_TRIANGLES = [[0, 6, 1], [5, 4, 2], [2, 4, 3]];
const PRINTS = [[1.34, HEX.ink], [1.2, HEX.paper], [0.9, HEX.tomato]];

function paintPanel(isOpen) {
  return paintTexture(512, 512, (ctx) => {
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = css(HEX.paper);
    ctx.fillRect(14, 14, 484, 484);
    ctx.fillStyle = css(isOpen ? HEX.tomato : HEX.avocado);
    ctx.fillRect(34, 34, 444, 444);
    paintWord(ctx, 'EXPRESS', 256, 122, 112, HEX.paper, 412);
    paintBurst(ctx, 256, 328, 148, 116, 14, HEX.mustard);
    paintWord(ctx, isOpen ? 'OPEN' : '≤8', 256, 328, isOpen ? 84 : 132, HEX.ink, 210);
  });
}

// A spot on the way from the road to the mouth, and the direction of travel there.
function wayIn({ spline }, lane) {
  const mouth = spline.projectPoint(lane.entryPos.x, lane.entryPos.z, lane.startS);
  const place = (before) => {
    const share = Math.max(0, Math.min(1, 1 - before / PANEL.before));
    const lateral = mouth.lateral * (FROM_MIDDLE + (0.94 - FROM_MIDDLE) * share * share * (3 - 2 * share));
    return spline.pointAt(spline.wrapS(mouth.s - before), lateral);
  };
  return (before) => {
    const [spot, next] = [place(before), place(before - 1)];
    const size = Math.hypot(next.x - spot.x, next.z - spot.z) || 1;
    const [fwdX, fwdZ] = [(next.x - spot.x) / size, (next.z - spot.z) / size];
    return (across, along, y) => [spot.x - fwdZ * across + fwdX * along, y, spot.z + fwdX * across + fwdZ * along];
  };
}

export function buildExpressApproach(circuit, lane) {
  const spotBefore = wayIn(circuit, lane);
  const arrows = createFlyerMesh();
  for (const before of ARROWS_BEFORE) {
    const at = spotBefore(before);
    PRINTS.forEach(([size, hex], layer) => {
      const corners = ARROW.map(([across, along]) => at(across * size, along * size, FLOOR_Y + layer * LAYER));
      for (const [a, b, c] of ARROW_TRIANGLES) arrows.tri(corners[a], corners[b], corners[c], hex);
    });
  }
  const panel = createFlyerMesh();
  const at = spotBefore(PANEL.before);
  const [half, reach] = [PANEL.width / 2, PANEL.length / 2];
  panel.quad(at(-half, -reach, FLOOR_Y), at(half, -reach, FLOOR_Y), at(half, reach, FLOOR_Y), at(-half, reach, FLOOR_Y), 0xffffff, { u0: 0, v0: 0, u1: 1, v1: 1 });
  const prints = [false, true].map(paintPanel);
  const panelPaint = createFlyerMaterial(prints[0], { side: THREE.DoubleSide });
  const group = new THREE.Group();
  group.add(
    arrows.toMesh(createFlyerMaterial(null, { side: THREE.DoubleSide }), { receiveShadow: true }),
    panel.toMesh(panelPaint, { receiveShadow: true })
  );
  return { group, setOpen: (isOpen) => { panelPaint.map = prints[Number(isOpen)]; } };
}
