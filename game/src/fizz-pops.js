// Popping the bottle: the crown cap shoots up spinning, foam bursts out behind the cart and a FIZZ! star
// says so. A ram gets a BAM! where the two carts met.

import { HEX } from './tuning.js';
import { scatter } from './cart-wake.js';
import { createCutoutBatch, starCutout } from './paper-cutouts.js';

const POP_SEC = 0.75;
const BAM_SEC = 0.45;
const MOST = 8;
const FOAM = 9;

export function createFizzPops() {
  const caps = createCutoutBatch(starCutout(14, 0.86), MOST);
  const foam = createCutoutBatch(starCutout(9, 0.8), MOST * FOAM);
  caps.mesh.add(foam.mesh);
  let pops = [];

  function drawPop({ x, z, seed }, age, stickers) {
    const t = age / POP_SEC;
    caps.hold(x + Math.sin(seed) * age * 2.4, 1.6 + age * 11 - age * age * 14, z + Math.cos(seed) * age * 2.4, 0.42 * Math.min(1, (1 - t) * 4), age * 17, HEX.tomato, 1);
    for (let i = 0; i < FOAM; i++) {
      const angle = (i / FOAM) * Math.PI * 2 + scatter(seed + i);
      const reach = 0.5 + Math.sqrt(t) * (1.2 + scatter(seed + i + 0.5) * 1.6);
      const size = (0.22 + scatter(seed + i + 0.2) * 0.3) * (1 - t);
      foam.hold(x + Math.cos(angle) * reach, 0.7 + scatter(i + seed) * 0.9 + t, z + Math.sin(angle) * reach, size, angle, i % 3 ? HEX.paper : HEX.mustard);
    }
    if (age < 0.45) stickers.stick('FIZZ!', x, 3.5 + age * 2, z, 0.95 * Math.min(1, age * 14, (0.45 - age) * 12), 0.12, 0.8);
  }

  function update(events, clock, stickers) {
    for (const { type, x, z } of events) {
      if (type === 'fizz-boost' || type === 'ram') pops.push({ type, x, z, bornAt: clock, seed: x + z });
    }
    pops = pops.filter(({ type, bornAt }) => clock - bornAt < (type === 'ram' ? BAM_SEC : POP_SEC)).slice(-MOST);
    caps.clear();
    foam.clear();
    for (const pop of pops) {
      const age = clock - pop.bornAt;
      if (pop.type === 'fizz-boost') drawPop(pop, age, stickers);
      else stickers.stick('BAM!', pop.x, 1.9, pop.z, 1.15 * Math.min(1, age * 14, (BAM_SEC - age) * 12), -0.1 + Math.sin(age * 40) * 0.05, 2);
    }
    caps.print();
    foam.print();
    caps.mesh.visible = true;
  }

  return { group: caps.mesh, update, reset: () => { pops = []; } };
}
