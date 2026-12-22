// The only two instruments in the store: a tone that can glide and a puff of filtered noise.
// Both start and end at silence, so nothing ever clicks.

import { createSeededRandom } from '../seeded-random.js';

const QUIET = 0.001;

function createNoiseBuffer(ctx, seconds = 2) {
  const rng = createSeededRandom(1978);
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = rng.range(-1, 1);
  return buffer;
}

export function createInstruments(ctx) {
  const noiseBuffer = createNoiseBuffer(ctx);
  let noiseStart = 0;

  function envelope(out, start, { length, gain, attack, hold = 0 }) {
    const amp = new GainNode(ctx, { gain: 0 });
    const peakAt = start + Math.min(attack, length * 0.5);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, peakAt);
    if (hold > attack) amp.gain.setValueAtTime(gain, start + hold);
    amp.gain.exponentialRampToValueAtTime(gain * QUIET, start + length);
    amp.gain.linearRampToValueAtTime(0, start + length + 0.01);
    amp.connect(out);
    return amp;
  }

  function glide(param, from, to, start, length) {
    param.setValueAtTime(from, start);
    if (to) param.exponentialRampToValueAtTime(to, start + length);
  }

  // `when` is an exact time on the context's clock, `delay` counts from it. A tone dies away over its
  // length, but only after `hold` seconds at full strength.
  function tone(out, { type = 'triangle', freq, to, length = 0.15, gain = 0.1, attack = 0.006, hold, delay = 0, when = ctx.currentTime }) {
    const start = when + delay;
    const osc = new OscillatorNode(ctx, { type });
    glide(osc.frequency, freq, to, start, length);
    osc.connect(envelope(out, start, { length, gain, attack, hold }));
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  function noise(out, { filter = 'bandpass', freq = 1200, to, q = 0.8, length = 0.12, gain = 0.1, attack = 0.004, delay = 0, when = ctx.currentTime }) {
    const start = when + delay;
    const source = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer, loop: true });
    const colour = new BiquadFilterNode(ctx, { type: filter, Q: q });
    glide(colour.frequency, freq, to, start, length);
    source.connect(colour).connect(envelope(out, start, { length, gain, attack }));
    noiseStart = (noiseStart + 0.37) % 1.7;
    source.start(start, noiseStart);
    source.stop(start + length + 0.02);
  }

  // Somewhere in the aisle: play into the returned node and it is heard from there.
  function from(out, { pan, loudness }) {
    const spot = new StereoPannerNode(ctx, { pan });
    spot.connect(new GainNode(ctx, { gain: loudness })).connect(out);
    return spot;
  }

  return { tone, noise, from, noiseBuffer };
}
