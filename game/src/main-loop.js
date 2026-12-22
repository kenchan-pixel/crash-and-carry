// Main browser orchestrator for CRASH & CARRY: Buy One, Get Wrecked.
// Wires Three.js renderer, Fresh Hall scenery, 8 cart rigs, goods/hazards, audio, HUD,
// checkout receipt, keyboard/mouse controls, and deterministic replay verification.

import * as THREE from 'three';
import { HEX, PALETTE, SIM } from './tuning.js';
import { createCircuit } from './circuits/index.js';
import { getBasketLoad, getGoodSpec } from './cart-load.js';
import { createRaceSimulation } from './race-rules.js';
import { setPrintDotSize } from './halftone-print.js';
import { buildStoreScenery } from './store-scenery.js';
import { createCartRig } from './cart-models.js';
import { createGoodMesh, createHazardMesh } from './goods-models.js';
import { createEffectsManager } from './race-effects.js';
import { createChaseCamera } from './chase-camera.js';
import { createRaceHud } from './race-hud.js';
import { createCheckoutReceipt } from './checkout-receipt.js';
import { createStoreMenus } from './store-menus.js';
import { createLapClock } from './lap-clock.js';
import { createTouchControls, isTouchDevice } from './touch-controls.js';
import { createStoreAudio } from './store-audio.js';
import { applyStampUpgrade } from './stamp-card.js';
import { CUP_SCHEDULE, createCupState, getCurrentCupEvent, recordCupRaceResult } from './cup-progress.js';
import { recordAlbumEvent } from './goods-album.js';
import { parseReplayQuery, playReplay } from './shot-replays.js';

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

let activeCircuitKey = '';
let circuit = null;
let scenery = null;
let currentRaceMode = 'quick'; // 'quick' | 'cup'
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
  activeCircuitKey = key;
  activeCircuitId = circuitId;
  activeReverse = Boolean(reverse);
}

loadCircuitScenery('fresh-hall', false);
const effects = createEffectsManager(scene);

// Dynamic world groups cleared cleanly on race restart
const worldRoot = new THREE.Group();
scene.add(worldRoot);

let sim = null;
let paused = false;
let currentSeed = 1977;
let raceSessionCount = 0;
let accumulator = 0;
let lastFrameMs = performance.now();
let firstTipsDone = { pickup: false, drift: false, throwItem: false };

const cartRigs = new Map();
const stockMeshes = new Map();
const droppedMeshes = new Map();
const projectileMeshes = new Map();
const slickMeshes = new Map();
const trailMeshes = new Map();

const keys = new Set();
let pendingUseItem = false;
let pendingPushTap = false;
let pendingHopTap = false;

const hud = createRaceHud(hudRoot, { touch: isTouchDevice });
const lapClock = createLapClock();
const ui = createStoreMenus({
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
  },
});
const touchControls = isTouchDevice
  ? createTouchControls(touchRoot, {
      keys,
      onPush: () => { pendingPushTap = true; },
      onHop: () => { pendingHopTap = true; },
      onThrow: () => { pendingUseItem = true; },
      onPause: () => pauseRace(),
    })
  : null;
const audio = createStoreAudio(() => ui.getSettings());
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

function applyRendererSettings(settings) {
  const capDpr = settings.quality === 'low' ? 1 : settings.quality === 'medium' ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, capDpr));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  setPrintDotSize(renderer.getPixelRatio(), window.innerHeight);
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.updateProjectionMatrix();
  document.body.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
}

function clearDynamicWorld() {
  while (worldRoot.children.length > 0) {
    worldRoot.remove(worldRoot.children[0]);
  }
  cartRigs.clear();
  stockMeshes.clear();
  droppedMeshes.clear();
  projectileMeshes.clear();
  slickMeshes.clear();
  trailMeshes.clear();
  effects.reset();
}

