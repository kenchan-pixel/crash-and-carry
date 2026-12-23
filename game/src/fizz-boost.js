// The soda bottle on every cart: it fills by drifting, slipstreaming, landing hits and picking up soda, and
// slowly by itself, faster the further back a cart is. One press lets a third of it out as a boost.

import { applyBoost } from './drift-boost.js';
import { FIZZ, SMASH } from './physics-tuning.js';

const LANDED_HITS = new Set(['spin-hit', 'oil-slip', 'flour-cloud', 'tp-snag', 'ram']);

export function addFizz(racer, amount) {
  racer.fizz = Math.max(0, Math.min(FIZZ.most, racer.fizz + amount));
}

function trickle({ liveRank }, racerCount) {
  const howFarBack = racerCount > 1 ? Math.max(0, Math.min(1, (liveRank - 1) / (racerCount - 1))) : 0;
  return FIZZ.leaderPerSec + (FIZZ.lastPerSec - FIZZ.leaderPerSec) * howFarBack;
}

// Fills the bottle for one tick and answers a press. Returns the event of the press, if there was one.
export function stepFizz(racer, { wantsBoost, handsFree, racerCount, dt }) {
  addFizz(racer, (trickle(racer, racerCount) + (racer.slipstream === 1 ? FIZZ.slipstreamPerSec : 0)) * dt);
  if (!wantsBoost || !handsFree || racer.spinTimer > 0) return null;
  const { id: racerId, isPlayer, x, z } = racer;
  if (racer.fizz < 1) return { type: 'fizz-empty', racerId, isPlayer, x, z };
  addFizz(racer, -1);
  applyBoost(racer.drift, FIZZ.boostSec * racer.gearMods.sodaMult, FIZZ.boostSpeed);
  return { type: 'fizz-boost', racerId, isPlayer, x, z };
}

// What the events of a tick are worth in fizz.
export function creditFizz(events, racers) {
  for (const event of events) {
    const earn = (id, amount) => {
      const racer = racers.find((r) => r.id === id);
      if (racer) addFizz(racer, amount);
    };
    if (event.type === 'gate-smashed') earn(event.racerId, SMASH.fizz);
    else if (event.type === 'drift-boost') earn(event.racerId, FIZZ.perDriftTier[event.tier - 1]);
    else if ((event.type === 'pickup' || event.type === 'pickup-dropped') && event.goodId === 'soda') earn(event.racerId, FIZZ.soda);
    else if (LANDED_HITS.has(event.type) && event.attackerId && event.attackerId !== event.racerId) earn(event.attackerId, FIZZ.landedHit);
  }
}
