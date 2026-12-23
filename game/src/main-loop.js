// Main browser orchestrator for CRASH & CARRY: Buy One, Get Wrecked.
// Opens the store, moves between title, race, pause and receipt, and runs the
// frame loop: fixed 60 Hz simulation steps, then one picture.

import { createRaceSimulation } from './race-rules.js';
import { createLastBasket } from './last-basket.js';
import { SIM } from './tuning.js';
import { getBasketLoad } from './cart-load.js';
import { createStoreHall } from './store-hall.js';
import { createEffectsManager } from './race-effects.js';
import { createRaceStage } from './race-stage.js';
import { createRaceAnnouncer } from './race-announcer.js';
import { fileFirstDay, fileRaceResult, stampAlbumCard } from './race-results.js';
import { FIRST_DAY, createFirstDay } from './first-day.js';
import { RACES_WITH_TIPS, createFirstTips, nothingLearned } from './first-tips.js';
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
import { asksForDirectory, parseReplayQuery, playReplay } from './shot-replays.js';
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

const store = createStoreHall(canvas);
const { renderer, scene, camera } = store;
const chaseCamera = createChaseCamera(camera);

let circuit = null;
let scenery = null;
let currentRaceMode = 'quick'; // 'quick' | 'cup' | 'last-basket' | 'time-trial' | 'first-day'
let houseRules = null;
let activeCircuitId = 'fresh-hall';
let activeReverse = false;
let activeManagerBoss = false;

function openDepartment(circuitId, reverse) {
  ({ circuit, scenery } = store.open(circuitId, reverse));
  activeCircuitId = circuitId;
  activeReverse = Boolean(reverse);
}

openDepartment('fresh-hall', false);
const effects = createEffectsManager(scene);
const stage = createRaceStage(scene, camera, effects);
const ghostCart = createGhostCart(scene);

let sim = null;
let paused = false;
let currentSeed = 1977;
let raceSessionCount = 0;
let accumulator = 0;
let lastFrameMs = performance.now();
const learned = nothingLearned();
const firstTips = createFirstTips(learned);
let showsTips = false;

const replayReq = parseReplayQuery(window.location.search);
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
    onPlayRace: (opts) => startQuickRace(opts),
    onPlayCup: startCupRace,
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
      onTap: controls.tap,
      onThrowBack: controls.throwBack,
      onPause: () => pauseRace(),
    })
  : null;
