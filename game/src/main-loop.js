// Main browser orchestrator for CRASH & CARRY: Buy One, Get Wrecked.
// Opens the store (renderer, camera, menus), moves between title, race, pause and receipt, and runs the
// frame loop: fixed 60 Hz simulation steps, then one picture.

import * as THREE from 'three';
import { HEX, SIM } from './tuning.js';
import { createCircuit } from './circuits/index.js';
import { getBasketLoad } from './cart-load.js';
import { createRaceSimulation } from './race-rules.js';
import { setPrintDotSize } from './halftone-print.js';
import { buildStoreScenery } from './store-scenery.js';
import { createEffectsManager } from './race-effects.js';
import { createRaceStage } from './race-stage.js';
import { createRaceAnnouncer } from './race-announcer.js';
import { fileRaceResult, stampAlbumCard } from './race-results.js';
import { prizesInUse } from './album-prizes.js';
import { createResumeCount } from './resume-count.js';
import { createShopperControls } from './shopper-controls.js';
import { createChaseCamera } from './chase-camera.js';
import { createFramePace } from './frame-pace.js';
import { createRaceHud } from './race-hud.js';
import { createCheckoutReceipt } from './checkout-receipt.js';
import { createStoreMenus } from './store-menus.js';
import { createLapClock } from './lap-clock.js';
import { createTouchControls, isTouchDevice } from './touch-controls.js';
import { createStoreAudio } from './store-audio.js';
import { applyStampUpgrade } from './stamp-card.js';
import { createCupState, getCurrentCupEvent } from './cup-progress.js';
import { createForgetfulStorage } from './save-slot.js';
import { parseReplayQuery, playReplay } from './shot-replays.js';
import { createLastBasket } from './last-basket.js';
import { TIME_TRIAL, createTimeTrial, fileTimeTrial } from './time-trial.js';
import { createBestTimes } from './best-times.js';
import { createGhostRun } from './time-ghost.js';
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

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setClearColor(HEX.paper, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(HEX.paper);
scene.fog = new THREE.Fog(HEX.paper, 95, 240);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 320);
const chaseCamera = createChaseCamera(camera);

let printQuality = 'high';
let activeCircuitKey = '';
let circuit = null;
let scenery = null;
let currentRaceMode = 'quick'; // 'quick' | 'cup' | 'last-basket' | 'time-trial'
let activeCircuitId = 'fresh-hall';
let activeReverse = false;
let activeManagerBoss = false;

function disposeObject3D(root) {
  if (!root) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTexs = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !obj.userData?.shared && !disposedGeos.has(obj.geometry)) {
      obj.geometry.dispose();
      disposedGeos.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (!m || m.userData?.shared || disposedMats.has(m)) continue;
      if (m.map && !m.map.userData?.shared && !disposedTexs.has(m.map)) {
        m.map.dispose();
        disposedTexs.add(m.map);
      }
      m.dispose();
      disposedMats.add(m);
    }
  });
}

function loadCircuitScenery(circuitId = 'fresh-hall', reverse = false) {
  const key = `${circuitId}:${reverse ? 'rev' : 'fwd'}`;
  if (key === activeCircuitKey && circuit && scenery) return;
  if (scenery?.root) {
    scene.remove(scenery.root);
    disposeObject3D(scenery.root);
  }
  scene.fog = new THREE.Fog(HEX.paper, 95, 240);
  circuit = createCircuit(circuitId, { reverse });
  scenery = buildStoreScenery(scene, circuit);
  scenery.setQuality(printQuality);
  activeCircuitKey = key;
  activeCircuitId = circuitId;
  activeReverse = Boolean(reverse);
}

loadCircuitScenery('fresh-hall', false);
const effects = createEffectsManager(scene);
const stage = createRaceStage(scene, camera, effects);
const ghostCart = createGhostCart(scene);

let sim = null;
let paused = false;
let currentSeed = 1977;
let raceSessionCount = 0;
let accumulator = 0;
let lastFrameMs = performance.now();
const firstTipsDone = { pickup: false, drift: false, throwItem: false };

