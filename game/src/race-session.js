// Race session lifecycle: switching departments, starting modes, pause/resume, HUD payloads, and receipts.

import { createRaceSimulation } from './race-rules.js';
import { createLastBasket } from './last-basket.js';
import { createSpree } from './ninety-second-spree.js';
import { TIME_TRIAL, createTimeTrial, fileTimeTrial } from './time-trial.js';
import { FIRST_DAY, createFirstDay } from './first-day.js';
import { createGhostRun } from './time-ghost.js';
import { RACES_WITH_TIPS } from './first-tips.js';
import { prizesInUse } from './album-prizes.js';
import { dressShopper } from './cart-style.js';
import { createShowroom } from './showroom-cart.js';
import { fileFirstDay, fileRaceResult } from './race-results.js';
import { createCupState, getCurrentCupEvent } from './cup-progress.js';

export function createRaceSession(ctx) {
  const {
    store, renderer, scene, camera, chaseCamera,
    stage, ghostCart, controls, hud, lapClock, bestTimes,
    ui, audio, announce, resumeCount, receipt, framePace,
    firstTips, isTouchDevice, replayReq,
  } = ctx;
  const showroom = createShowroom(scene);

  function openDepartment(circuitId, reverse) {
    ({ circuit: ctx.circuit, scenery: ctx.scenery } = store.open(circuitId, reverse));
    ctx.activeCircuitId = circuitId;
    ctx.activeReverse = Boolean(reverse);
  }

  function applyRendererSettings(settings) {
    store.setPrint(settings.quality, framePace.scale());
    document.body.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
  }

  function fileResult() {
    if (ctx.currentRaceMode === 'first-day') return fileFirstDay(ctx.sim, ui);
    if (ctx.currentRaceMode === 'time-trial') return fileTimeTrial(ctx.sim, bestTimes, ctx.activeCircuitId, ctx.activeReverse);
    const isGraded = ['quick', 'cup'].includes(ctx.currentRaceMode);
    const track = isGraded ? { circuitId: ctx.activeCircuitId, reverse: ctx.activeReverse } : null;
    return fileRaceResult(ctx.sim, ui, ctx.currentRaceMode === 'cup', track);
  }

  function handleRaceEvents(events) {
    announce(events, ctx.sim);
    if (!events.some((ev) => ev.type === 'race-complete')) return;
    audio.stopMusic();
    audio.playFinishFanfare();
    const result = fileResult();
    if (!result.timedOut && !result.outAfterLap && !result.spree) lapClock.crossLine(ctx.sim.state.player.finishTime);
    hud.hide();
    receipt.show({ ...result, bestLap: lapClock.best() });
  }

  function showRace(dt, events) {
    // While a knocked-out player waits for the result, the field races on out of sight.
    if (showroom.isOpen()) showroom.follow(dt, ui.getSettings().reducedMotion);
    const seen = showroom.isOpen() ? showroom.emptyStore(ctx.sim.state)
      : ctx.sim.state.phase === 'settling' ? { ...ctx.sim.state, racers: [] } : ctx.sim.state;
    stage.follow(seen, dt, events, { scenery: ctx.scenery, reducedMotion: ui.getSettings().reducedMotion });
    ghostCart.follow(ctx.sim.state.timeTrial?.ghost?.poseAt(ctx.sim.state.raceElapsedSec), ctx.sim.state, dt);
  }

  function readFirstTip(dt) {
    if (!ctx.showsTips || ctx.sim.state.phase !== 'racing') return '';
    return firstTips.read(ctx.sim.state, dt, isTouchDevice ? null : ui.keyFor);
  }

  function buildHudPayload(dt) {
    const snap = ctx.sim.getHudSnapshot();
    return {
      ...snap,
      countdownText: resumeCount.text() || snap.countdownText,
      pushPrompt: snap.pushPrompt
        ? { ...snap.pushPrompt, autoPush: Boolean(ui.getSettings().autoPush) }
        : null,
      basketItems: ctx.sim.state.player.basket.items,
      aimBack: controls.isAimingBack(),
      drift: ctx.sim.state.player.drift,
      racers: ctx.sim.state.racers,
      circuit: ctx.circuit,
      smashes: ctx.sim.state.smashes,
      firstTip: readFirstTip(dt),
    };
  }

  // A player who has been sent home keeps the last cards on screen until the receipt covers them.
  function refreshHud(dt = 0) {
    if (ctx.sim.state.racers.includes(ctx.sim.state.player)) hud.update(buildHudPayload(dt));
  }

  function getCameraMode(reducedMotion) {
    const { phase, player, raceElapsedSec } = ctx.sim.state;
    if (showroom.isOpen()) return 'garage';
    if (phase === 'title') return 'title';
    if (phase === 'finished' || phase === 'settling') return 'finish';
    const onFootAtStart = raceElapsedSec < 2.2 && player.push?.mode !== 'seated' && !reducedMotion;
    return phase === 'grid' || onFootAtStart ? 'grid' : 'race';
  }

  function houseRulesFor(mode) {
    if (mode === 'first-day') return createFirstDay();
    if (mode === 'last-basket') return createLastBasket();
    if (mode === 'spree') return createSpree();
    if (mode !== 'time-trial') return null;
    const best = bestTimes.get(ctx.activeCircuitId, ctx.activeReverse);
    return createTimeTrial({ best, ghost: best && createGhostRun(best.ghost, ctx.circuit.spline) });
  }

  function startQuickRace(opts = {}) {
    ctx.currentRaceMode = opts?.mode ?? 'quick';
    const isTraining = ctx.currentRaceMode === 'first-day';
    ctx.activeManagerBoss = isTraining; // MR STACKLEBY teaches in person
    const targetId = isTraining ? FIRST_DAY.circuitId : opts?.circuitId || ctx.activeCircuitId;
    openDepartment(targetId, Boolean(opts?.reverse));
    startFreshRace();
  }

  // Goes on with the Cup that is running, unless the shopper asks for a new one or for another department's.
  function startCupRace({ reset = false, cupId = null } = {}) {
    ctx.currentRaceMode = 'cup';
    const prog = ui.loadProgress();
    let cup = prog.cup;
    if (reset || !cup?.active || cup.finished || (cupId && cup.cupId !== cupId)) {
      cup = { ...createCupState(cupId ?? (reset ? undefined : cup?.cupId)), active: true };
      ui.saveProgress({ cup });
    }
    const ev = getCurrentCupEvent(cup);
    ctx.activeManagerBoss = Boolean(ev.managerBoss);
    openDepartment(ev.circuitId, Boolean(ev.reverse));
    startFreshRace();
  }

  // A replay is one still frame with no frame loop behind it; any button on it opens the real store.
  function leaveReplay() {
    window.location.assign(window.location.pathname);
  }

  function continueFromReceipt() {
    if (replayReq) return leaveReplay();
    if (ctx.currentRaceMode === 'cup') startCupRace();
    else if (ctx.currentRaceMode === 'first-day') startQuickRace();
    else startFreshRace();
  }

  function isRaceRunning() {
    return !ctx.paused && !ui.isModalOpen() && (ctx.sim?.state.phase === 'grid' || ctx.sim?.state.phase === 'racing');
  }

  function startFreshRace(seedOverride = null) {
    ctx.raceSessionCount += 1;
    const isTimeTrial = ctx.currentRaceMode === 'time-trial';
    const isTraining = ctx.currentRaceMode === 'first-day';
    ctx.currentSeed = seedOverride ?? 1977 + ctx.raceSessionCount * 17;
    if (isTimeTrial) ctx.currentSeed = TIME_TRIAL.seed;
    if (isTraining) ctx.currentSeed = FIRST_DAY.seed;
    ctx.paused = false;
    resumeCount.stop();
    ctx.accumulator = 0;
    controls.letGo();
    const prog = ui.loadProgress();
    ctx.showsTips = !isTimeTrial && !isTraining && prog.racesCompleted < RACES_WITH_TIPS;
    firstTips.startOver();
    ctx.houseRules = houseRulesFor(ctx.currentRaceMode);
    ctx.sim = createRaceSimulation(ctx.circuit, {
      seed: ctx.currentSeed,
      startInTitle: false,
      playerId: prog.chosenCart,
      upgrades: isTimeTrial || isTraining ? {} : prog.upgrades,
      managerBoss: ctx.activeManagerBoss,
      houseRules: ctx.houseRules,
    });
    setTheField(prog);
    ghostCart.prepare(Boolean(ctx.sim.state.timeTrial?.ghost));
    renderer.compile(scene, camera); // build every shader behind the menu, not on the first corner
    lapClock.reset();
    ui.hideMenus();
    receipt.hide();
    hud.clearToast();
    hud.show();
    refreshHud();
    chaseCamera.snapTo('grid', ctx.sim.state.player, ctx.circuit);
  }

  function setTheField(progress) {
    const { player } = ctx.sim.state;
    player.spec = dressShopper(player.spec, progress.style); // looks only: the rules never read them
    stage.setTheField(ctx.sim, prizesInUse(progress));
  }

  // The album was opened from the title screen: repaint the cart in the store behind it, sound the horn.
  function showPrizeChoice(prizeId) {
    if (prizeId === 'chromePaint') setTheField(ui.loadProgress());
    if (prizeId === 'airHorn') honk();
  }

  function honk() {
    audio.playHorn(prizesInUse(ui.loadProgress()).airHorn);
  }

  function lineUpForTitle() {
    const progress = ui.loadProgress();
    ctx.sim = createRaceSimulation(ctx.circuit, { seed: ctx.currentSeed, startInTitle: true, upgrades: progress.upgrades, playerId: progress.chosenCart });
    standInFront(ctx.sim.state);
    setTheField(progress);
  }

  // Races start the player at the back; on the title page the shopper's own cart takes the front spot.
  function standInFront({ player, racers: [front] }) {
    const [mine, theirs] = [player, front].map(({ x, z, heading }) => ({ x, z, heading }));
    Object.assign(front, mine);
    Object.assign(player, theirs);
  }

  // MY CART lies over the title or over a finished race; the store behind it shows the cart on its stand.
  function openGarage() {
    showroom.open(ctx.circuit, ui.loadProgress());
  }

  function showCartChange(what) {
    showroom.showChange(ui.loadProgress(), what);
    audio.playKnock();
    if (what !== 'look') audio.playBeep(what === 'part' ? 90 : 30);
  }

  function closeGarage() {
    if (!showroom.isOpen()) return;
    showroom.close();
    if (ctx.sim.state.phase === 'title') lineUpForTitle();
    else receipt.showStamps(ui.loadProgress());
  }

  // Whoever skips the training is not offered it as the main button again.
  function leaveTraining() {
    if (ui.loadProgress().firstDay === '') ui.saveProgress({ firstDay: 'skipped' });
    ctx.currentRaceMode = 'quick';
  }

  function returnToTitle() {
    if (replayReq) return leaveReplay();
    if (ctx.currentRaceMode === 'first-day') leaveTraining();
    ctx.paused = false;
    resumeCount.stop();
    audio.stopMusic();
    receipt.hide();
    hud.hide();
    lineUpForTitle();
    chaseCamera.snapTo('title', ctx.sim.state.player, ctx.circuit);
    ui.showTitle();
  }

  function pauseRace() {
    if (replayReq || (ctx.paused && !resumeCount.isRunning()) || !ctx.sim || (ctx.sim.state.phase !== 'racing' && ctx.sim.state.phase !== 'grid')) return;
    ctx.paused = true;
    resumeCount.stop();
    controls.letGo();
    audio.stopMusic();
    ui.showPause();
  }

  function resumeRace() {
    if (!ctx.paused) return;
    ui.hideMenus();
    if (ctx.sim.state.phase === 'racing') resumeCount.start();
    else continueRace(); // still on the grid, where the doors count down anyway
  }

  function continueRace() {
    ctx.paused = false;
    controls.clearTaps();
    if (ctx.sim.state.phase === 'racing') audio.startMusic(ctx.sim.state.player.lap);
  }

  return {
    openDepartment,
    applyRendererSettings,
    handleRaceEvents,
    showRace,
    refreshHud,
    getCameraMode,
    houseRulesFor,
    startQuickRace,
    startCupRace,
    leaveReplay,
    continueFromReceipt,
    isRaceRunning,
    startFreshRace,
    showPrizeChoice,
    openGarage,
    showCartChange,
    closeGarage,
    turnCart: showroom.turnBy,
    honk,
    returnToTitle,
    pauseRace,
    resumeRace,
    continueRace,
  };
}
