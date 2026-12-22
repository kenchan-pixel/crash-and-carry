const ORGAN_PATTERN = [
  523.25, 0, 659.25, 587.33, 659.25, 0, 783.99, 659.25,
  587.33, 0, 698.46, 659.25, 587.33, 493.88, 523.25, 0,
];

const BASS_PATTERN = [
  130.81, 130.81, 164.81, 196.0, 174.61, 174.61, 196.0, 220.0,
  146.83, 146.83, 174.61, 220.0, 196.0, 174.61, 164.81, 146.83,
];

function safeVol(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

export function createStoreAudio(getSettings = () => ({})) {
  let ctx = null;
  let noiseBuffer = null;
  let muted = false;
  let musicPlaying = false;
  let currentLap = 1;
  let stepIndex = 0;
  let stepAccum = 0;
  let suspendedByVisibility = false;

  function readVolumes() {
    const s = (typeof getSettings === 'function' ? getSettings() : null) || {};
    return {
      music: muted ? 0 : safeVol(s.musicVolume, 0.55),
      sfx: muted ? 0 : safeVol(s.sfxVolume, 0.8),
      announce: muted ? 0 : safeVol(s.announceVolume, 0.85),
    };
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      const length = Math.floor(ctx.sampleRate * 0.25);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      return ctx;
    } catch {
      ctx = null;
      return null;
    }
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended' && !document.hidden) {
      c.resume().catch(() => {});
    }
  }

  function handleAutoSuspend() {
    if (!ctx) return;
    if (document.hidden) {
      suspendedByVisibility = true;
      ctx.suspend().catch(() => {});
    } else if (suspendedByVisibility) {
      suspendedByVisibility = false;
      if (!muted) ctx.resume().catch(() => {});
    }
  }

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  document.addEventListener('visibilitychange', handleAutoSuspend);
  window.addEventListener('blur', () => {
    if (ctx && ctx.state === 'running') {
      suspendedByVisibility = true;
      ctx.suspend().catch(() => {});
    }
  });
  window.addEventListener('focus', () => {
    if (ctx && suspendedByVisibility && !document.hidden && !muted) {
      suspendedByVisibility = false;
      ctx.resume().catch(() => {});
    }
  });

  function playTone({ type = 'triangle', freq = 440, endFreq = null, duration = 0.14, gain = 0.12, delay = 0 }) {
    const c = ensureContext();
    if (!c || c.state !== 'running' || gain <= 0.0005) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise({ duration = 0.08, gain = 0.08, highpass = 2200, delay = 0 }) {
    const c = ensureContext();
    if (!c || !noiseBuffer || c.state !== 'running' || gain <= 0.0005) return;
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpass, now);
    const amp = c.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function triggerMusicStep() {
    const vol = readVolumes().music;
    if (vol <= 0.001) return;

    const idx = stepIndex % 16;
    const organFreq = ORGAN_PATTERN[idx];
    if (organFreq > 0) {
      const dur = currentLap >= 3 ? 0.11 : 0.15;
      playTone({ type: 'triangle', freq: organFreq, duration: dur, gain: vol * 0.12 });
      playTone({ type: 'sine', freq: organFreq * 2, duration: dur * 0.85, gain: vol * 0.05 });
    }

    if (currentLap >= 2) {
      const bassFreq = BASS_PATTERN[idx];
      if (bassFreq > 0 && (idx % 2 === 0 || currentLap >= 3)) {
        playTone({ type: 'triangle', freq: bassFreq, duration: 0.16, gain: vol * 0.15 });
      }
    }

    // Snare on beats 2 and 4 (steps 4 and 12), hi-hat groove
    if (idx === 4 || idx === 12) {
      playNoise({ duration: 0.09, gain: vol * 0.11, highpass: 1400 });
      playTone({ type: 'triangle', freq: 185, endFreq: 95, duration: 0.07, gain: vol * 0.1 });
    } else if (idx % 2 === 0 || currentLap >= 3) {
      playNoise({ duration: 0.032, gain: vol * 0.045, highpass: 5200 });
    }
    if (idx === 0 || idx === 8) {
      playTone({ type: 'sine', freq: 115, endFreq: 48, duration: 0.11, gain: vol * 0.16 });
    }
  }

  function setMuted(isMuted) {
    muted = Boolean(isMuted);
    if (!ctx) return;
    if (muted && ctx.state === 'running') ctx.suspend().catch(() => {});
    else if (!muted && !document.hidden && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function startMusic(lap = 1) {
    currentLap = Math.max(1, Math.min(3, Math.round(Number(lap) || 1)));
    if (!musicPlaying) {
      musicPlaying = true;
      stepIndex = 0;
      stepAccum = 0;
    }
  }

  function stopMusic() {
    musicPlaying = false;
    stepAccum = 0;
  }

  function playBeep(price = 20) {
    const vol = readVolumes().sfx;
    if (vol <= 0.001) return;
    const clamped = Math.max(8, Math.min(180, Number(price) || 20));
    const norm = Math.min(1, (clamped - 8) / 82);
    const freq = 640 + norm * 920;
    playTone({ type: 'square', freq, duration: 0.085, gain: vol * 0.11 });
    playTone({ type: 'sine', freq: freq * 1.5, duration: 0.06, gain: vol * 0.06 });
    if (clamped > 95) {
      playTone({ type: 'triangle', freq: freq * 1.25, duration: 0.11, gain: vol * 0.1, delay: 0.07 });
    }
  }

  function playCountdown(step, isGo = false) {
    const vol = readVolumes().announce;
    if (vol <= 0.001) return;
    if (isGo) {
      playTone({ type: 'triangle', freq: 880, duration: 0.28, gain: vol * 0.18 });
      playTone({ type: 'square', freq: 1108.73, duration: 0.24, gain: vol * 0.1, delay: 0.05 });
    } else {
      const pitch = 440 + Math.max(0, 3 - (Number(step) || 1)) * 35;
      playTone({ type: 'triangle', freq: pitch, duration: 0.18, gain: vol * 0.16 });
    }
  }

  function playThrow(goodId = 'watermelon') {
    const vol = readVolumes().sfx;
    if (vol <= 0.001) return;
    if (goodId === 'soda') {
      playNoise({ duration: 0.16, gain: vol * 0.14, highpass: 3400 });
      playTone({ type: 'sine', freq: 340, endFreq: 760, duration: 0.12, gain: vol * 0.12 });
    } else if (goodId === 'oil') {
      playTone({ type: 'sine', freq: 520, endFreq: 210, duration: 0.16, gain: vol * 0.14 });
    } else if (goodId === 'tp') {
      playNoise({ duration: 0.13, gain: vol * 0.1, highpass: 2400 });
      playTone({ type: 'triangle', freq: 620, endFreq: 420, duration: 0.1, gain: vol * 0.08 });
    } else if (goodId === 'vacuum') {
      playTone({ type: 'sawtooth', freq: 90, endFreq: 380, duration: 0.7, gain: vol * 0.1 });
      playNoise({ duration: 0.24, gain: vol * 0.1, highpass: 700 });
      playNoise({ duration: 0.24, gain: vol * 0.12, highpass: 1500, delay: 0.22 });
    } else if (goodId === 'tv') {
      playTone({ type: 'square', freq: 240, endFreq: 110, duration: 0.18, gain: vol * 0.15 });
    } else {
      playTone({ type: 'triangle', freq: 320, endFreq: 150, duration: 0.17, gain: vol * 0.16 });
      playNoise({ duration: 0.08, gain: vol * 0.09, highpass: 1200 });
    }
  }

  // The prize is a chord of truck air horns; every other cart has a rubber bulb.
  function playHorn(isAirHorn) {
    const vol = readVolumes().sfx;
    if (vol <= 0.001) return;
    if (isAirHorn) {
      for (const freq of [277.18, 349.23, 440]) {
        playTone({ type: 'sawtooth', freq, endFreq: freq * 0.985, duration: 0.75, gain: vol * 0.085 });
        playTone({ type: 'square', freq: freq * 1.006, duration: 0.6, gain: vol * 0.035 });
      }
    } else {
      playTone({ type: 'square', freq: 310, endFreq: 440, duration: 0.09, gain: vol * 0.1 });
      playTone({ type: 'square', freq: 430, endFreq: 250, duration: 0.16, gain: vol * 0.1, delay: 0.09 });
    }
  }

  function playHitSpin() {
    const vol = readVolumes().sfx;
    if (vol <= 0.001) return;
    playTone({ type: 'sawtooth', freq: 540, endFreq: 135, duration: 0.34, gain: vol * 0.14 });
    playNoise({ duration: 0.16, gain: vol * 0.14, highpass: 900 });
    playTone({ type: 'square', freq: 280, endFreq: 190, duration: 0.14, gain: vol * 0.09, delay: 0.1 });
  }

  function playBoost(tier = 1) {
    const vol = readVolumes().sfx;
    if (vol <= 0.001) return;
    const t = Math.max(1, Math.min(3, Math.round(Number(tier) || 1)));
    const base = 360 + t * 90;
    playTone({ type: 'sawtooth', freq: base, endFreq: base * 2.1, duration: 0.26, gain: vol * 0.11 });
    playTone({ type: 'triangle', freq: base * 1.5, endFreq: base * 2.5, duration: 0.22, gain: vol * 0.1, delay: 0.04 });
    playNoise({ duration: 0.18, gain: vol * 0.08, highpass: 2600 });
  }

  function playLapChime(isFinalLap = false) {
    const vol = readVolumes().announce;
    if (vol <= 0.001) return;
    if (isFinalLap) {
      [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
        playTone({ type: 'square', freq: f, duration: 0.14, gain: vol * 0.11, delay: i * 0.09 });
      });
    } else {
      playTone({ type: 'triangle', freq: 659.25, duration: 0.16, gain: vol * 0.15, delay: 0 });
      playTone({ type: 'triangle', freq: 523.25, duration: 0.16, gain: vol * 0.15, delay: 0.14 });
      playTone({ type: 'triangle', freq: 783.99, duration: 0.26, gain: vol * 0.17, delay: 0.28 });
    }
  }

  function playFinishFanfare() {
    const vol = readVolumes().announce;
    if (vol <= 0.001) return;
    // Cash register bell + celebratory organ triad
    playTone({ type: 'sine', freq: 2093.0, duration: 0.35, gain: vol * 0.14, delay: 0 });
    playTone({ type: 'sine', freq: 2637.02, duration: 0.32, gain: vol * 0.1, delay: 0.05 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      playTone({ type: 'triangle', freq: f, duration: 0.24, gain: vol * 0.14, delay: 0.12 + i * 0.09 });
    });
  }

  function update(dt) {
    if (!musicPlaying || muted || document.hidden) return;
    if (!ctx || ctx.state !== 'running') return;
    const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const bpm = currentLap >= 3 ? 132 : 120;
    const sixteenthSec = 60 / bpm / 4;
    stepAccum += stepDt;
    while (stepAccum >= sixteenthSec) {
      stepAccum -= sixteenthSec;
      triggerMusicStep();
      stepIndex = (stepIndex + 1) % 16;
    }
  }

  return {
    unlock,
    setMuted,
    startMusic,
    stopMusic,
    playBeep,
    playCountdown,
    playThrow,
    playHorn,
    playHitSpin,
    playBoost,
    playLapChime,
    playFinishFanfare,
    update,
  };
}