const replayReq = parseReplayQuery(window.location.search);
const controls = createShopperControls(() => ui.getSettings().keys);
const { taps } = controls;
const hud = createRaceHud(hudRoot, { touch: isTouchDevice, keyFor: (control) => ui.keyFor(control) });
const lapClock = createLapClock();
const bestTimes = createBestTimes(replayReq ? createForgetfulStorage() : undefined);
const ui = createStoreMenus({
  bestTimes,
  openProgressStorage: replayReq ? createForgetfulStorage() : undefined,
  titleRoot,
  pauseRoot,
  settingsRoot,
  callbacks: {
    onPlayRace: (opts) => startQuickRace(opts),
    onPlayCup: (opts) => startCupRace(Boolean(opts?.reset)),
    onResume: () => resumeRace(),
    onRestart: () => startFreshRace(currentSeed),
    onMainMenu: () => returnToTitle(),
    onSettingsChange: (s) => applyRendererSettings(s),
    onPrizeChange: (prizeId) => showPrizeChoice(prizeId),
  },
});
const touchControls = isTouchDevice
  ? createTouchControls(touchRoot, {
      holdPad: controls.holdPad,
      releasePad: controls.releasePad,
      onPush: () => { taps.push = true; },
      onHop: () => { taps.hop = true; },
      onThrow: () => { taps.throwItem = true; },
      onPause: () => pauseRace(),
    })
  : null;
const audio = createStoreAudio(() => ui.getSettings());
const announce = createRaceAnnouncer({
  audio,
  hud,
  lapClock,
  learned: firstTipsDone,
  stampAlbum: (goodId, variant) => stampAlbumCard(ui, goodId, variant),
  honk,
});
const resumeCount = createResumeCount({
  onBeat: (beat) => audio.playCountdown(beat),
  onGo: () => {
    audio.playCountdown(0, true);
    continueRace();
  },
});
const receipt = createCheckoutReceipt(receiptRoot, {
  onContinue: () => continueFromReceipt(),
  onMainMenu: () => returnToTitle(),
  onBeep: (price) => audio.playBeep(price),
  onSelectUpgrade: (slotKey) => {
    const res = applyStampUpgrade(ui.loadProgress(), slotKey);
    if (res.ok) {
      ui.saveProgress(res.progress);
      audio.playBeep(90);
      return res.progress;
    }
    return null;
  },
});

const framePace = createFramePace(() => applyRendererSettings(ui.getSettings()));

function applyRendererSettings(settings) {
  printQuality = settings.quality;
  const sharpness = printQuality === 'low' ? 0.75 : printQuality === 'medium' ? 1.25 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, sharpness) * framePace.scale());
  scenery.setQuality(printQuality);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  setPrintDotSize(renderer.getPixelRatio(), window.innerHeight);
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.updateProjectionMatrix();
  document.body.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
}

function handleRaceEvents(events) {
  announce(events, sim);
  if (!events.some((ev) => ev.type === 'race-complete')) return;
  audio.stopMusic();
  audio.playFinishFanfare();
  const result = currentRaceMode === 'time-trial'
    ? fileTimeTrial(sim, bestTimes, activeCircuitId, activeReverse)
    : fileRaceResult(sim, ui, currentRaceMode === 'cup');
  if (!result.timedOut && !result.outAfterLap) lapClock.crossLine(sim.state.player.finishTime);
  hud.hide();
  receipt.show({ ...result, bestLap: lapClock.best() });
}

function showRace(dt, events) {
  // While a knocked-out player waits for the result, the field races on out of sight.
  const seen = sim.state.phase === 'settling' ? { ...sim.state, racers: [] } : sim.state;
  stage.follow(seen, dt, events, { scenery, reducedMotion: ui.getSettings().reducedMotion });
  ghostCart.follow(sim.state.timeTrial?.ghost?.poseAt(sim.state.raceElapsedSec), sim.state.player, dt);
}

function buildHudPayload() {
  const snap = sim.getHudSnapshot();
  let firstTip = '';
  if (raceSessionCount === 1 && !snap.timeTrial && !isTouchDevice && sim.state.phase === 'racing') {
    if (!firstTipsDone.pickup) firstTip = 'DRIVE INTO GOODS TO STACK YOUR CART';
    else if (!firstTipsDone.drift) firstTip = `HOLD ${ui.keyFor('drift')} IN A BEND TO DRIFT FOR BOOST`;
    else if (!firstTipsDone.throwItem && snap.nextItem) firstTip = `PRESS ${ui.keyFor('throw')} OR CLICK TO THROW TOP ITEM`;
  }

  return {
    ...snap,
    countdownText: resumeCount.text() || snap.countdownText,
    pushPrompt: snap.pushPrompt
      ? { ...snap.pushPrompt, autoPush: Boolean(ui.getSettings().autoPush) }
      : null,
    basketItems: sim.state.player.basket.items,
    drift: sim.state.player.drift,
    racers: sim.state.racers,
    circuit,
    firstTip,
  };
}

// A player who has been sent home keeps the last cards on screen until the receipt covers them.
function refreshHud() {
  if (sim.state.racers.includes(sim.state.player)) hud.update(buildHudPayload());
}

