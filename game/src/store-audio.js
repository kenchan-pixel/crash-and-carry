// Switches the store's sound on and off: browsers only allow sound after a key or click, and it must
// fall silent when the tab is hidden or loses focus. What is played lives in sound/race-sound.js.

import { createRaceSound } from './sound/race-sound.js';

const FADE_OUT_MS = 60;

export function createStoreAudio(getSettings) {
  let ctx = null;
  let sound = null;
  let musicLap = 0;

  const isAway = () => document.hidden || !document.hasFocus();

  function unlock() {
    if (!ctx) {
      if (!window.AudioContext) return;
      ctx = new AudioContext({ latencyHint: 'interactive' });
      sound = createRaceSound(ctx);
    }
    if (isAway()) return;
    ctx.resume().catch(() => {}); // refused until the first real key or click; the next one tries again
    sound.open();
  }

  function leave() {
    if (!ctx) return;
    sound.close();
    setTimeout(() => {
      if (isAway()) ctx.suspend().catch(() => {});
    }, FADE_OUT_MS);
  }

  function comeBack() {
    if (ctx) unlock();
  }

  window.addEventListener('blur', leave);
  window.addEventListener('focus', comeBack);
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : comeBack()));

  // While the sound card sleeps nothing may be played: it would all burst out together on waking
  const whenAwake = (name) => (...args) => {
    if (ctx?.state === 'running') sound[name](...args);
  };

  return {
    unlock,
    startMusic(lap) {
      musicLap = lap;
    },
    stopMusic() {
      musicLap = 0;
    },
    playBeep: whenAwake('playBeep'),
    playCountdown: whenAwake('playCountdown'),
    playLapChime: whenAwake('playLapChime'),
    playFinishFanfare: whenAwake('playFinishFanfare'),
    playThrow: whenAwake('playThrow'),
    playHorn: whenAwake('playHorn'),
    playBoost: whenAwake('playBoost'),
    playKnock: whenAwake('playKnock'),
    // Once per frame; `state` is the running race, or null in menus and pauses
    update(state, events) {
      if (ctx?.state !== 'running') return;
      const { musicVolume, sfxVolume, announceVolume } = getSettings();
      sound.follow({ volumes: { music: musicVolume, sfx: sfxVolume, announce: announceVolume }, musicLap, state, events });
    },
  };
}