function buildWorldForSim(activeSim) {
  clearDynamicWorld();
  for (const r of activeSim.state.racers) {
    const rigUpgrades = {
      wheels: r.cartMods?.wheelsLevel ?? 0,
      basket: r.cartMods?.basketLevel ?? 0,
      sneakers: r.gearMods?.sneakersLevel ?? 0,
      gloves: r.gearMods?.glovesLevel ?? 0,
    };
    const rig = createCartRig(r.spec, rigUpgrades);
    rig.updateVisuals(r, SIM.fixedDt);
    rig.group.traverse((o) => { if (o.isMesh && !o.userData.isInkOutline && !o.material.isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; } });
    worldRoot.add(rig.group);
    cartRigs.set(r.id, rig);
  }
  for (const item of activeSim.state.stock.items) {
    const mesh = createGoodMesh(item.goodId, {
      golden: item.golden,
      withPriceTag: true,
      scale: 1.15,
    });
    mesh.position.set(item.x, 0, item.z);
    mesh.visible = !item.taken;
    worldRoot.add(mesh);
    stockMeshes.set(item.uid, mesh);
  }
}

function syncDynamicVisuals(dt, events) {
  const state = sim.state;
  const settings = ui.getSettings();

  for (const r of state.racers) {
    const rig = cartRigs.get(r.id);
    if (rig) rig.updateVisuals(r, dt);
    // A rival squeezing between the camera and Kit would fill the screen, so step around them.
    if (rig && !r.isPlayer) {
      const blocksView = state.phase === 'racing' && Math.hypot(r.x - camera.position.x, r.z - camera.position.z) < 3.9;
      rig.group.visible = !blocksView;
    }
  }

  for (const item of state.stock.items) {
    const mesh = stockMeshes.get(item.uid);
    if (mesh) {
      mesh.visible = !item.taken;
      if (mesh.visible) mesh.rotation.y += dt * 1.1;
    }
  }

  // Sync dropped goods on floor
  const activeDropIds = new Set();
  for (const g of state.droppedGoods) {
    activeDropIds.add(g.uid);
    let mesh = droppedMeshes.get(g.uid);
    if (!mesh) {
      mesh = createGoodMesh(g.goodId, { golden: g.golden, withPriceTag: true, scale: 1.05 });
      worldRoot.add(mesh);
      droppedMeshes.set(g.uid, mesh);
    }
    mesh.position.set(g.x, 0.08 + Math.abs(Math.sin(state.raceElapsedSec * 5)) * 0.08, g.z);
    mesh.rotation.y += dt * 2.4;
  }
  for (const [uid, mesh] of droppedMeshes) {
    if (!activeDropIds.has(uid)) {
      worldRoot.remove(mesh);
      droppedMeshes.delete(uid);
    }
  }

  // Sync rolling watermelon & piercing turkey projectiles
  const activeProjIds = new Set();
  for (const p of state.itemWorld.projectiles) {
    activeProjIds.add(p.uid);
    let mesh = projectileMeshes.get(p.uid);
    if (!mesh) {
      mesh = createHazardMesh(p.kind || 'watermelon');
      worldRoot.add(mesh);
      projectileMeshes.set(p.uid, mesh);
    }
    mesh.position.set(p.x, 0, p.z);
    mesh.rotation.y = Math.atan2(p.vx, p.vz);
    mesh.rotation.x = p.kind === 'turkey' ? 0 : p.spinAngle;
  }
  for (const [uid, mesh] of projectileMeshes) {
    if (!activeProjIds.has(uid)) {
      worldRoot.remove(mesh);
      projectileMeshes.delete(uid);
    }
  }

  // Sync oil slicks & flour clouds
  const activeSlickIds = new Set();
  for (const s of state.itemWorld.slicks) {
    activeSlickIds.add(s.uid);
    let mesh = slickMeshes.get(s.uid);
    if (!mesh) {
      mesh = createHazardMesh(s.kind || 'oil');
      mesh.position.set(s.x, 0, s.z);
      worldRoot.add(mesh);
      slickMeshes.set(s.uid, mesh);
    }
  }
  for (const [uid, mesh] of slickMeshes) {
    if (!activeSlickIds.has(uid)) {
      worldRoot.remove(mesh);
      slickMeshes.delete(uid);
    }
  }

  // Sync TP trailing ribbons behind owners
  const activeTrailIds = new Set();
  const racerById = new Map(state.racers.map((r) => [r.id, r]));
  for (const tr of state.itemWorld.trails) {
    activeTrailIds.add(tr.uid);
    const owner = racerById.get(tr.ownerId);
    let mesh = trailMeshes.get(tr.uid);
    if (!mesh) {
      mesh = createHazardMesh('tp');
      worldRoot.add(mesh);
      trailMeshes.set(tr.uid, mesh);
    }
    if (owner) {
      const fx = Math.sin(owner.heading);
      const fz = Math.cos(owner.heading);
      mesh.position.set(owner.x - fx * 3.1, 0.12, owner.z - fz * 3.1);
      mesh.rotation.y = owner.heading;
    }
  }
  for (const [uid, mesh] of trailMeshes) {
    if (!activeTrailIds.has(uid)) {
      worldRoot.remove(mesh);
      trailMeshes.delete(uid);
    }
  }

  scenery.updateScenery(
    {
      ...state,
      firstFinished: state.firstFinishTime !== null,
      pyramidCollapsed: state.stock.pyramidCollapsed,
      playerLoad: getBasketLoad(state.player.basket),
    },
    dt
  );
  effects.update(state.racers, events, dt, settings.reducedMotion);
}

