// Popping the bottle: the crown cap shoots up spinning, foam bursts out behind the cart and a FIZZ! star
// says so. A ram gets a BAM! where the two carts met, a jump an AIR! at the ramp and a THUD! at the landing.

import { HEX } from './tuning.js';
import { scatter } from './cart-wake.js';
import { createCutoutBatch, starCutout } from './paper-cutouts.js';

const POP_SEC = 0.75;
const WORD_SEC = 0.45;
const WORDS = { ram: ['BAM!', 1.9, 1.15], jump: ['AIR!', 4.4, 1.2], landing: ['THUD!', 1.5, 1.05], 'gate-smashed': ['SMASH!', 4.2, 2.3] }; // word, height, size
const MOST = 8;
const FOAM = 9;

export function createFizzPops() {
  const caps = createCutoutBatch(starCutout(14, 0.86), MOST);
  const foam = createCutoutBatch(starCutout(9, 0.8), MOST * FOAM);
  caps.mesh.add(foam.mesh);
  let pops = [];

  function drawPop({ x, z, seed }, age, stickers) {
    const t = age / POP_SEC;
    caps.hold(x + Math.sin(seed) * age * 2.4, 1.6 + age * 11 - age * age * 14, z + Math.cos(seed) * age * 2.4, 0.26 * Math.min(1, (1 - t) * 4), age * 17, HEX.tomato);
    for (let i = 0; i < FOAM; i++) {
      const angle = (i / FOAM) * Math.PI * 2 + scatter(seed + i);
      const reach = 1.2 + Math.sqrt(t) * (1.2 + scatter(seed + i + 0.5) * 1.6);
      const size = (0.22 + scatter(seed + i + 0.2) * 0.3) * (1 - t);
      foam.hold(x + Math.cos(angle) * reach, 0.7 + scatter(i + seed) * 0.9 + t, z + Math.sin(angle) * reach, size, angle, i % 3 ? HEX.paper : HEX.mustard);
    }
    if (age < 0.45) stickers.stick('FIZZ!', x, 3.5 + age * 2, z, 0.95 * Math.min(1, age * 14, (0.45 - age) * 12), 0.12, 0.8);
  }

  function update(events, clock, stickers) {
    for (const { type, x, z } of events) {
      if (type === 'fizz-boost' || WORDS[type]) pops.push({ type, x, z, bornAt: clock, seed: x + z });
    }
    pops = pops.filter(({ type, bornAt }) => clock - bornAt < (WORDS[type] ? WORD_SEC : POP_SEC)).slice(-MOST);
    caps.clear();
    foam.clear();
    for (const pop of pops) {
      const age = clock - pop.bornAt;
      if (pop.type === 'fizz-boost') {
        drawPop(pop, age, stickers);
        continue;
      }
      const [word, height, size] = WORDS[pop.type];
      stickers.stick(word, pop.x, height, pop.z, size * Math.min(1, age * 14, (WORD_SEC - age) * 12), -0.1 + Math.sin(age * 40) * 0.05, 2);
    }
    caps.print();
    foam.print();
    caps.mesh.visible = true;
  }

  return { group: caps.mesh, update, reset: () => { pops = []; } };
}
