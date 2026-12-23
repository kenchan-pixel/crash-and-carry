// The rules of one race, stepped 60 times a second from a seed with no graphics in it: countdown, laps, the order
// things happen in within a tick, the checkout gate, and settling the field once the player is through.

import { createItemWorld, stepItemWorld, stepThrowWindup, useTopGoodAsItem } from './goods-as-items.js';
import { evaluateExpressLane } from './express-lane.js';
import { computeCheckoutMultiplier, computeTotalDue } from './time-multiplier.js';
import { computeRivalInput } from './rival-shoppers.js';
import { layBoostPads, stepBoostPads } from './boost-pads.js';
import { applySingleSpinHit, stepDroppedGoods } from './bump-and-spin.js';
import { stepCartPhysics, resolveCartToCartBumps } from './cart-handling.js';
import { answerBeat, beginStartRun, stepPushRun, tapAlong } from './push-start.js';
import { creditFizz, stepFizz } from './fizz-boost.js';
import { ramCarts } from './ram.js';
import { stepSlipstream } from './slipstream.js';
import { followLap } from './lap-checkpoints.js';
import { createShelfStock, refillEmptySpots, resolveShelfPickups, checkWatermelonPyramid, verifyGoodsConservation } from './shelf-stock.js';
import { createForkliftStates, stepDepartmentHazards } from './department-hazards.js';
import { createShoppingList } from './shopping-list.js';
import { writeBill } from './checkout-bill.js';
import { readHud } from './hud-readout.js';
import { createRacerState } from './shopper-state.js';
import { getBasketLoad, getBasketValue, moveTopToBottom, peekTopItem } from './cart-load.js';
import { createSeededRandom } from './seeded-random.js';
import { rivalUpgradesFor, sanitizeUpgrades } from './stamp-card.js';
import { RACERS, MR_STACKLEBY, SIM, MULTIPLIER } from './tuning.js';

const SETTLING_TICKS_PER_STEP = 90;
const RIVAL_BEAT_WINDOW = 0.33; // of their own jitter a rival may be off and still hit the beat

