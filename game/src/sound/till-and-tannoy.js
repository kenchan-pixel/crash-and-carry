// The checkout's till beeps, and the store tannoy: a two-tone chime, a manager mumbling through a tin
// loudspeaker (no words, just the tune of an announcement) and the shoppers' cheer at the finish.

const TILL_NOTES = [784, 880, 988, 1175, 1319, 1568];

// The tin loudspeaker: no lows, no highs and a short slap of the hall coming back.
function createTannoyHorn(ctx, out) {
  const horn = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1150, Q: 0.6 });
  const slap = new DelayNode(ctx, { delayTime: 0.14 });
  const slapLevel = new GainNode(ctx, { gain: 0.26 });
  horn.connect(out);
  horn.connect(slap).connect(slapLevel).connect(out);
  return horn;
}

export function createTillAndTannoy(ctx, { tone, noise }, desk) {
  const horn = createTannoyHorn(ctx, desk.tannoy);

  // Dearer goods ring a higher note, the dearest ring the bell of the cash drawer too
  function beep(price) {
    const note = TILL_NOTES[Math.min(TILL_NOTES.length - 1, Math.floor(price / 18))];
    tone(desk.effects, { type: 'square', freq: note, length: 0.075, gain: 0.045 });
    tone(desk.effects, { type: 'sine', freq: note, length: 0.1, gain: 0.13 });
    if (price < 70) return;
    tone(desk.effects, { type: 'sine', freq: 1976, length: 0.45, gain: 0.07, delay: 0.09 });
    tone(desk.effects, { type: 'sine', freq: 2637, length: 0.4, gain: 0.04, delay: 0.13 });
  }

  function chime(notes, spacing = 0.2) {
    notes.forEach((freq, i) => {
      tone(horn, { type: 'sine', freq, length: 0.62, gain: 0.34, attack: 0.01, delay: i * spacing });
      tone(horn, { type: 'sine', freq: freq * 2.76, length: 0.2, gain: 0.06, delay: i * spacing });
    });
  }

  // Each syllable is a buzz that opens like a mouth: pitch is the tune of the sentence
  function mumble(pitches, delay) {
    pitches.forEach((freq, i) => {
      const at = { delay: delay + i * 0.135, length: 0.125, attack: 0.03 };
      tone(horn, { ...at, type: 'sawtooth', freq, to: freq * 0.93, gain: 0.13 });
      noise(horn, { ...at, freq: i % 2 ? 1500 : 900, to: i % 2 ? 900 : 1700, q: 4, gain: 0.05 });
    });
  }

  function cheer(delay) {
    noise(desk.tannoy, { freq: 800, to: 1250, q: 0.7, length: 2.6, gain: 0.3, attack: 0.5, delay });
    [330, 392, 494, 587].forEach((freq, i) => {
      tone(desk.tannoy, { type: 'triangle', freq, to: freq * 1.3, length: 1.5, gain: 0.025, attack: 0.4, delay: delay + i * 0.11 });
    });
  }

  function countdown(step) {
    tone(horn, { type: 'sine', freq: 523, length: 0.26, gain: 0.42 });
    tone(horn, { type: 'triangle', freq: 1047, length: 0.1, gain: 0.1 });
    if (step === 3) mumble([165, 185, 175, 147], 0.3);
  }

  function doorsOpen() {
    chime([784, 1047], 0.09);
    tone(desk.tannoy, { type: 'triangle', freq: 1047, length: 0.5, gain: 0.16, delay: 0.09 });
  }

  function lap(isFinalLap) {
    desk.duckMusic(0.45, isFinalLap ? 1.5 : 1.1);
    if (isFinalLap) {
      chime([784, 988, 1175, 1568], 0.12);
      mumble([196, 233, 220, 262, 247, 294], 0.55);
    } else {
      chime([880, 698]);
      mumble([165, 196, 175, 147], 0.5);
    }
  }

  function finish() {
    [523, 659, 784, 1047].forEach((freq, i) => {
      tone(desk.tannoy, { freq, length: 0.34, gain: 0.2, delay: i * 0.11 });
      tone(desk.tannoy, { type: 'sine', freq: freq * 2, length: 0.3, gain: 0.07, delay: i * 0.11 });
    });
    [523, 659, 784].forEach((freq) => tone(desk.tannoy, { freq, length: 1.1, gain: 0.1, delay: 0.46 }));
    cheer(0.3);
  }

  return { beep, countdown, doorsOpen, lap, finish };
}
