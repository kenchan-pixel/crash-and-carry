// Repeatable balance report: 4 circuits x 2 directions x N seeds, player driven by the
// scripted 'finish' provider (taps on the beat, drifts, boosts and boost strips). Prints winners, first-across win rate,
// automatic unstick resets, lap/finish times and rival item use per circuit direction.
//
// Usage: node tests/race-balance.mjs [seedCount=20] [firstSeed=1977] [--json]
//        node tests/race-balance.mjs [seedCount] --players      a novice, a good driver, and one who is last after lap 1,
//                                                       with and without the comeback throw
//        node tests/race-balance.mjs [seedCount] --upgrades [--brief]   win rate stock vs fully upgraded,
//        and (without --brief) with each part alone
//        --all   on all twenty tracks instead of the first one of every department

import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { SIM } from '../game/src/tuning.js';
import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createSeededRandom } from '../game/src/seeded-random.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { MAX_UPGRADE_LEVEL, UPGRADE_SPECS } from '../game/src/stamp-card.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const asJson = process.argv.includes('--json');
const HEAVY_GOODS = new Set(['tv', 'watermelon', 'turkey', 'vacuum']);
const SEED_COUNT = Number(args[0] ?? 20);
const FIRST_SEED = Number(args[1] ?? 1977);
const CIRCUITS = process.argv.includes('--all')
  ? CIRCUIT_LIST.map(({ id }) => id)
  : ['fresh-hall', 'frozen-vault', 'loading-bay', 'closing-bell'];

// The scripted driver takes the same line every time, so one lucky pickup would count in every race.
// These hands wander off the line like a person's: a slow steering drift and a push tap that is a bit off.
function withHumanHands(pressKeys, seed) {
  const rng = createSeededRandom(seed * 31 + 7);
  let drift = 0;
  let aim = 0;
  let offBeat = rng.range(-0.24, 0.24);
  return (sim) => {
    if (sim.state.tick % 24 === 0) aim = rng.range(-0.45, 0.45);
    drift += (aim - drift) * 0.08;
    const input = pressKeys(sim);
    // Taps along with the countdown, off the beat by up to a quarter of a second
    const prompt = sim.getHudSnapshot().pushPrompt;
    if (prompt && prompt.done[prompt.current] === null) {
      const isTime = Math.abs(prompt.toNextBeatSec - offBeat) < SIM.fixedDt;
      if (isTime) offBeat = rng.range(-0.24, 0.24);
      Object.assign(input, { pushTap: isTime && !prompt.isHopStep, hopTap: isTime && prompt.isHopStep });
    }
    return { ...input, steer: Math.max(-1, Math.min(1, input.steer + drift)) };
  };
}

// Parks the player after the first lap until the whole field is by: how much of a race is left from there?
function withLateSecondLap(pressKeys) {
  let isWaiting = true;
  return (sim) => {
    const { player, racers } = sim.state;
    if (player.lap >= 2 && player.liveRank === racers.length) isWaiting = false;
    return isWaiting && player.lap >= 2 ? { throttle: 0, brake: player.speed > 0.6 ? 1 : 0, steer: 0, drift: false, useItem: false } : pressKeys(sim);
  };
}

// Knows the comeback throw: in the back half every heavy good on top goes over the side as soon as no boost is running.
function withComebackThrows(pressKeys) {
  return (sim) => {
    const { player, racers } = sim.state;
    const { goodId } = player.basket.items.at(-1) ?? {};
    const isTime = HEAVY_GOODS.has(goodId) && player.liveRank > racers.length / 2 && player.drift.boostTimer <= 0;
    return isTime ? { ...pressKeys(sim), useItem: true } : pressKeys(sim);
  };
}

export function runBalancedRace(circuitId, reverse, seed, { upgrades, driver = 'finish', humanHands = false, throwsWhenBehind = false, lastAfterLap1 = false } = {}) {
  const circuit = createCircuit(circuitId, { reverse });
  const sim = createRaceSimulation(circuit, { seed, upgrades });
  sim.startRace();
  const script = createScriptedInputProvider(driver);
  const keys = throwsWhenBehind ? withComebackThrows(script) : script;
  const hands = humanHands ? withHumanHands(keys, seed) : keys;
  const provider = lastAfterLap1 ? withLateSecondLap(hands) : hands;
  const itemUse = {};
  const hits = { melonHits: 0, spins: 0 };
  const met = {}; // what happened to the player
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
      if (ev.isPlayer) met[ev.type] = (met[ev.type] ?? 0) + 1;
      if (ev.byPlayer) met['rams landed'] = (met['rams landed'] ?? 0) + 1;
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
    playerAcross: sim.state.player.finishOrder,
    field: sim.state.racers.map(({ id, finalGoodsValue, finishTime }) => ({ id, goods: finalGoodsValue, behind: finishTime - sim.state.firstFinishTime })),
    met,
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

// Runs a list of races ({ circuitId, reverse, seed, ...options }) on every processor core. Results keep the order.
export async function runRaces(jobs) {
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(availableParallelism(), jobs.length) }, () =>
      new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { execArgv: [] });
        const hand = () => {
          if (next >= jobs.length) return resolve(worker.terminate());
          worker.postMessage({ index: next, ...jobs[next++] });
        };
        worker.on('message', ({ index, result }) => {
          results[index] = result;
          hand();
        });
        worker.on('error', reject);
        hand();
      })
    )
  );
  return results;
}