export function createRaceSimulation(circuit, options = {}) {
  circuit.boostPads ??= layBoostPads(circuit);
  const seed = options.seed ?? 1977;
  // House rules turn a race into another mode (last-basket.js, time-trial.js). A normal race has none.
  const houseRules = options.houseRules ?? null;
  const totalLaps = options.totalLaps ?? houseRules?.totalLaps ?? SIM.totalLaps;
  const rng = createSeededRandom(seed);

  // Place Dash (1) (or Mr Stackleby #99 in Closing Bell Cup Finale) in P1.. Kit in P8
  const p1Spec = options.managerBoss ? MR_STACKLEBY : RACERS[7];
  const orderedSpecs = [
    p1Spec,    // Dash P1 (or Mr Stackleby #99)
    RACERS[6], // The Twins P2
    RACERS[5], // Ines P3
    RACERS[3], // Theo P4
    RACERS[2], // Olga P5
    RACERS[4], // Gus P6
    RACERS[1], // Coupon Nan P7
    RACERS[0], // Kit (Player) P8
  ];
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

    forkliftStates: createForkliftStates(circuit.forkliftCrossings),
    shutterCooldowns: new Map(),
    fastForwardTicks: 0,
    eventsQueue: [],
  };
  houseRules?.openRace?.(state);
  // Everyone who started, also those a house rule has taken off the track.
  const allRacers = () => houseRules?.allRacers?.(state) ?? state.racers;

  function updateRankings() {
    const sorted = [...state.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    sorted.forEach((r, idx) => {
      r.liveRank = idx + 1;
    });
  }

  function finishRacer(racer, atTime) {
    if (racer.finished) return;
    state.finishCount += 1;
    const isFirst = state.firstFinishTime === null;
    if (isFirst) state.firstFinishTime = atTime;
    const elapsedSinceFirst = atTime - state.firstFinishTime;

    racer.finished = true;
    racer.finishTime = atTime;
    racer.finishOrder = state.finishCount;
    racer.finishMultiplier = computeCheckoutMultiplier(elapsedSinceFirst, isFirst);
    racer.finalGoodsValue = getBasketValue(racer.basket);
    racer.finalTotalDue = computeTotalDue(racer.finalGoodsValue, racer.finishMultiplier);

    state.eventsQueue.push({
      type: 'racer-finish',
      racerId: racer.id,
      isPlayer: racer.isPlayer,
      finishOrder: racer.finishOrder,
      multiplier: racer.finishMultiplier,
      goodsValue: racer.finalGoodsValue,
      totalDue: racer.finalTotalDue,
    });
  }

  // Once the player has crossed, the rest of the field is settled by running the very same
  // simulation forward (player parked, finished carts untouchable) until everyone is through
  // or the checkout gate closes. Deterministic, uses the shared seeded rng, conserves goods.
  const PARKED_INPUT = Object.freeze({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false });
  function fastForwardToCheckout(dt, maxTicks = Math.ceil((MULTIPLIER.gateCloseSec + 2) / dt)) {
    let guard = 0;
    while (!state.gateClosed && state.racers.some((r) => !r.finished) && guard < maxTicks) {
      state.eventsQueue = [];
      state.tick += 1;
      state.fastForwardTicks += 1;
      simulateRacingTick(PARKED_INPUT, dt);
      guard += 1;
    }
  }

  // Everybody answers a beat of the countdown: rivals as well as they can, the player with the keys.
  function soundBeat(beat, playerInput) {
    const { player: { id }, eventsQueue } = state;
    eventsQueue.push({ type: 'push-beat', racerId: id, isPlayer: true, step: beat + 1, total: SIM.countdownBeeps + 1 });
    for (const racer of state.racers) {
      if (!racer.isPlayer) eventsQueue.push(answerBeat(racer, beat, state.rng.next() < 1 - racer.aiPushJitter / RIVAL_BEAT_WINDOW));
      else if (playerInput.autoPush && beat < SIM.countdownBeeps) eventsQueue.push(answerBeat(racer, beat, true));
    }
  }

  function step(playerInput, dt = SIM.fixedDt) {
    state.eventsQueue = [];
    state.tick += 1;

    if (state.phase === 'title' || state.phase === 'finished') {
      return state.eventsQueue;
    }

    // A player taken off the track early leaves whole laps to settle: a slice per step, so no frame hangs.
    if (state.phase === 'settling') {
      fastForwardToCheckout(dt, SETTLING_TICKS_PER_STEP);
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
        fastForwardToCheckout(dt);
        state.eventsQueue = visibleEvents;
        updateRankings();
        state.phase = 'finished';
        state.eventsQueue.push({ type: 'race-complete' });
      }
      return state.eventsQueue;
    }

    // Countdown grid phase (3 chimes then GO!)
    if (state.phase === 'grid') {
      state.gridTimer -= dt;
      const stepNum = Math.ceil(Math.max(0, state.gridTimer) / SIM.countdownBeepInterval);
      if (stepNum < state.lastBeepStep && stepNum > 0) {
        state.lastBeepStep = stepNum;
        state.eventsQueue.push({ type: 'countdown-beep', step: stepNum, isGo: false });
        soundBeat(SIM.countdownBeeps - stepNum, playerInput);
      }
      state.eventsQueue.push(...tapAlong(state.player, state.gridTimer, playerInput, state.player.gearMods));
      for (const racer of state.racers) stepPushRun(racer, { dt });
      if (state.gridTimer <= 0) {
        state.phase = 'racing';
        state.eventsQueue.push({ type: 'countdown-beep', step: 0, isGo: true });
        soundBeat(SIM.countdownBeeps, playerInput);
        for (const { push } of state.racers) beginStartRun(push);
      }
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
      if (stepThrowWindup(racer, handsFree, input.useItem, dt)) {
        const useEv = useTopGoodAsItem(racer, state.itemWorld, { backwards: racer.throwsBack });
        if (useEv) state.eventsQueue.push(useEv);
        if (useEv && useEv.type === 'item-used') {
          racer.itemUseByGood[useEv.goodId] = (racer.itemUseByGood[useEv.goodId] ?? 0) + 1;
        }
      }

      const prevS = racer.trackS;
      const phys = stepCartPhysics(racer, input, circuit, dt, evaluateExpressLane);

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
      if (phys.hitBarrier) {
        state.eventsQueue.push({
          type: 'express-blocked',
          racerId: racer.id,
          isPlayer: racer.isPlayer,
        });
      }

      const crossing = followLap(racer, prevS, circuit, state, dt);
      if (crossing?.finishTime !== undefined) tickFinishers.push(crossing);
      else if (crossing) state.eventsQueue.push(crossing.event);
    }

    if (tickFinishers.length > 0) {
      tickFinishers.sort((a, b) => a.finishTime - b.finishTime || a.distToLine - b.distToLine);
      for (const { racer, finishTime } of tickFinishers) finishRacer(racer, finishTime);
    }

    state.eventsQueue.push(...stepBoostPads(circuit.boostPads, state.racers, circuit.spline));

    // 2. Carts that touch push each other apart; one on a boost rams the other
    state.eventsQueue.push(...ramCarts(resolveCartToCartBumps(state.racers), state.droppedGoods));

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

    // 4b. Loading Bay forklifts & Closing Bell shutters
    stepDepartmentHazards(state, circuit, dt, (racer) => onSpinHit(racer, null, 'forklift'));

    // 5. Floor-scattered dropped goods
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
    updateRankings();
    const listSwap = state.shoppingList.follow(state.eventsQueue, state);
    if (listSwap) state.eventsQueue.push(listSwap);

    // 6. Checkout gate close 30s after 1st place crosses (or immediately when player finishes)
    if (
      state.firstFinishTime !== null &&
      state.raceElapsedSec - state.firstFinishTime >= MULTIPLIER.gateCloseSec
    ) {
      state.gateClosed = true;
      for (const r of state.racers) {
        if (!r.finished) {
          r.finished = true;
          r.timedOut = true;
          r.finishTime = state.raceElapsedSec;
          r.finishOrder = ++state.finishCount;
          r.finishMultiplier = MULTIPLIER.floor;
          r.finalGoodsValue = getBasketValue(r.basket);
          r.finalTotalDue = computeTotalDue(r.finalGoodsValue, r.finishMultiplier);
        }
      }
    }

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
