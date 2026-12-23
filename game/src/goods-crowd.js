// Draws every good in the shop, one instanced mesh per kind. Just before each render it looks up all
// visible stand-ins (see goods-models.js) and places the real toy: floating over the floor markers,
// piled in baskets, rolling as a thrown melon, or flying out of a crashed cart.

import * as THREE from 'three';
import { GOODS_CATALOG, HEX } from './tuning.js';
import { addInkOutline, castBigShapesOnly, createStickerEdge, getToyMaterial } from './ink-outline.js';
import { GOOD_SIZES, buildGoodGeometry } from './goods-shapes.js';
import { createFloorPickupMarkers } from './floor-pickup-markers.js';
import { createSpeedStreaks } from './speed-streaks.js';

const PER_KIND = 96;
const MOST_CARRIED = 32; // of one kind in the player's cart
const STICKS_UP = { tv: 0.3, vacuum: 0.34 }; // aerials and hoses the price tag has to clear
const FLOOR_SCALE = 1.5;
const FLOAT_HEIGHT = 0.8; // high enough to show over the wheels of the carts in front
const FAR_GROWTH = 0.02; // per metre, so a row reads from far down the aisle
const SHRINKS = [3.5, 6.5]; // metres from the eye: what the cart has just passed must not fill the picture
const SIGHT_MARGIN = 3;
const TOO_CLOSE = 4.2;
const FLIGHT_SEC = 0.62;
const FLIGHT_REACH = 5;
// Motion lines behind a thrown good: [side, height, length, thickness, ink]
const ROLL_LINES = [
  [0, 0.55, 4.6, 0.34, HEX.tomato], [-0.34, 0.8, 3.6, 0.16, HEX.ink], [0.34, 0.8, 3.4, 0.16, HEX.ink],
  [-0.4, 0.25, 3, 0.16, HEX.ink], [0.4, 0.25, 3.2, 0.16, HEX.ink], [0, 1.05, 3.8, 0.14, HEX.mustard],
];

export function createGoodsCrowd() {
  const group = new THREE.Group();
  const markers = createFloorPickupMarkers();
  const streaks = createSpeedStreaks(64);
  group.add(markers.group, streaks.mesh);
  const kinds = new Map();
  for (const goodId of Object.keys(GOODS_CATALOG)) {
    for (const golden of [false, true]) {
      const mesh = new THREE.InstancedMesh(buildGoodGeometry(goodId, golden), getToyMaterial(), PER_KIND);
      castBigShapesOnly(mesh);
      mesh.frustumCulled = false;
      const outline = addInkOutline(mesh);
      const edge = createStickerEdge(mesh.geometry, MOST_CARRIED);
      edge.frustumCulled = false;
      kinds.set(`${goodId}:${golden}`, { mesh, outline, edge, count: 0, carried: 0 });
      group.add(mesh, edge);
    }
  }

  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const sight = new THREE.Sphere(new THREE.Vector3(), SIGHT_MARGIN);
  const matrix = new THREE.Matrix4();
  const lift = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const tumble = new THREE.Euler(0, 0, 0, 'YXZ');
  const scale = new THREE.Vector3();
  const path = { x: 0, z: 0, heading: 0 };
  let crashes = [];
  let eye = null;

  // Goods knocked out of a crashing cart fly up and come down again while they scatter.
  function flightHeight(x, z) {
    let height = 0;
    for (const { x: cx, z: cz, age } of crashes) {
      const t = age / FLIGHT_SEC;
      if (t < 1 && Math.hypot(x - cx, z - cz) < FLIGHT_REACH) height = Math.max(height, 4 * 2.3 * t * (1 - t));
    }
    return height;
  }

  function placeOnFloor(standIn, good) {
    const { x, y, z } = sight.center;
    const flight = flightHeight(x, z);
    standIn.matrixWorld.decompose(lift, turn, scale);
    const metres = eye.distanceTo(sight.center);
    const passed = THREE.MathUtils.smoothstep(metres, ...SHRINKS);
    scale.multiplyScalar(FLOOR_SCALE * (1 + Math.min(35, metres) * FAR_GROWTH) * passed);
    lift.y = y + FLOAT_HEIGHT + flight + (flight > 0 ? 0 : Math.sin(standIn.rotation.y * 2) * 0.06);
    // Tumbling through the air, or swaying gently with the best side towards the shopper
    if (flight > 0) tumble.set(flight * 2.2, x + z, flight * 1.4);
    else tumble.set(0, Math.atan2(eye.x - x, eye.z - z) + Math.sin(standIn.rotation.y) * 0.5, 0);
    turn.setFromEuler(tumble);
    matrix.compose(lift, turn, scale);
    if (flight > 0) return;
    const topY = lift.y + (GOOD_SIZES[good.goodId][1] + (STICKS_UP[good.goodId] ?? 0)) * scale.y;
    markers.mark(good, x, z, { bottomY: lift.y, topY }, standIn.rotation.y * 0.4, metres, passed);
  }

  function placeThrown(standIn, good) {
    const { rotation } = standIn.parent;
    const middle = GOOD_SIZES[good.goodId][1] * 0.5;
    scale.setScalar(standIn.scale.x);
    turn.setFromEuler(tumble.set(rotation.x, rotation.y, 0));
    lift.set(0, -middle * scale.y, 0).applyQuaternion(turn).add(sight.center);
    lift.y += middle * scale.y;
    matrix.compose(lift, turn, scale);
    path.x = sight.center.x;
    path.z = sight.center.z;
    path.heading = rotation.y;
    for (const [side, height, length, thickness, hex] of ROLL_LINES) {
      streaks.draw(path, side, height, -0.5 - length / 2, length, thickness, hex);
    }
  }

  function place(object) {
    const good = object.userData.good;
    if (!good) return;
    sight.center.setFromMatrixPosition(object.matrixWorld);
    if (!frustum.intersectsSphere(sight)) return;
    if (good.inRivalCart && eye.distanceTo(sight.center) < TOO_CLOSE) return;
    const kind = kinds.get(`${good.goodId}:${good.golden}`);
    if (kind.count >= PER_KIND) return;
    if (good.onFloor) placeOnFloor(object, good);
    else if (good.thrown) placeThrown(object, good);
    else matrix.copy(object.matrixWorld);
    kind.mesh.setMatrixAt(kind.count, matrix);
    kind.count += 1;
    if (good.inRivalCart === false && kind.carried < MOST_CARRIED) kind.edge.setMatrixAt(kind.carried++, matrix);
  }

  function gather(scene, camera) {
    eye = camera.position;
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const kind of kinds.values()) kind.count = kind.carried = 0;
    markers.clear();
    streaks.clear();
    scene.traverseVisible(place);
    for (const { mesh, outline, edge, count, carried } of kinds.values()) {
      edge.count = carried;
      edge.visible = carried > 0;
      edge.instanceMatrix.needsUpdate = true;
      mesh.count = outline.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    markers.print();
    streaks.print();
  }

  return {
    group,
    gather,
    setCrashes(list) {
      crashes = list;
    },
  };
}
