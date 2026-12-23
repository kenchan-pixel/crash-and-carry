import test from 'node:test';
import assert from 'node:assert/strict';

import { CART, RACERS, SIM, EXPRESS_LANE } from '../game/src/tuning.js';
import { createFreshHallCircuit } from '../game/src/circuits/01-fresh-hall.js';
import { createCircuit } from '../game/src/circuits/index.js';
import { CUP_SCHEDULE, createCupState, getCurrentCupEvent, recordCupRaceResult } from '../game/src/cup-progress.js';
import { createEmptyAlbum, recordAlbumEvent, getAlbumSummary } from '../game/src/goods-album.js';
import { createItemWorld, useTopGoodAsItem, stepItemWorld } from '../game/src/goods-as-items.js';
import {
  createBasket,
  pushBasketItem,
  getBasketLoad,
  getBasketValue,
  computeLoadPerformance,
} from '../game/src/cart-load.js';
import { createSeededRandom } from '../game/src/seeded-random.js';
import { applySingleSpinHit } from '../game/src/bump-and-spin.js';
import {
  computeCheckoutMultiplier,
  computeTotalDue,
  sortFinalStandings,
  computeStampsEarned,
} from '../game/src/time-multiplier.js';
import { evaluateExpressLane } from '../game/src/express-lane.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { UPGRADE_SPECS, applyStampUpgrade, getStampCardView } from '../game/src/stamp-card.js';
import { computeCartUpgradeMods } from '../game/src/cart-upgrades.js';
import { computeShopperGearMods } from '../game/src/shopper-gear.js';

test('a basket holds 20 load, and every bit of it costs speed', () => {
  const basket = createBasket(CART.loadCap);
  assert.equal(getBasketLoad(basket), 0);

  // Add 3 TVs (18 load) + 1 Oil (2 load) = 20 load
  assert.equal(pushBasketItem(basket, { uid: 'a', goodId: 'tv' }), true);
  assert.equal(pushBasketItem(basket, { uid: 'b', goodId: 'tv' }), true);
  assert.equal(pushBasketItem(basket, { uid: 'c', goodId: 'tv' }), true);
  assert.equal(pushBasketItem(basket, { uid: 'd', goodId: 'oil' }), true);
  assert.equal(getBasketLoad(basket), 20);
  assert.equal(getBasketValue(basket), 288);

  // Overflow item rejected cleanly
  assert.equal(pushBasketItem(basket, { uid: 'e', goodId: 'tp' }), false);
  assert.equal(getBasketLoad(basket), 20);

  const emptyPerf = computeLoadPerformance(0);
  const fullPerf = computeLoadPerformance(20);
  assert.equal(emptyPerf.zeroToTopSec, 1.6);
  assert.ok(Math.abs(fullPerf.zeroToTopSec - 3.2) < 1e-9);
  assert.equal(emptyPerf.topSpeed, 30);
  assert.ok(Math.abs(fullPerf.topSpeed - 23) < 1e-9);
});

test('three consecutive watermelons spin target exactly once and TV shield blocks hit', () => {
  const circuit = createFreshHallCircuit();
  const sim = createRaceSimulation(circuit, { seed: 42 });
  const target = sim.state.player;
  pushBasketItem(target.basket, { uid: 'g1', goodId: 'watermelon' });
  pushBasketItem(target.basket, { uid: 'g2', goodId: 'soda' });

  const rng = createSeededRandom(99);
  const hit1 = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);
  const hit2 = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);
  const hit3 = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);

  assert.equal(hit1?.type, 'spin-hit');
  assert.equal(hit2, null);
  assert.equal(hit3, null);
  assert.equal(target.timesSpun, 1);
  assert.ok(sim.state.droppedGoods.length >= 1);

  // Shield absorption test
  target.spinTimer = 0;
  target.invulnTimer = 0;
  target.shieldActive = true;
  const blocked = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);
  assert.equal(blocked?.type, 'shield-block');
  assert.equal(target.shieldActive, false);
  assert.equal(target.timesSpun, 1);
});

test('checkout multiplier & TOTAL DUE scoring + tie-break', () => {
  assert.equal(computeCheckoutMultiplier(0, true), 5);
  assert.equal(computeCheckoutMultiplier(0, false), 3);
  assert.equal(computeCheckoutMultiplier(1.0, false), 2.5);
  assert.equal(computeCheckoutMultiplier(2.0, false), 2.0);
  assert.equal(computeCheckoutMultiplier(10.0, false), 1.0);
  assert.equal(computeTotalDue(0, 5), 0);
  assert.equal(computeTotalDue(191, 5), 955);

  const sorted = sortFinalStandings([
    { id: 'late', totalDue: 300, finishTime: 108, goodsValue: 150 },
    { id: 'early', totalDue: 300, finishTime: 102, goodsValue: 100 },
  ]);
  assert.equal(sorted[0].id, 'early');
  assert.equal(computeStampsEarned(520, true), 4);
  assert.equal(computeStampsEarned(260, false), 2);
});

