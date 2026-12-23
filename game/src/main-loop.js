// Main browser entry point for CRASH & CARRY: Buy One, Get Wrecked.
// Wires store rendering, UI, audio, input, and the fixed 60 Hz frame loop.

// The game in the order a shopper meets it: the tracks, the line and the short cuts through them, what is thrown,
// then the race and its moves (race-session.js).
import './circuits/fresh-hall-tracks.js';
import './circuits/frozen-vault-tracks.js';
import './circuits/loading-bay-tracks.js';
import './circuits/closing-bell-tracks.js';
import './racing-line.js';
import './express-lane.js';
import './thrown-hazards.js';
import './rival-throws.js';
import { createRaceSession } from './race-session.js';
import { bindRaceInputs } from './input-wiring.js';
import { runReplayMode } from './replay-boot.js';
import { SIM } from './physics-tuning.js';
import { createStoreHall } from './store-hall.js';
import { createEffectsManager } from './race-effects.js';
import { createRaceStage } from './race-stage.js';
import { createRaceAnnouncer } from './race-announcer.js';
import { stampAlbumCard } from './race-results.js';
import { createFirstTips, nothingLearned } from './first-tips.js';
import { createResumeCount } from './resume-count.js';
import { createShopperControls } from './shopper-controls.js';
import { createGamepadWiring } from './gamepad-wiring.js';
import { createChaseCamera } from './chase-camera.js';
import { createFramePace } from './frame-pace.js';
import { drawAhead, flowOfTime } from './between-ticks.js';
import { createRaceHud } from './race-hud.js';
import { createCheckoutReceipt } from './checkout-receipt.js';
import { createStoreMenus } from './store-menus.js';
import { createLapClock } from './lap-clock.js';
import { createTouchControls, isTouchDevice } from './touch-controls.js';
import { createStoreAudio } from './store-audio.js';
import { createForgetfulStorage } from './save-slot.js';
import { asksForDirectory, parseReplayQuery } from './shot-replays.js';
import { createBestTimes } from './best-times.js';
import { createGhostCart } from './ghost-cart.js';

// Signs, price tags and number plates are drawn to canvas, so the typefaces must be in first.
await Promise.all(
  ['400 60px "Bowlby One"', '800 40px "Barlow Condensed"', '700 40px "Barlow Condensed"', '600 20px "IBM Plex Mono"'].map((f) => document.fonts.load(f))
);

const canvas = document.getElementById('game-canvas');
const hudRoot = document.getElementById('hud-root');
const receiptRoot = document.getElementById('receipt-root');
const titleRoot = document.getElementById('title-root');
const pauseRoot = document.getElementById('pause-root');
const settingsRoot = document.getElementById('settings-root');
const touchRoot = document.getElementById('touch-root');

const store = createStoreHall(canvas);
const { renderer, scene, camera } = store;
const chaseCamera = createChaseCamera(camera);
const effects = createEffectsManager(scene);
const stage = createRaceStage(scene, camera, effects);
const ghostCart = createGhostCart(scene);

const learned = nothingLearned();
const firstTips = createFirstTips(learned);
const replayReq = parseReplayQuery(window.location.search);
let session = null;

const controls = createShopperControls(() => ui.getSettings());
const hud = createRaceHud(hudRoot, { touch: isTouchDevice, keyFor: (control) => ui.keyFor(control), onSwap: () => controls.tap('swap') });
const lapClock = createLapClock();
const bestTimes = createBestTimes(replayReq ? createForgetfulStorage() : undefined);
const ui = createStoreMenus({
  bestTimes,
  openProgressStorage: replayReq ? createForgetfulStorage() : undefined,
  titleRoot,
  pauseRoot,
  settingsRoot,
  callbacks: {
    onPlayRace: (opts) => session.startQuickRace(opts),
    onPlayCup: (opts) => session.startCupRace(opts),
    onResume: () => session.resumeRace(),
    onRestart: () => session.startFreshRace(ctx.currentSeed),
    onMainMenu: () => session.returnToTitle(),
    onSettingsChange: (s) => session.applyRendererSettings(s),
    onPrizeChange: (prizeId) => session.showPrizeChoice(prizeId),
    onOpenGarage: () => session.openGarage(),
    onCartChange: (what) => session.showCartChange(what),
    onTurnCart: (radians) => session.turnCart(radians),
    onCloseGarage: () => session.closeGarage(),
  },
});
const touchControls = isTouchDevice
  ? createTouchControls(touchRoot, {
      holdPad: controls.holdPad,
      releasePad: controls.releasePad,
      onTap: controls.tap,
      onThrowBack: controls.throwBack,
      onPause: () => session.pauseRace(),
    })
  : null;
