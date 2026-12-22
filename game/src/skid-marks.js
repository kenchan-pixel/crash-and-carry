// Dark rubber curves left on the shop floor by drifting rear tyres. They thin out and vanish in seconds.

import * as THREE from 'three';
import { DRIFT, HEX } from './tuning.js';
import { besideCart, cartPoseAgo } from './cart-wake.js';

const CAPACITY = 720;
const STEP_METRES = 0.55;
const LIFE_SEC = 3.6;
const WIDTH = 0.3;
const LOOK_BACK_SEC = 0.9;
const WHEEL_SIDES = [-0.74, 0.74];

export function createSkidMarks() {
  const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const rubber = new THREE.MeshBasicMaterial({ color: HEX.wood, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(strip, rubber, CAPACITY);
  mesh.frustumCulled = false;
  const marks = Array.from({ length: CAPACITY }, () => ({ bornAt: -Infinity, x: 0, z: 0, length: 0, turn: 0 }));
  const lastTouch = new Map();
  const matrix = new THREE.Matrix4();
  const pose = {};
  const wheel = {};
  let cursor = 0;

  function drag(last, x, z, bornAt) {
    const length = Math.hypot(x - last.x, z - last.z);
    if (length < STEP_METRES) return;
    Object.assign(marks[cursor++ % CAPACITY], {
      bornAt,
      x: (x + last.x) / 2,
      z: (z + last.z) / 2,
      length: length + 0.06,
      turn: Math.atan2(x - last.x, z - last.z),
    });
    last.x = x;
    last.z = z;
  }

  function touchFloor(racer, secondsAgo, clock) {
    cartPoseAgo(racer, secondsAgo, pose);
    if (!lastTouch.has(racer.id)) lastTouch.set(racer.id, WHEEL_SIDES.map((side) => ({ ...besideCart(pose, side, -0.98, wheel) })));
    lastTouch.get(racer.id).forEach((last, i) => {
      besideCart(pose, WHEEL_SIDES[i], -0.98, wheel);
      drag(last, wheel.x, wheel.z, clock - secondsAgo);
    });
  }

  function update(racers, clock) {
    for (const racer of racers) {
      if (!racer.drift.active || racer.speed < DRIFT.minSpeed) {
        lastTouch.delete(racer.id);
        continue;
      }
      if (!lastTouch.has(racer.id)) {
        for (let ago = Math.min(LOOK_BACK_SEC, racer.drift.chargeSec); ago > 0; ago -= STEP_METRES / racer.speed) touchFloor(racer, ago, clock);
      }
      touchFloor(racer, 0, clock);
    }
    let count = 0;
    for (const { bornAt, x, z, length, turn } of marks) {
      const fade = 1 - (clock - bornAt) / LIFE_SEC;
      if (fade <= 0) continue;
      const sin = Math.sin(turn);
      const cos = Math.cos(turn);
      const width = WIDTH * Math.min(1, fade * 1.6);
      matrix.set(cos * width, 0, sin * length, x, 0, 1, 0, 0.034, -sin * width, 0, cos * length, z, 0, 0, 0, 1);
      mesh.setMatrixAt(count++, matrix);
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    lastTouch.clear();
    for (const mark of marks) mark.bornAt = -Infinity;
  }

  return { group: mesh, update, reset };
}
