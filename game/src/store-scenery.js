// Builds one department of STACKLEBY around a circuit and keeps its moving parts in step with the race.
// Every piece lives in scenery/; this file only decides what stands where and what changes per lap.

import * as THREE from 'three';
import { EXPRESS_LANE, HEX } from './tuning.js';
import { aimSkylightSun, createSkylightSun, setShadowQuality, setStoreDim } from './halftone-print.js';
import { buildDrivenAisle, buildHallFloor, buildKerbsAndPaint } from './scenery/aisle-floor-and-kerbs.js';
import { buildAisleShelving } from './scenery/aisle-shelving.js';
import { buildBendChevrons } from './scenery/bend-chevrons.js';
import { buildBunting, buildGlobeLamps } from './scenery/bunting-and-globe-lamps.js';
import { buildCheckoutArch } from './scenery/checkout-arch.js';
import { buildClosingBellProps } from './scenery/closing-bell-props.js';
import { themeOf } from './scenery/department-themes.js';
import { buildExpressLaneGate } from './scenery/express-lane-gate.js';
import { buildForkliftCrossings } from './scenery/forklift-crossings.js';
import { buildFrozenVaultProps } from './scenery/frozen-vault-props.js';
import { buildDepartmentBanners, buildPriceBursts } from './scenery/hanging-price-signs.js';
import { buildConveyorBelts, buildLoadingBayProps } from './scenery/loading-bay-props.js';
import { buildMelonPyramid } from './scenery/melon-pyramid.js';
import { buildRoof } from './scenery/roof-trusses-and-skylights.js';
import { buildSupergraphicWalls } from './scenery/supergraphic-walls.js';
import { buildTinPyramids } from './scenery/tin-pyramid-displays.js';

const BARRIER_OPEN = 1.35;
const SHADOW_LEAD = 20;

function storeBounds(samples, margin) {
  const xs = samples.map((p) => p.x);
  const zs = samples.map((p) => p.z);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, width: maxX - minX + margin * 2, depth: maxZ - minZ + margin * 2 };
}

// Stretches of aisle edge that must stay free of shelves: checkouts, freezers, shutters, forklift bays.
function createClearanceCheck(circuit) {
  const gaps = [{ s: 0, reach: 11.5 }];
  for (const crossing of circuit.forkliftCrossings ?? []) gaps.push({ s: crossing.s, reach: 6.2 });
  for (const s of circuit.landmarks?.chestFreezerS ?? []) gaps.push({ s, reach: 6.4 });
  for (const gate of circuit.shutterGates ?? []) gaps.push({ s: gate.s, reach: 2.6 });
  return (s) => gaps.every((gap) => Math.abs(circuit.spline.signedDeltaS(s, gap.s)) > gap.reach);
}

// Big flat backdrops are drawn after everything that stands in front of them, so hidden parts cost no ink.
function drawLast(backdrop) {
  backdrop.traverse((part) => { part.renderOrder = 1; });
  return backdrop;
}

function leadingLap(racers) {
  let lap = 1;
  for (const racer of racers) if (racer.lap > lap) lap = racer.lap;
  return lap;
}

