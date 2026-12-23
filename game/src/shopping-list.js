// The shopping list: one bonus goal per race, worth a loyalty stamp. When rivals sweep up the goods a
// goal needs, the list swaps itself for the next goal that can still be done.

import { getBasketValue, getGoodPrice } from './cart-load.js';
import { expressLanesOf } from './express-lane.js';

const TICKS_BETWEEN_SHELF_CHECKS = 30;
const EXPRESS_MIDDLE_RADIUS = 6;

const howMany = (goods, goodId) => goods.filter((good) => good.goodId === goodId).length;
const kindsIn = (goods) => new Set(goods.map((good) => good.goodId)).size;
const needsNoGoods = () => true;

// A hit with a thrown good: possible while one is for sale, in the cart, or still loose on the floor.
function hitGoal(id, label, goodId) {
  return {
    id,
    label,
    isDone: (shopper, diary) => diary.hitsWith[goodId] > 0,
    isPossible: (goods, diary) => howMany(goods, goodId) > 0 || diary.looseHazards.has(goodId),
  };
}

// isPossible gets every good the shopper could still take to the till: cart, shelves, floor and pyramid.
// canStartNow is asked only when a swap would put the goal on the list halfway through the race.
const PADS = [
  [
    {
      id: 'tv-home',
      label: 'BRING A TV HOME',
      isDone: ({ basket }) => howMany(basket.items, 'tv') > 0,
      isPossible: (goods) => howMany(goods, 'tv') > 0,
    },
    {
      id: 'two-sodas',
      label: 'DRINK 2 SODAS',
      isDone: ({ itemUseByGood }) => itemUseByGood.soda >= 2,
      isPossible: (goods, diary, { itemUseByGood }) => (itemUseByGood.soda ?? 0) + howMany(goods, 'soda') >= 2,
    },
    {
      id: 'express-lane',
      label: 'TAKE THE EXPRESS LANE',
      isDone: (shopper, diary) => diary.tookExpress,
      isPossible: needsNoGoods,
      canStartNow: (shopper, diary) => diary.expressIsAhead,
    },
    hitGoal('paper-snag', 'SNAG A RIVAL WITH ROLL', 'tp'),
  ],
  [
    {
      id: 'gold-home',
      label: 'BRING A GOLD GOOD HOME',
      isDone: ({ basket }) => basket.items.some((good) => good.golden),
      isPossible: (goods) => goods.some((good) => good.golden),
    },
    { id: 'top-drifts', label: 'LAND 2 TIER 3 DRIFTS', isDone: (shopper, diary) => diary.topDrifts >= 2, isPossible: needsNoGoods },
    {
      id: 'four-kinds',
      label: 'BUY 4 KINDS OF GOODS',
      isDone: ({ basket }) => kindsIn(basket.items) >= 4,
      isPossible: (goods) => kindsIn(goods) >= 4,
    },
    hitGoal('oil-slip', 'SLIP A RIVAL ON OIL', 'oil'),
  ],
  [
    {
      id: 'two-melons',
      label: 'FINISH WITH 2 MELONS',
      isDone: ({ basket }) => howMany(basket.items, 'watermelon') >= 2,
      isPossible: (goods) => howMany(goods, 'watermelon') >= 2,
    },
    {
      id: 'clean-checkout',
      label: 'CLEAN RUN: ZERO SPINS',
      isDone: ({ timesSpun, finished }) => timesSpun === 0 && finished,
      isPossible: needsNoGoods, // a spin fails this goal, it does not swap it
      canStartNow: ({ timesSpun }) => timesSpun === 0,
    },
    {
      id: 'big-basket',
      label: 'CARRY $140+ ACROSS LINE',
      isDone: ({ basket }) => getBasketValue(basket) >= 140,
      isPossible: (goods) => goods.reduce((sum, good) => sum + getGoodPrice(good), 0) >= 140,
    },
    hitGoal('melon-hit', 'TAG A RIVAL WITH MELON', 'watermelon'),
  ],
];

