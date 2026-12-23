// Every track of the store in the order of its wall map: five for each department, all of them raced both ways.

import { CLOSING_BELL, FRESH_HALL, FROZEN_VAULT, LOADING_BAY } from '../tuning.js';
import { createFreshHallCircuit } from './01-fresh-hall.js';
import { createFrozenVaultCircuit } from './02-frozen-vault.js';
import { createLoadingBayCircuit } from './03-loading-bay.js';
import { createClosingBellCircuit } from './04-closing-bell.js';
import { CLOSING_BELL_TRACKS } from './closing-bell-tracks.js';
import { FRESH_HALL_TRACKS } from './fresh-hall-tracks.js';
import { FROZEN_VAULT_TRACKS } from './frozen-vault-tracks.js';
import { LOADING_BAY_TRACKS } from './loading-bay-tracks.js';
import { reverseCircuit } from './reverse-direction.js';
import { createTrack, describeTrack } from './track-factory.js';

// The first track of each department carries the department's own name and is drawn by its own file.
const FLAGSHIPS = [
  [FRESH_HALL, 690, 'THE MAIN AISLE', 'Learn the aisles, then dodge the melon pyramid from lap two.', createFreshHallCircuit, FRESH_HALL_TRACKS],
  [FROZEN_VAULT, FROZEN_VAULT.targetLength, 'THE CHILLER LOOP', 'Ice through the fast bends, and mist from lap two.', createFrozenVaultCircuit, FROZEN_VAULT_TRACKS],
  [LOADING_BAY, LOADING_BAY.targetLength, 'THE FREIGHT DOCK', 'Ride the belts, and time the forklifts.', createLoadingBayCircuit, LOADING_BAY_TRACKS],
  [CLOSING_BELL, CLOSING_BELL.targetLength, 'THE FINALE', 'Shutters come down lap by lap: a tall load will not fit under.', createClosingBellCircuit, CLOSING_BELL_TRACKS],
];

export const CIRCUIT_LIST = Object.freeze(
  FLAGSHIPS.flatMap(([{ id, name }, lengthM, shape, question, , plans]) => [
    Object.freeze({ id, departmentId: id, name, shape, question, lengthM }),
    ...plans.map((plan) => describeTrack(id, plan)),
  ])
);

// EXPRESS lanes in the whole store, counted from the plans: one on each flagship track.
export const SHORTCUT_COUNT = FLAGSHIPS.reduce(
  (count, [, , , , , plans]) => count + 1 + plans.reduce((sum, { express }) => sum + express.length, 0),
  0
);

const FACTORIES = new Map(
  FLAGSHIPS.flatMap(([{ id }, , , , create, plans]) => [[id, create], ...plans.map((plan) => [plan.id, () => createTrack(id, plan)])])
);

export function createCircuit(circuitId = FRESH_HALL.id, { reverse = false } = {}) {
  const circuit = (FACTORIES.get(circuitId) ?? createFreshHallCircuit)();
  return reverse ? reverseCircuit(circuit) : { ...circuit, reversed: false };
}
