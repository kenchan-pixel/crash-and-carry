// Thumb pads for phones and tablets. They hold the same controls as the keys; DRIVE is always held.

import { findParts, print } from './price-lettering.js';

export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

const ARROW = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M28 6V34L8 20Z"/></svg>';

const PULL_PX = 22; // THROW pulled down this far throws behind the cart
const PIPS = '<span class="fizz-pips"><i></i><i></i><i></i></span>';

// holdPad, releasePad: a control that lasts as long as the thumb. onTap(control): one that happens once.
export function createTouchControls(root, { holdPad, releasePad, onTap, onThrowBack, onPause }) {
  root.innerHTML = `
    <div class="thumb-pads" data-part="pads" hidden>
      <div class="thumb-pair" data-part="wheelPads">
        <button type="button" class="thumb-pad" data-part="left" aria-label="STEER LEFT">${ARROW}</button>
        <button type="button" class="thumb-pad thumb-pad--right" data-part="right" aria-label="STEER RIGHT">${ARROW}</button>
      </div>
      <div class="race-pads" data-part="racePads">
        <button type="button" class="thumb-pad thumb-pad--throw" data-part="throw">THROW<small>PULL ▼ BACK</small></button>
        <button type="button" class="thumb-pad thumb-pad--drift" data-part="drift">DRIFT</button>
        <button type="button" class="thumb-pad thumb-pad--boost" data-part="boost">BOOST${PIPS}</button>
      </div>
      <button type="button" class="thumb-pad thumb-pad--push" data-part="push"></button>
      <button type="button" class="thumb-pad thumb-pad--pause" data-part="pause" aria-label="PAUSE"><i></i><i></i></button>
    </div>
    <div class="turn-phone"><b>TURN YOUR PHONE SIDEWAYS</b><span>THE AISLES ARE WIDE, NOT TALL</span></div>`;
  const parts = findParts(root);
  const pips = [...parts.boost.querySelectorAll('i')];
  let isHopNext = false;
  let throwFromY = null; // where the thumb came down on THROW, until it has thrown

  function onTouch(pad, press, release = () => {}) {
    pad.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      pad.setPointerCapture(event.pointerId);
      pad.classList.add('is-pressed');
      press(event);
    });
    pad.addEventListener('lostpointercapture', () => {
      pad.classList.remove('is-pressed');
      release();
    });
  }

  function holdControl(pad, control) {
    onTouch(pad, () => holdPad(control), () => releasePad(control));
  }

  holdControl(parts.left, 'left');
  holdControl(parts.right, 'right');
  holdControl(parts.drift, 'drift');
  onTouch(parts.boost, () => onTap('boost'));
  onTouch(parts.push, () => onTap(isHopNext ? 'drift' : 'drive'));
  onTouch(parts.pause, onPause);
  onTouch(parts.throw, ({ clientY }) => { throwFromY = clientY; }, () => {
    if (throwFromY !== null) onTap('throw');
    throwFromY = null;
  });
  parts.throw.addEventListener('pointermove', ({ clientY }) => {
    if (throwFromY === null || clientY - throwFromY < PULL_PX) return;
    throwFromY = null;
    onThrowBack();
  });
  root.addEventListener('contextmenu', (event) => event.preventDefault());
  window.matchMedia('(orientation: portrait)').addEventListener('change', ({ matches }) => {
    if (matches) onPause();
  });
  root.hidden = false;

  function update({ isRunning, pushPrompt, fizz }) {
    parts.pads.hidden = !isRunning;
    if (!isRunning) return;
    holdPad('drive');
    isHopNext = Boolean(pushPrompt?.isHopStep);
    parts.push.hidden = !pushPrompt;
    parts.racePads.hidden = parts.wheelPads.hidden = Boolean(pushPrompt);
    print(parts.push, isHopNext ? 'HOP ON!' : 'PUSH');
    parts.push.classList.toggle('is-hop', isHopNext);
    parts.boost.classList.toggle('is-ready', fizz >= 1);
    pips.forEach((pip, i) => pip.classList.toggle('is-full', fizz >= i + 1));
  }

  return { update };
}
