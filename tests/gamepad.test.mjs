// The gamepad's hands: dead zone, presses against holds, throwing backwards, and the keyboard left alone.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createGamepadHands, quietPad, readPad, stickSteer } from '../game/src/gamepad-hands.js';
import { usualBindings } from '../game/src/key-bindings.js';
import { createShopperControls } from '../game/src/shopper-controls.js';

const BUTTON_INDEX = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Back: 8, Start: 9, Up: 12, Down: 13, Left: 14, Right: 15 };

// A pad with the named buttons down (a trigger may carry its own pull: 'RT:0.1') and the sticks where asked
function padWith(names = [], axes = [0, 0, 0, 0]) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  for (const entry of names) {
    const [name, pull = 1] = entry.split(':');
    buttons[BUTTON_INDEX[name]] = { pressed: Number(pull) > 0.5, value: Number(pull) };
  }
  return { buttons, axes };
}

test('the stick does nothing inside its dead zone and starts from zero outside it', () => {
  assert.equal(stickSteer(0.17), 0);
  assert.equal(stickSteer(-0.18), 0);
  assert.ok(stickSteer(0.25) > 0 && stickSteer(0.25) < 0.1);
  assert.equal(stickSteer(1), 1);
  assert.equal(stickSteer(-1), -1);
  assert.ok(stickSteer(0.5) < 0.5); // curved: halfway is less than half
});

test('the D-pad steers when the stick is still, the stick wins when it is pushed', () => {
  assert.equal(readPad(padWith(['Left']), quietPad(), 0).steer, -1);
  assert.equal(readPad(padWith(['Right'], [-1, 0]), quietPad(), 0).steer, -1);
  assert.equal(readPad(padWith([], [0.1, 0]), quietPad(), 0).steer, 0);
});

test('a button taps once on the frame it goes down, not while it is held', () => {
  const first = readPad(padWith(['X']), quietPad(), 0);
  const second = readPad(padWith(['X']), first.state, 16);
  const released = readPad(padWith([]), second.state, 32);
  const again = readPad(padWith(['X']), released.state, 48);
  assert.deepEqual([first.pressed, second.pressed, released.pressed, again.pressed], [['X'], [], [], ['X']]);
});

test('drive stays held with A or a pulled trigger, and a feather on the trigger is nothing', () => {
  assert.equal(readPad(padWith(['A']), quietPad(), 0).held.drive, true);
  assert.equal(readPad(padWith(['RT:0.6']), quietPad(), 0).held.drive, true);
  assert.equal(readPad(padWith(['RT:0.1']), quietPad(), 0).held.drive, false);
  const held = readPad(padWith(['RT:0.6']), readPad(padWith(['RT:0.6']), quietPad(), 0).state, 16);
  assert.deepEqual([held.held.drive, held.pressed], [true, []]);
  assert.deepEqual(readPad(padWith(['LT', 'RB']), quietPad(), 0).held, { drive: false, brake: true, drift: true });
});

test('pulling the stick down says a throw goes behind the cart', () => {
  assert.equal(readPad(padWith(['B'], [0, 0.9]), quietPad(), 0).pullingBack, true);
  assert.equal(readPad(padWith(['B'], [0, 0.2]), quietPad(), 0).pullingBack, false);
});

test('a held menu direction steps at once and then every 220 ms', () => {
  const steps = [];
  let state = quietPad();
  for (let ms = 0; ms <= 500; ms += 20) {
    const read = readPad(padWith(['Down']), state, ms);
    ({ state } = read);
    if (read.menuCode) steps.push([ms, read.menuCode]);
  }
  assert.deepEqual(steps, [[0, 'ArrowDown'], [220, 'ArrowDown'], [440, 'ArrowDown']]);
});

test('with no pad at all the keys steer, drive and throw back exactly as before', () => {
  const controls = createShopperControls(() => ({ keys: usualBindings(), steering: 1, autoPush: false }));
  controls.keyDown('KeyW');
  controls.keyDown('KeyD');
  const input = controls.read();
  assert.equal(input.throttle, 1);
  assert.ok(input.steer > 0 && input.steer < 1);
  for (let tick = 0; tick < 30; tick++) controls.read();
  assert.equal(controls.read().steer, 1);
  controls.keyDown('KeyS');
  assert.equal(controls.read().aimBack, true);
});

test('the stick steers by its own amount, and the keys take over again when it lets go', () => {
  const controls = createShopperControls(() => ({ keys: usualBindings(), steering: 1, autoPush: false }));
  controls.steerWithStick(0.4);
  for (let tick = 0; tick < 30; tick++) controls.read();
  assert.ok(Math.abs(controls.read().steer - 0.4) < 1e-9);
  controls.steerWithStick(0);
  controls.keyDown('KeyA');
  for (let tick = 0; tick < 30; tick++) controls.read();
  assert.equal(controls.read().steer, -1);
});

test('letting go releases the pad: drive, brake, drift, stick and taps', () => {
  const controls = createShopperControls(() => ({ keys: usualBindings(), steering: 1, autoPush: false }));
  for (const control of ['drive', 'brake', 'drift']) controls.holdPad(control);
  controls.steerWithStick(1);
  controls.throwBack();
  controls.letGo();
  const input = controls.read();
  assert.deepEqual([input.throttle, input.brake, input.drift, input.steer, input.aimBack, input.useItem], [0, 0, false, 0, false, false]);
});

test('a throw with the stick pulled back leaves the cart aiming back for a moment, with the brake it stays so', () => {
  const controls = createShopperControls(() => ({ keys: usualBindings(), steering: 1, autoPush: false }));
  controls.throwBack();
  const input = controls.read();
  assert.deepEqual([input.useItem, input.aimBack], [true, true]);
  controls.holdPad('brake');
  for (let tick = 0; tick < 60; tick++) controls.read();
  assert.equal(controls.read().aimBack, true);
});

test('a page that forbids gamepads is a page without one', () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads() { throw new Error('SecurityError'); } } });
  try {
    assert.equal(createGamepadHands().poll(0), null);
  } finally {
    if (real) Object.defineProperty(globalThis, 'navigator', real);
    else delete globalThis.navigator;
  }
});

test('an idle pad does not take the thumb off the glass', () => {
  const controls = createShopperControls(() => ({ keys: usualBindings(), steering: 1, autoPush: false }));
  controls.holdPad('drive');
  controls.holdPad('drift');
  controls.holdButtons({ drive: false, brake: false, drift: false });
  const touching = controls.read();
  assert.deepEqual([touching.throttle, touching.brake, touching.drift], [1, 0, true]);
  controls.releasePad('drive');
  controls.holdButtons({ brake: true });
  const both = controls.read();
  assert.deepEqual([both.throttle, both.brake, both.drift], [0, 1, true]);
  controls.letGo();
  assert.equal(controls.read().brake, 0);
});