const everyTrack = (options) =>
  CIRCUITS.flatMap((circuitId) => [false, true].flatMap((reverse) => Array.from({ length: SEED_COUNT }, (_, i) => ({ ...options, circuitId, reverse, seed: FIRST_SEED + i }))));

// Six kinds of player over the same seeds: what place each of them can expect.
async function reportPlayers() {
  const players = {
    'beginner: no drift, no boost': { driver: 'beginner', humanHands: true },
    'novice: no drift': { driver: 'novice', humanHands: true },
    'good: drifts, boosts, strips': { driver: 'finish', humanHands: true },
    'good, full basket': { driver: 'smash', humanHands: true },
    'good, last after lap 1': { driver: 'finish', humanHands: true, lastAfterLap1: true },
    'the same, throws heavy goods': { driver: 'finish', humanHands: true, lastAfterLap1: true, throwsWhenBehind: true },
  };
  const jobs = Object.entries(players).flatMap(([name, options]) => everyTrack({ ...options, name }));
  const results = await runRaces(jobs);
  const rows = {};
  for (const name of Object.keys(players)) {
    const races = results.filter((_, i) => jobs[i].name === name);
    const mean = (read) => (races.reduce((sum, race) => sum + (read(race) ?? 0), 0) / races.length).toFixed(1);
    const places = races.map(({ playerRank }) => playerRank).sort((a, b) => a - b);
    rows[name] = {
      races: races.length,
      wins: pct(places.filter((place) => place === 1).length, races.length),
      '3rd to 6th': pct(places.filter((place) => place >= 3 && place <= 6).length, races.length),
      'mean place': mean(({ playerRank }) => playerRank),
      'mean across': mean(({ playerAcross }) => playerAcross),
      'race sec': mean(({ playerFinishSec }) => playerFinishSec),
      'rammed/landed': `${mean(({ met }) => met.ram)}/${mean(({ met }) => met['rams landed'])}`,
      spins: mean(({ met }) => met['spin-hit']),
      'oil/roll/flour': ['oil-slip', 'tp-snag', 'flour-cloud'].map((type) => mean(({ met }) => met[type])).join('/'),
      stuck: races.reduce((sum, race) => sum + race.unsticks, 0),
    };
  }
  console.table(rows);
  for (const name of Object.keys(players)) {
    const races = results.filter((_, i) => jobs[i].name === name);
    const about = (id, key) => (races.reduce((sum, { field }) => sum + field.find((cart) => cart.id === id)[key], 0) / races.length).toFixed(1);
    const winsOf = (id) => pct(races.filter(({ winner }) => winner === id).length, races.length);
    console.log(name.padEnd(40), races[0].field.map(({ id }) => `${id} wins ${winsOf(id)} goods $${about(id, 'goods')} +${about(id, 'behind')}s`).join(' | '));
  }
  for (const name of Object.keys(players)) {
    if (CIRCUITS.length > 4) break;
    console.log(name.padEnd(40), CIRCUITS.flatMap((circuitId) => [false, true].map((reverse) => {
      const wins = results.filter((race, i) => jobs[i].name === name && race.circuitId === circuitId && race.reverse === reverse && race.playerRank === 1);
      return `${circuitId}${reverse ? ' REV' : ''} ${pct(wins.length, SEED_COUNT)}`;
    })).join(' | '));
  }
  console.log(`all conserved ${results.every(({ conserved }) => conserved)} | all finished ${results.every(({ finished }) => finished)}`);
}

// The same seeds on every track and in both directions, once per set of upgrades. The 'finish' driver
// carries a middling load, the 'smash' driver fills the basket.
async function reportUpgrades() {
  const slots = Object.keys(UPGRADE_SPECS);
  const only = (wanted) => Object.fromEntries(slots.map((slot) => [slot, wanted.includes(slot) ? MAX_UPGRADE_LEVEL : 0]));
  const sets = [['stock', only([])], ['full', only(slots)]];
  if (!process.argv.includes('--brief')) sets.push(...slots.map((slot) => [`only ${slot}`, only([slot])]));
  const jobs = sets.flatMap(([name, upgrades]) => ['finish', 'smash'].flatMap((driver) => everyTrack({ name, upgrades, driver, humanHands: true })));
  const places = (await runRaces(jobs)).map(({ playerRank }) => playerRank);
  const share = (list) => `${((list.filter((place) => place === 1).length / list.length) * 100).toFixed(1)}%`;
  console.table(
    sets.map(([name]) => {
      const placesOf = (driver) => places.filter((_, i) => jobs[i].name === name && (!driver || jobs[i].driver === driver));
      const all = placesOf();
      return {
        upgrades: name,
        'finish driver wins': share(placesOf('finish')),
        'full-basket driver wins': share(placesOf('smash')),
        'all wins': share(all),
        'average place': (all.reduce((sum, place) => sum + place, 0) / all.length).toFixed(2),
        races: all.length,
      };
    })
  );
}

async function main() {
  const rows = [];
  const all = [];
  const t0 = performance.now();
  const results = await runRaces(everyTrack({}));
  for (const id of CIRCUITS) {
    for (const reverse of [false, true]) {
      const races = results.filter((race) => race.circuitId === id && race.reverse === reverse);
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

if (!isMainThread) {
  parentPort.on('message', ({ index, circuitId, reverse, seed, ...options }) => {
    parentPort.postMessage({ index, result: runBalancedRace(circuitId, reverse, seed, options) });
  });
} else if (process.argv[1].endsWith('race-balance.mjs')) {
  if (process.argv.includes('--upgrades')) await reportUpgrades();
  else if (process.argv.includes('--players')) await reportPlayers();
  else await main();
}