function getCameraMode(reducedMotion) {
  const { phase, player, raceElapsedSec } = sim.state;
  if (phase === 'title') return 'title';
  if (phase === 'finished' || phase === 'settling') return 'finish';
  const onFootAtStart = raceElapsedSec < 2.2 && player.push?.mode !== 'seated' && !reducedMotion;
  return phase === 'grid' || onFootAtStart ? 'grid' : 'race';
}

function houseRulesFor(mode) {
  if (mode === 'last-basket') return createLastBasket();
  if (mode !== 'time-trial') return null;
  const best = bestTimes.get(activeCircuitId, activeReverse);
  return createTimeTrial({ best, ghost: best && createGhostRun(best.ghost, circuit.spline) });
}

function startQuickRace(opts = {}) {
  currentRaceMode = opts?.mode ?? 'quick';
  activeManagerBoss = false;
  const targetId = opts?.circuitId || activeCircuitId || 'fresh-hall';
  const targetRev = Boolean(opts?.reverse);
  loadCircuitScenery(targetId, targetRev);
  startFreshRace();
}

function startCupRace(resetCup = false) {
  currentRaceMode = 'cup';
  const prog = ui.loadProgress();
  let cup = prog.cup;
  if (resetCup || !cup || !cup.active || cup.finished) {
    cup = { ...createCupState(), active: true };
    ui.saveProgress({ cup });
  }
  const ev = getCurrentCupEvent(cup);
  activeManagerBoss = Boolean(ev.managerBoss);
  loadCircuitScenery(ev.circuitId, Boolean(ev.reverse));
  startFreshRace();
}

// A replay is one still frame with no frame loop behind it; any button on it opens the real store.
function leaveReplay() {
  window.location.assign(window.location.pathname);
}

function continueFromReceipt() {
  if (replayReq) return leaveReplay();
  if (currentRaceMode === 'cup') startCupRace(false);
  else startFreshRace();
}

function isRaceRunning() {
  return !paused && !ui.isModalOpen() && (sim?.state.phase === 'grid' || sim?.state.phase === 'racing');
}

function startFreshRace(seedOverride = null) {
  raceSessionCount += 1;
  const isTimeTrial = currentRaceMode === 'time-trial';
  currentSeed = isTimeTrial ? TIME_TRIAL.seed : seedOverride ?? 1977 + raceSessionCount * 17;
  paused = false;
  resumeCount.stop();
  accumulator = 0;
  controls.letGo();
  const prog = ui.loadProgress();
  sim = createRaceSimulation(circuit, {
    seed: currentSeed,
    startInTitle: false,
    upgrades: isTimeTrial ? {} : prog.upgrades,
    managerBoss: activeManagerBoss,
    houseRules: houseRulesFor(currentRaceMode),
  });
  stage.setTheField(sim, prizesInUse(prog));
  ghostCart.prepare(Boolean(sim.state.timeTrial?.ghost));
  renderer.compile(scene, camera); // build every shader behind the menu, not on the first corner
  lapClock.reset();
  ui.hideMenus();
  receipt.hide();
  hud.clearToast();
  hud.show();
  hud.update(buildHudPayload());
  chaseCamera.snapTo('grid', sim.state.player, circuit);
}

// The album was opened from the title screen: repaint the cart in the store behind it, sound the horn.
function showPrizeChoice(prizeId) {
  if (prizeId === 'chromePaint') stage.setTheField(sim, prizesInUse(ui.loadProgress()));
  if (prizeId === 'airHorn') honk();
}

function honk() {
  audio.playHorn(prizesInUse(ui.loadProgress()).airHorn);
}

function returnToTitle() {
  if (replayReq) return leaveReplay();
  paused = false;
  resumeCount.stop();
  audio.stopMusic();
  receipt.hide();
  hud.hide();
  const progress = ui.loadProgress();
  sim = createRaceSimulation(circuit, { seed: currentSeed, startInTitle: true, upgrades: progress.upgrades });
  stage.setTheField(sim, prizesInUse(progress));
  chaseCamera.snapTo('title', sim.state.player, circuit);
  ui.showTitle();
}

function pauseRace() {
  if (replayReq || (paused && !resumeCount.isRunning()) || !sim || (sim.state.phase !== 'racing' && sim.state.phase !== 'grid')) return;
  paused = true;
  resumeCount.stop();
  controls.letGo();
  audio.stopMusic();
  ui.showPause();
}

function resumeRace() {
  if (!paused) return;
  ui.hideMenus();
  if (sim.state.phase === 'racing') resumeCount.start();
  else continueRace(); // still on the grid, where the doors count down anyway
}

