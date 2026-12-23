// The shopper's own cart on a turntable behind the MY CART card. It is built from the saved progress and rebuilt
// with a hop whenever a part, a colour or the whole cart changes.

import * as THREE from 'three';
import { prizesInUse } from './album-prizes.js';
import { assembleRig } from './cart-models.js';
import { dressShopper, shopperOf } from './cart-style.js';
import { garageSpot } from './garage-camera.js';
import { addInkOutline, getToyMaterial } from './ink-outline.js';
import { HEX } from './store-palette.js';
import { block, mergePainted, painted, tube } from './toy-shapes.js';

const TURN_PER_SEC = 0.55;
const TABLE_HEIGHT = 0.2;
const FROM_THE_FRONT = 0.75; // radians: a three-quarter view
const FROM_BEHIND = Math.PI - 0.55; // where most bought parts hang
const HOP_SEC = 0.42;
const HOP_HEIGHT = 0.55;
const WHIRL_PER_SEC = 2.4; // share of the way still to go: a change whirls the cart round to the side it is on

function buildTurntable() {
  const studs = Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * Math.PI * 2;
    return painted(block(0.26, 0.03, 0.26), i % 2 ? HEX.tomato : HEX.paper, [Math.sin(angle) * 2.12, TABLE_HEIGHT, Math.cos(angle) * 2.12], { turn: [0, angle, 0], ink: 0 });
  });
  const table = new THREE.Mesh(
    mergePainted([
      painted(tube(2.35, 2.45, TABLE_HEIGHT, 40), HEX.teal, [0, TABLE_HEIGHT / 2, 0]),
      painted(tube(1.88, 1.88, 0.02, 40), HEX.mustard, [0, TABLE_HEIGHT, 0], { ink: 0 }),
      ...studs,
    ]),
    getToyMaterial()
  );
  addInkOutline(table);
  return table;
}

// Every look tried on is a mesh of its own; the ones taken off are given back to the graphics card.
function scrapRig(rig) {
  rig.group.removeFromParent();
  rig.group.traverse((part) => {
    if (!part.isSkinnedMesh) return;
    part.geometry.dispose();
    if (!part.userData.isInkOutline) part.skeleton.dispose();
  });
}

export function createShowroom(scene) {
  let table = null;
  let rig = null;
  let sinceChange = Infinity;
  let turned = 0;
  let toWhirl = 0;
  let straight = 0;
  const pose = { id: 'showroom', isPlayer: true, x: 0, z: 0, heading: 0, height: 0, speed: 0, basket: { items: [] } };

  function putUp(progress) {
    if (rig) scrapRig(rig);
    const levels = { ...progress.upgrades, chromePaint: prizesInUse(progress).chromePaint };
    rig = assembleRig(dressShopper({ ...shopperOf(progress), isPlayer: true }, progress.style), levels);
    rig.updateVisuals(pose, 0);
    scene.add(rig.group);
  }

  return {
    isOpen: () => rig !== null,

    open(circuit, progress) {
      const { x, z, heading } = garageSpot(circuit);
      Object.assign(pose, { x, z, height: TABLE_HEIGHT });
      straight = heading;
      turned = straight + FROM_THE_FRONT;
      toWhirl = 0;
      sinceChange = Infinity;
      table ??= buildTurntable();
      table.position.set(x, 0, z);
      scene.add(table);
      putUp(progress);
    },

    // what: 'cart', 'part' or 'look'
    showChange(progress, what) {
      if (!rig) return;
      const view = straight + (what === 'part' ? FROM_BEHIND : FROM_THE_FRONT) - turned;
      toWhirl = THREE.MathUtils.euclideanModulo(view, Math.PI * 2) + (what === 'look' ? 0 : Math.PI * 2);
      sinceChange = 0;
      putUp(progress);
    },

    turnBy(radians) {
      turned += radians;
    },

    close() {
      if (!rig) return;
      scrapRig(rig);
      rig = null;
      table.removeFromParent();
    },

    // The race as seen from the garage: nobody on the track, the light on the turntable.
    emptyStore: (state) => ({ ...state, racers: [], player: pose }),

    follow(dt, isCalm) {
      sinceChange += dt;
      const hop = isCalm ? 0 : Math.sin(Math.min(1, sinceChange / HOP_SEC) * Math.PI) * HOP_HEIGHT;
      const whirled = isCalm ? toWhirl : toWhirl * (1 - Math.exp(-WHIRL_PER_SEC * dt));
      toWhirl -= whirled;
      turned += whirled + (isCalm ? 0 : dt * TURN_PER_SEC);
      pose.heading = turned;
      pose.height = TABLE_HEIGHT + hop;
      table.rotation.y = turned;
      rig.updateVisuals(pose, dt);
    },
  };
}
