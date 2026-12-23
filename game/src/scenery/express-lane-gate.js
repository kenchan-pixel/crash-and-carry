// The EXPRESS shortcut: a mustard floor with ≤8 lettering and arrows, and the avocado gate whose
// barrier drops for overloaded carts.

import * as THREE from 'three';
import { EXPRESS_LANE, HEX, SMASH } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { cellOf, css, paintBurst, paintTexture, paintWord } from './sign-painter.js';

const FLOOR_Y = 0.045;
const MARK_SPACING = 6.5;
const SIGN_Y = 5.65;
const SIGN_LIFT = 3.6; // metres the crash knocks the board up
const LIFT_SEC = 0.35;
const FALL_SEC = 0.32;
const POST_LIES_AT = 1.5; // rad

const LIMIT_MARK = cellOf(512, 256, 0, 0, 256, 256);
const ARROW_MARK = cellOf(512, 256, 256, 0, 256, 256);

function paintFloorMarks(isOpen) {
  return paintTexture(512, 256, (ctx) => {
    ctx.fillStyle = css(HEX.mustard);
    ctx.fillRect(0, 0, 512, 256);
    paintWord(ctx, isOpen ? 'OPEN' : '≤8', 128, 128, isOpen ? 104 : 170, HEX.ink, 236);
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
  const prints = [false, true].map(paintFloorMarks);
  const marksPaint = createFlyerMaterial(prints[0]);
  const group = new THREE.Group();
  group.add(base.toMesh(createFlyerMaterial(), { receiveShadow: true }), marks.toMesh(marksPaint, { receiveShadow: true }));
  return { floor: group, setFloorOpen: (isOpen) => { marksPaint.map = prints[Number(isOpen)]; } };
}

// Two ways past it are printed on the gate: light enough to fly, or heavy enough to smash it.
function paintGateSign() {
  return paintTexture(1024, 400, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.mustard);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(0, 276, w, h - 276);
    paintWord(ctx, 'EXPRESS', 345, 140, 128, HEX.ink, 610);
    paintWord(ctx, `${SMASH.minLoad}+ SMASHES IT`, w / 2, 340, 96, HEX.mustard, 960);
    paintBurst(ctx, 850, 138, 146, 114, 14, HEX.tomato);
    paintWord(ctx, `≤${EXPRESS_LANE.maxLoad}`, 850, 138, 118, HEX.paper, 200);
  });
}

function paintOpenSign() {
  return paintTexture(1024, 400, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.teal);
    ctx.fillRect(0, 0, w, h);
    paintWord(ctx, 'SMASHED OPEN', w / 2, 140, 136, HEX.paper, 960);
    paintWord(ctx, 'ANY LOAD GOES', w / 2, 302, 108, HEX.mustard, 960);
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
  const { floor: group, setFloorOpen } = buildLaneFloor(lane);
  const gate = new THREE.Group();
  gate.position.set(lane.gatePos.x, 0, lane.gatePos.z);
  gate.rotation.y = lane.gatePos.heading + Math.PI;
  const span = lane.halfWidth * 2 + 1.6;
  const frame = { x: 0, z: 0, rightX: 1, rightZ: 0, outX: 0, outZ: 1 };

  const paint = createFlyerMaterial();
  const posts = [-1, 1].map((side) => {
    const post = createFlyerMesh({ sunLift: 2.4 });
    post.box(frame, [0, 3.4, 0], [0.8, 6.8, 0.8], HEX.avocado);
    post.box(frame, [0, 0.5, 0], [1.1, 1, 1.1], HEX.gold);
    post.box(frame, [0, 7, 0], [1.05, 0.4, 1.05], HEX.gold);
    const mesh = post.toMesh(paint, { castShadow: true });
    mesh.position.x = (side * span) / 2;
    gate.add(mesh);
    return { mesh, side };
  });
  const beam = createFlyerMesh({ sunLift: 2.4 });
  beam.box(frame, [0, 0, 0], [span + 0.9, 2.5, 0.92], HEX.avocado);
  for (const x of [-span / 3, span / 3]) beam.box(frame, [x, 4.6, 0], [0.12, 6.8, 0.12], HEX.ink); // hangs from the roof
  const board = new THREE.Group();
  board.position.y = SIGN_Y;
  board.add(beam.toMesh(paint, { castShadow: true }));
  gate.add(board);

  const signs = [paintGateSign(), paintOpenSign()];
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(span + 0.7, 2.55), new THREE.MeshBasicMaterial({ map: signs[0] }));
  sign.position.set(0, 0, 0.48);
  board.add(sign);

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

  function setOpen(isOpen) {
    expressBarrierMesh.visible = !isOpen;
    sign.material.map = signs[Number(isOpen)];
    setFloorOpen(isOpen);
  }

  // Seconds since the crash, or null while the gate stands: the posts fall outwards, the board is knocked up under
  // the roof and swings there on its rods.
  function showCrash(sinceSec) {
    const fallen = sinceSec === null ? 0 : Math.min(1, sinceSec / FALL_SEC) ** 2;
    for (const { mesh, side } of posts) mesh.rotation.z = -side * fallen * POST_LIES_AT;
    const lifted = sinceSec === null ? 0 : Math.min(1, sinceSec / LIFT_SEC);
    board.position.y = SIGN_Y + SIGN_LIFT * lifted * (2 - lifted);
    const swing = sinceSec === null ? 0 : 0.3 * Math.exp(-sinceSec * 0.7);
    board.rotation.set(-swing * Math.cos((sinceSec ?? 0) * 3), 0, sinceSec === null ? 0 : -0.07 - swing * 0.4 * Math.sin(sinceSec * 4));
  }
  return { expressGroup: group, expressBarrierMesh, setOpen, showCrash };
}