function continueRace() {
  paused = false;
  controls.clearTaps();
  if (sim.state.phase === 'racing') audio.startMusic(sim.state.player.lap);
}

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const control = controls.controlOf(e.code);
  if (replayReq) {
    if (control === 'restart' || control === 'pause') leaveReplay();
    return;
  }
  const isRacingOrCounting = isRaceRunning() || resumeCount.isRunning();
  if (control && isRacingOrCounting) {
    e.preventDefault();
    controls.keyDown(e.code);
  }
  if (!control || e.repeat) return;
  if (isRaceRunning() && sim.state.phase === 'racing') {
    if (control === 'drive') taps.push = true;
    if (control === 'drift') taps.hop = true;
    if (control === 'throw') taps.throwItem = true;
  }
  if (control === 'horn' && isRaceRunning()) honk();
  if (control === 'pause') pauseRace();
  if (control === 'restart') {
    if (isRacingOrCounting) startFreshRace(currentSeed);
    else if (receipt.isVisible()) continueFromReceipt();
  }
});

window.addEventListener('keyup', (e) => controls.keyUp(e.code));
window.addEventListener('blur', () => {
  controls.letGo();
});
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (e.button === 0 && !isTouchDevice && sim && sim.state.phase === 'racing' && !paused && !ui.isModalOpen()) {
    taps.throwItem = true;
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    controls.letGo();
    if (sim && (sim.state.phase === 'racing' || sim.state.phase === 'grid')) {
      pauseRace();
    }
  }
});

window.addEventListener('resize', () => applyRendererSettings(ui.getSettings()));

window.__CRASH_CARRY_SIM__ = () => sim;
window.__CRASH_CARRY_MEM__ = () => ({
  geometries: renderer.info.memory.geometries,
  textures: renderer.info.memory.textures,
  restarts: raceSessionCount,
});

// Boot sequence: support deterministic ?replay=... mode or clean Title Screen
applyRendererSettings(ui.getSettings());

if (replayReq) {
  loadCircuitScenery(replayReq.circuitId, replayReq.reverse);
  currentRaceMode = replayReq.rules;
  sim = createRaceSimulation(circuit, { seed: replayReq.seed, startInTitle: false, houseRules: houseRulesFor(currentRaceMode) });
  stage.setTheField(sim, { chromePaint: false });
  ui.hideMenus();
  hud.show();
  chaseCamera.snapTo('grid', sim.state.player, circuit);
  const showReplayTick = (events, dt) => {
    if (events.length > 0) handleRaceEvents(events);
    showRace(dt, events);
    chaseCamera.update(getCameraMode(false), sim.state.player, circuit, dt);
  };
  playReplay(sim, replayReq, {
    onVisibleTick: showReplayTick,
    onHiddenTick: (events) => {
      if (events.some((ev) => ev.type === 'lap-advance' && ev.isPlayer)) lapClock.crossLine(sim.state.raceElapsedSec);
    },
  });
  if (sim.state.phase === 'finished') {
    for (let i = 0; i < 330; i++) {
      receipt.update(SIM.fixedDt);
      showReplayTick([], SIM.fixedDt);
    }
  }
  refreshHud();
  renderer.render(scene, camera);

  window.__CRASH_CARRY_DEBUG__ = () => ({
    phase: sim.state.phase,
    tick: sim.state.tick,
    lap: sim.state.player.lap,
    rank: sim.state.player.liveRank,
    load: getBasketLoad(sim.state.player.basket),
    goodsValue: sim.getHudSnapshot().goodsValue,
    totalDue: sim.getHudSnapshot().totalDue,
    driftTier: sim.state.player.drift.tier,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  });
} else {
  returnToTitle();

  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (sim?.state.phase === 'racing' && !paused) framePace.noteFrame(nowMs - lastFrameMs);
    const rawDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const settings = ui.getSettings();
    let frameEvents = [];

    if (!paused && sim && ['grid', 'racing', 'settling'].includes(sim.state.phase)) {
      accumulator += rawDt;
      while (accumulator >= SIM.fixedDt) {
        const evs = sim.step(controls.read(ui.getSettings().autoPush), SIM.fixedDt);
        if (evs.length > 0) {
          handleRaceEvents(evs);
          frameEvents.push(...evs);
        }
        accumulator -= SIM.fixedDt;
      }
      refreshHud();
    } else if (resumeCount.isRunning()) {
      resumeCount.update(rawDt);
      refreshHud();
    }
    touchControls?.update({ isRunning: isRaceRunning() || resumeCount.isRunning(), pushPrompt: sim.getHudSnapshot().pushPrompt });

    if (receipt.isVisible()) receipt.update(rawDt);
    audio.update(paused ? null : sim.state, frameEvents);

    showRace(rawDt, frameEvents);
    chaseCamera.update(getCameraMode(settings.reducedMotion), sim.state.player, circuit, rawDt, settings.reducedMotion);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
