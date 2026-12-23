// A yellow folding WET FLOOR sign beside every oil slick, so that it can be read from far down the aisle.
// It is only paper: carts drive through it. One draw for all of them.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { createFlyerMaterial, createFlyerMesh, LOCAL_FRAME, placeInFrame } from './scenery/flyer-mesh.js';
import { css, paintTexture, paintWord } from './scenery/sign-painter.js';

const MOST = 12;
const [WIDE, TALL, SPREAD] = [1.15, 1.75, 0.42];
const BESIDE = 2.35; // metres from the middle of the slick
const SHELF_ROOM = 0.9;
const FOLDS = [3.4, 6]; // metres from the eye: gone at the first, full size at the second, so it never fills the picture

function paintSign() {
  return paintTexture(256, 384, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(HEX.gold);
    ctx.fillRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = css(HEX.ink);
    ctx.beginPath();
    for (const [x, y] of [[w / 2, 38], [w - 44, 182], [44, 182]]) ctx.lineTo(x, y);
    ctx.fill();
    paintWord(ctx, '!', w / 2, 128, 104, HEX.gold);
    paintWord(ctx, 'WET', w / 2, 232, 92, HEX.ink, w - 52);
    paintWord(ctx, 'FLOOR', w / 2, 318, 76, HEX.tomato, w - 52);
  });
}

function signGeometry() {
  const flyer = createFlyerMesh({ sunLift: Infinity });
  const corner = (x, y, z) => placeInFrame(LOCAL_FRAME, x, y, z);
  const half = WIDE / 2;
  const whole = { u0: 0, v0: 0, u1: 1, v1: 1 };
  flyer.quad(corner(-half, 0, SPREAD), corner(half, 0, SPREAD), corner(half, TALL, 0), corner(-half, TALL, 0), 0xffffff, whole);
  flyer.quad(corner(half, 0, -SPREAD), corner(-half, 0, -SPREAD), corner(-half, TALL, 0), corner(half, TALL, 0), 0xffffff, whole);
  return flyer.toMesh(null).geometry;
}

export function createWetFloorSigns() {
  const signs = new THREE.InstancedMesh(signGeometry(), createFlyerMaterial(paintSign(), { side: THREE.DoubleSide }), MOST);
  signs.name = 'wet_floor_signs';
  signs.frustumCulled = false;
  const places = new Map(); // slick uid -> { x, z, heading }
  const matrix = new THREE.Matrix4();

  // On the side of the slick where the aisle has more room, turned a little towards the middle.
  function placeBeside({ x, z }, spline) {
    const { s, lateral, frame } = spline.projectPoint(x, z);
    const side = lateral > 0 ? -1 : 1;
    const mostOut = frame.halfWidth - SHELF_ROOM;
    const spot = spline.pointAt(s, Math.max(-mostOut, Math.min(mostOut, lateral + side * BESIDE)));
    return { x: spot.x, z: spot.z, heading: spot.heading + Math.PI + side * 0.25 };
  }

  function follow({ itemWorld, circuit }, eye) {
    const slicks = itemWorld.slicks.filter(({ kind }) => kind === 'oil').slice(-MOST);
    for (const uid of places.keys()) if (!slicks.some((slick) => slick.uid === uid)) places.delete(uid);
    slicks.forEach((slick, i) => {
      if (!places.has(slick.uid)) places.set(slick.uid, placeBeside(slick, circuit.spline));
      const { x, z, heading } = places.get(slick.uid);
      const size = Math.max(0.01, THREE.MathUtils.smoothstep(Math.hypot(eye.x - x, eye.z - z), ...FOLDS));
      matrix.makeRotationY(heading).setPosition(x, 0.02, z);
      signs.setMatrixAt(i, matrix.multiply(new THREE.Matrix4().makeScale(size, size, size)));
    });
    signs.count = slicks.length;
    signs.visible = slicks.length > 0;
    signs.instanceMatrix.needsUpdate = true;
  }

  return { mesh: signs, follow, reset: () => places.clear() };
}
