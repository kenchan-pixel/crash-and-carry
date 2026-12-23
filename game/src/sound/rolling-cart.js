// The unbroken sounds of one cart: wheels that rumble and hum faster, a wire basket that rattles more the
// fuller it is, wind that builds towards top speed, a squeaky castor at walking pace, the drift squeal, the rush
// of a boost, and the vacuum cleaner while it runs.

import { CART } from '../tuning.js';
import { getBasketLoad } from '../cart-load.js';

const FOLLOW_SEC = 0.05;
const WHEEL_ROUND = Math.PI * 2 * 0.47;
const SQUEAL_NOTES = [587, 698, 880, 1109]; // no tier yet, then one step up for every charge tier
const mix = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

export function createRollingCart(ctx, noiseBuffer, out) {
  const spot = new StereoPannerNode(ctx);
  spot.connect(out);
  const hiss = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer, loop: true });
  hiss.start();

  const silent = () => new GainNode(ctx, { gain: 0 });
  const filtered = (type, frequency, Q) => {
    const colour = new BiquadFilterNode(ctx, { type, frequency, Q });
    const amp = silent();
    hiss.connect(colour).connect(amp).connect(spot);
    return { colour, amp };
  };
  const hum = (type, frequency, into) => {
    const osc = new OscillatorNode(ctx, { type, frequency });
    osc.connect(into);
    osc.start();
    return osc;
  };

  const rumble = filtered('lowpass', 160, 0.7);
  const rush = filtered('bandpass', 700, 1.6);
  const wind = filtered('bandpass', 500, 0.5);
  const rattle = filtered('bandpass', 2300, 2.2);
  const drone = silent();
  drone.connect(spot);
  const droneTone = hum('triangle', 60, drone);

  // One lump per half turn of the wheel shakes the rattle, the castor squeaks once a turn
  const lump = new GainNode(ctx, { gain: 0 });
  const wheelTurn = hum('triangle', 4, lump);
  lump.connect(rattle.amp.gain);
  const squeak = silent();
  const squeakTurn = new GainNode(ctx, { gain: 0 });
  wheelTurn.connect(squeakTurn).connect(squeak.gain);
  squeak.connect(spot);
  const squeakTone = hum('sine', 1250, squeak);

  const squeal = silent();
  const squealWarmth = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2600 });
  squealWarmth.connect(squeal).connect(spot);
  const squealTones = [hum('triangle', SQUEAL_NOTES[0], squealWarmth), hum('triangle', SQUEAL_NOTES[0] * 1.008, squealWarmth)];
  const shiver = new GainNode(ctx, { gain: 14 });
  hum('sine', 23, shiver);
  for (const { detune } of squealTones) shiver.connect(detune);

  const motor = silent();
  const motorCase = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1100 });
  motorCase.connect(motor).connect(spot);
  const motorTones = [hum('sawtooth', 90, motorCase), hum('triangle', 180, motorCase)];
  const suction = filtered('bandpass', 1400, 0.8);

  const steer = (param, value, sec = FOLLOW_SEC) => param.setTargetAtTime(value, ctx.currentTime, sec);

  function follow(racer, { pan, loudness }) {
    const speed = Math.abs(racer.speed);
    const pace = speed / CART.baseTopSpeed;
    const fullness = getBasketLoad(racer.basket) / CART.loadCap;
    const { active: drifting, tier, boostTimer } = racer.drift;
    const rolling = loudness * Math.min(1, speed / 3);

    steer(spot.pan, pan);
    // A heavy cart rumbles deeper and louder and its goods rattle; an empty one hums higher
    steer(rumble.colour.frequency, mix(90, 330, pace) * mix(1.1, 0.8, fullness));
    steer(rumble.amp.gain, rolling * mix(0.1, 0.26, pace) * mix(0.85, 1.25, fullness));
    steer(droneTone.frequency, mix(46, 128, pace) * mix(1.12, 0.88, fullness));
    steer(drone.gain, rolling * mix(0.015, 0.045, pace));
    const shake = rolling * mix(0.015, 0.1, pace ** 1.6) * mix(0.45, 1.5, fullness);
    steer(rattle.colour.frequency, mix(1700, 2900, pace));
    steer(rattle.amp.gain, shake);
    steer(lump.gain, shake * 0.9);
    steer(wheelTurn.frequency, Math.max(0.5, speed / WHEEL_ROUND));
    // Nothing below half speed, then it grows and rises, and goes on rising in a boost
    const gale = Math.max(0, pace - 0.45) / 0.55;
    steer(wind.colour.frequency, 420 + 900 * gale, 0.1);
    steer(wind.amp.gain, loudness * Math.min(0.3, 0.15 * gale * gale), 0.1);
    const walking = rolling * Math.max(0, 1 - speed / 13) * 0.02;
    steer(squeak.gain, walking * 0.5);
    steer(squeakTurn.gain, walking);
    steer(squeakTone.frequency, 1150 + speed * 22);

    squealTones.forEach(({ frequency }, i) => steer(frequency, SQUEAL_NOTES[tier] * (1 + i * 0.008), 0.03));
    steer(squeal.gain, drifting ? loudness * (0.015 + tier * 0.0045) : 0, drifting ? 0.05 : 0.025);

    // The boost rushes in, climbs, and dies away over its last quarter second
    const boost = Math.min(1, boostTimer / 0.25);
    steer(rush.colour.frequency, boostTimer > 0 ? 1500 : 600, boostTimer > 0 ? 0.22 : 0.1);
    steer(rush.amp.gain, loudness * (boost * 0.2 + (drifting ? 0.03 : 0)), boostTimer > 0 ? 0.05 : 0.09);

    // The vacuum winds up when it is switched on and sinks away as it stops
    const isSucking = racer.vacuumTimer > 0;
    motorTones.forEach(({ frequency }, i) => steer(frequency, (isSucking ? 214 : 90) * (1 + i * 1.01), 0.22));
    steer(motor.gain, isSucking ? loudness * 0.055 : 0, 0.12);
    steer(suction.amp.gain, isSucking ? loudness * 0.11 : 0, 0.15);
  }

  function hush() {
    for (const { gain } of [rumble.amp, rush.amp, wind.amp, rattle.amp, drone, lump, squeak, squeakTurn, squeal, motor, suction.amp]) steer(gain, 0, 0.03);
  }

  return { follow, hush };
}
