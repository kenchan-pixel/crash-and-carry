// The rules of one race, stepped 60 times a second from a seed with no graphics in it: countdown, laps, the order
// things happen in within a tick, the checkout gate, and settling the field once the player is through.

import { stepGridCountdown } from './countdown-grid.js';
import { stepPushRun, tapAlong } from './push-start.js';
import { stepSlipstream } from './slipstream.js';
import { creditFizz, stepFizz } from './fizz-boost.js';
import { computeRivalInput } from './rival-shoppers.js';
import { closeCheckoutGate, fastForwardToCheckout, finishRacer, updateRankings } from './checkout-gate.js';
import { evaluateExpressLane } from './express-lane.js';
import { createSmashes } from './smashed-gate.js';
import { createItemWorld, stepItemWorld, useTopGoodAsItem } from './goods-as-items.js';
import { fillUpAtTheLine } from './lap-tune-up.js';
import { kickLighterCart } from './comeback-throw.js';
import { ramCarts } from './ram.js';
import { rivalUpgradesFor, sanitizeUpgrades } from './stamp-card.js';
import { createForkliftStates, stepDepartmentHazards } from './department-hazards.js';
import { createBeltDeliveries, stepBeltDeliveries } from './belt-deliveries.js';
import { createShoppingList } from './shopping-list.js';
import { createTripTally, tallyTrip } from './trip-tally.js';
import { writeBill } from './checkout-bill.js';
import { layBoostPads, stepBoostPads } from './boost-pads.js';
import { applySingleSpinHit, stepDroppedGoods } from './bump-and-spin.js';
import { stepCartPhysics, resolveCartToCartBumps } from './cart-handling.js';
import { followLap } from './lap-checkpoints.js';
import { createShelfStock, refillEmptySpots, resolveShelfPickups, checkWatermelonPyramid, verifyGoodsConservation } from './shelf-stock.js';
import { readHud } from './hud-readout.js';
import { createRacerState } from './shopper-state.js';
import { getBasketLoad, moveTopToBottom, peekTopItem, thawBasket } from './cart-load.js';
import { createSeededRandom } from './seeded-random.js';
import { RACERS, MR_STACKLEBY, SIM } from './tuning.js';

const SETTLING_TICKS_PER_STEP = 90;

// The grid from pole to the back, where the player starts. Whoever is not being driven races as a rival: KIT takes
// the place of the shopper the player chose, and the manager takes pole in the Cup final.
const GRID_ORDER = ['dash', 'twins', 'ines', 'theo', 'olga', 'gus', 'nan', 'kit'];

function lineUp({ playerId = 'kit', managerBoss }) {
  const chosen = GRID_ORDER.includes(playerId) ? playerId : 'kit';
  const ids = GRID_ORDER.map((id) => (id === 'kit' ? chosen : id === chosen ? 'kit' : id));
  const specs = ids.map((id) => ({ ...RACERS.find((racer) => racer.id === id), isPlayer: id === chosen }));
  return managerBoss ? [MR_STACKLEBY, ...specs.slice(1)] : specs;
}