test('EXPRESS lane admits <=8 load and blocks >8 load', () => {
  const circuit = createFreshHallCircuit();
  const sim = createRaceSimulation(circuit, { seed: 7 });
  const r = sim.state.player;
  r.x = circuit.expressLane.gatePos.x;
  r.z = circuit.expressLane.gatePos.z;

  // Empty cart passes cleanly
  const pass = evaluateExpressLane(r, circuit);
  assert.equal(pass.inExpress, true);
  assert.equal(pass.hitBarrier, false);

  // Overweight cart (>8) hits barrier
  pushBasketItem(r.basket, { uid: 'tv1', goodId: 'tv' }); // 6
  pushBasketItem(r.basket, { uid: 'm1', goodId: 'watermelon' }); // +4 = 10 > 8
  assert.ok(getBasketLoad(r.basket) > EXPRESS_LANE.maxLoad);
  r.x = circuit.expressLane.gatePos.x;
  r.z = circuit.expressLane.gatePos.z;
  const blocked = evaluateExpressLane(r, circuit);
  assert.equal(blocked.hitBarrier, true);
  assert.equal(blocked.inExpress, false);
});

test('deterministic 2-run simulation matches identically and conserves every good', () => {
  const runOnce = () => {
    const circuit = createFreshHallCircuit();
    const sim = createRaceSimulation(circuit, { seed: 1977 });
    const driver = createScriptedInputProvider('cover');
    for (let i = 0; i < 1800; i++) {
      sim.step(driver(sim), SIM.fixedDt);
    }
    const cons = sim.checkConservation();
    assert.equal(cons.balanced, true, `Conservation mismatch: ${JSON.stringify(cons)}`);
    return {
      px: sim.state.player.x,
      pz: sim.state.player.z,
      ps: sim.state.player.speed,
      load: getBasketLoad(sim.state.player.basket),
      val: getBasketValue(sim.state.player.basket),
      rivals: sim.state.racers.map((r) => [r.id, Math.round(r.x * 100), Math.round(r.z * 100)]),
    };
  };

  const a = runOnce();
  const b = runOnce();
  assert.deepEqual(a, b);
});

test('three laps of Fresh Hall are run in one to two minutes, by winners of every kind', () => {
  const circuit = createFreshHallCircuit();
  assert.ok(
    circuit.totalLength >= 670 && circuit.totalLength <= 710,
    `Fresh Hall length ${circuit.totalLength} out of expected ~690m range`
  );

  const winners = new Set();
  for (let s = 1; s <= 6; s++) {
    const sim = createRaceSimulation(circuit, { seed: 1000 + s * 37 });
    const driver = createScriptedInputProvider(s % 2 === 0 ? 'cover' : 'finish');
    let ticks = 0;
    while (sim.state.phase !== 'finished' && ticks < 10800) {
      sim.step(driver(sim), SIM.fixedDt);
      ticks++;
    }
    assert.equal(sim.state.phase, 'finished', `Race seed ${s} did not finish within 180s`);
    assert.ok(
      sim.state.raceElapsedSec >= 58 && sim.state.raceElapsedSec <= 120,
      `Race time ${sim.state.raceElapsedSec.toFixed(1)}s out of sane 3-lap bounds`
    );
    const cons = sim.checkConservation();
    assert.equal(cons.balanced, true);
    const receipt = sim.getReceiptData();
    assert.equal(receipt.standings.length, 8);
    winners.add(receipt.standings[0].id);
  }
  assert.ok(winners.size >= 2, `Expected multiple winners across 6 seeds, got ${[...winners]}`);
});

