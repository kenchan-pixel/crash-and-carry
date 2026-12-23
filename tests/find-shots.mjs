// Searches real replayed races for the moments worth photographing and prints seed + tick for each.
//   node tests/find-shots.mjs cover|melon|express|finish [firstSeed] [lastSeed] [circuit]
import { createCircuit } from '../game/src/circuits/index.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { getBasketLoad, getBasketValue } from '../game/src/cart-load.js';
import { SIM } from '../game/src/tuning.js';

const [shot = 'cover', first = '1', last = '60', circuitId = 'fresh-hall'] = process.argv.slice(2);
const circuit = createCircuit(circuitId, {});
const found = [];

function rivalsInFrame(player, racers) {
  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  return racers
    .filter((r) => !r.isPlayer && !r.finished)
    .map((r) => {
      const dx = r.x - player.x;
      const dz = r.z - player.z;
      return { r, ahead: dx * fx + dz * fz, side: -dx * fz + dz * fx };
    })
    .filter((v) => v.ahead > -1 && Math.abs(v.side) < 3 + v.ahead * 0.75);
}

// How far apart the rivals stand on screen, seen from the chase camera: carts that overlap read as one lump.
function widestLump(seen) {
  const angles = seen.map((v) => Math.atan2(v.side, v.ahead + 5.7)).sort((a, b) => a - b);
  return angles.length < 2 ? 1 : Math.min(...angles.slice(1).map((a, i) => a - angles[i]));
}

function scoreCover(state) {
  const p = state.player;
  if (!p.drift.active || p.drift.tier < 1 || p.lap !== 2 || p.spinTimer > 0) return 0;
  const load = getBasketLoad(p.basket);
  if (load < 11) return 0;
  const seen = rivalsInFrame(p, state.racers);
  const near = seen.filter((v) => v.ahead > 2.5 && v.ahead < 20);
  if (near.length < 3 || widestLump(near) < 0.08 || seen.some((v) => Math.hypot(v.ahead, v.side) < 3)) return 0;
  const kinds = new Set(p.basket.items.map((i) => i.goodId));
  const goodsAhead = state.stock.items.filter((g) => {
    if (g.taken) return false;
    const dx = g.x - p.x;
    const dz = g.z - p.z;
    const ahead = dx * Math.sin(p.heading) + dz * Math.cos(p.heading);
    return ahead > 5 && ahead < 26 && Math.hypot(dx, dz) < ahead * 1.25;
  }).length;
  return (
    near.length * 4 + p.drift.tier * 2 + (load >= 14 && load <= 19 ? 5 : 0) + Math.min(goodsAhead, 6) * 2 +
    (kinds.has('tv') ? 3 : 0) + (kinds.has('watermelon') ? 2 : 0) + (p.liveRank <= 4 ? 8 : p.liveRank === 5 ? 4 : 0) +
    (seen.some((v) => v.r.spinTimer > 0) ? 2 : 0)
  );
}

function scoreMelonHit(state) {
  const p = state.player;
  if (p.spinTimer > 0) return 0;
  const seen = rivalsInFrame(p, state.racers);
  const hit = seen.find((v) => v.r.spinTimer > 0.35 && v.r.spinTimer < 0.72 && v.ahead > 4.5 && v.ahead < 12 && Math.abs(v.side) < 4.5);
  if (!hit) return 0;
  return (
    10 - Math.abs(hit.ahead - 7.5) + Math.min(state.droppedGoods.length, 5) * 1.2 + Math.min(seen.filter((v) => v.ahead < 25).length, 5) * 2 +
    (shot === 'express' && getBasketLoad(p.basket) <= 8 ? 4 : 0) + (p.lap >= 2 ? 1 : 0)
  );
}

for (let seed = Number(first); seed <= Number(last); seed++) {
  const sim = createRaceSimulation(circuit, { seed, startInTitle: false });
  const pressKeys = createScriptedInputProvider(shot === 'smash' ? 'smash' : shot === 'express' ? 'express' : 'finish');
  sim.startRace();
  let tick = 0;
  let best = { score: 0 };
  while (sim.state.phase !== 'finished' && tick < 12000) {
    sim.step(pressKeys(sim), SIM.fixedDt);
    tick += 1;
    const { state } = sim;
    const p = state.player;
    const score = shot === 'cover' ? scoreCover(state) : shot === 'finish' ? 0 : scoreMelonHit(state);
    if (score > best.score) {
      const s = Math.round((p.trackS / circuit.totalLength) * 100);
      best = { score, cars: rivalsInFrame(p, state.racers).filter((v) => v.ahead < 20).length, seed, tick, lap: p.lap, rank: p.liveRank, load: getBasketLoad(p.basket), value: getBasketValue(p.basket), tier: p.drift.tier, trackPct: s };
    }
  }
  if (shot === 'finish') {
    const receipt = sim.getReceiptData({ totalStamps: 5 });
    const p = sim.state.player;
    if (p.finishOrder === 1 && receipt.rank === 1) best = { score: receipt.totalDue + p.basket.items.length * 150, due: receipt.totalDue, seed, tick, items: p.basket.items.length };
  }
  if (best.score > 0) found.push(best);
}
found.sort((a, b) => b.score - a.score);
console.table(found.slice(0, 14));
