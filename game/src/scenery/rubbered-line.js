// The fast way round, worn into the floor: two dark tyre bands printed in newsprint dots from the braking point
// of every real bend to its exit, and a red and white wedge on the inside kerb where the line touches it.

import * as THREE from 'three';
import { BOOST_PAD, HEX } from '../tuning.js';
import { layBoostPads } from '../boost-pads.js';
import { expressLanesOf } from '../express-lane.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { racingLineOf } from '../racing-line.js';
import { distanceToExpressLane } from './aisle-edges.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { linesThroughBends } from './lines-through-bends.js';

const STEP = 1.4;
const BAND_Y = 0.026; // under every other paint on the floor, so arrows and strips stay on top
const BAND_FROM_MIDDLE = 0.82; // the wheels of a cart run 0.74 m either side of its middle
const HALF_WIDTH = { ends: 0.12, apex: 0.5 };
const INK = { ends: 0.24, apex: 0.56 }; // share of the paper the dots cover
const SOFT_EDGE = 0.2; // metres
const GROOVE_REACH = BAND_FROM_MIDDLE + HALF_WIDTH.apex + SOFT_EDGE;
const SWELL_OVER = 20; // metres from either end to full width
const PINCH_OVER = 5; // metres to thin out before ice, belts and other paint
const SHORTEST = 12;
const GRID = { from: -34, to: 4 };

// Cross-section from the road outwards: a rumble strip over the edge line, a front that leans back, a flat top.
const WEDGE = { blocks: 10, blockAlongKerb: 1.4, strip: -0.85, foot: 0, top: 0.45, back: 1.18, stripHigh: 0.16, low: 0.36, high: 0.95, outline: 0.14 };
const STRIP_Y = 0.055; // just over ice, belts and the edge line where the strip meets them
const WEDGE_REACH = 8; // metres of lap either side of the apex, with the blocks spread out by the bend
const NEAR_KERB = 5.5; // a line that stays further out than this has no kerb to touch

