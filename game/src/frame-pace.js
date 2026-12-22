// Keeps the race smooth on slow graphics chips: when frames run late for a while, draw fewer pixels.
// If fewer pixels do not buy a faster frame, the chip was not the problem, so the sharp picture comes back.

const LATE_FRAME_MS = 25;
const FRAMES_PER_CHECK = 90;
const SCALES = Object.freeze([1, 0.85, 0.72, 0.6]);
const WORTHWHILE_GAIN = 0.93;

export function createFramePace(onScaleChange) {
  let step = 0;
  let settled = false;
  let frames = 0;
  let totalMs = 0;
  let averageBeforeStep = 0;

  function moveTo(nextStep) {
    step = nextStep;
    onScaleChange();
  }

  return {
    scale: () => SCALES[step],
    // Call once per racing frame with the time since the last one.
    noteFrame(gapMs) {
      if (settled || gapMs > 250) return; // a hidden tab says nothing about the graphics chip
      frames += 1;
      totalMs += gapMs;
      if (frames < FRAMES_PER_CHECK) return;
      const average = totalMs / frames;
      frames = 0;
      totalMs = 0;
      if (averageBeforeStep && average > averageBeforeStep * WORTHWHILE_GAIN) {
        settled = true;
        moveTo(step - 1);
      } else if (average > LATE_FRAME_MS && step < SCALES.length - 1) {
        averageBeforeStep = average;
        moveTo(step + 1);
      } else {
        averageBeforeStep = 0;
      }
    },
  };
}
