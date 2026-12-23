// Builds one department of STACKLEBY around a circuit and keeps its moving parts in step with the race.
// Every piece lives in scenery/; this file only decides what stands where and what changes per lap.

import * as THREE from 'three';
import { EXPRESS_LANE } from './tuning.js';
import { expressLanesOf } from './express-lane.js';
import { aimSkylightSun, createSkylightSun, setFarPaper, setLightsOut, setShadowQuality } from './halftone-print.js';
import { buildDrivenAisle, buildHallFloor, buildKerbsAndPaint } from './scenery/aisle-floor-and-kerbs.js';
import { buildAisleShelving } from './scenery/aisle-shelving.js';
import { buildBendChevrons } from './scenery/bend-chevrons.js';
import { buildBunting, buildGlobeLamps } from './scenery/bunting-and-globe-lamps.js';
import { buildCheckoutArch } from './scenery/checkout-arch.js';
import { stockDepartment } from './scenery/department-set-pieces.js';
import { themeOf } from './scenery/department-themes.js';
import { buildExpressApproach } from './scenery/express-approach.js';
import { buildExpressLaneGate } from './scenery/express-lane-gate.js';
import { buildRampAndPile } from './scenery/ramp-and-pile.js';
import { buildDepartmentBanners, buildPriceBursts } from './scenery/hanging-price-signs.js';
import { buildMelonPyramid } from './scenery/melon-pyramid.js';
import { buildRoof } from './scenery/roof-trusses-and-skylights.js';
import { buildRubberedLine } from './scenery/rubbered-line.js';
import { createSightLines } from './scenery/sign-sight-lines.js';
import { buildSupergraphicWalls } from './scenery/supergraphic-walls.js';
import { buildTinPyramids } from './scenery/tin-pyramid-displays.js';
import { buildValueLinePaint, valueFlagPlaces } from './scenery/value-line-paint.js';

const BARRIER_OPEN = 1.35;
const SHADOW_LEAD = 20;
const ARCH_SIZE = Object.freeze({ y: 8.2, w: 21, h: 5.8 });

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

export function buildStoreScenery(scene, circuit) {
  const theme = themeOf(circuit);
  const { spline } = circuit;
  const bounds = storeBounds(spline.samples, theme.wallOffset + 14);
  const isOpen = createClearanceCheck(circuit);

  const group = new THREE.Group();
  group.name = `${circuit.id}_scenery`;
  scene.background = new THREE.Color(theme.ceiling);
  setFarPaper(theme.ceiling);
  scene.fog = null;
  setLightsOut(0, 0);

  const sun = createSkylightSun();
  const { archGroup, finishArchSign } = buildCheckoutArch(circuit);
  const lamps = buildGlobeLamps(circuit, theme);
  const department = stockDepartment(circuit, { scene, theme, bounds, lamps });

  // Banners are hung first, then price bursts wherever they hide neither a banner nor each other.
  const sightLines = createSightLines(spline);
  const arch = spline.sampleAtS(0);
  for (const structure of [{ s: 0, x: arch.x, z: arch.z, ...ARCH_SIZE }, ...department.structures, ...valueFlagPlaces(circuit)]) sightLines.addStructure(structure);
  const trimmings = new THREE.Group();
  trimmings.add(buildTinPyramids(circuit, bounds), buildBunting(circuit, theme, isOpen));
  group.add(
    sun,
    sun.target,
    drawLast(buildDrivenAisle(spline, theme.floorTiles)),
    drawLast(buildHallFloor(bounds, theme.hallFloor)),
    buildKerbsAndPaint(circuit, theme),
    buildValueLinePaint(circuit),
    buildRubberedLine(circuit),
    buildAisleShelving(circuit, theme, isOpen),
    buildBendChevrons(circuit, isOpen),
    trimmings,
    drawLast(buildSupergraphicWalls(circuit, theme)),
    drawLast(buildRoof(bounds, theme)),
    buildDepartmentBanners(circuit, theme.banners, sightLines),
    buildPriceBursts(circuit, sightLines, isOpen),
    lamps.lampGroup,
    archGroup,
    ...department.parts
  );

  const shortCuts = expressLanesOf(circuit).map((lane) => {
    const gate = buildExpressLaneGate(lane);
    const approach = buildExpressApproach(circuit, lane);
    const jump = buildRampAndPile(lane, circuit.departmentId ?? circuit.id);
    group.add(gate.expressGroup, approach.group, jump.group);
    return { lane, gate, approach, jump, isOpen: false };
  });

  let pyramidGroup = null;
  if (circuit.watermelonPyramid) {
    const { heading } = spline.sampleAtS(circuit.watermelonPyramid.s);
    pyramidGroup = buildMelonPyramid(circuit.watermelonPyramid, heading);
    group.add(pyramidGroup);
  }
  scene.add(group);
  // Only meshes are cleared when the circuit changes; the sun hands back its own shadow map.
  group.addEventListener('removed', () => sun.dispose());

  // Low quality keeps everything a racer needs to read the road and drops the trimmings.
  function setQuality(quality) {
    setShadowQuality(sun, quality);
    trimmings.visible = quality !== 'low';
  }

  let barrierAngle = BARRIER_OPEN;

  // The gate stands or it lies about, see smashed-gate.js.
  function followShortCut(shortCut, { smashes, raceElapsedSec, player }) {
    const smash = smashes?.get(shortCut.lane);
    shortCut.gate.expressBarrierMesh.rotation.z = barrierAngle;
    if (shortCut.isOpen !== Boolean(smash)) {
      shortCut.isOpen = Boolean(smash);
      shortCut.gate.setOpen(shortCut.isOpen);
      shortCut.approach.setOpen(shortCut.isOpen);
      shortCut.gate.showCrash(null);
      shortCut.jump.showCrash(null, player);
    }
    if (!smash) return;
    shortCut.gate.showCrash(raceElapsedSec - smash.atSec);
    shortCut.jump.showCrash(raceElapsedSec - smash.atSec, player);
  }

  function updateScenery(raceState, dt) {
    const { player } = raceState;
    aimSkylightSun(sun, player.x + Math.sin(player.heading) * SHADOW_LEAD, player.z + Math.cos(player.heading) * SHADOW_LEAD);
    finishArchSign.userData.setMultiplier(raceState.firstFinished ? 3 : 5);

    const target = raceState.playerLoad > EXPRESS_LANE.maxLoad ? 0 : BARRIER_OPEN;
    barrierAngle += (target - barrierAngle) * Math.min(1, dt * 10);
    for (const shortCut of shortCuts) followShortCut(shortCut, raceState);
    if (pyramidGroup) pyramidGroup.userData.melonsStack.visible = !raceState.pyramidCollapsed;
    department.update(raceState, dt);
  }

  return { group, root: group, pyramidGroup, finishArchSign, updateScenery, setQuality };
}
