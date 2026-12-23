// Plugs the gamepad into the game: what its buttons do in a race and in each menu, letting go, and the rumble.
// Without a pad it does nothing at all, so the keyboard and the touch pads are left exactly as they were.

import { createGamepadHands } from './gamepad-hands.js';
import { walkMenu } from './menu-keys.js';

// A press in a race: the control it taps. Pause, restart and horn are the session's business.
const RACE_TAP_OF = { A: 'drive', RT: 'drive', LB: 'drift', RB: 'drift', X: 'boost', Y: 'swap', B: 'throw' };
const HELD_CONTROLS = ['drive', 'brake', 'drift'];
const RUMBLE_OF = { // what the player feels: [strong, weak, ms]
  'spin-hit': [1, 0.7, 320], landing: [0.5, 0.3, 140], 'gate-smashed': [1, 0.8, 380], 'wall-bump': [0.45, 0.2, 90], 'fizz-boost': [0.2, 0.6, 180],
};

const noop = () => {};
const isShown = (root) => root && !root.hidden;
const buttonsIn = (root) => [...root.querySelectorAll('button:not(:disabled)')].filter((button) => button.offsetParent);

// A slider takes left and right from the keyboard itself; a pad has to nudge it
function nudgeSlider(slider, code) {
  const step = Number(slider.step) || 1;
  slider.value = Number(slider.value) + (code === 'ArrowRight' ? step : -step);
  slider.dispatchEvent(new Event('input', { bubbles: true }));
}

export function createGamepadWiring(ctx, session, { titleRoot, pauseRoot, settingsRoot, receiptRoot }) {
  const { controls, ui, resumeCount } = ctx;
  const hands = createGamepadHands();

  function releaseRace() {
    controls.steerWithStick(0);
    HELD_CONTROLS.forEach(controls.releasePad);
  }

  function handleRace({ steer, held, pullingBack, pressed }, isRunning) {
    controls.steerWithStick(steer);
    for (const control of HELD_CONTROLS) (held[control] ? controls.holdPad : controls.releasePad)(control);
    if (!isRunning) return;
    for (const name of pressed) {
      if (name === 'B' && pullingBack) controls.throwBack();
      else if (RACE_TAP_OF[name]) controls.tap(RACE_TAP_OF[name]);
      else if (name === 'Up') session.honk();
      else if (name === 'Start') session.pauseRace();
      else if (name === 'Back') session.startFreshRace(ctx.currentSeed);
    }
  }

  const menuRoot = () => [settingsRoot, receiptRoot, pauseRoot, titleRoot].find(isShown);

  function accept(root) {
    const focused = document.activeElement;
    const isPrinting = root === receiptRoot && root.querySelector('[data-part="actions"]')?.hidden;
    if (isPrinting) root.querySelector('[data-part="roll"]').click();
    else if (root.contains(focused) && focused !== root) focused.click();
    else buttonsIn(root)[0]?.focus();
  }

  function goBack(root) {
    if (root === settingsRoot) settingsRoot.querySelector('[data-action="back"]')?.click();
    else if (root === receiptRoot) root.querySelector('[data-part="menu"]:not([hidden])')?.click();
    else if (root === pauseRoot) {
      ui.hideMenus();
      session.resumeRace();
    }
  }

  function handleMenu({ menuCode, pressed }) {
    const root = menuRoot();
    if (!root) return;
    const focused = document.activeElement;
    if (menuCode && focused?.type === 'range' && menuCode.match(/Left|Right/)) nudgeSlider(focused, menuCode);
    else if (menuCode) walkMenu(root, { code: menuCode, preventDefault: noop });
    for (const name of pressed) {
      if (name === 'A') accept(root);
      else if (name === 'B' || (name === 'Start' && root === pauseRoot)) goBack(root);
    }
  }

  function release() {
    releaseRace();
    controls.letGo();
  }

  return {
    // Once per animation frame, before the simulation steps
    poll(nowMs) {
      if (ctx.replayReq) return;
      const read = hands.poll(nowMs);
      if (!read) return;
      if (read.lost) {
        release();
        if (session.isRaceRunning()) session.pauseRace();
        return;
      }
      if (read.pressed.length > 0) ctx.audio.unlock();
      const isRunning = session.isRaceRunning();
      if (isRunning || resumeCount.isRunning()) handleRace(read, isRunning);
      else {
        releaseRace();
        handleMenu(read);
      }
    },
    // The events of this frame, for the buzz; a calm setting keeps the pad still
    rumbleFor(events) {
      if (ui.getSettings().reducedMotion) return;
      const felt = events.find((event) => event.isPlayer && RUMBLE_OF[event.type]);
      if (felt) hands.rumble(...RUMBLE_OF[felt.type]);
    },
    release,
  };
}
