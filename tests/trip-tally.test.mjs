import test from 'node:test';
import assert from 'node:assert/strict';
import { createTripTally, tallyTrip, tripInWords } from '../game/src/trip-tally.js';

test('the receipt counts what the player did, not what was done to them', () => {
  const tally = createTripTally();
  tallyTrip(tally, [
    { type: 'jump', racerId: 'kit' },
    { type: 'jump', racerId: 'theo' },
    { type: 'spin-hit', racerId: 'theo', attackerId: 'kit' },
    { type: 'spin-hit', racerId: 'kit', attackerId: 'theo' },
    { type: 'spin-hit', racerId: 'kit', attackerId: 'kit' },
    { type: 'drift-boost', racerId: 'kit', tier: 3 },
    { type: 'drift-boost', racerId: 'kit', tier: 1 },
    { type: 'lap-advance', racerId: 'kit', place: 6 },
    { type: 'lap-advance', racerId: 'theo', place: 8 },
    { type: 'lap-advance', racerId: 'kit', place: 2 },
  ], 'kit');
  tallyTrip(tally, [{ type: 'drift-boost', racerId: 'kit', tier: 3 }], 'kit');
  assert.deepEqual(tally, { jumps: 1, smashes: 0, rivalsHit: 1, topDrifts: 2, lowestPlace: 6 });
  assert.equal(tripInWords(tally), '1 JUMP · 1 HIT · 2 TOP DRIFTS');
  assert.equal(tripInWords(createTripTally()), null);
});
