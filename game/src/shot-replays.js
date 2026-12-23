// Deterministic replays of real races. A replay is only a seed, a circuit and a scripted shopper:
// the same simulation, physics, rivals and HUD as play, stopped on a chosen tick.
//   ?replay=cover            one of SHOT_REPLAYS below
//   ?replay=cover&seed=N&ticks=N&circuit=id&reverse=1   any other moment
//   ...&rules=last-basket    the same under another mode's house rules
//   ?replay=directory        the title screen with the STORE DIRECTORY open

import { DRIFT, SIM } from './tuning.js';
import { getBasketLoad, getGoodPrice, peekTopItem } from './cart-load.js';
import { getExpressWaypoint } from './express-lane.js';

export const SHOT_REPLAYS = Object.freeze({
  cover: Object.freeze({ circuitId: 'fresh-hall', seed: 458, ticks: 2048 }),
  grid: Object.freeze({ circuitId: 'loading-bay', seed: 1977, ticks: 192 }),
  melon: Object.freeze({ circuitId: 'fresh-hall', seed: 41, ticks: 2254 }),
  ice: Object.freeze({ circuitId: 'frozen-vault', seed: 239, ticks: 2808 }),
  finish: Object.freeze({ circuitId: 'closing-bell', seed: 22, ticks: 9000 }),
});

const LONGEST_REPLAY_TICKS = 36000; // ten minutes

// How the replayed shopper plays: how much to carry, and whether to dive into EXPRESS or bowl melons.
const DRIVER_STYLES = Object.freeze({
  cover: Object.freeze({ targetLoad: 17, bowlsMelons: false, takesExpress: false, sodaWhenBehind: false }),
  express: Object.freeze({ targetLoad: 8, bowlsMelons: true, takesExpress: true, sodaWhenBehind: false }),
  finish: Object.freeze({ targetLoad: 13, bowlsMelons: true, takesExpress: false, sodaWhenBehind: true }),
});

function wrapAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const clampUnit = (v) => Math.max(-1, Math.min(1, v));

function findGoodAhead(player, state, reach) {
  const fwdX = Math.sin(player.heading);
  const fwdZ = Math.cos(player.heading);
  let best = null;
  let bestScore = 0;
  const consider = (good, bonus) => {
    const dx = good.x - player.x;
    const dz = good.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > reach || dist < 1.2 || (dx * fwdX + dz * fwdZ) / dist < 0.82) return;
    const score = ((getGoodPrice(good) + 14) * bonus) / (dist + 6);
    if (score > bestScore) {
      bestScore = score;
      best = good;
    }
  };
  for (const item of state.stock.items) if (!item.taken) consider(item, 1);
  for (const good of state.droppedGoods) consider(good, 1.2);
  return best;
}

function rivalInMelonLane(player, racers) {
  const fwdX = Math.sin(player.heading);
  const fwdZ = Math.cos(player.heading);
  return racers.some((r) => {
    if (r.isPlayer || r.finished || r.spinTimer > 0 || r.invulnTimer > 0 || r.shieldActive) return false;
    const dx = r.x - player.x;
    const dz = r.z - player.z;
    const dist = Math.hypot(dx, dz);
    return dist > 5 && dist < 15 && (dx * fwdX + dz * fwdZ) / dist > 0.985;
  });
}

function pushRhythmKeys(push) {
  const onBeat = push.mode === 'pushing' && Math.abs(push.beatTimer) < 0.035;
  const lastStep = push.stepIndex === push.totalSteps - 1;
  return { pushTap: onBeat && !lastStep, hopTap: onBeat && lastStep };
}