test('regression B1: reversing to 67% and returning to start does NOT advance lap', () => {
  const circuit = createFreshHallCircuit();
  const sim = createRaceSimulation(circuit, { seed: 2026 });
  // Advance past countdown into racing
  for (let i = 0; i < 210; i++) {
    sim.step({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false }, SIM.fixedDt);
  }
  assert.equal(sim.state.phase, 'racing');
  const p = sim.state.player;
  const L = circuit.totalLength;
  // Simulate reversing backward through 0 -> 0.85 -> 0.65 then driving forward to start
  for (const sFrac of [0.95, 0.80, 0.66, 0.82, 0.96, 0.03]) {
    const pt = circuit.spline.sampleAtS(sFrac * L);
    p.x = pt.x;
    p.z = pt.z;
    p.heading = pt.heading;
    p.speed = sFrac === 0.03 ? 12 : -6;
    sim.step({ throttle: sFrac === 0.03 ? 1 : 0, brake: sFrac === 0.03 ? 0 : 1, steer: 0, drift: false, useItem: false }, SIM.fixedDt);
  }
  assert.equal(p.lap, 1, 'Reverse lap shortcut must never increment lap');
});

test('regression B2: same-tick finish awards x5 to truly closer sub-tick crosser regardless of array order', () => {
  const circuit = createFreshHallCircuit();
  const sim = createRaceSimulation(circuit, { seed: 2026 });
  sim.state.phase = 'racing';
  sim.state.raceElapsedSec = 90.0;
  const L = circuit.totalLength;

  const dash = sim.state.racers.find((r) => r.id === 'dash');
  const kit = sim.state.player;
  assert.ok(sim.state.racers.indexOf(dash) < sim.state.racers.indexOf(kit));

  // Place Kit closer to finish line (0.03m away) and Dash further (0.27m away), same speed 24 m/s
  const ptKit = circuit.spline.sampleAtS(L - 0.03);
  const ptDash = circuit.spline.sampleAtS(L - 0.27);
  for (const [r, pt, lat] of [
    [kit, ptKit, -2.5],
    [dash, ptDash, 2.5],
  ]) {
    r.lap = 3;
    r.sector = 3;
    r.passedHalfway = true;
    r.totalProgress = 3 * L - 1;
    r.x = pt.x + pt.rightX * lat;
    r.z = pt.z + pt.rightZ * lat;
    r.trackS = pt.s;
    r.heading = pt.heading;
    r.speed = 24;
    pushBasketItem(r.basket, { uid: `fin-${r.id}`, goodId: 'watermelon' });
  }

  sim.step({ throttle: 1, brake: 0, steer: 0, drift: false, useItem: false }, SIM.fixedDt);
  assert.equal(kit.finishOrder, 1, 'Kit crossed first sub-tick and must get finishOrder 1');
  assert.equal(kit.finishMultiplier, 5, 'Kit must receive x5 multiplier');
  assert.equal(dash.finishOrder, 2, 'Dash crossed second sub-tick and must get finishOrder 2');
  assert.equal(dash.finishMultiplier, 3, 'Dash must receive x3 multiplier');
});

test('regression I4: Oil slick and TP trail TV shield-block events include isPlayer flag', () => {
  const circuit = createFreshHallCircuit();
  const sim = createRaceSimulation(circuit, { seed: 77 });
  sim.state.phase = 'racing';
  const p = sim.state.player;
  const dash = sim.state.racers.find((r) => r.id === 'dash');

  // Oil slick hitting shielded player
  p.shieldActive = true;
  sim.state.itemWorld.slicks.push({
    uid: 'oil-test',
    kind: 'oil',
    ownerId: dash.id,
    x: p.x,
    z: p.z,
    radius: 2.0,
    ttl: 10,
    graceTimer: 0,
    hitIds: new Set(),
  });
  let evs = sim.step({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false }, SIM.fixedDt);
  const oilBlock = evs.find((e) => e.type === 'shield-block' && e.racerId === p.id);
  assert.equal(oilBlock?.isPlayer, true);

  // TP trail hitting shielded player
  p.shieldActive = true;
  const fx = Math.sin(dash.heading);
  const fz = Math.cos(dash.heading);
  p.x = dash.x - fx * 4.2;
  p.z = dash.z - fz * 4.2;
  sim.state.itemWorld.trails.push({
    uid: 'tp-test',
    kind: 'tp',
    ownerId: dash.id,
    ttl: 3.0,
    hitIds: new Set(),
  });
  evs = sim.step({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false }, SIM.fixedDt);
  const tpBlock = evs.find((e) => e.type === 'shield-block' && e.racerId === p.id);
  assert.equal(tpBlock?.isPlayer, true);
});

