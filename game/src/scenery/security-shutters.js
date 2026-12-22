// Closing Bell's security shutters: they hang lower every lap and knock the top item off a cart stacked
// past the load on their board. The board flashes at a shopper who will not fit, in time to throw something.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { getBasketLoad } from '../cart-load.js';
import { shutterMaxLoad } from '../department-hazards.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { createFlyerMaterial, createFlyerMesh, LOCAL_FRAME } from './flyer-mesh.js';
import { css, paintTexture, paintWord } from './sign-painter.js';

const CURTAIN_H = 4.8;
const DROP_PER_SEC = 0.5;
const BOARD = { w: 9.4, h: 1.9, y: 8.55 };
const WARNING_SEC = 2;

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

// One row per lap, then the warning row; showing a row only slides the UV window.
function paintLoadBoard(gate) {
  const rows = [...gate.loadThresholds.map((load) => [`MAX LOAD ${load}`, HEX.ink, HEX.gold]), ['TOO FULL!', HEX.gold, HEX.tomato]];
  const texture = paintTexture(1024, rows.length * 208, (ctx, w) => {
    rows.forEach(([words, ground, ink], i) => {
      ctx.fillStyle = css(ground);
      ctx.fillRect(0, i * 208, w, 208);
      paintWord(ctx, words, w / 2, i * 208 + 104, 128, ink, 940);
    });
  });
  texture.repeat.set(1, 1 / rows.length);
  const show = (row) => { texture.offset.y = 1 - (row + 1) / rows.length; };
  return { texture, show, warningRow: rows.length - 1 };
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

function buildShutter(gate, slats, railMaterial) {
  const stand = new THREE.Group();
  stand.position.set(gate.x, 0, gate.z);
  stand.rotation.y = gate.heading + Math.PI;
  const span = gate.halfWidth * 2 + 1.8;
  const rails = createFlyerMesh({ sunLift: 1.3 });
  addShutterRails(rails, span);
  const curtain = new THREE.Mesh(new THREE.BoxGeometry(span - 0.6, CURTAIN_H, 0.24), slats);
  curtain.castShadow = true;
  const loadBoard = paintLoadBoard(gate);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshBasicMaterial({ map: loadBoard.texture }));
  board.position.set(0, BOARD.y, 0.76);
  stand.add(rails.toMesh(railMaterial, { castShadow: true }), curtain, board);
  return { gate, stand, curtain, loadBoard, height: gate.lapHeights[0] };
}

export function buildSecurityShutters({ spline, shutterGates }) {
  const shutterGroup = new THREE.Group();
  const slats = createFlatPrintMaterial({ color: 0xffffff, map: paintShutterSlats() });
  const railMaterial = createFlyerMaterial();
  const shutters = shutterGates.map((gate) => buildShutter(gate, slats, railMaterial));
  for (const { stand } of shutters) shutterGroup.add(stand);

  // Shows the shutters as they are for this shopper: height and limit follow the shopper's own lap.
  function updateShutters(player, time, dt) {
    const load = getBasketLoad(player.basket);
    for (const shutter of shutters) {
      const { gate, loadBoard, curtain } = shutter;
      const lapRow = Math.min(gate.lapHeights.length, Math.max(1, player.lap)) - 1;
      const target = gate.lapHeights[lapRow];
      shutter.height += Math.max(-dt * DROP_PER_SEC, Math.min(dt * DROP_PER_SEC, target - shutter.height));
      curtain.position.y = shutter.height + CURTAIN_H / 2;
      const ahead = spline.signedDeltaS(player.trackS, gate.s);
      const isNear = ahead > 0 && ahead < Math.max(12, player.speed) * WARNING_SEC;
      const flashes = isNear && load > shutterMaxLoad(gate, player.lap) && Math.floor(time * 6) % 2 === 0;
      loadBoard.show(flashes ? loadBoard.warningRow : lapRow);
    }
  }
  return { shutterGroup, updateShutters };
}
