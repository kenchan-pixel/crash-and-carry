// Repeatable balance report: 4 circuits x 2 directions x N seeds, player driven by the
// scripted 'finish' provider (with on-beat push taps). Prints winners, first-across win rate,
// automatic unstick resets, lap/finish times and rival item use per circuit direction.
//
// Usage: node tests/race-balance.mjs [seedCount=20] [firstSeed=1977] [--json]
//        node tests/race-balance.mjs [seedCount=30] --upgrades   win rate stock vs fully upgraded, and part by part

import { SIM } from '../game/src/tuning.js';
import { createCircuit } from '../game/src/circuits/index.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { MAX_UPGRADE_LEVEL, UPGRADE_SPECS } from '../game/src/stamp-card.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const asJson = process.argv.includes('--json');
const SEED_COUNT = Number(args[0] ?? 20);
const FIRST_SEED = Number(args[1] ?? 1977);
const CIRCUITS = ['fresh-hall', 'frozen-vault', 'loading-bay', 'closing-bell'];

export function runBalancedRace(circuitId, reverse, seed, { upgrades, driver = 'finish' } = {}) {
  const circuit = createCircuit(circuitId, { reverse });
  const sim = createRaceSimulation(circuit, { seed, upgrades });
  sim.startRace();
  const provider = createScriptedInputProvider(driver);
  const itemUse = {};
  const hits = { melonHits: 0, spins: 0 };
  let ticks = 0;
  let playerFinishSec = null;
  let completeMs = 0;
  while (sim.state.phase !== 'finished' && ticks < 60 * 240) {
    const p = sim.state.player;
    const input = provider(sim);
    const t0 = performance.now();
    const evs = sim.step(input, SIM.fixedDt);
    const t1 = performance.now();
    for (const ev of evs) {
      if (ev.type === 'item-used' && !ev.isPlayer) itemUse[ev.goodId] = (itemUse[ev.goodId] ?? 0) + 1;
      if (ev.type === 'spin-hit') hits.spins += 1;
      if (ev.type === 'race-complete') completeMs = t1 - t0;
    }
    if (p.finished && playerFinishSec === null) playerFinishSec = p.finishTime;
    ticks += 1;
  }
  // Items used during the post-finish fast-forward are only visible through racer counters
  if (sim.state.racers.some((r) => r.itemUseByGood)) {
    for (const k of Object.keys(itemUse)) delete itemUse[k];
    for (const r of sim.state.racers) {
      if (r.isPlayer) continue;
      for (const [k, v] of Object.entries(r.itemUseByGood ?? {})) itemUse[k] = (itemUse[k] ?? 0) + v;
    }
  }
  const receipt = sim.getReceiptData();
  const firstAcross = sim.state.racers.find((r) => r.finishOrder === 1);
  const unsticks = sim.state.racers.reduce((s, r) => s + (r.unstickCount ?? 0), 0);
  const cons = sim.checkConservation();
  return {
    circuitId,
    reverse,
    seed,
    finished: sim.state.phase === 'finished',
    winner: receipt.standings[0].id,
    firstAcross: firstAcross?.id ?? null,
    firstAcrossWon: receipt.standings[0].id === firstAcross?.id,
    firstAcrossTime: sim.state.firstFinishTime,
    playerFinishSec,
    playerRank: receipt.rank,
    playerLapSec: playerFinishSec ? playerFinishSec / sim.state.totalLaps : null,
    unsticks,
    itemUse,
    spins: hits.spins,
    completeMs,
    conserved: cons.balanced,
    unfinishedAtComplete: sim.state.racers.filter((r) => r.finishMultiplier === 1 && !r.isPlayer).length,
  };
}

function pct(n, d) {
  return d ? `${Math.round((n / d) * 100)}%` : '-';
}