// The dots are printed on the page like the shade on everything else, so the bands never look like dirt or mist.
function createRubberMaterial() {
  const material = createFlatPrintMaterial({
    color: HEX.ink,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  const print = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    print(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `diffuseColor.a = diffuseColor.a < 0.04 ? 0.0 : newsprintDot(diffuseColor.a);
  #include <opaque_fragment>`
    );
  };
  material.customProgramCacheKey = () => 'halftone-rubber';
  return material;
}

// Answers whether a place on the floor already carries something to read or to slide on.
function createPaintCheck(circuit) {
  const { spline } = circuit;
  const pads = circuit.boostPads ?? layBoostPads(circuit);
  const lanes = expressLanesOf(circuit);
  const isWithin = (s, from, to, margin) => spline.wrapS(s - from + margin) < spline.wrapS(to - from) + margin * 2;
  return (s, side) => {
    if (isWithin(s, spline.wrapS(GRID.from), GRID.to, 0)) return true;
    if ((circuit.conveyorZones ?? []).some(({ startS, endS }) => isWithin(s, startS, endS, 1.5))) return true;
    if ((circuit.forkliftCrossings ?? []).some((crossing) => isWithin(s, crossing.s, crossing.s, 4.5))) return true;
    if (pads.some((pad) => Math.abs(side - pad.lateral) < BOOST_PAD.width / 2 + GROOVE_REACH && isWithin(s, pad.s, pad.s, BOOST_PAD.length / 2 + 2.5))) return true;
    if ((circuit.iceZones ?? []).some((ice) => Math.abs(side - ice.lateral) < ice.halfWidth + GROOVE_REACH && isWithin(s, ice.startS, ice.endS, 0.5))) return true;
    const { x, z } = spline.pointAt(s, side);
    return lanes.some(({ halfWidth }) => distanceToExpressLane(circuit, x, z) < halfWidth + 0.4 + GROOVE_REACH);
  };
}

// Cuts one bend into runs of free floor. Each run lists where the bands lie and how worn they are there, 0 to 1.
function wearThrough({ startS, apexS, endS }, sideAt, isPainted) {
  const count = Math.ceil((endS - startS) / STEP);
  const runs = [[]];
  for (let i = 0; i <= count; i++) {
    const s = startS + ((endS - startS) * i) / count;
    const side = sideAt(s);
    if (isPainted(s, side)) runs.push([]);
    else runs.at(-1).push({ s, side });
  }
  return runs
    .filter((run) => run.length * STEP >= SHORTEST)
    .map((run) => run.map(({ s, side }) => {
      const pinch = Math.min(1, (s - run[0].s) / PINCH_OVER, (run.at(-1).s - s) / PINCH_OVER);
      const swell = THREE.MathUtils.smoothstep(Math.min(s - startS, endS - s), 0, SWELL_OVER);
      const toApex = s < apexS ? (s - startS) / (apexS - startS) : (endS - s) / (endS - apexS);
      return { s, side, pinch, worn: swell * (0.55 + 0.45 * toApex) };
    }));
}

function buildGroove(circuit, bends) {
  const { spline } = circuit;
  const line = racingLineOf(spline);
  // The line is worked out in steps of 8 m; averaged over its neighbours it runs without corners.
  const sideAt = (s) => [-6, -3, 0, 3, 6].reduce((sum, ds) => sum + line.sideAt(s + ds), 0) / 5;
  const isPainted = createPaintCheck(circuit);
  const positions = [];
  const inks = [];
  const index = [];
  for (const bend of bends) {
    for (const run of wearThrough(bend, sideAt, isPainted)) {
      for (const band of [-1, 1]) {
        run.forEach(({ s, side, pinch, worn }, i) => {
          const half = pinch * (HALF_WIDTH.ends + (HALF_WIDTH.apex - HALF_WIDTH.ends) * worn);
          const ink = pinch * (INK.ends + (INK.apex - INK.ends) * worn);
          const edge = half + SOFT_EDGE * pinch;
          for (const [across, share] of [[-edge, 0], [-half, ink], [half, ink], [edge, 0]]) {
            const { x, z } = spline.pointAt(s, side + band * BAND_FROM_MIDDLE + across);
            positions.push(x, BAND_Y, z);
            inks.push(1, 1, 1, share);
          }
          if (i === 0) return;
          const now = positions.length / 3 - 4;
          for (let k = now; k < now + 3; k++) index.push(k - 4, k - 3, k, k, k - 3, k + 1);
        });
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(inks, 4));
  geometry.setIndex(index);
  const groove = new THREE.Mesh(geometry, createRubberMaterial());
  groove.renderOrder = -1; // below smoke, mist and every other see-through thing
  return groove;
}

// A long low wedge over the kerb, highest at the apex, its front leaning towards the shoppers.
function addApexWedge(mesh, circuit, { apexS, side }) {
  const { spline } = circuit;
  const { blocks, blockAlongKerb, strip, foot, top, back, stripHigh, outline } = WEDGE;
  const kerbAt = (s, out) => spline.pointAt(s, side * (spline.sampleAtS(s).halfWidth + out));
  // The inside of a bend is shorter than its middle, so the blocks are measured along the kerb itself.
  const [before, after] = [kerbAt(apexS - 2, 0), kerbAt(apexS + 2, 0)];
  const block = (blockAlongKerb * 4) / Math.max(1, Math.hypot(after.x - before.x, after.z - before.z));
  const at = (i, out, y) => {
    const { x, z } = kerbAt(apexS + (i - blocks / 2) * block, out);
    return [x, y, z];
  };
  const topAt = (i) => WEDGE.low + (WEDGE.high - WEDGE.low) * (1 - Math.abs((2 * i) / blocks - 1));
  const face = (corners, hex) => mesh.quad(...(side > 0 ? corners : corners.reverse()), hex);
  for (let i = 0; i < blocks; i++) {
    const hex = i % 2 === 0 ? HEX.tomato : HEX.paper;
    const [y0, y1] = [topAt(i), topAt(i + 1)];
    face([at(i + 1, strip - outline, STRIP_Y), at(i, strip - outline, STRIP_Y), at(i, strip, STRIP_Y), at(i + 1, strip, STRIP_Y)], HEX.ink);
    face([at(i + 1, strip, STRIP_Y), at(i, strip, STRIP_Y), at(i, foot, stripHigh), at(i + 1, foot, stripHigh)], hex);
    face([at(i + 1, foot, stripHigh), at(i, foot, stripHigh), at(i, top, y0), at(i + 1, top, y1)], hex);
    face([at(i + 1, top - outline / 2, y1), at(i, top - outline / 2, y0), at(i, top, y0 + 0.02), at(i + 1, top, y1 + 0.02)], HEX.ink);
    face([at(i + 1, top, y1), at(i, top, y0), at(i, back, y0), at(i + 1, back, y1)], hex);
  }
  // The cut end that faces the shoppers, in the ink of a printed outline
  face([at(0, foot, 0.02), at(0, back, 0.02), at(0, back, WEDGE.low), at(0, top, WEDGE.low)], HEX.ink);
}

function buildApexWedges(circuit, bends) {
  const { spline } = circuit;
  const line = racingLineOf(spline);
  const wedges = createFlyerMesh({ sunLift: 2 });
  for (const bend of bends) {
    const { halfWidth } = spline.sampleAtS(bend.apexS);
    const touches = halfWidth - line.sideAt(bend.apexS) * bend.side < NEAR_KERB;
    const isLaneDoor = [-WEDGE_REACH, 0, WEDGE_REACH].some((ds) => {
      const { x, z } = spline.pointAt(bend.apexS + ds, bend.side * halfWidth);
      return expressLanesOf(circuit).some((lane) => distanceToExpressLane(circuit, x, z) < lane.halfWidth + 1.5);
    });
    if (touches && !isLaneDoor) addApexWedge(wedges, circuit, bend);
  }
  return wedges.toMesh(createFlyerMaterial(), { receiveShadow: true });
}

export function buildRubberedLine(circuit) {
  const bends = linesThroughBends(circuit);
  const group = new THREE.Group();
  group.name = 'rubbered_line';
  group.add(buildGroove(circuit, bends), buildApexWedges(circuit, bends));
  return group;
}
