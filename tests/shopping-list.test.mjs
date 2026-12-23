import test from 'node:test';
import assert from 'node:assert/strict';

import { createCircuit } from '../game/src/circuits/index.js';
import { peekTopItem } from '../game/src/cart-load.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { SHOPPING_GOALS, createShoppingList, createTripDiary, goalForSeed } from '../game/src/shopping-list.js';
import { SIM } from '../game/src/tuning.js';

const MOST_RACE_TICKS = 12000;

// The replay shopper's driving, plus a thumb on the throw key: drinks soda, and drops oil and paper
// in front of whoever is close behind. It also holds a drift for the third tier. It only presses keys, like a player.
function createKeenShopper(style) {
  const drive = createScriptedInputProvider(style);
  return (sim) => {
    const input = drive(sim);
    const { player, racers } = sim.state;
    const top = peekTopItem(player.basket)?.goodId;
    const isFollowed = racers.some((rival) => {
      const gap = player.totalProgress - rival.totalProgress;
      return !rival.isPlayer && gap > 3 && gap < 12;
    });
    const useItem = input.useItem || top === 'soda' || ((top === 'oil' || top === 'tp') && isFollowed);
    const { active, tier, direction } = player.drift;
    const holdsOn = active && tier < 3 && !input.drift; // steering out keeps the cart off the inner shelf
    return { ...input, ...(holdsOn ? { drift: true, steer: -direction } : {}), useItem };
  };
}

test('every shopping list goal is completed by a shopper driving real races', () => {
  assert.equal(SHOPPING_GOALS.length, 12);
  assert.equal(new Set(SHOPPING_GOALS.map(({ id }) => id)).size, 12);
  const open = new Map(SHOPPING_GOALS.map((goal) => [goal.id, goal]));
  const circuit = createCircuit('fresh-hall');
  for (let seed = 1; seed <= 60 && open.size > 0; seed++) {
    const style = ['smash', 'express', 'finish'][seed % 3];
    const pressKeys = seed % 2 ? createKeenShopper(style) : createScriptedInputProvider(style);
    const sim = createRaceSimulation(circuit, { seed });
    const { diary, write } = createTripDiary();
    for (let tick = 0; tick < MOST_RACE_TICKS && sim.state.phase !== 'finished'; tick++) {
      write(sim.step(pressKeys(sim), SIM.fixedDt), sim.state);
    }
    for (const goal of [...open.values()]) {
      if (goal.isDone(sim.state.player, diary)) open.delete(goal.id);
    }
  }
  assert.deepEqual([...open.keys()], [], 'goals nobody completed');
});

test('all twelve goals come up, and the replayed screenshots keep theirs', () => {
  const seedsOfQuickRaces = Array.from({ length: 24 }, (_, race) => 1977 + (race + 1) * 17);
  assert.equal(new Set(seedsOfQuickRaces.map((seed) => goalForSeed(seed).id)).size, 12);
  assert.equal(goalForSeed(231).id, 'melon-hit');
  assert.equal(goalForSeed(41).id, 'clean-checkout');
  assert.equal(goalForSeed(571).id, 'melon-hit');
});

test('a goal whose goods are sold out is swapped for one that can still be done', () => {
  const sim = createRaceSimulation(createCircuit('frozen-vault'), { seed: 231 });
  const { state } = sim;
  assert.equal(state.shoppingList.goalId, 'melon-hit');
  state.phase = 'racing';
  state.tick = 29;
  for (const good of state.stock.items) if (good.goodId === 'watermelon') good.taken = true;
  const events = sim.step({ throttle: 0, brake: 0, steer: 0 }, SIM.fixedDt);
  const swap = events.find(({ type }) => type === 'shopping-list-swap');
  assert.equal(swap?.label, state.shoppingList.label);
  assert.notEqual(state.shoppingList.goalId, 'melon-hit');
  assert.notEqual(state.shoppingList.goalId, 'two-melons');
});

test('a goal is kept while its last melon is still rolling', () => {
  const player = { id: 'kit', x: 0, z: 0, timesSpun: 0, itemUseByGood: {}, basket: { items: [] } };
  const state = {
    tick: 30, player, circuit: {}, stock: { items: [] }, droppedGoods: [],
    itemWorld: { projectiles: [{ ownerId: 'kit', kind: 'watermelon' }], slicks: [], trails: [] },
  };
  const list = createShoppingList(231);
  assert.equal(list.follow([], state), null);
  state.itemWorld.projectiles = [];
  assert.equal(list.follow([], state)?.type, 'shopping-list-swap');
});

test('spinning yourself with your own melon does not count as tagging a rival', () => {
  const { diary, write } = createTripDiary();
  const state = { player: { id: 'kit', x: 0, z: 0 }, circuit: {}, itemWorld: { projectiles: [], slicks: [], trails: [] } };
  write([{ type: 'spin-hit', racerId: 'kit', attackerId: 'kit', sourceKind: 'watermelon' }], state);
  assert.equal(diary.hitsWith.watermelon, 0);
  write([{ type: 'spin-hit', racerId: 'dash', attackerId: 'kit', sourceKind: 'watermelon' }], state);
  assert.equal(diary.hitsWith.watermelon, 1);
});