export const SHOPPING_GOALS = Object.freeze(PADS.flat());

// Four goals to a pad, three pads: neighbouring seeds tear off a different goal and usually another pad.
export function goalForSeed(seed) {
  const pad = PADS[Math.floor(Math.abs(seed) / 16) % PADS.length];
  return pad[Math.abs(seed) % pad.length];
}

// Notes what the shopper did on this trip that the cart alone does not show.
export function createTripDiary() {
  const diary = {
    hitsWith: { watermelon: 0, oil: 0, tp: 0 }, looseHazards: new Set(), topDrifts: 0, tookExpress: false, expressIsAhead: false,
  };

  function write(events, { player, circuit, itemWorld, totalLaps }) {
    for (const event of events) {
      if (event.type === 'drift-boost' && event.isPlayer && event.tier === 3) diary.topDrifts += 1;
      if (event.attackerId !== player.id || event.racerId === player.id) continue;
      if (event.type === 'spin-hit' && event.sourceKind === 'watermelon') diary.hitsWith.watermelon += 1;
      if (event.type === 'oil-slip') diary.hitsWith.oil += 1;
      if (event.type === 'tp-snag') diary.hitsWith.tp += 1;
    }
    const lanes = expressLanesOf(circuit);
    const isInMiddle = ({ midPos }) => Math.hypot(player.x - midPos.x, player.z - midPos.z) < EXPRESS_MIDDLE_RADIUS;
    if (lanes.some(isInMiddle)) diary.tookExpress = true;
    diary.expressIsAhead = lanes.some(({ startS }) => player.lap < totalLaps || player.trackS < startS);
    diary.looseHazards.clear();
    for (const hazards of [itemWorld.projectiles, itemWorld.slicks, itemWorld.trails]) {
      for (const { ownerId, kind } of hazards) if (ownerId === player.id) diary.looseHazards.add(kind);
    }
  }

  return { diary, write };
}

function goodsWithinReach({ player, stock, droppedGoods, circuit }) {
  const pyramid = circuit.watermelonPyramid && !stock.pyramidCollapsed ? circuit.watermelonPyramid.melonCount : 0;
  return [
    ...player.basket.items,
    ...stock.items.filter((good) => !good.taken),
    ...droppedGoods,
    ...Array.from({ length: pyramid }, () => ({ goodId: 'watermelon', golden: false })),
  ];
}

export function createShoppingList(seed) {
  const { diary, write } = createTripDiary();
  let goal = goalForSeed(seed);

  // Goals that need no goods come first, so one race rarely swaps its list twice.
  function nextPossibleGoal(goods, shopper) {
    const at = SHOPPING_GOALS.indexOf(goal);
    const others = [...SHOPPING_GOALS.slice(at + 1), ...SHOPPING_GOALS.slice(0, at)];
    const open = others.filter((other) =>
      other.isPossible(goods, diary, shopper) && !other.isDone(shopper, diary) && (other.canStartNow?.(shopper, diary) ?? true));
    return open.find(({ isPossible }) => isPossible === needsNoGoods) ?? open[0];
  }

  // Call after every racing tick, also while the rest of the field is still coming in. Returns an event when the list had to be swapped.
  function follow(events, state) {
    write(events, state);
    if (state.tick % TICKS_BETWEEN_SHELF_CHECKS !== 0 || state.player.finished || goal.isDone(state.player, diary)) return null;
    const goods = goodsWithinReach(state);
    if (goal.isPossible(goods, diary, state.player)) return null;
    const next = nextPossibleGoal(goods, state.player);
    if (!next) return null;
    goal = next;
    return { type: 'shopping-list-swap', racerId: state.player.id, isPlayer: true, label: goal.label };
  }

  return {
    get goalId() { return goal.id; },
    get label() { return goal.label; },
    isDone: (shopper) => Boolean(goal.isDone(shopper, diary)),
    follow,
  };
}
