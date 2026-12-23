// FIRST DAY: the training round. One shopper, MR STACKLEBY driving a few metres ahead, and his orders from
// training-orders.js. These are house rules for race-rules.js, like time-trial.js; watch() is called after
// every tick with what the hands did.

import { createOrderBook } from './training-orders.js';

export const FIRST_DAY = Object.freeze({ circuitId: 'fresh-hall', laps: 2, seed: 1977, managerSlot: 5 });

const GAP_AHEAD = 15; // metres MR STACKLEBY keeps in front, so there is somebody to follow and to throw at
const GAP_AT_CHECKOUT = -14; // and then he lets the new shopper win
const TIME_TO_READ_SEC = 2.5; // before the first beep
const MANAGER_SPEED = Object.freeze({ slowest: 2, fastest: 31 });

function keepNear(manager, player, wantedGap) {
  if (manager.push.mode !== 'seated' || manager.spinTimer > 0) return;
  const gap = manager.totalProgress - player.totalProgress;
  const speed = player.speed + (wantedGap - gap) * 0.8;
  manager.speed = Math.max(MANAGER_SPEED.slowest, Math.min(MANAGER_SPEED.fastest, speed));
}

export function createFirstDay() {
  const book = createOrderBook();
  let manager = null;
  let usualCountdown = 0;

  function openRace(state) {
    const { player, circuit } = state;
    manager = state.racers.find((racer) => !racer.isPlayer);
    manager.spec = { ...manager.spec, targetLoad: 0, throwAggro: 0 };
    const slot = circuit.gridSlots[FIRST_DAY.managerSlot];
    Object.assign(manager, { x: slot.x, z: slot.z, heading: slot.heading, trackS: slot.s, lateralOffset: slot.lateral });
    manager.totalProgress = player.totalProgress + 4.1;
    state.racers = [manager, player];
    [manager.liveRank, player.liveRank] = [1, 2];
    // The doors stay shut until the first order is done
    usualCountdown = state.gridTimer;
    state.gridTimer = Infinity;
  }

  function watch(input, events, state, dt) {
    const { player } = state;
    if (state.phase === 'finished' && !player.finished) return;
    book.watch({ input, events, player, dt });
    const { index, order, stamp } = book.read();
    if (index > 0 && state.gridTimer === Infinity) state.gridTimer = usualCountdown + TIME_TO_READ_SEC;
    if (order.id === 'boost' && !stamp && !(player.fizz >= 1)) player.fizz = 1;
    if (state.phase !== 'racing') return;
    const isLastOrder = order.id === 'checkout';
    keepNear(manager, player, isLastOrder ? GAP_AT_CHECKOUT : GAP_AHEAD);
    // Whoever is still learning drives another lap
    if (!player.finished) state.totalLaps = Math.max(FIRST_DAY.laps, player.lap + (isLastOrder ? 0 : 1));
  }

  return {
    totalLaps: FIRST_DAY.laps,
    openRace,
    watch,
    hudFields: () => ({ firstDay: book.read() }),
    receiptFields: () => ({ mode: 'first-day', diploma: book.read().marks }),
  };
}
