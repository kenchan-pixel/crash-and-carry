// Complete deterministic race simulation controller: grid countdown, 3 laps,
// shelf pickups, items, spins, EXPRESS lane, multiplier gate, shopping list, and standings.

import { RACERS, MR_STACKLEBY, SIM, MULTIPLIER, CART } from './tuning.js';
import { createSeededRandom } from './seeded-random.js';
import { createBasket, getBasketLoad, getBasketValue, getGoodPrice, getGoodSpec, peekTopItem, popTopItem } from './cart-load.js';
import { createDriftState, applyBoost } from './drift-boost.js';
import { stepCartPhysics, resolveCartToCartBumps } from './cart-handling.js';
import { evaluateExpressLane } from './express-lane.js';
import { createShelfStock, resolveShelfPickups, checkWatermelonPyramid, verifyGoodsConservation } from './shelf-stock.js';
import { createItemWorld, useTopGoodAsItem, stepItemWorld } from './goods-as-items.js';
import { applySingleSpinHit, stepDroppedGoods } from './bump-and-spin.js';
import { createPushState, beginStartPush, stepPushMechanic } from './push-start.js';
import { computeCartUpgradeMods } from './cart-upgrades.js';
import { computeShopperGearMods } from './shopper-gear.js';
import { getStampCardView } from './stamp-card.js';
import {
  computeCheckoutMultiplier,
  computeLiveMultiplierForRacer,
  computeTotalDue,
  sortFinalStandings,
  computeStampsEarned,
} from './time-multiplier.js';
import { computeRivalInput } from './rival-shoppers.js';

const SHOPPING_LISTS = [
  {
    id: 'two-melons',
    label: 'FINISH WITH 2 MELONS',
    check: (racer) => racer.basket.items.filter((i) => i.goodId === 'watermelon').length >= 2,
  },
  {
    id: 'clean-checkout',
    label: 'CLEAN RUN: ZERO SPINS',
    check: (racer) => racer.timesSpun === 0 && racer.finished,
  },
  {
    id: 'big-basket',
    label: 'CARRY $140+ ACROSS LINE',
    check: (racer) => getBasketValue(racer.basket) >= 140,
  },
  {
    id: 'melon-hit',
    label: 'TAG A RIVAL WITH MELON',
    check: (racer) => racer.melonHitsLanded >= 1,
  },
];

const SETTLING_TICKS_PER_STEP = 90;

function createRacerState(spec, slot, gridIndex, upgrades) {
  const cartMods = computeCartUpgradeMods(upgrades);
  const gearMods = computeShopperGearMods(upgrades);
  const aiPushJitter =
    spec.id === 'dash' ? 0.04 : spec.id === 'nan' ? 0.14 : spec.skill >= 0.96 ? 0.07 : 0.10;
  return {
    id: spec.id,
    name: spec.name,
    number: spec.number,
    isPlayer: spec.isPlayer,
    spec,
    gridIndex,
    x: slot.x,
    z: slot.z,
    heading: slot.heading,
    speed: 0,
    trackS: slot.s,
    lateralOffset: slot.lateral,
    totalProgress: -(6.5 + Math.floor(gridIndex / 2) * 4.1),
    lap: 1,
    sector: 0,
    passedHalfway: false,
    liveRank: gridIndex + 1,
    basket: createBasket(cartMods.basketCapacity),
    drift: createDriftState(),
    push: createPushState(),
    cartMods,
    gearMods,
    aiPushJitter,
    shieldActive: false,
    spinTimer: 0,
    spinVisualAngle: 0,
    invulnTimer: 0,
    slowTimer: 0,
    slowFactor: 1.0,
    stuckTimer: 0,
    pickupBounce: 0,
    fullAlertCooldown: 0,
    aiThrowCooldown: 2.5 + gridIndex * 0.4,
    finished: false,
    finishTime: null,
    finishOrder: null,
    finishMultiplier: MULTIPLIER.firstAcross,
    finalGoodsValue: 0,
    finalTotalDue: 0,
    timesSpun: 0,
    melonHitsLanded: 0,
    itemsPickedCount: 0,
    itemsUsedCount: 0,
    itemUseByGood: {},
    unstickCount: 0,
    touchingWall: false,
    timedOut: false, // still in the aisles when the checkout gate closed
    expressStage: 0,
    expressAbandoned: false,
  };
}

