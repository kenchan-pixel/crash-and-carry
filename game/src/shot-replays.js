// Deterministic replays of real races. A replay is only a seed, a circuit and a scripted shopper:
// the same simulation, physics, rivals and HUD as play, stopped on a chosen tick.
//   ?replay=cover            one of SHOT_REPLAYS below
//   ?replay=cover&seed=N&ticks=N&circuit=id&reverse=1   any other moment
//   ...&rules=last-basket    the same under another mode's house rules
//   ?replay=directory        the title screen with the STORE DIRECTORY open

import { EXPRESS_LANE, SIM, SMASH } from './tuning.js';
import { createDriverHands, dodgeSlicks, driveToward, findStripAhead, isBoostTime } from './cart-driver.js';
import { getBasketLoad, getGoodPrice, peekTopItem } from './cart-load.js';
import { getExpressWaypoint } from './express-lane.js';
import { isSmashed } from './smashed-gate.js';
import { readPushPrompt } from './push-start.js';
import { racingLineOf } from './racing-line.js';

export const SHOT_REPLAYS = Object.freeze({
  cover: Object.freeze({ circuitId: 'fork-it-over', seed: 77, ticks: 5132 }),
  grid: Object.freeze({ circuitId: 'loading-bay', seed: 1977, ticks: 192 }),
  smash: Object.freeze({ circuitId: 'double-scoop', seed: 36, ticks: 976 }),
  finish: Object.freeze({ circuitId: 'fresh-hall', seed: 10, ticks: 9000 }),
});

const LONGEST_REPLAY_TICKS = 36000; // ten minutes

// How the replayed shopper plays: how much to carry, whether to dive into EXPRESS or bowl melons, and whether to
// drift, pop the bottle and aim for the boost strips.
const DRIVER_STYLES = Object.freeze({
  smash: Object.freeze({ targetLoad: 17, bowlsMelons: false, takesExpress: false, smashes: true, sodaWhenBehind: false, drifts: 1, boosts: true }),
  express: Object.freeze({ targetLoad: 8, bowlsMelons: true, takesExpress: true, sodaWhenBehind: false, drifts: 1, boosts: true }),
  finish: Object.freeze({ targetLoad: 13, bowlsMelons: true, takesExpress: false, sodaWhenBehind: true, drifts: 1, boosts: true }),
  // Drives a clean line and never drifts; the beginner does not press boost either.
  beginner: Object.freeze({ targetLoad: 13, bowlsMelons: true, takesExpress: false, sodaWhenBehind: true, drifts: 0, boosts: false }),
  novice: Object.freeze({ targetLoad: 13, bowlsMelons: true, takesExpress: false, sodaWhenBehind: true, drifts: 0, boosts: true }),
});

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

function findGoodAhead(player, state, reach) {
  const { spline } = state.circuit;
  let best = null;
  let bestScore = 0;
  const consider = (good, bonus) => {
    const ahead = spline.signedDeltaS(player.trackS, good.s);
    if (ahead < 3 || ahead > reach || Math.abs(good.lateral - player.lateralOffset) > 1 + ahead * 0.28) return;
    const score = ((getGoodPrice(good) + 14) * bonus) / (ahead + 6);
    if (score > bestScore) [best, bestScore] = [{ ahead, side: good.lateral }, score];
  };
  for (const item of state.stock.items) if (!item.taken) consider(item, 1);
  for (const good of state.droppedGoods) if (good.s !== undefined) consider(good, 1.2);
  return best;
}

// Taps on every beat of the countdown, a little after it as a person would.
function countdownTaps(state) {
  const prompt = readPushPrompt(state);
  const isTime = Boolean(prompt) && prompt.done[prompt.current] === null && Math.abs(prompt.toNextBeatSec + 0.05) < 0.03;
  return { pushTap: isTime && !prompt.isHopStep, hopTap: isTime && prompt.isHopStep };
}

export function createScriptedInputProvider(mode) {
  const style = Object.hasOwn(DRIVER_STYLES, mode) ? DRIVER_STYLES[mode] : DRIVER_STYLES.finish;
  const hands = createDriverHands();

  return function pressKeys(sim) {
    const { state } = sim;
    const { circuit, player } = state;
    const { spline } = circuit;
    const load = getBasketLoad(player.basket);
    const mayTake = (lane) =>
      (isSmashed(state.smashes, lane) && load >= style.targetLoad * 0.6) || (load <= EXPRESS_LANE.maxLoad ? style.takesExpress : style.smashes && load >= SMASH.minLoad && player.speed >= SMASH.minSpeed);
    const waypoint = getExpressWaypoint(player, circuit, mayTake);
    const good = (style.boosts && style.drifts && findStripAhead(player, circuit)) || (load < style.targetLoad && findGoodAhead(player, state, 26));
    const lookAhead = 7 + player.speed * 0.42;
    const s = player.trackS + (good ? Math.max(5, Math.min(lookAhead, good.ahead)) : lookAhead);
    const side = dodgeSlicks(player, good ? good.side : racingLineOf(spline).sideAt(s), state);
    const target = waypoint ? { x: waypoint.x, z: waypoint.z, isExpress: true } : spline.pointAt(s, side);
    const keys = driveToward(target, player, circuit, hands, { drifts: style.drifts });

    const top = peekTopItem(player.basket);
    const seated = player.push.mode === 'seated' && player.spinTimer <= 0;
    const useItem =
      seated &&
      ((style.bowlsMelons && top?.goodId === 'watermelon' && rivalInMelonLane(player, state.racers)) ||
        (style.sodaWhenBehind && top?.goodId === 'soda' && player.liveRank > 1 && player.lap === 3 && player.drift.boostTimer <= 0));

    const boostTap = style.boosts && player.fizz >= 1 && isBoostTime(player, circuit);
    return { ...keys, useItem: Boolean(useItem), boostTap, ...countdownTaps(state) };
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
