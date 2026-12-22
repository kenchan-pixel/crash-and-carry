// Thumb pads for phones and tablets. They hold the same controls as the keys; DRIVE is always held.

import { findParts, print } from './price-lettering.js';

export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

const ARROW = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M28 6V34L8 20Z"/></svg>';

export function createTouchControls(root, { holdPad, releasePad, onPush, onHop, onThrow, onPause }) {
  root.innerHTML = `
    <div class="thumb-pads" data-part="pads" hidden>
      <div class="thumb-pair thumb-pair--left">
        <button type="button" class="thumb-pad" data-part="left" aria-label="STEER LEFT">${ARROW}</button>
        <button type="button" class="thumb-pad thumb-pad--right" data-part="right" aria-label="STEER RIGHT">${ARROW}</button>
      </div>
      <div class="thumb-pair thumb-pair--right" data-part="racePads">
        <button type="button" class="thumb-pad thumb-pad--throw" data-part="throw">THROW</button>
        <button type="button" class="thumb-pad thumb-pad--drift" data-part="drift">DRIFT</button>
      </div>
      <button type="button" class="thumb-pad thumb-pad--push" data-part="push"></button>
      <button type="button" class="thumb-pad thumb-pad--pause" data-part="pause" aria-label="PAUSE"><i></i><i></i></button>
    </div>
    <div class="turn-phone"><b>TURN YOUR PHONE SIDEWAYS</b><span>THE AISLES ARE WIDE, NOT TALL</span></div>`;
  const parts = findParts(root);
  let isHopNext = false;

  function onTouch(pad, press, release = () => {}) {
    pad.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      pad.setPointerCapture(event.pointerId);
      pad.classList.add('is-pressed');
      press();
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
  onTouch(parts.throw, onThrow);
  onTouch(parts.push, () => (isHopNext ? onHop() : onPush()));
  onTouch(parts.pause, onPause);
  root.addEventListener('contextmenu', (event) => event.preventDefault());
  window.matchMedia('(orientation: portrait)').addEventListener('change', ({ matches }) => {
    if (matches) onPause();
  });
  root.hidden = false;

  function update({ isRunning, pushPrompt }) {
    parts.pads.hidden = !isRunning;
    if (!isRunning) return;
    holdPad('drive');
    isHopNext = Boolean(pushPrompt?.isHopStep);
    parts.push.hidden = !pushPrompt;
    parts.racePads.hidden = Boolean(pushPrompt);
    print(parts.push, isHopNext ? 'HOP ON!' : 'PUSH');
    parts.push.classList.toggle('is-hop', isHopNext);
  }

  return { update };
}
