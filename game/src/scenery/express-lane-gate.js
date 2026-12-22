// The EXPRESS shortcut: a mustard floor with ≤8 lettering and arrows, and the avocado gate whose
// barrier drops for overloaded carts.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { cellOf, css, paintBurst, paintTexture, paintWord } from './sign-painter.js';

const FLOOR_Y = 0.045;
const MARK_SPACING = 6.5;

const LIMIT_MARK = cellOf(512, 256, 0, 0, 256, 256);
const ARROW_MARK = cellOf(512, 256, 256, 0, 256, 256);

function paintFloorMarks() {
  return paintTexture(512, 256, (ctx) => {
    ctx.fillStyle = css(HEX.mustard);
    ctx.fillRect(0, 0, 512, 256);
    paintWord(ctx, '≤8', 128, 128, 170, HEX.ink, 236);
    ctx.fillStyle = css(HEX.tomato);
    ctx.beginPath();
    for (const [x, y] of [[384, 16], [496, 130], [426, 130], [426, 240], [342, 240], [342, 130], [272, 130]]) ctx.lineTo(x, y);
    ctx.fill();
  });
}

// Edge points of the lane at each corner of its centre route, mitred so both legs join cleanly.
function laneEdges(route) {
  return route.map((p, i) => {
    const before = route[Math.max(0, i - 1)];
    const after = route[Math.min(route.length - 1, i + 1)];
    const size = Math.hypot(after.x - before.x, after.z - before.z);
    return { x: p.x, z: p.z, rightX: -(after.z - before.z) / size, rightZ: (after.x - before.x) / size };
  });
}

function buildLaneFloor({ entryPos, midPos, exitPos, halfWidth }) {
  const base = createFlyerMesh();
  const marks = createFlyerMesh();
  const edges = laneEdges([entryPos, midPos, exitPos]);
  const at = (leg, t, lateral, y) => {
    const [a, b] = [edges[leg], edges[leg + 1]];
    const x = a.x + (b.x - a.x) * t + (a.rightX + (b.rightX - a.rightX) * t) * lateral;
    const z = a.z + (b.z - a.z) * t + (a.rightZ + (b.rightZ - a.rightZ) * t) * lateral;
    return [x, y, z];
  };
  for (let leg = 0; leg < 2; leg++) {
    const length = Math.hypot(edges[leg + 1].x - edges[leg].x, edges[leg + 1].z - edges[leg].z);
    const strip = (t0, t1, x0, x1, y, hex) => base.quad(at(leg, t0, x0, y), at(leg, t0, x1, y), at(leg, t1, x1, y), at(leg, t1, x0, y), hex);
    strip(0, 1, -halfWidth, halfWidth, FLOOR_Y, HEX.mustard);
    const dashes = Math.round(length / 1.6);
    for (let i = 0; i < dashes; i++) {
      const hex = i % 2 === 0 ? HEX.ink : HEX.paper;
      strip(i / dashes, (i + 1) / dashes, -halfWidth - 0.35, -halfWidth, FLOOR_Y, hex);
      strip(i / dashes, (i + 1) / dashes, halfWidth, halfWidth + 0.35, FLOOR_Y, hex);
    }
    const count = Math.max(1, Math.floor(length / MARK_SPACING));
    for (let i = 0; i < count; i++) {
      const t0 = (i + 0.2) / count;
      const t1 = t0 + 4.4 / length;
      if (t1 > 1) continue;
      const y = FLOOR_Y + 0.015;
      marks.quad(at(leg, t0, -1.9, y), at(leg, t0, 1.9, y), at(leg, t1, 1.9, y), at(leg, t1, -1.9, y), 0xffffff, i % 2 === 0 ? LIMIT_MARK : ARROW_MARK);
    }
  }
  const group = new THREE.Group();
  group.add(
    base.toMesh(createFlyerMaterial(), { receiveShadow: true }),
    marks.toMesh(createFlyerMaterial(paintFloorMarks()), { receiveShadow: true })
  );
  return group;
}

function paintGateSign() {
  return paintTexture(1024, 320, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.mustard);
    ctx.fillRect(0, 0, w, h);
    paintWord(ctx, 'EXPRESS', 345, h / 2, 128, HEX.ink, 610);
    paintBurst(ctx, 845, h / 2, 156, 122, 14, HEX.tomato);
    paintWord(ctx, '≤8', 845, h / 2, 128, HEX.paper, 220);
  });
}

function paintBarrierStripes() {
  return paintTexture(256, 32, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = css(i % 2 === 0 ? HEX.tomato : HEX.paper);
      ctx.fillRect(i * 32, 0, 32, 32);
    }
  });
}

export function buildExpressLaneGate(lane) {
  const group = buildLaneFloor(lane);
  const gate = new THREE.Group();
  gate.position.set(lane.gatePos.x, 0, lane.gatePos.z);
  gate.rotation.y = lane.gatePos.heading + Math.PI;
  const span = lane.halfWidth * 2 + 1.6;
  const frame = { x: 0, z: 0, rightX: 1, rightZ: 0, outX: 0, outZ: 1 };

  const posts = createFlyerMesh({ sunLift: 2.4 });
  for (const x of [-span / 2, span / 2]) {
    posts.box(frame, [x, 3.4, 0], [0.8, 6.8, 0.8], HEX.avocado);
    posts.box(frame, [x, 0.5, 0], [1.1, 1, 1.1], HEX.gold);
    posts.box(frame, [x, 7, 0], [1.05, 0.4, 1.05], HEX.gold);
  }
  posts.box(frame, [0, 5.65, 0], [span + 0.9, 2.5, 0.92], HEX.avocado);
  gate.add(posts.toMesh(createFlyerMaterial(), { castShadow: true }));

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(span + 0.5, 2.1), new THREE.MeshBasicMaterial({ map: paintGateSign() }));
  sign.position.set(0, 5.65, 0.48);
  gate.add(sign);

  // The bar pivots on the left-hand post; the scenery update swings rotation.z between open and shut.
  const expressBarrierMesh = new THREE.Group();
  expressBarrierMesh.position.set(-span / 2 + 0.2, 1.35, -0.55);
  const length = span - 0.6;
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.34, 0.2).translate(length / 2, 0, 0),
    new THREE.MeshBasicMaterial({ map: paintBarrierStripes() })
  );
  expressBarrierMesh.add(bar);
  gate.add(expressBarrierMesh);
  group.add(gate);
  return { expressGroup: group, expressBarrierMesh };
}