function recordPlayerAlbum(goodId, variant) {
  if (!goodId) return;
  const prog = ui.loadProgress();
  const res = recordAlbumEvent(prog.album, goodId, variant);
  if (res.newlyUnlocked) {
    ui.saveProgress({ album: res.album });
  }
}

function handleRaceEvents(events) {
  for (const ev of events) {
    if (ev.type === 'countdown-beep') {
      audio.playCountdown(ev.step, ev.isGo);
      if (ev.isGo) {
        audio.startMusic(1);
        hud.showToast('DOORS OPEN!', 'GRAB GOODS & DRIFT!', PALETTE.orange);
      }
    } else if (ev.type === 'push-step' && ev.isPlayer) {
      audio.playBeep(ev.accurate ? 45 : 12);
    } else if (ev.type === 'push-hop' && ev.isPlayer) {
      if (ev.accurate) {
        audio.playBoost(2);
        hud.showToast('PERFECT VAULT!', 'LAUNCH BOOST!', PALETTE.mustard);
      } else {
        audio.playBeep(18);
      }
    } else if (ev.type === 'launch-boost' && ev.isPlayer) {
      audio.playBoost(2);
      hud.showToast('CLEAN LAUNCH!', 'AISLE BOOST +5.5 M/S', PALETTE.mustard);
    } else if ((ev.type === 'pickup' || ev.type === 'pickup-dropped') && ev.isPlayer) {
      audio.playBeep(ev.price);
      firstTipsDone.pickup = true;
      recordPlayerAlbum(ev.goodId, ev.golden ? 'golden' : 'normal');
      const spec = getGoodSpec(ev.goodId);
      hud.showToast(
        `${ev.golden ? 'GOLD ' : ''}${spec.label} +$${ev.price}`,
        `LOAD ${getBasketLoad(sim.state.player.basket)}/${sim.state.player.basket.capacity}`,
        ev.golden ? PALETTE.gold : PALETTE.mustard
      );
    } else if (ev.type === 'basket-full' && ev.isPlayer) {
      audio.playBeep(6);
      hud.showToast(
        `BASKET FULL ${sim.state.player.basket.capacity}/${sim.state.player.basket.capacity}!`,
        'THROW THE TOP ITEM TO MAKE ROOM',
        PALETTE.tomato
      );
    } else if (ev.type === 'item-used' && ev.isPlayer) {
      audio.playThrow(ev.goodId);
      firstTipsDone.throwItem = true;
      recordPlayerAlbum(ev.goodId, 'hit');
      hud.showToast(ev.label, `-$${ev.lostPrice} SPENT`, PALETTE.orange);
    } else if (ev.type === 'drift-boost' && ev.isPlayer) {
      audio.playBoost(ev.tier);
      firstTipsDone.drift = true;
      hud.showToast(`DRIFT BOOST TIER ${ev.tier}!`, '+6 M/S SURGE', PALETTE.mustard);
    } else if (ev.type === 'spin-hit' && ev.isPlayer) {
      audio.playHitSpin();
      hud.showToast('SPIN OUT!', `DROPPED ${ev.droppedCount} ITEM(S)`, PALETTE.tomato);
    } else if (ev.type === 'shutter-scrape' && ev.isPlayer) {
      audio.playHitSpin();
      hud.showToast('SHUTTER SCRAPED!', 'TOP ITEM KNOCKED OFF', PALETTE.tomato);
    } else if (ev.type === 'flour-cloud' && ev.isPlayer) {
      audio.playBeep(14);
      hud.showToast('FLOUR CLOUD!', 'VISIBILITY LOW', PALETTE.paper);
    } else if (ev.type === 'shield-block' && ev.isPlayer) {
      audio.playBeep(90);
      hud.showToast('TV SHIELD BLOCKED!', 'GOODS SAVED', PALETTE.teal);
    } else if (ev.type === 'express-blocked' && ev.isPlayer) {
      audio.playHitSpin();
      hud.showToast('OVERWEIGHT > 8!', 'EXPRESS LANE CLOSED', PALETTE.tomato);
    } else if (ev.type === 'lap-advance' && ev.isPlayer) {
      audio.playLapChime(ev.isFinalLap);
      lapClock.crossLine(sim.state.raceElapsedSec);
      audio.startMusic(ev.lap);
      const lap2Note =
        circuit.id === 'frozen-vault'
          ? 'FREEZER MIST ROLLING IN!'
          : circuit.id === 'loading-bay'
            ? 'DOUBLE FORKLIFTS ACTIVE!'
            : circuit.id === 'closing-bell'
              ? 'SHUTTERS DROPPING · LIGHTS DIM!'
              : 'PRODUCE PYRAMID LIVE!';
      hud.showToast(
        ev.isFinalLap ? 'FINAL LAP 3/3!' : `LAP ${ev.lap}/3`,
        ev.isFinalLap ? 'EVERYTHING MUST GO FAST!' : lap2Note,
        ev.isFinalLap ? PALETTE.tomato : PALETTE.teal
      );
    } else if (ev.type === 'pyramid-collapse') {
      hud.showToast('MELON AVALANCHE!', '8 FREE MELONS ON FLOOR', PALETTE.avocado);
    } else if (ev.type === 'race-complete') {
      audio.stopMusic();
      audio.playFinishFanfare();
      const prevProg = ui.loadProgress();
      const rec = sim.getReceiptData(prevProg);
      const savePatch = {
        totalStamps: rec.totalStamps,
        racesCompleted: (prevProg.racesCompleted ?? 0) + 1,
        wins: (prevProg.wins ?? 0) + (rec.rank === 1 ? 1 : 0),
        bestTotalDue: Math.max(prevProg.bestTotalDue ?? 0, rec.totalDue),
      };
      let cupSummary = null;
      if (currentRaceMode === 'cup') {
        const prevCup = prevProg.cup && prevProg.cup.active && !prevProg.cup.finished
          ? prevProg.cup
          : { ...createCupState(), active: true };
        const cupRes = recordCupRaceResult(prevCup, rec.standings);
        savePatch.cup = cupRes.cupState;
        const playerIdx = cupRes.standings.findIndex((s) => s.isPlayer);
        cupSummary = {
          raceNumber: cupRes.cupState.completedRaces,
          totalRaces: CUP_SCHEDULE.length,
          finished: cupRes.cupState.finished,
          playerCupRank: playerIdx >= 0 ? playerIdx + 1 : 1,
          playerCupPoints: playerIdx >= 0 ? cupRes.standings[playerIdx].cupPoints : 0,
          topStandings: cupRes.standings.slice(0, 4),
        };
      }
      ui.saveProgress(savePatch);
      lapClock.crossLine(sim.state.player.finishTime);
      hud.hide();
      receipt.show({ ...rec, cupSummary, bestLap: lapClock.best() });
    }
  }
}