test('stamp card spends 6 stamps per upgrade, and every level gives more than the one before', () => {
  let prog = { totalStamps: 7, spentStamps: 0, upgrades: { wheels: 0, basket: 0, sneakers: 0, gloves: 0 } };
  const view1 = getStampCardView(prog);
  assert.equal(view1.readyCount, 1);

  const res = applyStampUpgrade(prog, 'basket');
  assert.equal(res.ok, true);
  assert.equal(res.newLevel, 1);
  assert.equal(res.progress.spentStamps, 6);

  // Second upgrade refused with only 1 unspent stamp left
  const res2 = applyStampUpgrade(res.progress, 'wheels');
  assert.equal(res2.ok, false);
  assert.equal(res2.reason, 'insufficient-stamps');

  const strengthOf = (slot, level) => {
    const cart = computeCartUpgradeMods({ [slot]: level });
    const gear = computeShopperGearMods({ [slot]: level });
    return cart.cornerTurnMult + cart.driftChargeMult + cart.basketCapacity + cart.pickupReach - cart.spinSec - cart.spillLoad + gear.topSpeedMult + gear.sodaMult;
  };
  for (const slot of Object.keys(UPGRADE_SPECS)) {
    for (const level of [1, 2, 3]) {
      assert.ok(strengthOf(slot, level) > strengthOf(slot, level - 1), `${slot} ${level}`);
      assert.notEqual(UPGRADE_SPECS[slot].gives(level), UPGRADE_SPECS[slot].gives(level - 1));
    }
  }
});

test('only a good thrown by somebody else knocks goods out of a cart', () => {
  const circuit = createCircuit('fresh-hall');
  const lost = (attackerId, sourceKind, upgrades) => {
    const sim = createRaceSimulation(circuit, { seed: 3, upgrades });
    const { player } = sim.state;
    for (let i = 0; i < 6; i++) player.basket.items.push({ uid: `t${i}`, goodId: 'tp', golden: false });
    applySingleSpinHit(player, attackerId, sourceKind, sim.state.droppedGoods, circuit, createSeededRandom(1));
    assert.ok(player.spinTimer > 0);
    return 6 - player.basket.items.length;
  };
  assert.ok(lost('olga', 'watermelon') > 0);
  assert.equal(lost(null, 'forklift'), 0);
  assert.equal(lost('kit', 'watermelon'), 0);
  assert.equal(lost('olga', 'watermelon', { bumper: 3 }), 0);
});

test('whichever shopper is driven, all eight start and the driver starts last', () => {
  const circuit = createCircuit('fresh-hall');
  for (const { id } of RACERS) {
    const { state } = createRaceSimulation(circuit, { seed: 3, playerId: id });
    assert.equal(state.player.id, id);
    assert.equal(state.racers.at(-1).id, id);
    assert.equal(new Set(state.racers.map((racer) => racer.id)).size, 8);
    assert.equal(state.racers.filter((racer) => racer.isPlayer).length, 1);
  }
  const final = createRaceSimulation(circuit, { seed: 3, playerId: 'dash', managerBoss: true }).state;
  assert.deepEqual([final.racers[0].id, final.player.id], ['stackleby', 'dash']);
});

test('all 4 departments + reversed Fresh Hall run cleanly with goods conservation and zero NaNs', () => {
  const configs = [
    ['fresh-hall', false],
    ['frozen-vault', false],
    ['loading-bay', false],
    ['fresh-hall', true],
    ['closing-bell', false],
  ];
  for (const [id, reverse] of configs) {
    const circuit = createCircuit(id, { reverse });
    assert.ok(circuit.totalLength >= 550 && circuit.totalLength <= 920, `${id} length=${circuit.totalLength}`);
    assert.equal(circuit.gridSlots.length, 8);
    const sim = createRaceSimulation(circuit, {
      seed: 1977,
      totalLaps: 1,
      managerBoss: id === 'closing-bell',
    });
    sim.startRace();
    const provider = createScriptedInputProvider('finish');
    let ticks = 0;
    while (sim.state.phase !== 'finished' && ticks < 5200) {
      sim.step(provider(sim), SIM.fixedDt);
      ticks += 1;
    }
    assert.equal(sim.state.phase, 'finished', `${id} rev=${reverse} must finish 1 lap`);
    const cons = sim.checkConservation();
    assert.equal(cons.balanced, true, `${id} rev=${reverse} goods must be conserved`);
    for (const r of sim.state.racers) {
      assert.ok(Number.isFinite(r.x) && Number.isFinite(r.z), `${id} finite coords`);
    }
    if (id === 'closing-bell') {
      assert.ok(sim.state.racers.some((r) => r.id === 'stackleby'), 'Closing Bell boss must spawn Mr Stackleby');
    }
  }
});

