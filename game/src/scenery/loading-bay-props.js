// Loading Bay: the red delivery lorry, conveyor belts, pallet stacks and numbered roller doors.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { insideBendNear, outerSideOf, traceAisleEdge } from './aisle-edges.js';
import { buildZoneRibbon } from './aisle-zone-ribbon.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingAisle, frameFacingShoppers, placeInFrame } from './flyer-mesh.js';
import { cellOf, css, paintTexture, paintWord } from './sign-painter.js';

const DOOR = { w: 7.4, h: 8.2 };
const PALLET_INKS = [HEX.orange, HEX.floorB, HEX.mustard, HEX.teal];

function paintBelt() {
  return paintTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(HEX.mustard);
    ctx.fillRect(0, 0, 16, h);
    ctx.fillRect(w - 16, 0, 16, h);
    ctx.strokeStyle = css(HEX.mustard);
    ctx.lineWidth = 30;
    for (const y of [68, 196]) {
      ctx.beginPath();
      ctx.moveTo(40, y + 40);
      ctx.lineTo(w / 2, y - 36);
      ctx.lineTo(w - 40, y + 40);
      ctx.stroke();
    }
  }, { repeat: true });
}

// Striped steel lip where the belt rolls out of the floor and back into it.
function addBeltLip(mesh, frame, half) {
  const bars = 12;
  const width = (half * 2) / bars;
  for (let i = 0; i < bars; i++) {
    const x = -half + i * width;
    const at = (px, z) => placeInFrame(frame, px, 0.045, z);
    mesh.quad(at(x, 0.55), at(x + width, 0.55), at(x + width, -0.55), at(x, -0.55), i % 2 === 0 ? HEX.tomato : HEX.paper);
  }
}

// The belt fills the aisle from edge line to edge line, exactly where carts are carried along.
export function buildConveyorBelts(spline, zones) {
  const conveyorGroup = new THREE.Group();
  const beltTexture = paintBelt();
  const belt = createFlatPrintMaterial({ color: 0xffffff, map: beltTexture });
  const lips = createFlyerMesh();
  const outline = (t, halfWidth) => ({ lateral: 0, half: halfWidth - 0.8 });
  for (const { startS, endS } of zones) {
    conveyorGroup.add(buildZoneRibbon(spline, startS, endS, { y: 0.03, outline, repeatLength: 7, material: belt }));
    for (const s of [startS, endS]) addBeltLip(lips, frameFacingShoppers(spline, s), spline.sampleAtS(s).halfWidth - 0.5);
  }
  conveyorGroup.add(lips.toMesh(createFlyerMaterial(), { receiveShadow: true }));
  return { conveyorGroup, beltTexture };
}

// The lorry is modelled along local z, cab toward the oncoming shoppers.
function addLorry(mesh, frame) {
  const box = (w, h, d, hex, at) => mesh.box(frame, at, [w, h, d], hex);
  box(4, 4.6, 10.5, HEX.tomato, [0, 3.5, -2]);
  box(4.08, 0.7, 10.6, HEX.paper, [0, 3.4, -2]);
  box(4.08, 0.45, 10.6, HEX.mustard, [0, 2.6, -2]);
  box(4.2, 0.3, 10.7, HEX.ink, [0, 1.1, -2]);
  box(3.7, 2.9, 3.2, HEX.tomato, [0, 2.6, 5]);
  box(3.6, 1.4, 1.8, HEX.tomato, [0, 1.7, 7.4]);
  box(3.2, 1.15, 0.14, HEX.frostGlow, [0, 3.3, 6.62]);
  box(3.8, 0.4, 0.5, HEX.paper, [0, 0.9, 8.4]);
  for (const x of [-1.25, 1.25]) box(0.55, 0.45, 0.14, HEX.gold, [x, 1.8, 8.34]);
  for (const [x, z] of [[-1.9, 5.8], [1.9, 5.8], [-1.9, -3.4], [1.9, -3.4], [-1.9, -5.4], [1.9, -5.4]]) {
    box(0.6, 1.5, 1.05, HEX.ink, [x, 0.8, z]);
    box(0.6, 1.05, 1.5, HEX.ink, [x, 0.8, z]);
    box(0.66, 0.6, 0.6, HEX.paper, [x, 0.8, z]);
  }
}