export function createRaceSimulation(circuit, options = {}) {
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

  const playerUpgrades = options.upgrades ?? {};
  const rivalUpgrades = {
    wheels: Math.floor((Number(playerUpgrades.wheels) || 0) / 2),
    basket: Math.floor((Number(playerUpgrades.basket) || 0) / 2),
    sneakers: Math.floor((Number(playerUpgrades.sneakers) || 0) / 2),
    gloves: Math.floor((Number(playerUpgrades.gloves) || 0) / 2),
  };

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
  const shoppingList = SHOPPING_LISTS[Math.abs(seed) % SHOPPING_LISTS.length];

  const state = {
    seed,
    circuit,
    totalLaps,
    rng,
    phase: options.startInTitle ? 'title' : 'grid',
    tick: 0,
    gridTimer: SIM.countdownBeeps * SIM.countdownBeepInterval,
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
    playerLaunchBoostUsed: false,
    forkliftStates: (circuit.forkliftCrossings ?? []).map((fl) => ({
      id: fl.id,
      active: false,
      warning: false,
      x: fl.x,
      z: fl.z,
      lateral: -fl.halfWidth - 2.5,
      heading: fl.heading,
    })),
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
      }
      if (state.gridTimer <= 0) {
        state.phase = 'racing';
        state.eventsQueue.push({ type: 'countdown-beep', step: 0, isGo: true });
        for (const r of state.racers) {
          beginStartPush(r.push, r.gearMods);
        }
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
      if (racer.fullAlertCooldown > 0) racer.fullAlertCooldown = Math.max(0, racer.fullAlertCooldown - dt);

      const input = racer.isPlayer
        ? racer.finished
          ? { throttle: 0.25, brake: 0, steer: 0, drift: false, useItem: false }
          : playerInput
        : racer.finished
          ? { throttle: 0.2, brake: 0, steer: 0, drift: false, useItem: false }
          : computeRivalInput(racer, state, circuit, dt);

      // Step push-start / post-spin push-back-on for both player and AI rivals identically
      const pushRes = stepPushMechanic(racer, {
        dt,
        wPressed: racer.isPlayer ? Boolean(input.pushTap) : false,
        wHeld: racer.isPlayer ? input.throttle > 0.2 : true,
        spacePressed: racer.isPlayer ? Boolean(input.hopTap) : false,
        autoPush: racer.isPlayer ? Boolean(input.autoPush) : false,
        aiTimingError: racer.isPlayer ? null : state.rng.range(-racer.aiPushJitter, racer.aiPushJitter),
        load: getBasketLoad(racer.basket),
        gearMods: racer.gearMods,
      });
      if (pushRes.event) {
        state.eventsQueue.push(pushRes.event);
        if (pushRes.event.type === 'push-hop' && pushRes.event.boostDuration > 0) {
          applyBoost(racer.drift, pushRes.event.boostDuration, pushRes.event.boostSpeed);
        }
      }

      const isPushingNow = racer.push.mode === 'pushing' || racer.push.mode === 'vaulting';
      if (input.useItem && !racer.finished && !isPushingNow) {
        const useEv = useTopGoodAsItem(racer, state.itemWorld);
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

      // Sequential 3-sector forward checkpoint validation (blocks reverse lap cheating!)
      const L = circuit.totalLength;
      const ds = circuit.spline.signedDeltaS(prevS, racer.trackS);
      if (ds > 0) {
        if (racer.sector === 0 && racer.trackS >= L * 0.22 && racer.trackS < L * 0.45) {
          racer.sector = 1;
        } else if (racer.sector === 1 && racer.trackS >= L * 0.45 && racer.trackS < L * 0.72) {
          racer.sector = 2;
          racer.passedHalfway = true;
        } else if (racer.sector === 2 && racer.trackS >= L * 0.72 && racer.trackS < L * 0.96) {
          racer.sector = 3;
        }
      }

      const crossedStartForward =
        ds > 0 && prevS > L * 0.78 && racer.trackS < L * 0.22;
      const minValidProgress = racer.lap * L - 80;
      if (crossedStartForward && racer.sector === 3 && racer.totalProgress >= minValidProgress) {
        racer.sector = 0;
        racer.passedHalfway = false;
        if (!racer.finished) {
          if (racer.lap >= state.totalLaps) {
            const distToLine = L - prevS;
            const frac = Math.max(0, Math.min(1, distToLine / Math.max(1e-4, ds)));
            const exactFinishTime = Math.max(0, state.raceElapsedSec - dt + frac * dt);
            tickFinishers.push({ racer, exactFinishTime, distToLine });
          } else {
            racer.lap += 1;
            state.eventsQueue.push({
              type: 'lap-advance',
              racerId: racer.id,
              isPlayer: racer.isPlayer,
              lap: racer.lap,
              isFinalLap: racer.lap === state.totalLaps,
            });
          }
        }
      }
    }

    if (tickFinishers.length > 0) {
      tickFinishers.sort((a, b) =>
        a.exactFinishTime !== b.exactFinishTime
          ? a.exactFinishTime - b.exactFinishTime
          : a.distToLine - b.distToLine
      );
      for (const f of tickFinishers) {
        finishRacer(f.racer, f.exactFinishTime);
      }
    }

    // 2. Cart-to-cart bumps (push apart only, never spin!)
    resolveCartToCartBumps(state.racers);

    // 3. Shelf pickups & watermelon pyramid collapse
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
    const onSpinHit = (target, attackerId, sourceKind) => {
      const ev = applySingleSpinHit(
        target,
        attackerId,
        sourceKind,
        state.droppedGoods,
        circuit,
        state.rng
      );
      if (ev && ev.type === 'spin-hit' && sourceKind === 'watermelon') {
        const atk = state.racers.find((r) => r.id === attackerId);
        if (atk) atk.melonHitsLanded += 1;
      }
      return ev;
    };

    const itemEvs = stepItemWorld(state.itemWorld, state.racers, circuit, dt, onSpinHit);
    state.eventsQueue.push(...itemEvs);

    // 4b. Department hazards: Loading Bay forklifts & Closing Bell descending shutters
    const maxLap = state.racers.reduce((m, r) => Math.max(m, r.lap), 1);
    if (circuit.forkliftCrossings && circuit.forkliftCrossings.length > 0) {
      for (let i = 0; i < circuit.forkliftCrossings.length; i++) {
        const fl = circuit.forkliftCrossings[i];
        const fs = state.forkliftStates[i];
        const enabled = maxLap >= (fl.activeFromLap ?? 1);
        if (!enabled) {
          fs.active = false;
          fs.warning = false;
          continue;
        }
        const period = fl.periodSec ?? 8.0;
        const warn = fl.warnSec ?? 1.5;
        const crossDur = 2.6;
        const t = (state.raceElapsedSec + i * 3.1) % period;
        fs.warning = t < warn;
        fs.active = t >= warn && t < warn + crossDur;
        if (fs.active) {
          const u = (t - warn) / crossDur;
          const span = (fl.halfWidth ?? 7.4) + 2.2;
          const lat = -span + u * span * 2;
          fs.lateral = lat;
          fs.x = fl.x + fl.rightX * lat;
          fs.z = fl.z + fl.rightZ * lat;
          for (const target of state.racers) {
            if (target.finished || target.invulnTimer > 0) continue;
            const dx = target.x - fs.x;
            const dz = target.z - fs.z;
            if (dx * dx + dz * dz <= 2.2 * 2.2) {
              const ev = onSpinHit(target, null, 'forklift');
              if (ev) state.eventsQueue.push(ev);
            }
          }
        } else {
          const restLat = -((fl.halfWidth ?? 7.4) + 2.6);
          fs.lateral = restLat;
          fs.x = fl.x + fl.rightX * restLat;
          fs.z = fl.z + fl.rightZ * restLat;
        }
      }
    }

    if (circuit.shutterGates && circuit.shutterGates.length > 0) {
      for (const [k, cd] of state.shutterCooldowns) {
        if (cd <= dt) state.shutterCooldowns.delete(k);
        else state.shutterCooldowns.set(k, cd - dt);
      }
      for (const gate of circuit.shutterGates) {
        for (const r of state.racers) {
          if (r.finished) continue;
          const lapIdx = Math.min(2, Math.max(0, r.lap - 1));
          const maxSafeLoad = gate.loadThresholds?.[lapIdx] ?? 25;
          if (getBasketLoad(r.basket) <= maxSafeLoad) continue;
          const cdKey = `${gate.id}:${r.id}`;
          if (state.shutterCooldowns.has(cdKey)) continue;
          const distS = Math.abs(circuit.spline.signedDeltaS(r.trackS, gate.s));
          if (distS < 1.9 && Math.abs(r.lateralOffset) <= (gate.halfWidth ?? 7.4) + 0.5) {
            state.shutterCooldowns.set(cdKey, 3.5);
            const scraped = popTopItem(r.basket);
            if (scraped) {
              state.droppedGoods.push({
                uid: scraped.uid,
                goodId: scraped.goodId,
                golden: scraped.golden,
                x: r.x - Math.sin(r.heading) * 1.6,
                z: r.z - Math.cos(r.heading) * 1.6,
                vx: -Math.sin(r.heading) * 2.5,
                vz: -Math.cos(r.heading) * 2.5,
                pickupDelay: 0.7,
                rollingHazardTimer: 0,
                ownerId: r.id,
                source: 'shutter',
              });
              state.eventsQueue.push({
                type: 'shutter-scrape',
                racerId: r.id,
                isPlayer: r.isPlayer,
                goodId: scraped.goodId,
                x: r.x,
                z: r.z,
              });
            }
          }
        }
      }
    }

    // 5. Floor-scattered dropped goods
    const dropEvs = stepDroppedGoods(
      state.droppedGoods,
      state.racers,
      circuit,
      dt,
      (victim) => onSpinHit(victim, null, 'pyramid-melon')
    );
    state.eventsQueue.push(...dropEvs);

    houseRules?.afterTick?.(state);
    updateRankings();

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

  function getHudSnapshot() {
    const p = state.player;
    const goodsValue = getBasketValue(p.basket);
    const mult = computeLiveMultiplierForRacer(p, state.firstFinishTime, state.raceElapsedSec);
    const totalDue = computeTotalDue(goodsValue, mult);
    const top = peekTopItem(p.basket);

    // Gap to leader (or ahead racer if leading)
    const leader = state.racers.find((r) => r.liveRank === 1) ?? p;
    const second = state.racers.find((r) => r.liveRank === 2) ?? p;
    let gapText = 'LEADER';
    if (p.liveRank === 1) {
      const leadSec = Math.max(0, (p.totalProgress - second.totalProgress) / 21);
      gapText = `-${leadSec.toFixed(1)}S AHEAD`;
    } else {
      const behindSec = Math.max(0, (leader.totalProgress - p.totalProgress) / 21);
      gapText = `+${behindSec.toFixed(1)}S`;
    }

    let countdownText = '';
    if (state.phase === 'grid') {
      const stepNum = Math.ceil(Math.max(0, state.gridTimer) / SIM.countdownBeepInterval);
      countdownText = stepNum > 0 ? `DOORS OPEN IN ${stepNum}` : 'DOORS OPEN!';
    }

    let displayRank = p.liveRank;
    if (state.phase === 'finished') {
      const sorted = rankStandings((r) => ({
        id: r.id,
        totalDue: r.finalTotalDue,
        finishTime: r.finishTime,
        goodsValue: r.finalGoodsValue,
      }));
      const idx = sorted.findIndex((r) => r.id === p.id);
      if (idx >= 0) displayRank = idx + 1;
    }

    let pushPrompt = null;
    if (state.phase === 'racing' && (p.push.mode === 'pushing' || p.push.mode === 'vaulting')) {
      const clampedStep = Math.min(p.push.totalSteps, p.push.stepIndex + 1);
      const progress = Math.max(0, Math.min(1, 1 - p.push.beatTimer / Math.max(0.1, p.push.stepInterval)));
      pushPrompt = {
        step: clampedStep,
        totalSteps: p.push.totalSteps,
        isHopStep: clampedStep === p.push.totalSteps,
        progress,
        feedback: p.push.lastFeedbackTimer > 0 ? p.push.lastFeedback : '',
      };
    }

    return {
      lap: p.lap,
      totalLaps: state.totalLaps,
      rank: displayRank,
      racerCount: state.racers.length,
      trackName: circuit.name,
      gapText,
      goodsValue,
      multiplier: mult,
      multiplierDropping: state.firstFinishTime !== null && !p.finished,
      totalDue,
      load: getBasketLoad(p.basket),
      loadCap: p.basket.capacity,
      nextItem: top,
      shieldActive: p.shieldActive,
      speed: Math.round(Math.max(0, p.speed)),
      phase: state.phase,
      countdownText,
      pushPrompt,
      broadcastText:
        p.lap === state.totalLaps
          ? 'EVERYTHING MUST GO FAST'
          : `8 SHOPPERS · 7 GOODS · ${circuit.name} · 3 LAPS`,
      shoppingList: {
        label: state.shoppingList.label,
        done: state.shoppingList.check(p),
      },
      ...houseRules?.hudFields?.(state),
    };
  }

  function rankStandings(toRow) {
    return houseRules?.standings?.(state, toRow) ?? sortFinalStandings(state.racers.map(toRow));
  }

  function getReceiptData(progressBefore = { totalStamps: 0 }) {
    const sorted = rankStandings((r) => ({
      id: r.id,
      name: r.name,
      number: r.number,
      isPlayer: r.isPlayer,
      goodsValue: r.finalGoodsValue,
      multiplier: r.finishMultiplier,
      totalDue: r.finalTotalDue,
      finishTime: r.finishTime,
      finishOrder: r.finishOrder,
    }));
    const standings = sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
    const playerStanding = standings.find((s) => s.isPlayer) ?? standings[0];
    // Stamps and the shopping list are for shoppers who reach the checkout.
    const { timedOut } = state.player;
    const shoppingListDone = !timedOut && !state.player.outAfterLap && state.shoppingList.check(state.player);
    const stampsEarned = timedOut ? 0 : computeStampsEarned(playerStanding.totalDue, shoppingListDone);
    const totalStamps = (progressBefore.totalStamps ?? 0) + stampsEarned;
    const stampView = getStampCardView({
      ...progressBefore,
      totalStamps,
    });
    const rem = 6 - (stampView.unspent % 6 || 6);
    const nextUpgradeHint =
      stampView.readyCount > 0
        ? 'UPGRADE READY — PICK BELOW!'
        : `${rem} ${rem === 1 ? 'STAMP' : 'STAMPS'} TO UPGRADE`;

    return {
      rank: playerStanding.rank,
      finishOrder: state.player.finishOrder ?? 1,
      racerName: state.player.name,
      circuitName: circuit.name,
      items: state.player.basket.items.map((it) => ({
        goodId: it.goodId,
        label: it.golden ? `GOLD ${getGoodSpec(it.goodId).label}` : getGoodSpec(it.goodId).label,
        golden: it.golden,
        price: getGoodPrice(it),
      })),
      goodsValue: playerStanding.goodsValue,
      multiplier: playerStanding.multiplier,
      multiplierLabel:
        timedOut ? 'CHECKOUT CLOSED' : state.player.finishOrder === 1 ? 'FIRST ACROSS' : 'CHECKOUT CLOCK',
      timedOut,
      totalDue: playerStanding.totalDue,
      standings,
      stampsEarned,
      totalStamps,
      spentStamps: stampView.spentStamps,
      upgradeReady: stampView.readyCount > 0,
      upgrades: stampView.upgrades,
      nextUpgradeHint,
      shoppingListLabel: state.shoppingList.label,
      shoppingListDone,
      ...houseRules?.receiptFields?.(state),
    };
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
    getHudSnapshot,
    getReceiptData,
    checkConservation,
  };
}
