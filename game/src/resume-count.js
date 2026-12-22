// After a pause the race waits for a short 3, 2, 1 so nobody is dropped into the middle of a corner.

const COUNT_FROM = 3;
const BEAT_SEC = 0.6;

export function createResumeCount({ onBeat, onGo }) {
  let secondsLeft = 0;

  const isRunning = () => secondsLeft > 0;
  const beat = () => Math.ceil(secondsLeft / BEAT_SEC - 1e-6);

  return {
    isRunning,
    text: () => (isRunning() ? `BACK IN ${beat()}` : ''),
    start() {
      secondsLeft = COUNT_FROM * BEAT_SEC;
      onBeat(COUNT_FROM);
    },
    stop: () => { secondsLeft = 0; },
    update(dt) {
      if (!isRunning()) return;
      const before = beat();
      secondsLeft = Math.max(0, secondsLeft - dt);
      if (!isRunning()) onGo();
      else if (beat() !== before) onBeat(beat());
    },
  };
}
