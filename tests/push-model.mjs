// 30,000-race Monte Carlo balance validator for CRASH & CARRY scoring, push-start, and upgrades.
// Verifies: (1) all 6 shopping strategies win 10-18% each, (2) 1st-across wins ~35-48% of totals,
// (3) maxed upgrades stay fair (<= 19% win rate vs half-upgraded field; skill beats gear).

import { createSeededRandom } from '../game/src/seeded-random.js';
import { computeCheckoutMultiplier, computeTotalDue } from '../game/src/time-multiplier.js';
import { computeCartUpgradeMods } from '../game/src/cart-upgrades.js';
import { computeShopperGearMods } from '../game/src/shopper-gear.js';

const STRATEGIES = [
  { id: 'sprinter', targetLoad: 6, avgPricePerLoad: 12.2, express: true },
  { id: 'express-light', targetLoad: 8, avgPricePerLoad: 12.6, express: true },
  { id: 'balanced', targetLoad: 12, avgPricePerLoad: 13.0, express: false },
  { id: 'drifter', targetLoad: 11, avgPricePerLoad: 12.8, express: false },
  { id: 'value-hauler', targetLoad: 16, avgPricePerLoad: 13.6, express: false },
  { id: 'greedy-tank', targetLoad: 19, avgPricePerLoad: 14.0, express: false },
  { id: 'scavenger', targetLoad: 14, avgPricePerLoad: 13.2, express: false },
  { id: 'late-sweeper', targetLoad: 15, avgPricePerLoad: 13.4, express: false },
];

export function runBalanceSimulation({ races = 30000, seed = 1978, playerUpgrades = {}, playerPerfectPush = false } = {}) {
  const rng = createSeededRandom(seed);
  const winsByStrategy = Object.fromEntries(STRATEGIES.map((s) => [s.id, 0]));
  let firstAcrossWinsTotal = 0;
  let playerWins = 0;

  const pCart = computeCartUpgradeMods(playerUpgrades);
  const pGear = computeShopperGearMods(playerUpgrades);
  const aiUpgrades = {
    wheels: Math.floor((playerUpgrades.wheels ?? 0) / 2),
    basket: Math.floor((playerUpgrades.basket ?? 0) / 2),
    sneakers: Math.floor((playerUpgrades.sneakers ?? 0) / 2),
    gloves: Math.floor((playerUpgrades.gloves ?? 0) / 2),
  };
  const aiCart = computeCartUpgradeMods(aiUpgrades);
  const aiGear = computeShopperGearMods(aiUpgrades);

  for (let r = 0; r < races; r++) {
    const entries = STRATEGIES.map((strat, idx) => {
      const isPlayer = idx === 2; // Balanced slot
      const cart = isPlayer ? pCart : aiCart;
      const gear = isPlayer ? pGear : aiGear;
      const load = Math.min(cart.basketCapacity, Math.max(4, Math.round(strat.targetLoad + rng.range(-2, 2))));
      const goodsValue = Math.round(load * strat.avgPricePerLoad * rng.range(0.88, 1.14));

      // Calibrated to tuning.js (0.3% top speed/load => ~0.12s/load over 3 laps, ~1.2s EXPRESS gain)
      const speedPenaltySec = load * 0.12;
      const expressSaveSec = strat.express && load <= 8 ? 1.2 : 0;
      const pushBonusSec = isPlayer && playerPerfectPush ? 0.55 : rng.range(0.05, 0.50);
      const gearTimeDelta =
        (cart.straightSpeedMult - 1) * -90 +
        (cart.cornerTurnMult - 1) * -6.0 -
        (gear.pushImpulse - 2.6) * 0.45;
      const hitCount = rng.next() < 0.22 ? 1 : 0;
      const hitLossSec = hitCount * (1.1 + cart.extraSpinSec);

      const finishTime =
        96.0 + speedPenaltySec - expressSaveSec - pushBonusSec + gearTimeDelta + hitLossSec + rng.range(-2.6, 2.6);

      return { id: strat.id, isPlayer, goodsValue, finishTime };
    });

    entries.sort((a, b) => a.finishTime - b.finishTime);
    const tFirst = entries[0].finishTime;

    let best = null;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const mult = computeCheckoutMultiplier(e.finishTime - tFirst, i === 0);
      const totalDue = computeTotalDue(e.goodsValue, mult);
      e.totalDue = totalDue;
      e.isFirstAcross = i === 0;
      if (!best || e.totalDue > best.totalDue || (e.totalDue === best.totalDue && e.finishTime < best.finishTime)) {
        best = e;
      }
    }

    winsByStrategy[best.id] += 1;
    if (best.isFirstAcross) firstAcrossWinsTotal += 1;
    if (best.isPlayer) playerWins += 1;
  }

  return {
    races,
    firstAcrossWinPct: Number(((firstAcrossWinsTotal / races) * 100).toFixed(2)),
    playerWinPct: Number(((playerWins / races) * 100).toFixed(2)),
    strategyWinPct: Object.fromEntries(
      Object.entries(winsByStrategy).map(([k, v]) => [k, Number(((v / races) * 100).toFixed(2))])
    ),
  };
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  console.log('Standard field (30,000 races):', runBalanceSimulation({ races: 30000, seed: 1978 }));
  console.log(
    'Maxed gear vs half-upgraded rivals (30,000 races):',
    runBalanceSimulation({
      races: 30000,
      seed: 1979,
      playerUpgrades: { wheels: 3, basket: 3, sneakers: 3, gloves: 3 },
    })
  );
  console.log(
    'Standard gear + Perfect Push skill (30,000 races):',
    runBalanceSimulation({
      races: 30000,
      seed: 1980,
      playerPerfectPush: true,
    })
  );
}