function buildHudPayload() {
  const snap = sim.getHudSnapshot();
  let firstTip = '';
  if (raceSessionCount === 1 && !isTouchDevice && sim.state.phase === 'racing') {
    if (!firstTipsDone.pickup) firstTip = 'DRIVE INTO GOODS TO STACK YOUR CART';
    else if (!firstTipsDone.drift) firstTip = 'HOLD SPACE + A/D TO DRIFT FOR BOOST';
    else if (!firstTipsDone.throwItem && snap.nextItem) firstTip = 'PRESS E OR CLICK TO THROW TOP ITEM';
  }

  return {
    ...snap,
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

let steerEase = 0;

function readPlayerInput() {
  const throttle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
  const brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
  const left = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0;
  const right = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0;
  // Keys are on or off; ease the wheel over so a tap nudges the cart and a hold commits to the turn.
  const wanted = right - left;
  const turnStep = SIM.fixedDt / (wanted === 0 || wanted * steerEase < 0 ? 0.07 : 0.15);
  steerEase += Math.max(-turnStep, Math.min(turnStep, wanted - steerEase));
  const steer = steerEase;
  const drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
  const useItem = pendingUseItem;
  const pushTap = pendingPushTap;
  const hopTap = pendingHopTap;
  pendingUseItem = false;
  pendingPushTap = false;
  pendingHopTap = false;
  return {
    throttle,
    brake,
    steer,
    drift,
    useItem,
    pushTap,
    hopTap,
    autoPush: Boolean(ui.getSettings().autoPush),
  };
}

function getCameraMode(reducedMotion) {
  const { phase, player, raceElapsedSec } = sim.state;
  if (phase === 'title') return 'title';
  if (phase === 'finished') return 'finish';
  const onFootAtStart = raceElapsedSec < 2.2 && player.push?.mode !== 'seated' && !reducedMotion;
  return phase === 'grid' || onFootAtStart ? 'grid' : 'race';
}

function startQuickRace(opts = {}) {
  currentRaceMode = 'quick';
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

function continueFromReceipt() {
  if (currentRaceMode === 'cup') startCupRace(false);
  else startFreshRace();
}

function isRaceRunning() {
  return !paused && !ui.isModalOpen() && (sim?.state.phase === 'grid' || sim?.state.phase === 'racing');
}

function startFreshRace(seedOverride = null) {
  raceSessionCount += 1;
  currentSeed = seedOverride ?? 1977 + raceSessionCount * 17;
  paused = false;
  accumulator = 0;
  pendingUseItem = false;
  pendingPushTap = false;
  pendingHopTap = false;
  const prog = ui.loadProgress();
  sim = createRaceSimulation(circuit, {
    seed: currentSeed,
    startInTitle: false,
    upgrades: prog.upgrades,
    managerBoss: activeManagerBoss,
  });
  buildWorldForSim(sim);
  lapClock.reset();
  ui.hideMenus();
  receipt.hide();
  hud.clearToast();
  hud.show();
  hud.update(buildHudPayload());
  chaseCamera.snapTo('grid', sim.state.player, circuit);
}

function returnToTitle() {
  paused = false;
  audio.stopMusic();
  receipt.hide();
  hud.hide();
  sim = createRaceSimulation(circuit, { seed: currentSeed, startInTitle: true });
  buildWorldForSim(sim);
  chaseCamera.snapTo('title', sim.state.player, circuit);
  ui.showTitle();
}

function pauseRace() {
  if (paused || !sim || (sim.state.phase !== 'racing' && sim.state.phase !== 'grid')) return;
  paused = true;
  keys.clear();
  pendingUseItem = false;
  audio.stopMusic();
  ui.showPause();
}

function resumeRace() {
  if (!paused) return;
  paused = false;
  keys.clear();
  pendingUseItem = false;
  ui.hideMenus();
  if (sim?.state.phase === 'racing') audio.startMusic(sim.state.player.lap);
}

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.defaultPrevented) return;
  if (isRaceRunning() && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (!paused && !ui.isModalOpen()) {
    keys.add(e.code);
    if (!e.repeat && sim?.state.phase === 'racing') {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') pendingPushTap = true;
      if (e.code === 'Space') pendingHopTap = true;
    }
  }
  if (
    (e.code === 'KeyE' || e.code === 'KeyF') &&
    !e.repeat &&
    !paused &&
    !ui.isModalOpen() &&
    sim?.state.phase === 'racing'
  ) {
    pendingUseItem = true;
  }
  if (e.code === 'KeyR' && !e.repeat) {
    if (isRaceRunning()) startFreshRace(currentSeed);
    else if (receipt.isVisible()) continueFromReceipt();
  }
  if (e.code === 'Escape' && !e.repeat && !ui.isModalOpen() && sim && (sim.state.phase === 'racing' || sim.state.phase === 'grid')) {
    if (paused) resumeRace();
    else pauseRace();
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  pendingUseItem = false;
});
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (e.button === 0 && !isTouchDevice && sim && sim.state.phase === 'racing' && !paused && !ui.isModalOpen()) {
    pendingUseItem = true;
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keys.clear();
    pendingUseItem = false;
    if (sim && (sim.state.phase === 'racing' || sim.state.phase === 'grid') && !paused) {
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
const replayReq = parseReplayQuery(window.location.search);

if (replayReq) {
  loadCircuitScenery(replayReq.circuitId, replayReq.reverse);
  sim = createRaceSimulation(circuit, { seed: replayReq.seed, startInTitle: false });
  buildWorldForSim(sim);
  ui.hideMenus();
  hud.show();
  chaseCamera.snapTo('grid', sim.state.player, circuit);
  const showReplayTick = (events, dt) => {
    if (events.length > 0) handleRaceEvents(events);
    syncDynamicVisuals(dt, events);
    chaseCamera.update(getCameraMode(false), sim.state.player, circuit, dt);
  };
  playReplay(sim, replayReq, showReplayTick);
  if (sim.state.phase === 'finished') {
    for (let i = 0; i < 150; i++) {
      receipt.update(SIM.fixedDt);
      showReplayTick([], SIM.fixedDt);
    }
  }
  hud.update(buildHudPayload());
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
    const rawDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const settings = ui.getSettings();
    let frameEvents = [];

    if (!paused && sim && (sim.state.phase === 'grid' || sim.state.phase === 'racing')) {
      accumulator += rawDt;
      while (accumulator >= SIM.fixedDt) {
        const evs = sim.step(readPlayerInput(), SIM.fixedDt);
        if (evs.length > 0) {
          handleRaceEvents(evs);
          frameEvents.push(...evs);
        }
        accumulator -= SIM.fixedDt;
      }
      hud.update(buildHudPayload());
    }
    touchControls?.update({ isRunning: isRaceRunning(), pushPrompt: sim.getHudSnapshot().pushPrompt });

    if (receipt.isVisible()) receipt.update(rawDt);
    audio.update(rawDt);

    syncDynamicVisuals(rawDt, frameEvents);
    chaseCamera.update(getCameraMode(settings.reducedMotion), sim.state.player, circuit, rawDt, settings.reducedMotion);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
