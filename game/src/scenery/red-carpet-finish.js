// Closing Bell's last act: on the final lap the manager rolls a red carpet down the run-up to the checkout,
// between brass posts and ropes that stand clear of the aisle.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { buildZoneRibbon } from './aisle-zone-ribbon.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingAisle } from './flyer-mesh.js';
import { css, paintTexture, paintWord } from './sign-painter.js';

const CARPET = { from: -42, to: -2.4, halfWidth: 3 };
const POST_GAP = 4.4;
const POST_OUT = 0.62;
const UNROLL_PER_SEC = 0.6;

function paintCarpet() {
  return paintTexture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.tomato);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(HEX.gold);
    for (const x of [18, w - 46]) ctx.fillRect(x, 0, 28, h);
    paintWord(ctx, 'THANK', w / 2, 330, 104, HEX.paper, 370);
    paintWord(ctx, 'YOU', w / 2, 560, 150, HEX.paper, 370);
  }, { repeat: true });
}

function addPostsAndRopes(mesh, spline) {
  for (const side of [-1, 1]) {
    for (let s = CARPET.from; s <= CARPET.to - POST_GAP; s += POST_GAP) {
      const post = frameFacingAisle(spline, s, side, POST_OUT);
      const next = frameFacingAisle(spline, s + POST_GAP, side, POST_OUT);
      mesh.box(post, [0, 0.86, 0], [0.12, 1.1, 0.12], HEX.gold);
      mesh.box(post, [0, 0.36, 0], [0.5, 0.12, 0.5], HEX.gold);
      mesh.box(post, [0, 1.46, 0], [0.24, 0.2, 0.24], HEX.gold);
      const mid = [(post.x + next.x) / 2, 0.86, (post.z + next.z) / 2];
      for (const [from, to] of [[[post.x, 1.3, post.z], mid], [mid, [next.x, 1.3, next.z]]]) {
        const rope = [from, to, [to[0], to[1] + 0.13, to[2]], [from[0], from[1] + 0.13, from[2]]];
        mesh.quad(...rope, HEX.tomato);
        mesh.quad(rope[1], rope[0], rope[3], rope[2], HEX.tomato);
      }
    }
  }
}

export function buildRedCarpetFinish({ spline }) {
  const carpetGroup = new THREE.Group();
  const posts = createFlyerMesh({ sunLift: 1.4 });
  addPostsAndRopes(posts, spline);
  const carpet = buildZoneRibbon(spline, spline.wrapS(CARPET.from), spline.wrapS(CARPET.to), {
    y: 0.05,
    outline: () => ({ lateral: 0, half: CARPET.halfWidth }),
    repeatLength: 13.2,
    material: createFlatPrintMaterial({ color: 0xffffff, map: paintCarpet() }),
  });
  carpetGroup.add(carpet, posts.toMesh(createFlyerMaterial(), { castShadow: true }));
  const fullCount = carpet.geometry.index.count;
  let unrolled = 0;

  function updateCarpet(isFinalLap, dt) {
    unrolled = isFinalLap ? Math.min(1, unrolled + dt * UNROLL_PER_SEC) : 0;
    carpet.geometry.setDrawRange(0, Math.floor((fullCount * unrolled) / 6) * 6);
  }
  return { carpetGroup, updateCarpet };
}