const audio = createStoreAudio(() => ui.getSettings());
const announce = createRaceAnnouncer({
  audio,
  hud,
  lapClock,
  learned,
  stampAlbum: (goodId, variant) => stampAlbumCard(ui, goodId, variant),
  honk: () => session.honk(),
});
const resumeCount = createResumeCount({
  onBeat: (beat) => audio.playCountdown(beat),
  onGo: () => {
    audio.playCountdown(0, true);
    session.continueRace();
  },
});
const receipt = createCheckoutReceipt(receiptRoot, {
  onContinue: () => session.continueFromReceipt(),
  onMainMenu: () => session.returnToTitle(),
  onBeep: (price) => audio.playBeep(price),
  onThump: () => audio.playKnock(),
  onMyCart: () => (replayReq ? session.leaveReplay() : ui.openCard('myCart')),
});
const framePace = createFramePace(() => session.applyRendererSettings(ui.getSettings()));

const ctx = {
  canvas, store, renderer, scene, camera, chaseCamera, effects, stage, ghostCart,
  controls, hud, lapClock, bestTimes, ui, touchControls, audio, announce,
  resumeCount, receipt, framePace, learned, firstTips, replayReq, isTouchDevice,
  circuit: null, scenery: null, sim: null, paused: false, currentSeed: 1977,
  raceSessionCount: 0, accumulator: 0, currentRaceMode: 'quick', houseRules: null,
  activeCircuitId: 'fresh-hall', activeReverse: false, activeManagerBoss: false, showsTips: false,
};

session = createRaceSession(ctx);
session.openDepartment('fresh-hall', false);
bindRaceInputs(ctx, session);
const gamepad = createGamepadWiring(ctx, session, { titleRoot, pauseRoot, settingsRoot, receiptRoot });

window.__CRASH_CARRY_SIM__ = () => ctx.sim;
window.__CRASH_CARRY_MEM__ = () => ({
  geometries: renderer.info.memory.geometries,
  textures: renderer.info.memory.textures,
  restarts: ctx.raceSessionCount,
});

// Boot sequence: support deterministic ?replay=... mode or clean Title Screen
session.applyRendererSettings(ui.getSettings());

if (replayReq) {
  runReplayMode(ctx, session);
} else {
  let lastFrameMs = performance.now();
  session.returnToTitle();
  if (asksForDirectory(window.location.search)) ui.openCard('directory');

  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (ctx.sim?.state.phase === 'racing' && !ctx.paused) framePace.noteFrame(nowMs - lastFrameMs);
    const settings = ui.getSettings();
    const flow = ctx.sim && !ctx.paused ? flowOfTime(ctx.sim.state, settings.reducedMotion) : 1;
    const rawDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000)) * flow;
    lastFrameMs = nowMs;

    gamepad.poll(nowMs);
    let frameEvents = [];

    if (!ctx.paused && ctx.sim && ['grid', 'racing', 'settling'].includes(ctx.sim.state.phase)) {
      ctx.accumulator += rawDt;
      while (ctx.accumulator >= SIM.fixedDt) {
        const input = controls.read();
        const evs = ctx.sim.step(input, SIM.fixedDt);
        ctx.houseRules?.watch?.(input, evs, ctx.sim.state, SIM.fixedDt);
        if (evs.length > 0) {
          session.handleRaceEvents(evs);
          frameEvents.push(...evs);
        }
        ctx.accumulator -= SIM.fixedDt;
      }
      session.refreshHud(rawDt);
    } else if (resumeCount.isRunning()) {
      resumeCount.update(rawDt);
      session.refreshHud();
    }
    touchControls?.update({ ...ctx.sim.getHudSnapshot(), isRunning: session.isRaceRunning() || resumeCount.isRunning() });

    gamepad.rumbleFor(frameEvents);
    if (receipt.isVisible()) receipt.update(rawDt);
    audio.update(ctx.paused ? null : ctx.sim.state, frameEvents);

    const { state } = ctx.sim;
    drawAhead(state.racers, state.phase === 'racing' && !ctx.paused ? ctx.accumulator : 0, () => {
      session.showRace(rawDt, frameEvents);
      chaseCamera.update(session.getCameraMode(settings.reducedMotion), state.player, ctx.circuit, rawDt, settings.reducedMotion);
      renderer.render(scene, camera);
    });
  }
  requestAnimationFrame(frame);
}
