// The one big idea of each later department, gathered so the store can build and move them the same way:
// ice and mist in the Frozen Vault, belt and forklifts in the Loading Bay, last orders at Closing Bell.
// `structures` lists what stands over the aisle, so hanging signs can keep clear of it.

import { buildClosingTimeClock, CLOCK } from './closing-time-clock.js';
import { buildForkliftCrossings } from './forklift-crossings.js';
import { buildFreezerMist } from './freezer-mist.js';
import { buildFrozenVaultProps, stripCurtainPlaces } from './frozen-vault-props.js';
import { createLightBanks } from './light-banks.js';
import { buildConveyorBelts, buildLoadingBayProps } from './loading-bay-props.js';
import { buildRedCarpetFinish } from './red-carpet-finish.js';
import { buildSecurityShutters } from './security-shutters.js';

const BELT_TURNS_PER_SEC = 1.4;

function overAisle(spline, s, y, w, h) {
  const { x, z } = spline.sampleAtS(s);
  return { s, x, z, y, w, h };
}

function stockFrozenVault(circuit, scene) {
  const { mist, updateMist } = buildFreezerMist(circuit, scene);
  return {
    parts: [buildFrozenVaultProps(circuit), mist],
    structures: stripCurtainPlaces(circuit).map((s) => overAisle(circuit.spline, s, 6.8, 18, 4)),
    update: ({ player }, dt) => updateMist(player.lap, dt),
  };
}

function stockLoadingBay(circuit, theme) {
  const { conveyorGroup, beltTexture } = buildConveyorBelts(circuit.spline, circuit.conveyorZones);
  const { forkliftGroup, updateForklifts } = buildForkliftCrossings(circuit.forkliftCrossings);
  return {
    parts: [conveyorGroup, forkliftGroup, buildLoadingBayProps(circuit, theme)],
    structures: circuit.forkliftCrossings.map((crossing) => overAisle(circuit.spline, crossing.s, 4.4, 24, 1.6)),
    update({ forkliftStates, raceElapsedSec }, dt) {
      beltTexture.offset.y = (beltTexture.offset.y - dt * BELT_TURNS_PER_SEC) % 1;
      updateForklifts(forkliftStates, raceElapsedSec);
    },
  };
}

function stockClosingBell(circuit, bounds, lamps) {
  const { spline, totalLength, shutterGates, landmarks } = circuit;
  const { shutterGroup, updateShutters } = buildSecurityShutters(circuit);
  const { carpetGroup, updateCarpet } = buildRedCarpetFinish(circuit);
  const lightBanks = createLightBanks(circuit, bounds, lamps);
  return {
    parts: [shutterGroup, carpetGroup, buildClosingTimeClock(spline, landmarks.clockS)],
    structures: [
      overAisle(spline, landmarks.clockS, CLOCK.y, CLOCK.size, CLOCK.size),
      ...shutterGates.map((gate) => overAisle(spline, gate.s, 7.4, 18, 4.4)),
    ],
    update({ player, raceElapsedSec }, dt) {
      updateShutters(player, raceElapsedSec, dt);
      const progressLaps = player.totalProgress / totalLength;
      updateCarpet(progressLaps);
      lightBanks.update(player.finished ? 0 : progressLaps); // the lights come back on for whoever is home
    },
  };
}

export function stockDepartment(circuit, { scene, theme, bounds, lamps }) {
  if (circuit.iceZones) return stockFrozenVault(circuit, scene);
  if (circuit.conveyorZones) return stockLoadingBay(circuit, theme);
  if (circuit.shutterGates) return stockClosingBell(circuit, bounds, lamps);
  return { parts: [], structures: [], update() {} };
}
