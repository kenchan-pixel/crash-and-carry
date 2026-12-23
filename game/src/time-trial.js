// TIME TRIAL: three laps alone in a standard cart, against the clock and the ghost of your best run.
// These are house rules for race-rules.js, like last-basket.js. The seed never changes, so shelves, belts
// and forklifts are the same on every try.

import { createGhostRecorder } from './time-ghost.js';

export const TIME_TRIAL = Object.freeze({ laps: 3, seed: 1977 });

// best: the saved { time, lap } or null. ghost: a run from createGhostRun or null.
export function createTimeTrial({ best = null, ghost = null } = {}) {
  const recorder = createGhostRecorder();

  function openRace(state) {
    state.racers = [state.player];
    state.player.liveRank = 1;
    state.timeTrial = { best, ghost, lapTimes: [], lapStartedAt: 0 };
  }

  function afterTick(state) {
    const { player, timeTrial, raceElapsedSec } = state;
    recorder.note(raceElapsedSec, player);
    const lapsDone = player.finished ? TIME_TRIAL.laps : player.lap - 1;
    if (lapsDone === timeTrial.lapTimes.length) return;
    const crossedAt = player.finished ? player.finishTime : raceElapsedSec;
    timeTrial.lapTimes.push(crossedAt - timeTrial.lapStartedAt);
    timeTrial.lapStartedAt = crossedAt;
  }

  function hudFields({ player, timeTrial, raceElapsedSec }) {
    return {
      timeTrial: {
        best,
        raceSec: raceElapsedSec,
        lapTimes: timeTrial.lapTimes,
        ghostPose: ghost?.poseAt(raceElapsedSec) ?? null,
        gapSec: ghost?.gapAt(player.totalProgress, raceElapsedSec) ?? null,
      },
    };
  }

  function receiptFields({ player, timeTrial }) {
    return {
      mode: 'time-trial',
      trial: { time: player.finishTime, lapTimes: timeTrial.lapTimes, lap: Math.min(...timeTrial.lapTimes), ghost: recorder.text() },
    };
  }

  return { totalLaps: TIME_TRIAL.laps, openRace, afterTick, hudFields, receiptFields };
}

// Files a finished run under its department and direction. No stamps: the time is the prize.
export function fileTimeTrial(sim, bestTimes, circuitId, reverse) {
  const receipt = sim.getReceiptData();
  return { ...receipt, trial: { ...receipt.trial, ...bestTimes.file(circuitId, reverse, receipt.trial) } };
}
