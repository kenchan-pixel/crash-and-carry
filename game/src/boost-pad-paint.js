// The look of the SPECIAL OFFER strips: a tomato runner printed on the floor with fat mustard arrows marching
// the way to go, its name in front of it, and one arrow bobbing overhead that shows from far down the aisle.
// Three draws for all the strips of a circuit.

import * as THREE from 'three';
import { BOOST_PAD, HEX } from './tuning.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingShoppers, placeInFrame } from './scenery/flyer-mesh.js';
import { css, paintTexture, paintWord } from './scenery/sign-painter.js';

const { length: LONG, width: WIDE } = BOOST_PAD;
const ARROWS = 4;
const MARCH_PER_SEC = 2.4; // arrows
const WORDS_LONG = 1.5;
const MOST_STRIPS = 6;
const SIGN_HEIGHT = 2.9;
const SIGN_FOLDS = [9, 17]; // metres from the eye: gone at the first, full size at the second, so it never hides a cart

function arrowGeometry() {
  const layer = (grow, hex, y) => {
    const [half, arm, thick] = [WIDE * 0.36 + grow, 0.95, 0.82 + grow * 1.3];
    const shape = new THREE.Shape(
      [[0, arm + grow], [half, grow * 0.2], [half, -thick], [0, arm - thick - grow * 0.6], [-half, -thick], [-half, grow * 0.2]].map(([x, up]) => new THREE.Vector2(x, up - 0.2))
    );
    const flat = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0).toNonIndexed();
    const ink = new THREE.Color(hex);
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.attributes.position.count }, () => ink.toArray()).flat(), 3));
    return flat;
  };
  const layers = [layer(0.14, HEX.ink, 0.075), layer(0, HEX.paper, 0.09)];
  const joined = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    joined.setAttribute(name, new THREE.Float32BufferAttribute(layers.flatMap((flat) => [...flat.attributes[name].array]), 3));
  }
  return joined;
}

function paintWords() {
  return paintTexture(512, 224, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.mustard);
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 20;
    ctx.strokeStyle = css(HEX.ink);
    ctx.strokeRect(0, 0, w, h);
    paintWord(ctx, 'SPECIAL', w / 2, h * 0.31, 96, HEX.ink, w - 50);
    paintWord(ctx, 'OFFER', w / 2, h * 0.7, 96, HEX.tomato, w - 50);
  });
}

function layRunner(flyer, frame) {
  const rect = (half, from, to, y, hex) =>
    flyer.quad(placeInFrame(frame, -half, y, -from), placeInFrame(frame, half, y, -from), placeInFrame(frame, half, y, -to), placeInFrame(frame, -half, y, -to), hex);
  rect(WIDE / 2 + 0.12, -LONG / 2 - 0.12, LONG / 2 + 0.12, 0.055, HEX.ink);
  rect(WIDE / 2, -LONG / 2, LONG / 2, 0.06, HEX.paper);
  rect(WIDE / 2 - 0.2, -LONG / 2 + 0.2, LONG / 2 - 0.2, 0.065, HEX.tomato);
}

export function createBoostPadPaint() {
  const group = new THREE.Group();
  group.name = 'boost_pads';
  const plain = createFlyerMaterial();
  let wordsMaterial = null;
  const arrows = new THREE.InstancedMesh(arrowGeometry(), plain, MOST_STRIPS * (ARROWS + 1));
  arrows.frustumCulled = false;
  arrows.receiveShadow = true;
  const inks = [new THREE.Color(HEX.mustard), new THREE.Color(0xffffff)];
  const strips = new THREE.Group();
  group.add(strips, arrows);
  let frames = [];
  const matrix = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const standing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

  function lay({ boostPads, spline }) {
    for (const mesh of strips.children) mesh.geometry.dispose();
    strips.clear();
    wordsMaterial ??= createFlyerMaterial(paintWords());
    const runner = createFlyerMesh();
    const words = createFlyerMesh();
    frames = boostPads.slice(0, MOST_STRIPS).map(({ s, lateral, heading }) => ({ ...frameFacingShoppers(spline, s, lateral), heading }));
    for (const frame of frames) {
      layRunner(runner, frame);
      const [near, far] = [LONG / 2 + 0.35 + WORDS_LONG, LONG / 2 + 0.35];
      const corner = (x, z) => placeInFrame(frame, x, 0.06, z);
      const half = WIDE / 2;
      words.quad(corner(-half, near), corner(half, near), corner(half, far), corner(-half, far), 0xffffff, { u0: 0, v0: 0, u1: 1, v1: 1 });
    }
    strips.add(runner.toMesh(plain, { receiveShadow: true }), words.toMesh(wordsMaterial, { receiveShadow: true }));
  }

  function march(clock, eye) {
    let count = 0;
    for (const { x, z, outX, outZ, heading } of frames) {
      turn.setFromAxisAngle(up, heading + Math.PI);
      for (let i = 0; i < ARROWS; i++) {
        const step = (((clock * MARCH_PER_SEC) % ARROWS) + i) % ARROWS;
        const ahead = (step / ARROWS - 0.5) * (LONG - 1.2);
        // An arrow unrolls at the near end and rolls up at the far one
        size.set(1, 1, Math.max(0.02, Math.min(1, step * 3, (ARROWS - step) * 3)));
        arrows.setColorAt(count, inks[i % 2]);
        arrows.setMatrixAt(count++, matrix.compose(spot.set(x - outX * ahead, 0, z - outZ * ahead), turn, size));
      }
      const beat = Math.abs(Math.sin(clock * 5));
      arrows.setColorAt(count, inks[0]);
      const unfolded = THREE.MathUtils.smoothstep(Math.hypot(eye.x - x, eye.z - z), ...SIGN_FOLDS);
      spot.set(x - outX * LONG * 0.4, SIGN_HEIGHT + beat * 0.35, z - outZ * LONG * 0.4);
      arrows.setMatrixAt(count++, matrix.compose(spot, turn.multiply(standing), size.setScalar(0.8 * unfolded)));
    }
    arrows.count = count;
    arrows.instanceMatrix.needsUpdate = true;
    if (arrows.instanceColor) arrows.instanceColor.needsUpdate = true;
  }

  return { group, lay, march };
}
