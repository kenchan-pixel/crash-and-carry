// The ghost of a TIME TRIAL run: writes down where the cart was five times a second as a short text,
// and plays that text back as a smooth path with a time gap to it.
//
// One sample is 8 letters: x (3), z (3) and heading (2) in base 64. A three-lap run is about 4 KB.

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const SAMPLE_LETTERS = 8;
const METRES_RANGE = 1300; // x and z reach from -1300 to 1300 in steps of one centimetre
const FULL_TURN = Math.PI * 2;

export const GHOST = Object.freeze({
  samplesPerSec: 5,
  mostSamples: 900, // three minutes, 7.2 KB: a slower run keeps only its first three minutes
});

function writeNumber(value, letters) {
  const most = 64 ** letters - 1;
  let left = Math.max(0, Math.min(most, Math.round(value)));
  let text = '';
  for (let i = 0; i < letters; i++) {
    text = LETTERS[left % 64] + text;
    left = Math.floor(left / 64);
  }
  return text;
}

function readNumber(text, from, letters) {
  let value = 0;
  for (let i = from; i < from + letters; i++) value = value * 64 + LETTERS.indexOf(text[i]);
  return value;
}

function turnBetween(from, to) {
  const turn = (to - from) % FULL_TURN;
  if (turn > Math.PI) return turn - FULL_TURN;
  return turn < -Math.PI ? turn + FULL_TURN : turn;
}

function writeSample({ x, z, heading }) {
  const turns = heading / FULL_TURN;
  return writeNumber((x + METRES_RANGE) * 100, 3) + writeNumber((z + METRES_RANGE) * 100, 3) + writeNumber((turns - Math.floor(turns)) * 4095, 2);
}

function readSample(text, i) {
  const from = i * SAMPLE_LETTERS;
  return {
    x: readNumber(text, from, 3) / 100 - METRES_RANGE,
    z: readNumber(text, from + 3, 3) / 100 - METRES_RANGE,
    heading: (readNumber(text, from + 6, 2) / 4095) * FULL_TURN,
  };
}

export function isGhostText(text) {
  return typeof text === 'string'
    && text.length >= SAMPLE_LETTERS * 2
    && text.length <= GHOST.mostSamples * SAMPLE_LETTERS
    && text.length % SAMPLE_LETTERS === 0
    && /^[\w-]+$/.test(text);
}

// Call note() after every race tick; it keeps only the moments it needs.
export function createGhostRecorder() {
  let text = '';
  let count = 0;

  return {
    note(raceSec, racer) {
      if (count >= GHOST.mostSamples || raceSec + 1e-6 < count / GHOST.samplesPerSec) return;
      // The nose as it is drawn: drifts and spins swing it off the driving line.
      const heading = racer.heading - (racer.drift?.visualSlipRad ?? 0) + (racer.spinVisualAngle ?? 0);
      text += writeSample({ x: racer.x, z: racer.z, heading });
      count += 1;
    },
    text: () => text,
  };
}

// Smooth curve through four samples, so five a second still look like driving.
function curveThrough(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

export function createGhostRun(text, spline) {
  if (!isGhostText(text)) return null;
  const samples = Array.from({ length: text.length / SAMPLE_LETTERS }, (_, i) => readSample(text, i));
  const lastSec = (samples.length - 1) / GHOST.samplesPerSec;

  // How far round the race the ghost had got at each sample, never counting backwards.
  let { s } = spline.projectPoint(samples[0].x, samples[0].z);
  let travelled = spline.signedDeltaS(0, s);
  let furthest = travelled;
  const progress = samples.map(({ x, z }) => {
    const next = spline.projectPoint(x, z, s).s;
    travelled += spline.signedDeltaS(s, next);
    s = next;
    furthest = Math.max(furthest, travelled);
    return furthest;
  });

  function poseAt(raceSec) {
    if (raceSec > lastSec) return null;
    const at = Math.max(0, raceSec) * GHOST.samplesPerSec;
    const i = Math.min(samples.length - 2, Math.floor(at));
    const t = at - i;
    const [b, c] = [samples[i], samples[i + 1]];
    const [a, d] = [samples[i - 1] ?? b, samples[i + 2] ?? c];
    return {
      x: curveThrough(a.x, b.x, c.x, d.x, t),
      z: curveThrough(a.z, b.z, c.z, d.z, t),
      heading: b.heading + turnBetween(b.heading, c.heading) * t,
      speed: Math.hypot(c.x - b.x, c.z - b.z) * GHOST.samplesPerSec,
    };
  }

  // Seconds behind the ghost at this point of the race; negative when ahead, null past its last sample.
  function gapAt(raceProgress, raceSec) {
    if (raceProgress > progress[progress.length - 1]) return null;
    let low = 0;
    let high = progress.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (progress[middle] >= raceProgress) high = middle;
      else low = middle + 1;
    }
    if (low === 0) return raceSec;
    const share = (raceProgress - progress[low - 1]) / Math.max(1e-6, progress[low] - progress[low - 1]);
    return raceSec - (low - 1 + share) / GHOST.samplesPerSec;
  }

  return { poseAt, gapAt, lastSec };
}