export function createRaceSimulation(circuit, options = {}) {
  circuit.boostPads ??= layBoostPads(circuit);
  const seed = options.seed ?? 1977;
  // House rules turn a race into another mode (last-basket.js, time-trial.js). A normal race has none.
  const houseRules = options.houseRules ?? null;
  const totalLaps = options.totalLaps ?? houseRules?.totalLaps ?? SIM.totalLaps;
  const rng = createSeededRandom(seed);

  const orderedSpecs = lineUp(options);
  if (options.houseRules?.playerGridIndex !== undefined) {
    orderedSpecs.splice(options.houseRules.playerGridIndex, 0, orderedSpecs.pop());
  }

  const playerUpgrades = sanitizeUpgrades(options.upgrades);
  const rivalUpgrades = rivalUpgradesFor(playerUpgrades);

  const racers = orderedSpecs.map((spec, idx) =>
    createRacerState(
      spec,
      circuit.gridSlots[idx],
      idx,
      spec.isPlayer ? playerUpgrades : rivalUpgrades
    )
  );
  const player = racers.find((r) => r.isPlayer);
  const stock = createShelfStock(circuit, seed);
  const itemWorld = createItemWorld();
  const droppedGoods = [];
  const shoppingList = createShoppingList(seed);

  const state = {
    seed,
    circuit,
    totalLaps,
    rng,
    phase: options.startInTitle ? 'title' : 'grid',
    tick: 0,
    gridTimer: SIM.countdownLeadInSec + SIM.countdownBeeps * SIM.countdownBeepInterval,
    lastBeepStep: SIM.countdownBeeps + 1,
    raceElapsedSec: 0,
    firstFinishTime: null,
    finishCount: 0,
    gateClosed: false,
    racers,
    player,
    stock,
    itemWorld,
    droppedGoods,
    shoppingList,
    trip: createTripTally(),
    smashes: createSmashes(),

    forkliftStates: createForkliftStates(circuit.forkliftCrossings),
    shutterCooldowns: new Map(),
    beltDeliveries: createBeltDeliveries(),
    fastForwardTicks: 0,
    eventsQueue: [],
  };
  houseRules?.openRace?.(state);
  const checkLane = (racer, track, sec, input) => evaluateExpressLane(racer, track, sec, input, state.smashes);
  // Everyone who started, also those a house rule has taken off the track.
  const allRacers = () => houseRules?.allRacers?.(state) ?? state.racers;

  function step(playerInput, dt = SIM.fixedDt) {
    state.eventsQueue = [];
    state.tick += 1;

    if (state.phase === 'title' || state.phase === 'finished') {
      return state.eventsQueue;
    }

    // A player taken off the track early leaves whole laps to settle: a slice per step, so no frame hangs.
    if (state.phase === 'settling') {
      fastForwardToCheckout(state, simulateRacingTick, dt, SETTLING_TICKS_PER_STEP);
      const settled = state.gateClosed || state.racers.every((r) => r.finished);
      state.eventsQueue = settled ? [{ type: 'race-complete' }] : [];
      if (settled) state.phase = 'finished';
      return state.eventsQueue;
    }

    if (state.phase === 'racing') {
      simulateRacingTick(playerInput, dt);
      if (!state.racers.includes(state.player)) {
        state.phase = 'settling';
      } else if (state.player.finished) {
        const visibleEvents = state.eventsQueue;
        fastForwardToCheckout(state, simulateRacingTick, dt);
        state.eventsQueue = visibleEvents;
        updateRankings(state);
        state.phase = 'finished';
        state.eventsQueue.push({ type: 'race-complete' });
      }
      return state.eventsQueue;
    }

    // Countdown grid phase (3 chimes then GO!)
    if (state.phase === 'grid') {
      stepGridCountdown(state, playerInput, dt);
      return state.eventsQueue;
    }
    return state.eventsQueue;
  }

  function simulateRacingTick(playerInput, dt) {
    state.raceElapsedSec += dt;

    // 1. Step each racer's push-start rhythm, controls & physics; defer finish resolution for exact sub-tick order
    const tickFinishers = [];
    for (const racer of state.racers) {
      if (racer.pickupBounce > 0) racer.pickupBounce = Math.max(0, racer.pickupBounce - dt);
      if (racer.vacuumTimer > 0) racer.vacuumTimer = Math.max(0, racer.vacuumTimer - dt);
      if (racer.fullAlertCooldown > 0) racer.fullAlertCooldown = Math.max(0, racer.fullAlertCooldown - dt);

      const input = racer.isPlayer
        ? racer.finished
          ? { throttle: 0.25, brake: 0, steer: 0, drift: false, useItem: false }
          : playerInput
        : racer.finished
          ? { throttle: 0.2, brake: 0, steer: 0, drift: false, useItem: false }
          : computeRivalInput(racer, state, circuit, dt);

      if (racer.isPlayer && racer.push.mode !== 'seated') {
        state.eventsQueue.push(...tapAlong(racer, -state.raceElapsedSec, input, racer.gearMods));
      }
      const pushEvent = stepPushRun(racer, {
        dt,
        isHolding: !racer.isPlayer || input.throttle > 0.2,
        hopTap: Boolean(input.hopTap),
        driftHeld: input.drift,
        load: getBasketLoad(racer.basket),
        gearMods: racer.gearMods,
      });
      if (pushEvent) state.eventsQueue.push(pushEvent);

      const handsFree = !racer.finished && racer.push.mode === 'seated';
      const pull = stepSlipstream(racer, state.racers, dt);
      if (pull) state.eventsQueue.push(pull);
      const pop = stepFizz(racer, { wantsBoost: input.boostTap, handsFree, racerCount: state.racers.length, dt });
      if (pop) state.eventsQueue.push(pop);
      if (input.swapTap && handsFree && moveTopToBottom(racer.basket)) {
        state.eventsQueue.push({ type: 'goods-swapped', racerId: racer.id, isPlayer: racer.isPlayer, goodId: peekTopItem(racer.basket).goodId });
      }
      if (input.useItem) racer.throwsBack = Boolean(input.aimBack);
      if (handsFree && input.useItem) {
        const useEv = useTopGoodAsItem(racer, state.itemWorld, { backwards: racer.throwsBack });
        if (useEv) state.eventsQueue.push(useEv);
        if (useEv && useEv.type === 'item-used') {
          racer.itemUseByGood[useEv.goodId] = (racer.itemUseByGood[useEv.goodId] ?? 0) + 1;
          const kick = kickLighterCart(racer, useEv, state.racers.length);
          if (kick) state.eventsQueue.push(kick);
        }
      }

      const prevS = racer.trackS;
      const phys = stepCartPhysics(racer, input, circuit, dt, checkLane);

      if (phys.releasedTier > 0) {
        state.eventsQueue.push({
          type: 'drift-boost',
          racerId: racer.id,
          isPlayer: racer.isPlayer,
          tier: phys.releasedTier,
        });
      }
      if (phys.wallHit && !phys.hitBarrier && racer.speed > 6) {
        state.eventsQueue.push({ type: 'wall-bump', racerId: racer.id, isPlayer: racer.isPlayer, x: racer.x, z: racer.z });
      }
      if (phys.jump) {
        state.eventsQueue.push({ ...phys.jump, racerId: racer.id, isPlayer: racer.isPlayer, x: racer.x, z: racer.z });
      }
      if (phys.smashed) {
        state.smashes.get(phys.smashed).atSec = state.raceElapsedSec;
        state.eventsQueue.push({ type: 'gate-smashed', racerId: racer.id, isPlayer: racer.isPlayer, x: racer.x, z: racer.z, savedMeters: phys.smashed.savedMeters });
      }
      if (phys.hitBarrier) {
        state.eventsQueue.push({
          type: 'express-blocked',
          racerId: racer.id,
          isPlayer: racer.isPlayer,
        });
      }

      const crossing = followLap(racer, prevS, circuit, state, dt);
      if (crossing?.finishTime !== undefined) tickFinishers.push(crossing);
      else if (crossing) {
        const thawLoss = circuit.departmentId === 'frozen-vault' && !houseRules?.emptiesAtTill ? thawBasket(racer.basket) : 0;
        fillUpAtTheLine(racer);
        state.eventsQueue.push({ ...crossing.event, thawLoss, place: racer.liveRank });
      }
    }

    if (tickFinishers.length > 0) {
      tickFinishers.sort((a, b) => a.finishTime - b.finishTime || a.distToLine - b.distToLine);
      for (const { racer, finishTime } of tickFinishers) finishRacer(state, racer, finishTime);
    }

    state.eventsQueue.push(...stepBoostPads(circuit.boostPads, state.racers, circuit.spline));

    // 2. Carts that touch push each other apart; one on a boost rams the other
    state.eventsQueue.push(...ramCarts(resolveCartToCartBumps(state.racers)));

    // 3. Shelf pickups & watermelon pyramid collapse
    if (!houseRules?.fillsShelvesItself) state.eventsQueue.push(...refillEmptySpots(state.stock, state.racers, dt));
    const shelfEvs = resolveShelfPickups(state.stock, state.racers);
    state.eventsQueue.push(...shelfEvs);

    const pyrEvs = checkWatermelonPyramid(
      state.stock,
      circuit,
      state.racers,
      state.droppedGoods,
      state.rng
    );
    state.eventsQueue.push(...pyrEvs);

    // 4. Item projectiles, slicks, TP ribbons & single-spin hits
    const onSpinHit = (target, attackerId, sourceKind) =>
      applySingleSpinHit(target, attackerId, sourceKind, state.droppedGoods, circuit, state.rng);

    const itemEvs = stepItemWorld(state.itemWorld, state.racers, circuit, dt, onSpinHit);
    state.eventsQueue.push(...itemEvs);

    // 4b. Loading Bay forklifts, Closing Bell shutters & the Frozen Vault's peas
    stepDepartmentHazards(state, circuit, dt, (racer) => onSpinHit(racer, null, 'forklift'));

    // 5. Goods on the belts and on the floor
    stepBeltDeliveries(state, circuit, dt);
    const dropEvs = stepDroppedGoods(
      state.droppedGoods,
      state.racers,
      circuit,
      dt,
      (victim) => onSpinHit(victim, null, 'pyramid-melon')
    );
    state.eventsQueue.push(...dropEvs);

    creditFizz(state.eventsQueue, state.racers);
    houseRules?.afterTick?.(state);
    updateRankings(state);
    tallyTrip(state.trip, state.eventsQueue, player.id);
    const listSwap = state.shoppingList.follow(state.eventsQueue, state);
    if (listSwap) state.eventsQueue.push(listSwap);

    // 6. Checkout gate close 30s after 1st place crosses (or immediately when player finishes)
    closeCheckoutGate(state);

  }

  function checkConservation() {
    return verifyGoodsConservation(
      state.stock,
      allRacers(),
      state.droppedGoods,
      state.itemWorld.usedCount
    );
  }

  return {
    state,
    step,
    startRace: () => {
      if (state.phase === 'title') state.phase = 'grid';
    },
    getHudSnapshot: () => readHud(state, circuit, houseRules),
    getReceiptData: (progressBefore = { totalStamps: 0 }) => writeBill(state, circuit, houseRules, progressBefore),
    checkConservation,
  };
}
