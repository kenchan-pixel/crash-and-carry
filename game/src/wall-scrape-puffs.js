// Rubbing along a shelf or kerb: a low ring of cream puffs with a few paper stars pops out from the cart.
// The same puff closes over a cart that is sent home in LAST BASKET.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { scatter } from './cart-wake.js';
import { cloudCutout, createCutoutBatch, starCutout } from './paper-cutouts.js';

const MAX_SCRAPES = 10;
const SCRAPE_SEC = 0.4;
const REST_SEC = 0.15;
const PIECES = 7;

export function createWallScrapePuffs() {
  const group = new THREE.Group();
  const clouds = createCutoutBatch(cloudCutout(), MAX_SCRAPES * PIECES);
  const stars = createCutoutBatch(starCutout(), MAX_SCRAPES * PIECES);
  group.add(clouds.mesh, stars.mesh);
  const scrapes = [];
  let count = 0;

  // A long slide reports a bump every step, so each cart rests briefly between puffs
  function noteBumps(events, clock) {
    const sentHome = events.find((event) => event.type === 'baskets-counted')?.out ?? [];
    for (const { type, racerId, x, z } of [...events, ...sentHome.map((cart) => ({ ...cart, type: 'wall-bump' }))]) {
      if (type !== 'wall-bump') continue;
      if (scrapes.some((scrape) => scrape.racerId === racerId && clock - scrape.bornAt < REST_SEC)) continue;
      if (scrapes.length === MAX_SCRAPES) scrapes.shift();
      scrapes.push({ bornAt: clock, racerId, x, z, seed: count++ });
    }
  }

  function update(events, clock) {
    noteBumps(events, clock);
    while (scrapes.length > 0 && clock - scrapes[0].bornAt > SCRAPE_SEC) scrapes.shift();
    clouds.clear();
    stars.clear();
    for (const { bornAt, x, z, seed } of scrapes) {
      const t = (clock - bornAt) / SCRAPE_SEC;
      for (let i = 0; i < PIECES; i++) {
        const angle = ((i + scatter(seed)) / PIECES) * Math.PI * 2;
        const reach = 1.1 + Math.sqrt(t) * 0.9;
        const height = 0.3 + t * (0.4 + scatter(seed + i * 0.13) * 0.8);
        const batch = i % 3 === 2 ? stars : clouds;
        batch.hold(x + Math.cos(angle) * reach, height, z + Math.sin(angle) * reach, 0.3 * (1 - t * 0.8), angle + t * 3, HEX.paper);
      }
    }
    clouds.print();
    stars.print();
  }

  function reset() {
    scrapes.length = 0;
    count = 0;
  }

  return { group, update, reset };
}
