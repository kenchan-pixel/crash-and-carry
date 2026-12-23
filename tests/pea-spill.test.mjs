// The burst sack of peas in the Frozen Vault: where it lies, when it appears, whom it catches and how often.

import test from 'node:test';
import assert from 'node:assert/strict';

import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { expressLanesOf } from '../game/src/express-lane.js';
import { reportHit } from '../game/src/hit-reports.js';
import { PEA_SPILL, peaSpillOf } from '../game/src/pea-spill.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { racingLineOf } from '../game/src/racing-line.js';
import { placeInLane } from '../game/src/ramp-jump.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { CART } from '../game/src/tuning.js';

const VAULT = CIRCUIT_LIST.filter(({ departmentId }) => departmentId === 'frozen-vault').map(({ id }) => id);

function race(circuitId, seed) {
  const sim = createRaceSimulation(createCircuit(circuitId), { seed });
  const pressKeys = createScriptedInputProvider('finish');
  const slips = [];
  let firstSeenOnLap = null;
  for (let tick = 0; tick < 12000 && sim.state.phase !== 'finished'; tick++) {
    const events = sim.step(pressKeys(sim));
    if (firstSeenOnLap === null && sim.state.itemWorld.slicks.some(({ kind }) => kind === 'peas')) {
      firstSeenOnLap = Math.max(...sim.state.racers.map(({ lap }) => lap));
    }
    for (const event of events) {
      if (event.sourceKind === 'peas') slips.push({ ...event, tick, lap: sim.state.racers.find(({ id }) => id === event.racerId).lap });
    }
  }
  return { sim, slips, firstSeenOnLap };
}

test('one spill on every Frozen Vault track, in a bend, with room for a cart on both sides', () => {
  assert.equal(VAULT.length, 5);
  for (const id of VAULT) {
    for (const reverse of [false, true]) {
      const circuit = createCircuit(id, { reverse });
      const { spline, totalLength } = circuit;
      const label = `${id}${reverse ? ' reversed' : ''}`;
      const { s, lateral, x, z } = peaSpillOf(circuit);
      const isWithin = (from, to) => spline.wrapS(s - from) < spline.wrapS(to - from);
      assert.ok(Math.abs(racingLineOf(spline).turnBetween(s, -14, 14)) > 0.4, `${label}: not in a bend`);
      const room = spline.sampleAtS(s).halfWidth - Math.abs(lateral) - PEA_SPILL.radius;
      assert.ok(room > CART.radius * 2 + 0.8, `${label}: only ${room.toFixed(1)} m beside it`);
      assert.ok(!isWithin(totalLength - 40, 55), `${label}: at the start`);
      for (const patch of circuit.iceZones) assert.ok(!isWithin(patch.startS - 5, patch.endS + 5), `${label}: on ice`);
      for (const lane of expressLanesOf(circuit)) assert.ok(placeInLane(lane, x, z).off > lane.halfWidth + 6, `${label}: at EXPRESS`);
    }
  }
});

test('no other department has peas', () => {
  for (const { id, departmentId } of CIRCUIT_LIST) if (departmentId !== 'frozen-vault') assert.equal(peaSpillOf(createCircuit(id)), null, id);
});

test('the sack bursts when the leader starts lap two and stays, catches a cart once a lap, and no good is lost or won', () => {
  const caught = VAULT.flatMap((id) => {
    const { sim, slips, firstSeenOnLap } = race(id, 11);
    assert.equal(firstSeenOnLap, PEA_SPILL.fromLap, id);
    assert.equal(sim.state.itemWorld.slicks.filter(({ kind }) => kind === 'peas').length, 1, id);
    assert.equal(new Set(slips.map(({ racerId, lap }) => `${racerId}:${lap}`)).size, slips.length, `${id}: twice in one lap`);
    for (const { attackerId, type } of slips) assert.deepEqual([type, attackerId], ['oil-slip', null]);
    assert.equal(sim.checkConservation().balanced, true, id);
    return slips;
  });
  assert.ok(caught.length > 0, 'nobody ever slips');
  assert.ok(caught.length < VAULT.length * 8, `${caught.length} slips in five races: rivals do not dodge`);
});

test('the same seed slips the same carts at the same moment', () => {
  const read = ({ slips }) => slips.map(({ racerId, tick }) => `${racerId}@${tick}`);
  assert.deepEqual(read(race('double-scoop', 3)), read(race('double-scoop', 3)));
});

test('the shopper is told it was peas, and nobody is blamed or cheered for it', () => {
  const player = { id: 'kit', name: 'KIT', isPlayer: true };
  const state = { player, racers: [player, { id: 'gus', name: 'GUS' }] };
  const slip = { type: 'oil-slip', sourceKind: 'peas', attackerId: null };
  const { title, sub } = reportHit({ ...slip, racerId: 'kit', isPlayer: true }, state);
  assert.deepEqual([title, sub], ['YOU SLIPPED!', 'FROZEN PEAS']);
  assert.equal(reportHit({ ...slip, racerId: 'gus', isPlayer: false }, state), null);
});