// The same seeds on every track and in both directions, once per set of upgrades. The 'finish' driver
// carries a middling load, the 'cover' driver fills the basket.
function reportUpgrades() {
  const slots = Object.keys(UPGRADE_SPECS);
  const only = (wanted) => Object.fromEntries(slots.map((slot) => [slot, wanted.includes(slot) ? MAX_UPGRADE_LEVEL : 0]));
  const sets = [['stock', only([])], ['full', only(slots)], ...slots.map((slot) => [`only ${slot}`, only([slot])])];
  const rows = [];
  for (const [name, upgrades] of sets) {
    const row = { upgrades: name };
    let wins = 0;
    let races = 0;
    let rankSum = 0;
    for (const driver of ['finish', 'cover']) {
      let driverWins = 0;
      for (const id of CIRCUITS) {
        for (const reverse of [false, true]) {
          for (let i = 0; i < SEED_COUNT; i++) {
            const race = runBalancedRace(id, reverse, FIRST_SEED + i, { upgrades, driver });
            driverWins += race.playerRank === 1 ? 1 : 0;
            rankSum += race.playerRank;
          }
        }
      }
      const driven = CIRCUITS.length * 2 * SEED_COUNT;
      row[`${driver} driver`] = `${((driverWins / driven) * 100).toFixed(1)}%`;
      wins += driverWins;
      races += driven;
    }
    rows.push({ ...row, 'all wins': `${((wins / races) * 100).toFixed(1)}%`, 'average place': (rankSum / races).toFixed(2), races });
  }
  console.table(rows);
}

function main() {
  const rows = [];
  const all = [];
  const t0 = performance.now();
  for (const id of CIRCUITS) {
    for (const reverse of [false, true]) {
      const races = [];
      for (let i = 0; i < SEED_COUNT; i++) races.push(runBalancedRace(id, reverse, FIRST_SEED + i));
      all.push(...races);
      const wins = {};
      for (const r of races) wins[r.winner] = (wins[r.winner] ?? 0) + 1;
      const rivalWins = Object.entries(wins).filter(([k]) => k !== 'kit');
      const topRival = rivalWins.sort((a, b) => b[1] - a[1])[0] ?? ['-', 0];
      const items = {};
      for (const r of races) for (const [k, v] of Object.entries(r.itemUse)) items[k] = (items[k] ?? 0) + v;
      const fin = races.filter((r) => r.playerFinishSec);
      const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
      rows.push({
        track: `${id}${reverse ? ' REV' : ''}`,
        winners: Object.keys(wins).length,
        topRival: `${topRival[0]} ${pct(topRival[1], races.length)}`,
        kitWins: pct(wins.kit ?? 0, races.length),
        firstAcrossWins: pct(races.filter((r) => r.firstAcrossWon).length, races.length),
        unsticks: races.reduce((s, r) => s + r.unsticks, 0),
        firstAcrossSec: avg(races.map((r) => r.firstAcrossTime ?? 0)).toFixed(1),
        kitRaceSec: avg(fin.map((r) => r.playerFinishSec)).toFixed(1),
        kitRank: avg(races.map((r) => r.playerRank)).toFixed(1),
        maxCompleteMs: Math.max(...races.map((r) => r.completeMs)).toFixed(1),
        items: Object.entries(items)
          .sort()
          .map(([k, v]) => `${k}:${v}`)
          .join(' '),
        conserved: races.every((r) => r.conserved),
        winTable: Object.entries(wins)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => `${k}${v}`)
          .join(' '),
      });
    }
  }
  const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
  if (asJson) {
    console.log(JSON.stringify({ rows, races: all }, null, 1));
    return;
  }
  console.table(
    rows.map(({ winTable, items, ...rest }) => rest)
  );
  for (const r of rows) console.log(`${r.track.padEnd(18)} wins: ${r.winTable.padEnd(48)} rival items: ${r.items}`);
  const totalUnsticks = all.reduce((s, r) => s + r.unsticks, 0);
  const faw = all.filter((r) => r.firstAcrossWon).length;
  console.log(
    `\n${all.length} races in ${elapsed}s | first-across wins overall ${pct(faw, all.length)} | unstick resets ${totalUnsticks} | all conserved ${all.every((r) => r.conserved)} | all finished ${all.every((r) => r.finished)}`
  );
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('race-balance.mjs')) {
  if (process.argv.includes('--upgrades')) reportUpgrades();
  else main();
}
