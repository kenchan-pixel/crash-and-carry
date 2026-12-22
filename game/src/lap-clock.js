// Notes the player's lap times so the receipt can print the best one.

export function createLapClock() {
  let lapStartedAt = 0;
  let bestLap = null;

  return {
    reset() {
      lapStartedAt = 0;
      bestLap = null;
    },
    crossLine(raceSec) {
      const lapTime = raceSec - lapStartedAt;
      lapStartedAt = raceSec;
      bestLap = bestLap === null ? lapTime : Math.min(bestLap, lapTime);
    },
    best: () => bestLap,
  };
}
