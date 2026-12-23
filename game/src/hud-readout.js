// What the race HUD shows this tick, read from the race state and never written back.

import { getBasketLoad, getBasketValue, peekTopItem } from './cart-load.js';
import { rankStandings } from './checkout-bill.js';
import { computeLiveMultiplierForRacer, computeTotalDue } from './time-multiplier.js';
import { SIM } from './tuning.js';

export function readHud(state, circuit, houseRules) {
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
    const sorted = rankStandings(state, houseRules, (r) => ({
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
    shoppingList: {
      label: state.shoppingList.label,
      done: state.shoppingList.isDone(p),
    },
    ...houseRules?.hudFields?.(state),
  };
}
