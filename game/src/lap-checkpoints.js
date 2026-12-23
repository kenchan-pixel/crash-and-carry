// Counts laps honestly: a cart must pass three checkpoints in order, going forward, before the line counts.

// Returns null, { event } for a new lap, or { racer, finishTime, distToLine } when the last lap ends. The finish
// time is worked out inside the tick, so two carts that cross in the same tick are still told apart.
export function followLap(racer, prevS, circuit, state, dt) {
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

  const crossedForward = ds > 0 && prevS > L * 0.78 && racer.trackS < L * 0.22;
  const isWholeLap = racer.sector === 3 && racer.totalProgress >= racer.lap * L - 80;
  if (!crossedForward || !isWholeLap) return null;
  racer.sector = 0;
  racer.passedHalfway = false;
  if (racer.finished) return null;

  if (racer.lap >= state.totalLaps) {
    const distToLine = L - prevS;
    const share = Math.max(0, Math.min(1, distToLine / Math.max(1e-4, ds)));
    return { racer, finishTime: Math.max(0, state.raceElapsedSec - dt + share * dt), distToLine };
  }
  racer.lap += 1;
  return {
    event: {
      type: 'lap-advance',
      racerId: racer.id,
      isPlayer: racer.isPlayer,
      lap: racer.lap,
      isFinalLap: racer.lap === state.totalLaps,
    },
  };
}
