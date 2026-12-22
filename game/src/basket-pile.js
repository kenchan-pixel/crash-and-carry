// Stacks a shopper's goods into a tower that really rests on itself: every item is dropped onto
// whatever already lies under its spot, facing backwards so the chase camera sees the best side.

import * as THREE from 'three';
import { createGoodMesh } from './goods-models.js';
import { GOOD_SIZES } from './goods-shapes.js';

const PILE_SCALE = 1.16;
const PILE_SPOTS = [
  [-0.31, -0.26], [0.33, -0.24], [0.02, -0.2], [0.28, 0.3], [-0.3, 0.3], [-0.24, -0.16], [0.26, -0.12], [0, 0.06],
];
const MAX_VISIBLE = 23;
const BOUNCE_SEC = 0.26;

export function createBasketPile({ inRivalCart }) {
  const group = new THREE.Group();
  const spares = new Map();
  const shown = [];
  let signature = '';
  let bounceLeft = 0;

  function restingHeight(spot, size) {
    let height = 0;
    for (const other of shown) {
      const overlapX = Math.abs(spot[0] - other.spot[0]) < (size[0] + other.size[0]) * 0.36;
      const overlapZ = Math.abs(spot[1] - other.spot[1]) < (size[2] + other.size[2]) * 0.36;
      if (overlapX && overlapZ) height = Math.max(height, other.top);
    }
    return height;
  }

  function clear() {
    for (const { key, mesh } of shown) {
      mesh.visible = false;
      spares.get(key).push(mesh);
    }
    shown.length = 0;
  }

  function takeMesh(key, item) {
    if (!spares.has(key)) spares.set(key, []);
    let mesh = spares.get(key).pop();
    if (!mesh) {
      mesh = createGoodMesh(item.goodId, { golden: item.golden, scale: PILE_SCALE });
      mesh.userData.good.inRivalCart = inRivalCart;
      group.add(mesh);
    }
    mesh.visible = true;
    return mesh;
  }

  function restack(items) {
    if (items.length > shown.length) bounceLeft = BOUNCE_SEC;
    clear();
    for (let i = 0; i < Math.min(items.length, MAX_VISIBLE); i++) {
      const item = items[i];
      const key = `${item.goodId}:${Boolean(item.golden)}`;
      const spot = PILE_SPOTS[i % PILE_SPOTS.length];
      const size = GOOD_SIZES[item.goodId];
      const y = restingHeight(spot, size);
      const mesh = takeMesh(key, item);
      mesh.position.set(spot[0], y, spot[1]);
      mesh.rotation.set(0, Math.PI + Math.sin(i * 2.4) * 0.32, Math.sin(i * 1.7) * 0.07);
      shown.push({ key, mesh, spot, size, top: y + size[1] * PILE_SCALE * 0.94 });
    }
  }

  function update(items, dt) {
    let next = '';
    for (const item of items) next += `${item.uid ?? item.goodId}|`;
    if (next !== signature) {
      signature = next;
      restack(items);
    }
    bounceLeft = Math.max(0, bounceLeft - dt);
    const t = bounceLeft / BOUNCE_SEC;
    const squash = Math.sin(t * Math.PI * 2) * 0.14 * t;
    group.scale.set(1 + squash, 1 - squash, 1 + squash);
  }

  return { group, update };
}
