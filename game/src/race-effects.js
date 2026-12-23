// Runs every comic-print race effect once per frame and owns the instanced goods they interact with.
// Effects read the racers' present state, so a frozen replay frame shows them in full swing.

import * as THREE from 'three';
import { createBoostFlames } from './boost-flames.js';
import { createBoostShockRing } from './boost-shock-ring.js';
import { createCrashBursts } from './crash-bursts.js';
import { createDriftSmokeAndSparks } from './drift-smoke-and-sparks.js';
import { createEdgeStreaks } from './edge-streaks.js';
import { createFinishConfetti } from './finish-confetti.js';
import { createFizzPops } from './fizz-pops.js';
import { createGoodsCrowd } from './goods-crowd.js';
import { createPickupPops } from './pickup-pops.js';
import { createSkidMarks } from './skid-marks.js';
import { createSlipstreamPull } from './slipstream-pull.js';
import { createSpinArrow } from './spin-arrow.js';
import { createStickerBatch } from './starburst-stickers.js';
import { createWallScrapePuffs } from './wall-scrape-puffs.js';

export function createEffectsManager(scene) {
  const smokeAndSparks = createDriftSmokeAndSparks();
  const skidMarks = createSkidMarks();
  const flames = createBoostFlames();
  const shockRing = createBoostShockRing();
  const slipstreamPull = createSlipstreamPull();
  const crashBursts = createCrashBursts();
  const spinArrow = createSpinArrow();
  const pickupPops = createPickupPops();
  const fizzPops = createFizzPops();
  const wallScrapes = createWallScrapePuffs();
  const confetti = createFinishConfetti();
  const edgeStreaks = createEdgeStreaks();
  const comicWords = createStickerBatch(48);
  const goods = createGoodsCrowd();

  const group = new THREE.Group();
  group.name = 'race_effects';
  for (const effect of [smokeAndSparks, skidMarks, flames, shockRing, slipstreamPull, crashBursts, spinArrow, pickupPops, fizzPops, wallScrapes, confetti, edgeStreaks, goods]) {
    group.add(effect.group);
  }
  group.add(comicWords.mesh);
  scene.add(group);

  // Goods stand-ins get their final positions right after the scene graph is updated for this render
  scene.onBeforeRender = (_renderer, _scene, camera) => goods.gather(scene, camera);

  let clock = 0;

  function update(racers, events, dt, reducedMotion = false) {
    const step = Math.min(0.1, Math.max(0, dt));
    clock += step;
    comicWords.clear();
    smokeAndSparks.update(racers, clock, reducedMotion);
    skidMarks.update(racers, clock);
    flames.update(racers, clock, reducedMotion);
    shockRing.update(racers, clock, reducedMotion);
    slipstreamPull.update(racers, clock, reducedMotion);
    pickupPops.update(events, clock, comicWords);
    fizzPops.update(events, clock, comicWords);
    wallScrapes.update(events, clock);
    goods.setCrashes(crashBursts.update(racers, events, clock, comicWords));
    spinArrow.update(racers, reducedMotion);
    confetti.update(racers, clock, reducedMotion);
    edgeStreaks.update(racers.find((racer) => racer.isPlayer), clock, step, reducedMotion);
    comicWords.print();
  }

  function reset() {
    clock = 0;
    for (const effect of [smokeAndSparks, skidMarks, shockRing, crashBursts, pickupPops, fizzPops, wallScrapes, edgeStreaks]) effect.reset();
  }

  return { update, reset };
}
