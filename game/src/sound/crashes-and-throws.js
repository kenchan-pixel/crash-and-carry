// Everything that flies, lands, bursts, scrapes or honks. Each sound is played into `out`, which may be
// somewhere to the left or right of the player (see where-it-comes-from.js).

export function createCrashesAndThrows({ tone, noise }) {
  function splat(out) {
    noise(out, { filter: 'lowpass', freq: 2600, to: 220, length: 0.3, gain: 0.5 });
    tone(out, { type: 'sine', freq: 190, to: 55, length: 0.22, gain: 0.42 });
    // Pulp and pips land a moment later
    [0.09, 0.15, 0.2, 0.28].forEach((delay, i) => {
      noise(out, { freq: 900 + i * 260, to: 420, q: 3, length: 0.07, gain: 0.16, delay });
    });
  }

  // A slide whistle going round and round as it falls
  function spin(out) {
    [0, 0.2, 0.4].forEach((delay, i) => {
      tone(out, { freq: 760 - i * 150, to: 430 - i * 95, length: 0.21, gain: 0.13 - i * 0.02, delay });
    });
    tone(out, { type: 'sine', freq: 150, to: 62, length: 0.26, gain: 0.3 });
  }

  function goodsClatter(out, pieces) {
    for (let i = 0; i < Math.min(5, pieces); i++) {
      const delay = 0.16 + i * 0.075;
      tone(out, { freq: 330 + ((i * 137) % 240), to: 180, length: 0.08, gain: 0.12, delay });
      noise(out, { freq: 1800, q: 1.6, length: 0.05, gain: 0.1, delay });
    }
  }

  function scrape(out) {
    noise(out, { freq: 1300, to: 620, q: 1.4, length: 0.2, gain: 0.3, attack: 0.008 });
    noise(out, { freq: 2300, to: 1500, q: 5, length: 0.14, gain: 0.12, delay: 0.03 });
    tone(out, { type: 'sine', freq: 135, to: 70, length: 0.13, gain: 0.26 });
  }

  function clang(out) {
    [523, 1319, 1987].forEach((freq, i) => tone(out, { type: 'sine', freq, length: 0.5 - i * 0.12, gain: 0.13 - i * 0.035 }));
    noise(out, { freq: 1500, length: 0.06, gain: 0.18 });
  }

  function knock(out) {
    tone(out, { freq: 230, to: 90, length: 0.18, gain: 0.3 });
    noise(out, { filter: 'lowpass', freq: 1500, to: 400, length: 0.12, gain: 0.26 });
    tone(out, { freq: 311, to: 262, length: 0.24, gain: 0.1, delay: 0.1 });
  }

  function slither(out) {
    noise(out, { freq: 700, to: 1700, q: 2.4, length: 0.26, gain: 0.22, attack: 0.05 });
    tone(out, { type: 'sine', freq: 420, to: 250, length: 0.26, gain: 0.09 });
  }

  function poof(out) {
    noise(out, { filter: 'lowpass', freq: 900, to: 260, length: 0.42, gain: 0.4, attack: 0.03 });
  }

  function avalanche(out) {
    for (let i = 0; i < 9; i++) {
      tone(out, { type: 'sine', freq: 170 - ((i * 37) % 60), to: 60, length: 0.16, gain: 0.26, delay: i * 0.085 });
    }
    noise(out, { filter: 'lowpass', freq: 700, to: 200, length: 0.9, gain: 0.3, attack: 0.05 });
  }

  const THROWS = {
    soda(out) {
      noise(out, { freq: 2600, to: 3400, q: 0.7, length: 0.3, gain: 0.16, attack: 0.02 });
      tone(out, { type: 'sine', freq: 260, to: 620, length: 0.09, gain: 0.16 });
    },
    oil(out) {
      [0, 0.09, 0.17].forEach((delay, i) => tone(out, { type: 'sine', freq: 300 + i * 60, to: 170, length: 0.1, gain: 0.17, delay }));
    },
    tp(out) {
      noise(out, { freq: 1100, to: 2300, q: 1.2, length: 0.3, gain: 0.16, attack: 0.03 });
    },
    tv(out) {
      tone(out, { type: 'sine', freq: 110, length: 0.3, gain: 0.2 });
      tone(out, { freq: 1200, to: 2400, length: 0.2, gain: 0.05, attack: 0.05 });
    },
    flour: poof,
    // Click of the switch; the motor itself is in rolling-cart.js for as long as it runs
    vacuum(out) {
      noise(out, { freq: 1900, q: 1.8, length: 0.04, gain: 0.2 });
      tone(out, { type: 'sine', freq: 170, to: 90, length: 0.1, gain: 0.2 });
    },
  };

  // Melons and turkeys are heavy: a swing through the air, then a rolling thud
  function heave(out) {
    noise(out, { freq: 500, to: 1300, q: 1.1, length: 0.18, gain: 0.24, attack: 0.05 });
    tone(out, { type: 'sine', freq: 210, to: 95, length: 0.2, gain: 0.26, delay: 0.1 });
  }

  // The album prize is a chord of lorry horns; every other cart has a rubber bulb
  function honk(out, isAirHorn) {
    if (isAirHorn) {
      for (const freq of [277, 349, 440]) {
        tone(out, { type: 'sawtooth', freq, to: freq * 0.985, length: 0.8, hold: 0.45, gain: 0.07, attack: 0.03 });
        tone(out, { freq: freq / 2, length: 0.7, hold: 0.4, gain: 0.08, attack: 0.04 });
      }
    } else {
      tone(out, { type: 'square', freq: 310, to: 440, length: 0.12, gain: 0.07, hold: 0.05 });
      tone(out, { type: 'square', freq: 430, to: 250, length: 0.2, gain: 0.07, hold: 0.05, delay: 0.1 });
    }
  }

  function boostKick(out, tier) {
    const root = [330, 392, 494, 587][tier];
    for (let i = 0; i <= tier; i++) tone(out, { freq: root * 1.25 ** i, to: root * 1.25 ** i * 1.5, length: 0.16, gain: 0.09, delay: i * 0.045 });
    noise(out, { freq: 500, to: 1900, length: 0.24, gain: 0.2, attack: 0.03 });
  }

  // The cap comes off with a pop, the bottle hisses, and the cart kicks forward
  function popBottle(out) {
    noise(out, { filter: 'highpass', freq: 1400, length: 0.035, gain: 0.5 });
    tone(out, { type: 'sine', freq: 240, to: 720, length: 0.07, gain: 0.34 });
    noise(out, { freq: 4200, to: 1800, q: 0.6, length: 0.55, gain: 0.2, attack: 0.02, delay: 0.03 });
    tone(out, { type: 'sine', freq: 120, to: 48, length: 0.26, gain: 0.34, delay: 0.02 });
    tone(out, { freq: 392, to: 880, length: 0.28, gain: 0.08, delay: 0.05 });
  }

  // Four arrows rattle by under the wheels, each a step higher
  function rollOverArrows(out) {
    [523, 659, 784, 1047].forEach((freq, i) => tone(out, { freq, to: freq * 1.06, length: 0.09, gain: 0.09, delay: i * 0.045 }));
    noise(out, { freq: 700, to: 2400, length: 0.26, gain: 0.18, attack: 0.04 });
  }

  function ram(out) {
    tone(out, { type: 'sine', freq: 150, to: 44, length: 0.24, gain: 0.5 });
    noise(out, { filter: 'lowpass', freq: 3200, to: 400, length: 0.16, gain: 0.42 });
    tone(out, { type: 'square', freq: 640, to: 520, length: 0.1, gain: 0.05, delay: 0.02 });
  }

  // A shove at the handlebar on the countdown: a creak, and a slap with two bright notes when it was on the beat
  function pushCart(out, isOnBeat) {
    noise(out, { freq: 420, to: 260, q: 2, length: 0.1, gain: 0.26 });
    if (!isOnBeat) return;
    noise(out, { freq: 1900, q: 1.1, length: 0.07, gain: 0.34, attack: 0.002 });
    tone(out, { type: 'sine', freq: 1568, length: 0.1, gain: 0.16 });
    tone(out, { type: 'sine', freq: 2093, length: 0.2, gain: 0.15, delay: 0.055 });
  }

  // Wheels leave the ramp: a rising whoop over rushing air. The landing is a thump with a rattle after it.
  function takeOff(out) {
    tone(out, { type: 'sine', freq: 260, to: 980, length: 0.42, gain: 0.16, attack: 0.03 });
    noise(out, { freq: 600, to: 2600, q: 0.7, length: 0.6, gain: 0.2, attack: 0.08 });
  }

  function touchDown(out) {
    tone(out, { type: 'sine', freq: 130, to: 42, length: 0.24, gain: 0.46 });
    noise(out, { filter: 'lowpass', freq: 2400, to: 300, length: 0.14, gain: 0.36 });
    for (let i = 0; i < 3; i++) noise(out, { filter: 'highpass', freq: 3000, length: 0.03, gain: 0.14, delay: 0.07 + i * 0.05 });
  }

  const drawInAir = (out) => noise(out, { freq: 380, to: 1500, q: 0.9, length: 0.45, gain: 0.16, attack: 0.2 });
  const setDownGood = (out) => tone(out, { type: 'sine', freq: 420, to: 760, length: 0.07, gain: 0.07 });

  return { takeOff, touchDown, popBottle, rollOverArrows, ram, pushCart, drawInAir, setDownGood, splat, spin, goodsClatter, scrape, clang, knock, slither, poof, avalanche, honk, boostKick, throwGood: (out, goodId) => (THROWS[goodId] ?? heave)(out) };
}
