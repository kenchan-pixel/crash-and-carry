// Puts the race on stage: one mesh for every cart, shelf good, dropped good, rolling melon, slick and
// paper trail in the simulation, moved to match it each frame and struck when the simulation drops it.

import * as THREE from 'three';
import { SIM } from './tuning.js';
import { getBasketLoad } from './cart-load.js';
import { addStickerEdge } from './ink-outline.js';
import { createCartRig } from './cart-models.js';
import { createGoodMesh, createHazardMesh } from './goods-models.js';
import { createBoostPadPaint } from './boost-pad-paint.js';
import { createProjectileTracks } from './projectile-tracks.js';
import { createWetFloorSigns } from './wet-floor-signs.js';

const SHELF_SCALE = 1.15;
const POP_UP_SEC = 0.35;

export function createRaceStage(scene, camera, effects) {
  const worldRoot = new THREE.Group();
  const padPaint = createBoostPadPaint();
  const tracks = createProjectileTracks();
  const wetFloorSigns = createWetFloorSigns();
  scene.add(worldRoot, padPaint.group, tracks.mesh, wetFloorSigns.mesh);
  let clock = 0;
  const cartRigs = new Map();
  const stockMeshes = new Map();
  const droppedMeshes = new Map();
  const projectileMeshes = new Map();
  const slickMeshes = new Map();
  const trailMeshes = new Map();

  function clearDynamicWorld() {
    while (worldRoot.children.length > 0) {
      worldRoot.remove(worldRoot.children[0]);
    }
    cartRigs.clear();
    stockMeshes.clear();
    droppedMeshes.clear();
    projectileMeshes.clear();
    slickMeshes.clear();
    trailMeshes.clear();
    wetFloorSigns.reset();
    effects.reset();
  }


  function setTheField(activeSim, { chromePaint }) {
    clearDynamicWorld();
    padPaint.lay(activeSim.state.circuit);
    for (const r of activeSim.state.racers) {
      const rig = createCartRig(r.spec, { ...r.upgrades, chromePaint: r.isPlayer && chromePaint });
      rig.updateVisuals(r, SIM.fixedDt);
      rig.group.traverse((o) => { if (o.isMesh && !o.userData.isInkOutline && !o.material.isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; } });
      if (r.isPlayer) addStickerEdge(rig.group);
      worldRoot.add(rig.group);
      cartRigs.set(r.id, rig);
    }
    for (const item of activeSim.state.stock.items) {
      const mesh = createGoodMesh(item.goodId, {
        golden: item.golden,
        withPriceTag: true,
        scale: SHELF_SCALE,
      });
      mesh.position.set(item.x, 0, item.z);
      mesh.visible = !item.taken;
      worldRoot.add(mesh);
      stockMeshes.set(item.uid, mesh);
    }
  }

  function follow(state, dt, events, { scenery, reducedMotion }) {
    clock += Math.min(0.1, Math.max(0, dt));
    padPaint.march(reducedMotion ? 0.35 : clock, camera.position);

    // A shopper sent home in LAST BASKET is gone from state.racers; the player's own cart stays in view.
    const onStage = state.racers.includes(state.player) ? state.racers : [...state.racers, state.player];
    for (const rig of cartRigs.values()) rig.group.visible = false;
    for (const r of onStage) {
      const rig = cartRigs.get(r.id);
      if (!rig) continue;
      rig.group.visible = true;
      rig.updateVisuals(r, dt);
    }

    for (const item of state.stock.items) {
      const mesh = stockMeshes.get(item.spotUid ?? item.uid);
      if (mesh) {
        // A spot that is stocked again pops its new good up, and only the first good of a golden spot was golden
        if (!mesh.visible && !item.taken) mesh.userData.poppedUpAt = clock;
        mesh.visible = !item.taken;
        mesh.userData.good.golden = item.golden;
        if (mesh.visible) mesh.rotation.y += dt * 1.1;
        const up = Math.min(1, (clock - (mesh.userData.poppedUpAt ?? -1)) / POP_UP_SEC);
        mesh.scale.setScalar(SHELF_SCALE * Math.max(0.05, up * (2.4 - 1.4 * up)));
      }
    }

    // Sync dropped goods on floor
    const activeDropIds = new Set();
    for (const g of state.droppedGoods) {
      activeDropIds.add(g.uid);
      let mesh = droppedMeshes.get(g.uid);
      if (!mesh) {
        mesh = createGoodMesh(g.goodId, { golden: g.golden, withPriceTag: true, scale: 1.05 });
        worldRoot.add(mesh);
        droppedMeshes.set(g.uid, mesh);
      }
      mesh.position.set(g.x, 0.08 + Math.abs(Math.sin(state.raceElapsedSec * 5)) * 0.08, g.z);
      mesh.rotation.y += dt * 2.4;
    }
    for (const [uid, mesh] of droppedMeshes) {
      if (!activeDropIds.has(uid)) {
        worldRoot.remove(mesh);
        droppedMeshes.delete(uid);
      }
    }

    // Sync rolling watermelon & piercing turkey projectiles
    const activeProjIds = new Set();
    for (const p of state.itemWorld.projectiles) {
      activeProjIds.add(p.uid);
      let mesh = projectileMeshes.get(p.uid);
      if (!mesh) {
        mesh = createHazardMesh(p.kind || 'watermelon');
        worldRoot.add(mesh);
        projectileMeshes.set(p.uid, mesh);
      }
      mesh.position.set(p.x, 0, p.z);
      mesh.rotation.y = Math.atan2(p.vx, p.vz);
      mesh.rotation.x = p.kind === 'turkey' ? 0 : p.spinAngle;
    }
    for (const [uid, mesh] of projectileMeshes) {
      if (!activeProjIds.has(uid)) {
        worldRoot.remove(mesh);
        projectileMeshes.delete(uid);
      }
    }

    tracks.follow(state);

    // Sync oil slicks, flour clouds & the pea spill
    const activeSlickIds = new Set();
    for (const s of state.itemWorld.slicks) {
      activeSlickIds.add(s.uid);
      let mesh = slickMeshes.get(s.uid);
      if (!mesh) {
        mesh = createHazardMesh(s.kind || 'oil');
        mesh.position.set(s.x, 0, s.z);
        if (s.heading !== undefined) mesh.rotation.y = s.heading + Math.PI; // its label to the shoppers
        worldRoot.add(mesh);
        slickMeshes.set(s.uid, mesh);
      }
    }
    for (const [uid, mesh] of slickMeshes) {
      if (!activeSlickIds.has(uid)) {
        worldRoot.remove(mesh);
        slickMeshes.delete(uid);
      }
    }

    wetFloorSigns.follow(state, camera.position);

    // Sync TP trailing ribbons behind owners
    const activeTrailIds = new Set();
    const racerById = new Map(state.racers.map((r) => [r.id, r]));
    for (const tr of state.itemWorld.trails) {
      activeTrailIds.add(tr.uid);
      const owner = racerById.get(tr.ownerId);
      let mesh = trailMeshes.get(tr.uid);
      if (!mesh) {
        mesh = createHazardMesh('tp');
        worldRoot.add(mesh);
        trailMeshes.set(tr.uid, mesh);
      }
      if (owner) {
        const fx = Math.sin(owner.heading);
        const fz = Math.cos(owner.heading);
        mesh.position.set(owner.x - fx * 3.1, 0.12, owner.z - fz * 3.1);
        mesh.rotation.y = owner.heading;
        mesh.scale.set(Math.cos(tr.ttl * 9), 1 + Math.sin(tr.ttl * 13) * 0.18, 1); // it whips from side to side
      }
    }
    for (const [uid, mesh] of trailMeshes) {
      if (!activeTrailIds.has(uid)) {
        worldRoot.remove(mesh);
        trailMeshes.delete(uid);
      }
    }

    scenery.updateScenery(
      {
        ...state,
        firstFinished: state.firstFinishTime !== null,
        pyramidCollapsed: state.stock.pyramidCollapsed,
        playerLoad: getBasketLoad(state.player.basket),
      },
      dt
    );
    effects.update(state.racers, events, dt, reducedMotion);
  }

  return { setTheField, follow };
}
