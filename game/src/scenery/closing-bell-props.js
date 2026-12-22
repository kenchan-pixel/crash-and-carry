// Closing Bell: the giant 11:58 clock over Clock Turn and the security shutters that drop lap by lap.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingShoppers, LOCAL_FRAME } from './flyer-mesh.js';
import { css, paintBurst, paintDisc, paintTexture, paintWord } from './sign-painter.js';

const CLOCK = { size: 7.4, y: 8.6 };
const CURTAIN_H = 3.8;

function paintClockFace() {
  return paintTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = css(HEX.tomato);
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.translate(512, 512);
    paintBurst(ctx, 0, 0, 505, 420, 24, HEX.gold);
    paintDisc(ctx, 0, 0, 408, HEX.ink);
    paintDisc(ctx, 0, 0, 376, HEX.paper);
    const hand = (turn, from, to, width, hex) => {
      ctx.save();
      ctx.rotate(turn * Math.PI * 2);
      ctx.fillStyle = css(hex);
      ctx.fillRect(-width / 2, -to, width, to - from);
      ctx.restore();
    };
    for (let i = 0; i < 12; i++) hand(i / 12, i % 3 === 0 ? 272 : 310, 356, 24, HEX.ink);
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(-200, 98, 400, 150);
    paintWord(ctx, '11:58', 0, 173, 118, HEX.gold, 370);
    hand((11 + 58 / 60) / 12, -40, 200, 46, HEX.ink);
    hand(58 / 60, -40, 300, 32, HEX.tomato);
    paintDisc(ctx, 0, 0, 40, HEX.ink);
  });
}

function buildClockGantry(spline, clockS) {
  const frame = frameFacingShoppers(spline, clockS);
  const half = spline.sampleAtS(clockS).halfWidth + 1.3;
  const group = new THREE.Group();
  const gantry = createFlyerMesh({ sunLift: 1.3 });
  for (const x of [-half, half]) {
    gantry.box(frame, [x, 4.6, 0], [1.1, 9.2, 1.1], HEX.tomato);
    gantry.box(frame, [x, 0.6, 0], [1.4, 1.2, 1.4], HEX.ink);
  }
  gantry.box(frame, [0, CLOCK.y, 0], [half * 2 + 1.6, 1.2, 1], HEX.tomato);
  gantry.box(frame, [0, CLOCK.y, 0], [CLOCK.size + 0.5, CLOCK.size + 0.5, 0.9], HEX.ink);
  group.add(gantry.toMesh(createFlyerMaterial(), { castShadow: true }));

  const face = new THREE.PlaneGeometry(CLOCK.size, CLOCK.size);
  const material = new THREE.MeshBasicMaterial({ map: paintClockFace() });
  for (const facing of [1, -1]) {
    const dial = new THREE.Mesh(face, material);
    dial.position.set(frame.x + frame.outX * facing * 0.5, CLOCK.y, frame.z + frame.outZ * facing * 0.5);
    dial.rotation.y = Math.atan2(frame.outX * facing, frame.outZ * facing);
    group.add(dial);
  }
  return group;
}

function paintShutterSlats() {
  return paintTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(HEX.paperLight);
    for (let y = 0; y < 200; y += 25) ctx.fillRect(0, y, w, 19);
    paintWord(ctx, 'CLOSING', w / 2, 100, 150, HEX.tomato, 900);
    ctx.fillStyle = css(HEX.gold);
    for (let x = -60; x < w + 60; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 40, h);
      ctx.lineTo(x + 86, 204);
      ctx.lineTo(x + 46, 204);
      ctx.fill();
    }
  });
}

function addShutterRails(rails, span) {
  for (const x of [-span / 2, span / 2]) {
    rails.box(LOCAL_FRAME, [x, 4.4, 0], [0.9, 8.8, 1.1], HEX.ink);
    rails.box(LOCAL_FRAME, [x, 1.6, 0], [0.96, 0.5, 1.16], HEX.gold);
    rails.box(LOCAL_FRAME, [x, 2.6, 0], [0.96, 0.5, 1.16], HEX.gold);
  }
  rails.box(LOCAL_FRAME, [0, 8.5, 0], [span + 1.3, 1.7, 1.4], HEX.tomato);
  rails.box(LOCAL_FRAME, [0, 7.6, 0], [span + 1.36, 0.28, 1.46], HEX.gold);
}

export function buildClosingBellProps(circuit) {
  const closingGroup = new THREE.Group();
  const slats = createFlatPrintMaterial({ color: 0xffffff, map: paintShutterSlats() });
  const railMaterial = createFlyerMaterial();
  const shutters = circuit.shutterGates.map((gate) => {
    const stand = new THREE.Group();
    stand.position.set(gate.x, 0, gate.z);
    stand.rotation.y = gate.heading + Math.PI;
    const span = gate.halfWidth * 2 + 1.8;
    const rails = createFlyerMesh({ sunLift: 1.3 });
    addShutterRails(rails, span);
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(span - 0.6, CURTAIN_H, 0.24), slats);
    curtain.castShadow = true;
    stand.add(rails.toMesh(railMaterial, { castShadow: true }), curtain);
    closingGroup.add(stand);
    return { gate, curtain, height: gate.lapHeights[0] };
  });
  closingGroup.add(buildClockGantry(circuit.spline, circuit.landmarks.clockS));

  function updateShutters(heights, lap, dt) {
    for (const shutter of shutters) {
      const { lapHeights, id } = shutter.gate;
      const target = heights?.[id] ?? lapHeights[Math.min(lapHeights.length, lap) - 1];
      shutter.height += (target - shutter.height) * Math.min(1, dt * 4.5);
      shutter.curtain.position.y = shutter.height + CURTAIN_H / 2;
    }
  }
  return { closingGroup, updateShutters };
}