export function createScriptedInputProvider(mode) {
  const style = Object.hasOwn(DRIVER_STYLES, mode) ? DRIVER_STYLES[mode] : DRIVER_STYLES.finish;
  let driftTurn = 0;

  return function pressKeys(sim) {
    const { state } = sim;
    const player = state.player;
    const { spline, expressLane, driversReadTheSigns } = state.circuit;
    const load = getBasketLoad(player.basket);
    const bendBetween = (from, to) =>
      wrapAngle(spline.sampleAtS(player.trackS + to).heading - spline.sampleAtS(player.trackS + from).heading);

    // Racing line: hug the inside of the bend that is coming, a car length ahead of the wheels.
    const lookAhead = 8 + player.speed * 0.42;
    const bend = bendBetween(0, 34);
    let target = spline.pointAt(player.trackS + lookAhead, Math.max(-3.6, Math.min(3.6, -bend * 5)));
    let inExpress = false;

    if (driversReadTheSigns) {
      const waypoint = style.takesExpress && load <= 8 && getExpressWaypoint(player, state.circuit);
      if (waypoint) target = waypoint;
      inExpress = Boolean(waypoint);
    } else if (style.takesExpress && load <= 8 && expressLane) {
      const toEntry = spline.signedDeltaS(player.trackS, expressLane.startS);
      const toExit = spline.signedDeltaS(player.trackS, expressLane.endS);
      if (toEntry < 26 && toExit > 0) {
        const span = expressLane.endS - expressLane.startS;
        const progress = 1 - toExit / span;
        target = toEntry > 1 ? expressLane.entryPos : progress < 0.46 ? expressLane.midPos : expressLane.exitPos;
        inExpress = true;
      }
    }
    if (!inExpress && load < style.targetLoad) {
      const good = findGoodAhead(player, state, 24);
      if (good) target = good;
    }

    const aim = wrapAngle(Math.atan2(target.x - player.x, target.z - player.z) - player.heading);

    // Drift: hold through a real bend, let go once charged or when the bend runs out.
    const sharpBend = bendBetween(4, 38);
    if (!driftTurn && !inExpress && player.speed > 15 && Math.abs(sharpBend) > 0.55) {
      driftTurn = sharpBend < 0 ? 1 : -1;
    }
    if (driftTurn) {
      const bendOver = bendBetween(0, 14) * -driftTurn < 0.1;
      if (player.drift.tier >= 3 || (bendOver && player.drift.tier >= 1) || player.speed < 10 || inExpress) {
        driftTurn = 0;
      }
    }

    let steer = clampUnit(-aim * 2.4);
    let drift = false;
    if (driftTurn) {
      drift = true;
      // A drifting cart already turns toward the bend, so steer only for the difference.
      steer = player.drift.active ? clampUnit((-aim * 2.2 - driftTurn * DRIFT.baseSteer) / DRIFT.steerRange) : driftTurn * 0.6;
    }

    const top = peekTopItem(player.basket);
    const seated = player.push.mode === 'seated' && player.spinTimer <= 0;
    const useItem =
      seated &&
      ((style.bowlsMelons && top?.goodId === 'watermelon' && rivalInMelonLane(player, state.racers)) ||
        (style.sodaWhenBehind && top?.goodId === 'soda' && player.liveRank > 1 && player.lap === 3 && player.drift.boostTimer <= 0));

    return { throttle: 1, brake: 0, steer, drift, useItem: Boolean(useItem), ...pushRhythmKeys(player.push) };
  };
}

export const asksForDirectory = (search = '') => new URLSearchParams(search).get('replay') === 'directory';

export function parseReplayQuery(search = '') {
  const params = new URLSearchParams(search);
  const mode = params.get('replay');
  if (!mode || mode === 'directory') return null;
  const preset = Object.hasOwn(SHOT_REPLAYS, mode) ? SHOT_REPLAYS[mode] : SHOT_REPLAYS.cover;
  const wholeOr = (key, most, fallback) => {
    const value = Number(params.get(key));
    return Number.isInteger(value) && value > 0 && value <= most ? value : fallback;
  };
  return {
    mode,
    circuitId: params.get('circuit') || preset.circuitId,
    reverse: params.get('reverse') === '1',
    rules: params.get('rules') || 'quick',
    seed: wholeOr('seed', 2 ** 32 - 1, preset.seed),
    targetTicks: wholeOr('ticks', LONGEST_REPLAY_TICKS, preset.ticks),
  };
}

// Plays a replay up to its tick. The last stretch is handed to onVisibleTick one tick at a time,
// so smoke, flying goods and the camera are exactly where a player would have seen them.
export function playReplay(sim, { mode, targetTicks }, { onHiddenTick, onVisibleTick, visibleTicks = 200 } = {}) {
  const pressKeys = createScriptedInputProvider(mode);
  sim.startRace();
  for (let tick = 0; tick < targetTicks && sim.state.phase !== 'finished'; tick++) {
    const events = sim.step(pressKeys(sim), SIM.fixedDt);
    const visible = targetTicks - tick <= visibleTicks || sim.state.phase === 'finished';
    if (visible) onVisibleTick?.(events, SIM.fixedDt);
    else onHiddenTick?.(events);
  }
}
