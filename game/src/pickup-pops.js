// Grabbing something: its price tag jumps up out of the cart with a ring of little stars. A shelf spot that is
// stocked again gets the ring without the tag.

import { HEX } from './tuning.js';
import { createCutoutBatch, starCutout } from './paper-cutouts.js';
import { priceSticker } from './starburst-stickers.js';

const MAX_POPS = 12;
const POP_SEC = 0.6;
const STARS = 7;

export function createPickupPops() {
  const stars = createCutoutBatch(starCutout(4, 0.4), MAX_POPS * STARS);
  const pops = [];

  function ringOfStars({ x, z, golden }, t) {
    for (let i = 0; i < STARS; i++) {
      const angle = (i / STARS) * Math.PI * 2;
      const reach = 0.5 + t * 1.5;
      const height = 1.1 + Math.sin(angle) * reach * 0.6 + t;
      stars.hold(x + Math.cos(angle) * reach, height, z + Math.sin(angle) * reach, 0.26 * (1 - t), angle, golden ? HEX.gold : HEX.paper);
    }
  }

  function update(events, clock, stickers) {
    for (const event of events) {
      if (event.type === 'restock' || event.type === 'belt-delivery') pops.push({ bornAt: clock, x: event.x, z: event.z, golden: false });
      if (event.type === 'rung-up' && event.value > 0) pops.push({ bornAt: clock, x: event.x, z: event.z, golden: true });
      while (pops.length > MAX_POPS) pops.shift();
      if (event.type !== 'pickup' && event.type !== 'pickup-dropped') continue;
      if (pops.length === MAX_POPS) pops.shift();
      pops.push({ bornAt: clock, x: event.x, z: event.z, golden: event.golden, key: priceSticker(event.goodId, event.golden) });
    }
    while (pops.length > 0 && clock - pops[0].bornAt > POP_SEC) pops.shift();

    stars.clear();
    for (const pop of pops) {
      const t = (clock - pop.bornAt) / POP_SEC;
      const size = 0.5 * Math.min(1, t * 7, (1 - t) * 5);
      if (pop.key) stickers.stick(pop.key, pop.x, 1.9 + t * 1.7, pop.z, size, Math.sin(t * 9) * 0.15, 0.8);
      ringOfStars(pop, t);
    }
    stars.print();
  }

  return { group: stars.mesh, update, reset: () => pops.splice(0) };
}