const audio = createStoreAudio(() => ui.getSettings());
const announce = createRaceAnnouncer({
  audio,
  hud,
  lapClock,
  learned,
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
  onThump: () => audio.playKnock(),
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
  store.setPrint(settings.quality, framePace.scale());
  document.body.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
}

function fileResult() {
  if (currentRaceMode === 'first-day') return fileFirstDay(sim, ui);
  if (currentRaceMode === 'time-trial') return fileTimeTrial(sim, bestTimes, activeCircuitId, activeReverse);
  return fileRaceResult(sim, ui, currentRaceMode === 'cup');
}

function handleRaceEvents(events) {
  announce(events, sim);
  if (!events.some((ev) => ev.type === 'race-complete')) return;
  audio.stopMusic();
  audio.playFinishFanfare();
  const result = fileResult();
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

function readFirstTip(dt) {
  if (!showsTips || sim.state.phase !== 'racing') return '';
  return firstTips.read(sim.state, dt, isTouchDevice ? null : ui.keyFor);
}

function buildHudPayload(dt) {
  const snap = sim.getHudSnapshot();
  return {
    ...snap,
    countdownText: resumeCount.text() || snap.countdownText,
    pushPrompt: snap.pushPrompt
      ? { ...snap.pushPrompt, autoPush: Boolean(ui.getSettings().autoPush) }
      : null,
    basketItems: sim.state.player.basket.items,
    aimBack: controls.isAimingBack(),
    drift: sim.state.player.drift,
    racers: sim.state.racers,
    circuit,
    firstTip: readFirstTip(dt),
  };
}

// A player who has been sent home keeps the last cards on screen until the receipt covers them.
function refreshHud(dt = 0) {
  if (sim.state.racers.includes(sim.state.player)) hud.update(buildHudPayload(dt));
}

function getCameraMode(reducedMotion) {
  const { phase, player, raceElapsedSec } = sim.state;
  if (phase === 'title') return 'title';
  if (phase === 'finished' || phase === 'settling') return 'finish';
  const onFootAtStart = raceElapsedSec < 2.2 && player.push?.mode !== 'seated' && !reducedMotion;
  return phase === 'grid' || onFootAtStart ? 'grid' : 'race';
}

function houseRulesFor(mode) {
  if (mode === 'first-day') return createFirstDay();
  if (mode === 'last-basket') return createLastBasket();
  if (mode !== 'time-trial') return null;
  const best = bestTimes.get(activeCircuitId, activeReverse);
  return createTimeTrial({ best, ghost: best && createGhostRun(best.ghost, circuit.spline) });
}

function startQuickRace(opts = {}) {
  currentRaceMode = opts?.mode ?? 'quick';
  const isTraining = currentRaceMode === 'first-day';
  activeManagerBoss = isTraining; // MR STACKLEBY teaches in person
  const targetId = isTraining ? FIRST_DAY.circuitId : opts?.circuitId || activeCircuitId;
  openDepartment(targetId, Boolean(opts?.reverse));
  startFreshRace();
}

// Goes on with the Cup that is running, unless the shopper asks for a new one or for another department's.
function startCupRace({ reset = false, cupId = null } = {}) {
  currentRaceMode = 'cup';
  const prog = ui.loadProgress();
  let cup = prog.cup;
  if (reset || !cup?.active || cup.finished || (cupId && cup.cupId !== cupId)) {
    cup = { ...createCupState(cupId ?? (reset ? undefined : cup?.cupId)), active: true };
    ui.saveProgress({ cup });
  }
  const ev = getCurrentCupEvent(cup);
  activeManagerBoss = Boolean(ev.managerBoss);
  openDepartment(ev.circuitId, Boolean(ev.reverse));
  startFreshRace();
}

// A replay is one still frame with no frame loop behind it; any button on it opens the real store.
function leaveReplay() {
  window.location.assign(window.location.pathname);
}

function continueFromReceipt() {
  if (replayReq) return leaveReplay();
  if (currentRaceMode === 'cup') startCupRace();
  else if (currentRaceMode === 'first-day') startQuickRace();
  else startFreshRace();
}

function isRaceRunning() {
  return !paused && !ui.isModalOpen() && (sim?.state.phase === 'grid' || sim?.state.phase === 'racing');
}

function startFreshRace(seedOverride = null) {
  raceSessionCount += 1;
  const isTimeTrial = currentRaceMode === 'time-trial';
  const isTraining = currentRaceMode === 'first-day';
  currentSeed = seedOverride ?? 1977 + raceSessionCount * 17;
  if (isTimeTrial) currentSeed = TIME_TRIAL.seed;
  if (isTraining) currentSeed = FIRST_DAY.seed;
  paused = false;
  resumeCount.stop();
  accumulator = 0;
  controls.letGo();
  const prog = ui.loadProgress();
  showsTips = !isTimeTrial && !isTraining && prog.racesCompleted < RACES_WITH_TIPS;
  firstTips.startOver();
  houseRules = houseRulesFor(currentRaceMode);
  sim = createRaceSimulation(circuit, {
    seed: currentSeed,
    startInTitle: false,
    upgrades: isTimeTrial || isTraining ? {} : prog.upgrades,
    managerBoss: activeManagerBoss,
    houseRules,
  });
  stage.setTheField(sim, prizesInUse(prog));
  ghostCart.prepare(Boolean(sim.state.timeTrial?.ghost));
  renderer.compile(scene, camera); // build every shader behind the menu, not on the first corner
  lapClock.reset();
  ui.hideMenus();
  receipt.hide();
  hud.clearToast();
  hud.show();
  refreshHud();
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

// Whoever skips the training is not offered it as the main button again.
function leaveTraining() {
  if (ui.loadProgress().firstDay === '') ui.saveProgress({ firstDay: 'skipped' });
  currentRaceMode = 'quick';
}

function returnToTitle() {
  if (replayReq) return leaveReplay();
  if (currentRaceMode === 'first-day') leaveTraining();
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
  if (e.code === 'Escape' && currentRaceMode === 'first-day' && isRacingOrCounting) return returnToTitle();
  if (!control || e.repeat) return;
  if (isRaceRunning()) controls.tap(control);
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
    controls.tap('throw');
  }
});
window.addEventListener('wheel', (e) => { if (isRaceRunning()) controls.swapWithWheel(e); }, { passive: true });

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
  openDepartment(replayReq.circuitId, replayReq.reverse);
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
    totalDue: sim.state.player.finalTotalDue,
    driftTier: sim.state.player.drift.tier,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  });
} else {
  returnToTitle();
  if (asksForDirectory(window.location.search)) ui.openCard('directory');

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
        const input = controls.read();
        const evs = sim.step(input, SIM.fixedDt);
        houseRules?.watch?.(input, evs, sim.state, SIM.fixedDt);
        if (evs.length > 0) {
          handleRaceEvents(evs);
          frameEvents.push(...evs);
        }
        accumulator -= SIM.fixedDt;
      }
      refreshHud(rawDt);
    } else if (resumeCount.isRunning()) {
      resumeCount.update(rawDt);
      refreshHud();
    }
    touchControls?.update({ ...sim.getHudSnapshot(), isRunning: isRaceRunning() || resumeCount.isRunning() });

    if (receipt.isVisible()) receipt.update(rawDt);
    audio.update(paused ? null : sim.state, frameEvents);

    showRace(rawDt, frameEvents);
    chaseCamera.update(getCameraMode(settings.reducedMotion), sim.state.player, circuit, rawDt, settings.reducedMotion);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
