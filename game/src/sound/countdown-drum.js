// The drum of the countdown: a bass drum and a wood block climbing a chord on 3, 2, 1, a cymbal and the bell of the
// till on GO, and soft hi-hat ticks halfway between, so the ear knows when the next beat comes.

import { tickBetween } from '../countdown-beat.js';
import { SIM } from '../physics-tuning.js';

const BLOCK_NOTES = { 3: 523, 2: 659, 1: 784 };
const GO_NOTE = 1047;
const TEMPO = Object.freeze({ beats: SIM.countdownBeeps, beatGapSec: SIM.countdownBeepInterval });

export function createCountdownDrum({ tone, noise }, desk) {
  let lastSecToGo = 0;

  function bassDrum(gain) {
    tone(desk.effects, { type: 'sine', freq: 165, to: 48, length: 0.3, gain, attack: 0.002 });
    noise(desk.effects, { filter: 'lowpass', freq: 1400, to: 200, length: 0.05, gain: gain * 0.6, attack: 0.002 });
  }

  // The block is dry and short; the same note rings on the tannoy, which has a fader of its own
  function woodBlock(freq) {
    tone(desk.effects, { type: 'sine', freq: freq * 2, to: freq * 1.9, length: 0.09, gain: 0.3, attack: 0.002 });
    tone(desk.effects, { type: 'square', freq: freq * 3, length: 0.03, gain: 0.05, attack: 0.002 });
    noise(desk.effects, { filter: 'highpass', freq: 3200, length: 0.025, gain: 0.2, attack: 0.001 });
    tone(desk.tannoy, { type: 'triangle', freq, length: 0.24, gain: 0.26, attack: 0.004 });
  }

  function beat(step) {
    bassDrum(0.75);
    woodBlock(BLOCK_NOTES[step] ?? BLOCK_NOTES[1]);
  }

  function go() {
    bassDrum(0.85);
    noise(desk.effects, { filter: 'highpass', freq: 3000, to: 5200, length: 1.3, gain: 0.26, attack: 0.002 });
    noise(desk.effects, { freq: 2400, to: 3600, q: 0.6, length: 0.4, gain: 0.2, attack: 0.002 });
    for (const [freq, gain] of [[1976, 0.12], [2637, 0.08], [3951, 0.03]]) tone(desk.effects, { type: 'sine', freq, length: 0.95, gain, delay: 0.03 });
    for (const [part, gain] of [[1, 0.24], [1.25, 0.12], [1.5, 0.12]]) tone(desk.tannoy, { type: 'triangle', freq: GO_NOTE * part, length: 0.6, gain });
  }

  function hiHat(gain) {
    noise(desk.effects, { filter: 'highpass', freq: 5200, length: 0.05, gain, attack: 0.001 });
  }

  // Once per frame on the grid, with the seconds left on the race clock
  function followTempo(secToGo) {
    const tick = tickBetween(lastSecToGo, secToGo, TEMPO);
    if (tick) hiHat(tick === 'count-in' ? 0.3 : 0.17);
    lastSecToGo = secToGo;
  }

  return { beat, go, followTempo };
}
