// The store's mixing desk: three faders (music, effects, tannoy), a duck for the music under big moments,
// and a limiter with a soft ceiling, so however much happens at once the speakers never clip.

const FADER_SEC = 0.03;
const CEILING = 0.89; // about -1 dBFS

// Straight line up to 70% of the ceiling, then bends over and never passes it.
function softCeilingCurve() {
  const curve = new Float32Array(2049);
  const knee = CEILING * 0.7;
  const room = CEILING - knee;
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const size = Math.abs(x);
    curve[i] = Math.sign(x) * (size <= knee ? size : knee + room * Math.tanh((size - knee) / room));
  }
  return curve;
}

export function createMixingDesk(ctx) {
  const fader = () => new GainNode(ctx, { gain: 0 });
  const music = fader();
  const effects = fader();
  const tannoy = fader();
  const musicDuck = new GainNode(ctx, { gain: 1 });
  const main = new GainNode(ctx, { gain: 0 });
  const softTop = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 6500, gain: -5 });
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -12, knee: 6, ratio: 12, attack: 0.003, release: 0.16 });
  const ceiling = new WaveShaperNode(ctx, { curve: softCeilingCurve() });

  music.connect(musicDuck).connect(main);
  effects.connect(main);
  tannoy.connect(main);
  main.connect(softTop).connect(limiter).connect(ceiling).connect(ctx.destination);

  const ride = (param, value, sec = FADER_SEC) => param.setTargetAtTime(value, ctx.currentTime, sec);

  return {
    music,
    effects,
    tannoy,
    setFaders(volumes) {
      ride(music.gain, volumes.music);
      ride(effects.gain, volumes.sfx);
      ride(tannoy.gain, volumes.announce);
    },
    // Fades the whole desk in or out, e.g. before the browser stops the sound card.
    open: () => ride(main.gain, 0.9),
    close: () => ride(main.gain, 0, 0.012),
    // Pulls the music down to `level` for a moment and lets it swell back.
    duckMusic(level, holdSec) {
      const { gain } = musicDuck;
      const now = ctx.currentTime;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(level, now, 0.02);
      gain.setTargetAtTime(1, now + holdSec, 0.25);
    },
  };
}