test('5-race Cup progresses through all 5 schedules & Goods Album tracks 24 cards', () => {
  let cup = { ...createCupState(), active: true };
  for (let i = 0; i < CUP_SCHEDULE.length; i++) {
    const ev = getCurrentCupEvent(cup);
    assert.equal(ev.index, i);
    const fakeStandings = [
      { id: 'kit', name: 'KIT', number: 7, isPlayer: true, totalDue: 600 + i * 10 },
      { id: i === 4 ? 'stackleby' : 'dash', name: i === 4 ? 'MR STACKLEBY' : 'DASH', number: i === 4 ? 99 : 1, isPlayer: false, totalDue: 450 },
    ];
    const res = recordCupRaceResult(cup, fakeStandings);
    cup = res.cupState;
  }
  assert.equal(cup.completedRaces, 5);
  assert.equal(cup.finished, true);
  assert.equal(cup.points.kit, 50);
  assert.equal(cup.points.stackleby, 7);

  let album = createEmptyAlbum();
  let r1 = recordAlbumEvent(album, 'turkey', 'golden');
  assert.equal(r1.newlyUnlocked, true);
  let r2 = recordAlbumEvent(r1.album, 'turkey', 'golden');
  assert.equal(r2.newlyUnlocked, false);
  let r3 = recordAlbumEvent(r2.album, 'flour', 'hit');
  const sum = getAlbumSummary(r3.album);
  assert.equal(sum.totalCount, 24);
  assert.equal(sum.unlockedCount, 2);
});

test('2nd-edition goods: Frozen Turkey pierces 2 racers and Flour Sack slows rival', () => {
  const circuit = createCircuit('frozen-vault');
  const world = createItemWorld();
  const shooter = {
    id: 'kit',
    isPlayer: true,
    x: 0,
    z: 0,
    heading: 0,
    speed: 15,
    finished: false,
    spinTimer: 0,
    itemsUsedCount: 0,
    basket: createBasket(),
  };
  pushBasketItem(shooter.basket, { uid: 'fl1', goodId: 'flour', golden: false });
  pushBasketItem(shooter.basket, { uid: 'tk1', goodId: 'turkey', golden: false });

  // Throw Turkey first (top of stack) -> pierces TWO racers in a line!
  const useTk = useTopGoodAsItem(shooter, world);
  assert.equal(useTk.goodId, 'turkey');
  const hits = [];
  const t1 = { id: 'a', isPlayer: false, x: 0, z: 3.0, finished: false, invulnTimer: 0 };
  const t2 = { id: 'b', isPlayer: false, x: 0, z: 6.0, finished: false, invulnTimer: 0 };
  for (let i = 0; i < 30; i++) {
    stepItemWorld(world, [shooter, t1, t2], circuit, SIM.fixedDt, (victim, attacker, kind) => {
      hits.push({ victim: victim.id, attacker, kind });
      return { type: 'spin-hit', racerId: victim.id };
    });
  }
  assert.equal(hits.length, 2, 'Frozen turkey must pierce and spin two racers');
  assert.equal(hits[0].kind, 'turkey');

  // Drop Flour Sack -> slows rival entering cloud
  const useFl = useTopGoodAsItem(shooter, world);
  assert.equal(useFl.goodId, 'flour');
  const rival = { id: 'c', isPlayer: false, x: 0, z: -2.6, finished: false, invulnTimer: 0, shieldActive: false, slowTimer: 0, slowFactor: 1 };
  const flEvs = stepItemWorld(world, [shooter, rival], circuit, SIM.fixedDt, () => null);
  assert.ok(flEvs.some((e) => e.type === 'flour-cloud' && e.racerId === 'c'));
  assert.ok(rival.slowTimer > 0 && rival.slowFactor < 1);
});

test('a shopper still in the aisles when the gate closes gets no stamps, list or crossing', () => {
  const sim = createRaceSimulation(createFreshHallCircuit(), { seed: 2045 });
  for (let i = 0; i < 60 * 240 && sim.state.phase !== 'finished'; i++) sim.step({}, SIM.fixedDt);
  assert.equal(sim.state.phase, 'finished');
  assert.equal(sim.state.player.timedOut, true);
  const receipt = sim.getReceiptData({ totalStamps: 4 });
  assert.equal(receipt.timedOut, true);
  assert.equal(receipt.stampsEarned, 0);
  assert.equal(receipt.totalStamps, 4);
  assert.equal(receipt.shoppingListDone, false);
  assert.ok(sim.state.racers.some((r) => !r.isPlayer && !r.timedOut), 'rivals did reach the checkout');
});
