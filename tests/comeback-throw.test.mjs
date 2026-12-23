// The kick a cart at the back gets for letting go of a heavy good.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCircuit } from '../game/src/circuits/index.js';
import { kickLighterCart } from '../game/src/comeback-throw.js';
import { applyBoost, createDriftState } from '../game/src/drift-boost.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { COMEBACK_THROW, DRIFT, FIZZ, GOODS_CATALOG, SIM } from '../game/src/tuning.js';

const cartAt = (liveRank) => ({ id: 'kit', isPlayer: true, x: 1, z: 2, liveRank, drift: createDriftState() });
const kick = (goodId, liveRank, field = 8) => {
  const racer = cartAt(liveRank);
  return { racer, event: kickLighterCart(racer, { goodId }, field) };
};

test('only heavy goods kick, and only in the back half of the field', () => {
  for (const { id, weight } of Object.values(GOODS_CATALOG)) assert.equal(Boolean(kick(id, 8).event), weight >= 4, id);
  assert.equal(kick('watermelon', 4).event, null);
  assert.equal(kick('watermelon', 1, 1).event, null, 'nobody is behind alone in the store');
  assert.deepEqual(kick('turkey', 5).event, { type: 'lighter', racerId: 'kit', isPlayer: true, x: 1, z: 2, weight: 5 });
});

test('the kick grows towards the back and never adds to a stronger boost', () => {
  const bonuses = [5, 6, 7, 8].map((rank) => kick('tv', rank).racer.drift.boostBonus);
  assert.deepEqual([bonuses[0], bonuses[3]], COMEBACK_THROW.boostSpeed);
  assert.deepEqual([...bonuses].sort((a, b) => a - b), bonuses);
  assert.ok(COMEBACK_THROW.boostSpeed[1] <= Math.max(...DRIFT.boostSpeeds));
  const racer = cartAt(8);
  applyBoost(racer.drift, FIZZ.boostSec, FIZZ.boostSpeed);
  kickLighterCart(racer, { goodId: 'tv' }, 8);
  assert.equal(racer.drift.boostBonus, FIZZ.boostSpeed);
});

// Throws every heavy good at the back, on top of what the replay shopper does.
function raceWithComebackThrows(seed) {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed });
  const pressKeys = createScriptedInputProvider('novice');
  const kicks = [];
  sim.startRace();
  for (let tick = 0; tick < 7200 && sim.state.phase !== 'finished'; tick++) {
    const { player } = sim.state;
    const top = player.basket.items.at(-1);
    const useItem = Boolean(top) && GOODS_CATALOG[top.goodId].weight >= 4 && player.liveRank > 4;
    for (const { type, racerId } of sim.step({ ...pressKeys(sim), useItem })) if (type === 'lighter') kicks.push([tick, racerId]);
  }
  return { kicks, sim, end: sim.state.racers.map(({ id, x, z }) => [id, x, z]) };
}

test('in races the player and the rivals get kicks, no good is lost, and the same seed gives the same race', () => {
  const races = [1, 2, 3].map(raceWithComebackThrows);
  const kicked = new Set(races.flatMap(({ kicks }) => kicks.map(([, id]) => id)));
  assert.ok(kicked.has('kit'), 'the player');
  assert.ok(kicked.size > 1, 'a rival');
  for (const { sim } of races) assert.equal(sim.checkConservation().balanced, true);
  const again = raceWithComebackThrows(1);
  assert.deepEqual([races[0].kicks, races[0].end], [again.kicks, again.end]);
});