export function buildStoreScenery(scene, circuit) {
  const theme = themeOf(circuit);
  const { spline } = circuit;
  const bounds = storeBounds(spline.samples, theme.wallOffset + 14);
  const isOpen = createClearanceCheck(circuit);

  const group = new THREE.Group();
  group.name = `${circuit.id}_scenery`;
  scene.background = new THREE.Color(theme.ceiling);
  scene.fog = null;
  setStoreDim(0);

  const sun = createSkylightSun();
  const { archGroup, finishArchSign } = buildCheckoutArch(circuit);
  const trimmings = new THREE.Group();
  trimmings.add(buildTinPyramids(circuit, bounds), buildBunting(circuit, theme, isOpen));
  group.add(
    sun,
    sun.target,
    drawLast(buildDrivenAisle(spline, theme.floorTiles)),
    drawLast(buildHallFloor(bounds, theme.hallFloor)),
    buildKerbsAndPaint(circuit, theme),
    buildAisleShelving(circuit, theme, isOpen),
    buildBendChevrons(circuit, isOpen),
    trimmings,
    drawLast(buildSupergraphicWalls(circuit, theme)),
    drawLast(buildRoof(bounds, theme)),
    buildDepartmentBanners(circuit, theme.banners),
    buildPriceBursts(circuit, theme.banners, isOpen),
    buildGlobeLamps(circuit, theme),
    archGroup
  );

  let expressBarrierMesh = null;
  if (circuit.expressLane) {
    const express = buildExpressLaneGate(circuit.expressLane);
    expressBarrierMesh = express.expressBarrierMesh;
    group.add(express.expressGroup);
  }

  let pyramidGroup = null;
  if (circuit.watermelonPyramid) {
    const { heading } = spline.sampleAtS(circuit.watermelonPyramid.s);
    pyramidGroup = buildMelonPyramid(circuit.watermelonPyramid, heading);
    group.add(pyramidGroup);
  }
  if (circuit.iceZones) group.add(buildFrozenVaultProps(circuit));

  let belts = null;
  let forklifts = null;
  if (circuit.conveyorZones) {
    belts = buildConveyorBelts(spline, circuit.conveyorZones);
    forklifts = buildForkliftCrossings(circuit.forkliftCrossings);
    group.add(belts.conveyorGroup, forklifts.forkliftGroup, buildLoadingBayProps(circuit, theme));
  }
  let closing = null;
  if (circuit.shutterGates) {
    closing = buildClosingBellProps(circuit);
    group.add(closing.closingGroup);
  }
  scene.add(group);
  // Only meshes are cleared when the circuit changes; the sun hands back its own shadow map.
  group.addEventListener('removed', () => sun.dispose());

  // Low quality keeps everything a racer needs to read the road and drops the trimmings.
  function setQuality(quality) {
    setShadowQuality(sun, quality);
    trimmings.visible = quality !== 'low';
  }

  const freezerFog = circuit.fogStartLap ? new THREE.FogExp2(HEX.frostFloorB, 0.008) : null;
  let barrierAngle = BARRIER_OPEN;
  let storeDim = 0;

  function updateScenery(raceState, dt) {
    const { player } = raceState;
    const lap = leadingLap(raceState.racers);
    const time = raceState.raceElapsedSec ?? 0;
    aimSkylightSun(sun, player.x + Math.sin(player.heading) * SHADOW_LEAD, player.z + Math.cos(player.heading) * SHADOW_LEAD);
    finishArchSign.userData.setMultiplier(raceState.firstFinished ? 3 : 5);

    if (expressBarrierMesh) {
      const target = raceState.playerLoad > EXPRESS_LANE.maxLoad ? 0 : BARRIER_OPEN;
      barrierAngle += (target - barrierAngle) * Math.min(1, dt * 10);
      expressBarrierMesh.rotation.z = barrierAngle;
    }
    if (pyramidGroup) pyramidGroup.userData.melonsStack.visible = !raceState.pyramidCollapsed;
    if (freezerFog) scene.fog = lap >= circuit.fogStartLap ? freezerFog : null;
    if (belts) belts.beltTexture.offset.y = (belts.beltTexture.offset.y - dt * 1.4) % 1;
    if (forklifts) forklifts.updateForklifts(raceState.forkliftStates, time, lap);
    if (closing) closing.updateShutters(raceState.shutterHeights, lap, dt);
    if (circuit.lightsOutLap) {
      const target = lap >= circuit.lightsOutLap ? 0.62 - Math.sin(time * 3) * 0.08 : 0;
      storeDim += (target - storeDim) * Math.min(1, dt * 4);
      setStoreDim(storeDim);
    }
  }

  return { group, root: group, pyramidGroup, expressBarrierMesh, finishArchSign, updateScenery, setQuality };
}
