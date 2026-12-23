// The store's own piped music: an eight-bar bossa for a small organ, written for this game.
// Lap 1 is organ, bass and shaker. Lap 2 brings the drums. The last lap adds brass and runs faster.

const TEMPO = [0, 116, 116, 140]; // beats per minute by lap; a fourth lap keeps the last one
const STEPS_PER_BAR = 16;
const LOOK_AHEAD_SEC = 0.14;
const MUSIC_LEVEL = 1.35;

const note = (midi) => 440 * 2 ** ((midi - 69) / 12);

// One bar per row: bass root, bass fifth, the organ's chord
const CHORDS = [
  [36, 43, [64, 67, 69]], [33, 40, [61, 64, 67]], [38, 45, [60, 65, 69]], [31, 38, [59, 65, 69]],
  [36, 43, [64, 67, 71]], [41, 36, [60, 64, 69]], [38, 43, [60, 65, 67]], [36, 43, [60, 64, 67]],
];
// The tune, a sixteenth per slot, dots are rests
const TUNE = [
  '76 . . 79 . . 76 . 74 . 72 . . . . .', '73 . . 76 . . 73 . 79 . . . 76 . . .',
  '74 . . 77 . . 74 . 72 . 69 . . . . .', '71 . . 74 . . 77 . 79 . . . . . . .',
  '79 . . 83 . . 79 . 76 . 74 . . . 76 .', '77 . . 81 . . 77 . 76 . 72 . . . . .',
  '74 . 77 . 81 . 79 . 77 . 74 . 71 . 74 .', '72 . . . 67 . . . 72 . . . . . . .',
].map((bar) => bar.split(' ').map((slot) => (slot === '.' ? null : Number(slot))));

const ORGAN_STABS = new Set([0, 3, 6, 10, 13]);
const BASS_STEPS = new Map([[0, 0], [6, 1], [8, 1], [14, 0]]);
const KICKS = new Set([0, 6, 8, 14]);
const RIMS = new Set([4, 12]);
const BRASS_STABS = new Set([2, 5, 11, 14]);

export function createStoreMusic(ctx, { tone, noise }, desk) {
  const player = new GainNode(ctx, { gain: 0 });
  player.connect(desk.music);
  let lap = 0;
  let step = 0;
  let nextStepAt = 0;

  function organ(midi, when, length, gain) {
    tone(player, { type: 'sine', freq: note(midi), when, length, gain, attack: 0.012 });
    tone(player, { type: 'sine', freq: note(midi) * 2, when, length: length * 0.8, gain: gain * 0.35, attack: 0.012 });
    tone(player, { type: 'triangle', freq: note(midi) * 1.003, when, length, gain: gain * 0.4, attack: 0.012 });
  }

  function playStep(when, stepSec) {
    const bar = Math.floor(step / STEPS_PER_BAR) % CHORDS.length;
    const beat = step % STEPS_PER_BAR;
    const [root, fifth, chord] = CHORDS[bar];
    const tune = TUNE[bar][beat];

    if (tune) organ(tune, when, stepSec * 3.4, 0.17);
    if (ORGAN_STABS.has(beat)) for (const midi of chord) organ(midi, when, stepSec * 1.6, 0.055);
    if (BASS_STEPS.has(beat)) {
      const midi = BASS_STEPS.get(beat) ? fifth : root;
      tone(player, { freq: note(midi + 12), when, length: stepSec * 3, gain: 0.26, attack: 0.01 });
    }
    noise(player, { filter: 'highpass', freq: 4200, when, length: 0.045, gain: beat % 4 === 2 ? 0.075 : 0.04, attack: 0.012 });

    if (lap >= 2) {
      if (KICKS.has(beat)) tone(player, { type: 'sine', freq: 118, to: 46, when, length: 0.17, gain: 0.42 });
      if (RIMS.has(beat)) {
        noise(player, { freq: 1700, q: 0.7, when, length: 0.12, gain: 0.24 });
        tone(player, { freq: 210, to: 140, when, length: 0.08, gain: 0.14 });
      }
    }
    if (lap >= 3 && BRASS_STABS.has(beat)) {
      for (const midi of chord) tone(player, { type: 'sawtooth', freq: note(midi), when, length: stepSec * 1.2, gain: 0.028, attack: 0.014 });
    }
  }

  // wantedLap 0 is silence. Notes are booked a little ahead on the sound card's own clock, so a slow
  // frame never bends the beat.
  function follow(wantedLap) {
    const now = ctx.currentTime;
    if (wantedLap > 0 && lap === 0) {
      step = 0;
      nextStepAt = now + 0.05;
    }
    if (Boolean(wantedLap) !== Boolean(lap)) player.gain.setTargetAtTime(wantedLap ? MUSIC_LEVEL : 0, now, wantedLap ? 0.01 : 0.05);
    lap = wantedLap;
    if (lap === 0) return;
    if (nextStepAt < now - 0.2) nextStepAt = now; // the page was asleep
    const stepSec = 60 / TEMPO[Math.min(lap, TEMPO.length - 1)] / 4;
    while (nextStepAt < now + LOOK_AHEAD_SEC) {
      playStep(Math.max(now, nextStepAt), stepSec);
      nextStepAt += stepSec;
      step += 1;
    }
  }

  return { follow };
}