function addPalletStack(mesh, frame, i) {
  mesh.box(frame, [0, 0.14, 0], [2.2, 0.28, 2], HEX.wood);
  const layers = 2 + (i % 3);
  for (let y = 0; y < layers; y++) {
    const height = 0.78 + y * 1.02;
    for (const x of [-0.52, 0.52]) mesh.box(frame, [x, height, 0], [0.98, 0.98, 1.9], PALLET_INKS[(i + y) % PALLET_INKS.length]);
    mesh.box(frame, [0, height, 0.96], [2.05, 0.16, 0.04], HEX.paper);
  }
}

function paintRollerDoors() {
  return paintTexture(1024, 512, (ctx) => {
    [['BAY 3', HEX.orange], ['BAY 4', HEX.teal]].forEach(([word, hex], i) => {
      ctx.save();
      ctx.translate(i * 512, 0);
      ctx.beginPath();
      ctx.rect(0, 0, 512, 512);
      ctx.clip();
      ctx.fillStyle = css(HEX.ink);
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = css(hex);
      for (let y = 20; y < 460; y += 38) ctx.fillRect(22, y, 468, 30);
      paintWord(ctx, word, 256, 210, 130, HEX.paper, 440);
      ctx.fillStyle = css(HEX.mustard);
      for (let x = -40; x < 520; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 512);
        ctx.lineTo(x + 40, 512);
        ctx.lineTo(x + 76, 462);
        ctx.lineTo(x + 36, 462);
        ctx.fill();
      }
      ctx.restore();
    });
  });
}

export function buildLoadingBayProps(circuit, theme) {
  const { spline, landmarks } = circuit;
  const group = new THREE.Group();
  const props = createFlyerMesh({ sunLift: 1.2 });
  const doors = createFlyerMesh({ sunLift: 1.4 });
  const outer = outerSideOf(spline);

  // Parked clear of the aisle on the outside of Truck Bend.
  const at = spline.sampleAtS(landmarks.truckS);
  const lorry = spline.pointAt(landmarks.truckS, outer * (at.halfWidth + 6));
  addLorry(props, { x: lorry.x, z: lorry.z, rightX: at.rightX, rightZ: at.rightZ, outX: -at.fwdX, outZ: -at.fwdZ });

  traceAisleEdge(circuit, outer, 5.4, 80).forEach((point, i) => {
    const besideLorry = Math.abs(spline.signedDeltaS(point.s, landmarks.truckS)) < 12;
    const insideHairpin = insideBendNear(spline, point.s, outer, 24) > 1 / 26; // they would fill the picture there
    if (point.clear && !besideLorry && !insideHairpin) addPalletStack(props, frameFacingAisle(spline, point.s, outer, 5.4), i);
  });
  traceAisleEdge(circuit, outer, theme.wallOffset - 0.35, 39).forEach((point, i) => {
    if (!point.clear) return;
    const frame = frameFacingAisle(spline, point.s, outer, theme.wallOffset - 0.35);
    const corner = (x, y) => placeInFrame(frame, (x * DOOR.w) / 2, y, 0);
    doors.quad(corner(-1, 0), corner(1, 0), corner(1, DOOR.h), corner(-1, DOOR.h), 0xffffff, cellOf(1024, 512, (i % 2) * 512, 0, 512, 512));
  });
  group.add(props.toMesh(createFlyerMaterial(), { castShadow: true }), doors.toMesh(createFlyerMaterial(paintRollerDoors())));
  return group;
}
