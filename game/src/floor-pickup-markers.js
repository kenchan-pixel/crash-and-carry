// What makes a good on the floor shout "take me": a coloured star on the tiles, a bright sunburst card behind it
// that lifts it off the busy shelves, and its price above.

import * as THREE from 'three';
import { GOODS_CATALOG, HEX } from './tuning.js';
import { createCutoutBatch, starCutout } from './paper-cutouts.js';
import { createStickerBatch, priceSticker } from './starburst-stickers.js';

const CAPACITY = 160;
const DISC_INK = { red: HEX.tomato, yellow: HEX.mustard, paper: HEX.teal };
const FAR_TAG_GROWTH = 0.035;
const BURST = { points: 14, waist: 0.8, filling: 0.88, size: 1, farGrowth: 0.02, behind: -0.9 };

function starDiscGeometry() {
  const points = 12;
  const position = [];
  const color = [];
  const ink = new THREE.Color(HEX.ink);
  const layer = (outer, inner, y, shade) => {
    const rim = (i) => {
      const angle = (i / (points * 2)) * Math.PI * 2;
      const r = i % 2 ? inner : outer;
      return [Math.cos(angle) * r, y, Math.sin(angle) * r];
    };
    for (let i = 0; i < points * 2; i++) {
      position.push(0, y, 0, ...rim(i + 1), ...rim(i));
      for (let v = 0; v < 3; v++) color.push(...shade);
    }
  };
  layer(1, 0.86, 0, ink.toArray());
  layer(0.88, 0.75, 0.012, [1, 1, 1]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

export function createFloorPickupMarkers() {
  const group = new THREE.Group();
  const discs = new THREE.InstancedMesh(starDiscGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), CAPACITY);
  discs.setColorAt(0, new THREE.Color());
  discs.frustumCulled = false;
  const bursts = createCutoutBatch(starCutout(BURST.points, BURST.waist, BURST.filling), CAPACITY);
  const tags = createStickerBatch(CAPACITY);
  group.add(discs, bursts.mesh, tags.mesh);
  const matrix = new THREE.Matrix4();
  const discSize = new THREE.Vector3();
  const paint = new THREE.Color();
  let count = 0;

  return {
    group,
    clear() {
      count = 0;
      bursts.clear();
      tags.clear();
    },
    mark({ goodId, golden }, x, z, { bottomY, topY }, spin, viewDistance, grown) {
      if (count >= CAPACITY) return;
      const size = (golden ? 1.4 : 1.25) * grown;
      matrix.makeRotationY(spin).scale(discSize.set(size, 1, size)).setPosition(x, 0.035, z);
      discs.setMatrixAt(count, matrix);
      discs.setColorAt(count, paint.setHex(golden ? HEX.gold : DISC_INK[GOODS_CATALOG[goodId].tier]));
      count += 1;
      const beat = 1 + 0.05 * Math.sin(spin * 9);
      const burstSize = (golden ? BURST.size + 0.15 : BURST.size) * (1 + Math.min(35, viewDistance) * BURST.farGrowth) * beat * grown;
      bursts.hold(x, (bottomY + topY) / 2, z, burstSize, spin, golden ? HEX.paper : HEX.mustard, BURST.behind);
      const tagSize = (golden ? 0.50 : 0.41) * (1 + Math.min(28, viewDistance) * FAR_TAG_GROWTH) * grown;
      tags.stick(priceSticker(goodId, golden), x, topY + 0.12 + tagSize, z, tagSize, 0, 0.4);
    },
    print() {
      discs.count = count;
      discs.instanceMatrix.needsUpdate = true;
      discs.instanceColor.needsUpdate = true;
      bursts.print();
      tags.print();
    },
  };
}
