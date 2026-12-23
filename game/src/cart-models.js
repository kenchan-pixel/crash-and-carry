// Builds one shopper on one shopping-cart kart. Cart, wheels, shopper and face are a single jointed mesh,
// so a whole racer costs one draw for the ink, one for the outline and one for the shadow.

import * as THREE from 'three';
import { DRIFT, HEX, RAM } from './tuning.js';
import { addInkOutline, castBigShapesOnly, getToyMaterial } from './ink-outline.js';
import { mergePainted } from './toy-shapes.js';
import { BASKET, buildCartBody } from './cart-body-models.js';
import { FRONT_AXLE, REAR_AXLE, buildAxle } from './cart-wheels.js';
import { buildSilhouette } from './cart-silhouettes.js';
import { USUAL_STRIPES, usualStyle } from './cart-style.js';
import { buildOrnament } from './cart-ornaments.js';
import { buildFlag } from './flag-on-pole.js';
import { createNumberPlate } from './cart-number-plates.js';
import { buildShopper } from './shopper-bodies.js';
import { SHOPPER_JOINTS, createAnimatedShopperRig } from './shopper-animation.js';
import { createBasketPile } from './basket-pile.js';
import { createHazardMesh } from './goods-models.js';
import { buildSpareGear } from './spare-kicks-and-gloves.js';
import { PUSH_START } from './push-start.js';
import { sanitizeUpgrades } from './stamp-card.js';

const JOINT_NAMES = ['body', 'frontAxle', 'rearAxle', ...SHOPPER_JOINTS];
const CHROME = { mainHex: HEX.frostFloorB, stripeHex: HEX.rivalNavy };
const HOP_HEIGHT = 0.42;
const ROCK_METRES = 0.32;
const BODY_LEAN = 0.17; // rad
const parkedRigs = new Map();

function buildRacerGeometry(spec, levels) {
  const colors = levels.chromePaint ? CHROME : { mainHex: spec.colorHex, stripeHex: spec.stripeHex ?? USUAL_STRIPES[spec.id] };
  return mergePainted(
    [
      ...buildCartBody(colors, levels),
      ...buildSilhouette(spec.id, colors),
      ...buildFlag(spec.flag ?? usualStyle(spec.id).flag, colors, spec.id),
      ...buildOrnament(spec.ornament),
      ...buildAxle(FRONT_AXLE, { bone: 'frontAxle', nutHex: colors.mainHex, wheelsLevel: levels.wheels }),
      ...buildAxle(REAR_AXLE, { bone: 'rearAxle', nutHex: colors.mainHex, wheelsLevel: levels.wheels }),
      ...buildShopper(spec, { glovesLevel: levels.gloves, sneakersLevel: levels.sneakers }),
      ...buildSpareGear(levels),
    ],
    JOINT_NAMES
  );
}

function createJointedMesh(geometry, joints, dissolves) {
  const bones = JOINT_NAMES.map((name) => joints[name]);
  const mesh = new THREE.SkinnedMesh(geometry, getToyMaterial({ dissolves }));
  mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 4);
  castBigShapesOnly(mesh);
  addInkOutline(mesh, { dissolves });
  return mesh;
}

export function assembleRig(spec, levels) {
  const group = new THREE.Group();
  group.name = `cart_${spec.id}`;
  group.rotation.order = 'YXZ';
  const body = new THREE.Group();
  const frontAxle = new THREE.Group();
  const rearAxle = new THREE.Group();
  frontAxle.position.set(0, FRONT_AXLE.radius, FRONT_AXLE.z);
  rearAxle.position.set(0, REAR_AXLE.radius, REAR_AXLE.z);
  const shopper = createAnimatedShopperRig(spec);
  const pile = createBasketPile({ inRivalCart: !spec.isPlayer });
  pile.group.position.set(0, BASKET.pileY, BASKET.centreZ);
  const plate = createNumberPlate(spec.number, { dissolves: !spec.isPlayer });
  plate.position.set(0, 1.05, -1.5);
  plate.rotation.set(-0.16, Math.PI, 0, 'YXZ');
  const shield = createHazardMesh('tv', { inRivalCart: !spec.isPlayer });
  shield.position.set(0, 0.55, -2.05);
  shield.rotation.y = Math.PI;
  const suction = createHazardMesh('vacuum', { inRivalCart: !spec.isPlayer });
  body.add(shopper.group, pile.group, plate, shield);
  const joints = { body, frontAxle, rearAxle, ...shopper.joints };
  group.add(suction, body, frontAxle, rearAxle, createJointedMesh(buildRacerGeometry(spec, levels), joints, !spec.isPlayer));

  let clock = 0;

  function updateVisuals(racer, dt = 1 / 60) {
    const step = Math.min(0.1, Math.max(0, dt));
    clock += step;
    const slip = racer.drift?.visualSlipRad ?? 0;
    const hop = Math.sin(((racer.drift?.hopTimer ?? 0) / DRIFT.hopSec) * Math.PI) * HOP_HEIGHT;
    const rock = Math.sin(((racer.push?.rockTimer ?? 0) / PUSH_START.rockSec) * Math.PI) * ROCK_METRES;
    group.position.set(racer.x + Math.sin(racer.heading) * rock, hop + (racer.height ?? 0), racer.z + Math.cos(racer.heading) * rock);
    group.rotation.y = racer.heading - slip + (racer.spinVisualAngle ?? 0);
    group.rotation.x = -(racer.noseUp ?? 0) * Math.cos(racer.spinVisualAngle ?? 0);

    const travelled = (racer.speed ?? 0) * step;
    frontAxle.rotation.x += travelled / FRONT_AXLE.radius;
    rearAxle.rotation.x += travelled / REAR_AXLE.radius;

    // Cart and shopper hang into the bend together, so that even a small picture shows a drift that is meant
    const lean = slip / DRIFT.slipRad;
    const wobble = ((racer.wobbleTimer ?? 0) / RAM.wobbleSec) * Math.sin(clock * 38) * 0.24;
    body.rotation.z = lean * BODY_LEAN + wobble;
    body.position.y = Math.abs(Math.sin(clock * 17)) * Math.min(0.025, (racer.speed ?? 0) * 0.0012);
    shopper.updatePose(racer, step, lean * 0.6);
    pile.update(racer.basket?.items ?? [], step);
    shield.visible = Boolean(racer.shieldActive);
    suction.visible = racer.vacuumTimer > 0;
    suction.rotation.y -= step * 9;
  }

  return { group, updateVisuals };
}

// Rigs are parked and reused between races, so restarting never uploads new geometry or textures.
export function createCartRig(racerSpec, upgrades = {}) {
  const levels = { ...sanitizeUpgrades(upgrades), chromePaint: Boolean(upgrades.chromePaint) };
  const { id, isPlayer, colorHex, flag, ornament } = racerSpec;
  const key = [id, isPlayer, ...Object.values(levels), colorHex, flag, ornament].join(':');
  const parked = parkedRigs.get(key);
  if (parked && !parked.group.parent) return parked;
  const rig = assembleRig(racerSpec, levels);
  parkedRigs.set(key, rig);
  return rig;
}
