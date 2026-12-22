// One big add-on per shopper, so all eight carts can be told apart as plain grey shapes.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { ball, bentTube, block, dome, flatCutout, hoop, painted, pill, roundedBox, tube, wireBetween } from './toy-shapes.js';

const FORWARD = [Math.PI / 2, 0, 0];

// KIT: a tall whip pole with a two-colour race pennant
function pennantOnPole(poleHex, flagHex, stripeHex) {
  const [x, z] = [-0.82, -1.38];
  return [
    painted(wireBetween([x, 0.7, z], [x, 3.1, z], 0.028, 6), poleHex),
    painted(ball(0.09, 8), HEX.mustard, [x, 3.14, z]),
    painted(flatCutout([[0, 0.34], [-1.12, 0], [0, -0.34]], 0.06), flagHex, [x - 0.03, 2.7, z], { turn: [0, -0.5, 0] }),
    painted(flatCutout([[-0.3, 0.255], [-0.62, 0.155], [-0.62, -0.155], [-0.3, -0.255]], 0.09), stripeHex, [x - 0.03, 2.7, z], { turn: [0, -0.5, 0], ink: 0 }),
  ];
}

// COUPON NAN: a scalloped parasol over the driving seat
function parasol(colorHex, panelHex) {
  const parts = [
    painted(wireBetween([0, 1.0, 0.02], [0, 3.15, 0.1], 0.04, 6), HEX.wood),
    painted(ball(0.08, 8), HEX.mustard, [0, 3.5, 0.1]),
  ];
  const slice = Math.PI / 4;
  for (let i = 0; i < 8; i++) {
    const panel = new THREE.SphereGeometry(0.95, 3, 4, i * slice, slice, 0, Math.PI * 0.44);
    parts.push(painted(panel, i % 2 ? panelHex : colorHex, [0, 2.86, 0.1], { size: [1, 0.6, 1] }));
  }
  return parts;
}

// OLGA: chimney-stack exhausts like a delivery lorry
function chimneyStacks(capHex) {
  return [-0.84, 0.84].flatMap((x) => [
    painted(tube(0.12, 0.12, 1.6, 10), HEX.paperLight, [x, 1.36, 0.16]),
    painted(tube(0.15, 0.15, 0.62, 10), HEX.wood, [x, 1.3, 0.16]),
    painted(tube(0.17, 0.12, 0.2, 10), capHex, [x, 2.2, 0.16]),
    painted(tube(0.1, 0.1, 0.22, 8), HEX.ink, [x, 2.21, 0.16], { ink: 0 }),
  ]);
}

// THEO: a sprinter's rear wing on two struts
function rearWing(colorHex, stripeHex) {
  return [
    painted(roundedBox(1.9, 0.12, 0.56, 0.06), colorHex, [0, 2.34, -1.42], { turn: [-0.2, 0, 0] }),
    painted(roundedBox(0.5, 0.14, 0.58, 0.06), stripeHex, [0, 2.34, -1.42], { turn: [-0.2, 0, 0], ink: 0.3 }),
    painted(roundedBox(0.1, 0.5, 0.72, 0.05), stripeHex, [-1.0, 2.36, -1.42]),
    painted(roundedBox(0.1, 0.5, 0.72, 0.05), stripeHex, [1.0, 2.36, -1.42]),
    painted(wireBetween([-0.66, 1.4, -1.4], [-0.6, 2.3, -1.42], 0.05), HEX.ink),
    painted(wireBetween([0.66, 1.4, -1.4], [0.6, 2.3, -1.42], 0.05), HEX.ink),
  ];
}

// GUS: a brass gramophone horn
function gramophoneHorn(brassHex) {
  return [
    painted(bentTube([[-0.8, 0.8, 0.0], [-0.95, 1.4, -0.05], [-0.86, 1.95, -0.2], [-0.86, 2.15, -0.5]], 0.08, { segments: 12 }), HEX.wood),
    painted(tube(0.56, 0.09, 0.72, 12), brassHex, [-0.88, 2.4, -0.78], { turn: [-Math.PI / 2 + 0.55, 0, 0] }),
    painted(tube(0.44, 0.44, 0.05, 12), HEX.orangeMuted, [-0.88, 2.6, -1.1], { turn: [-Math.PI / 2 + 0.55, 0, 0], ink: 0 }),
  ];
}

// INES: baguettes standing in a corner holder
function baguettes() {
  const loaf = (x, lean, height) => [
    painted(pill(0.14, 1.35, 8), HEX.floorB, [x, height, 0.02], { turn: [0.1, 0, lean] }),
    ...[-0.4, 0, 0.4].map((step) =>
      painted(block(0.3, 0.07, 0.3), HEX.wood, [x - Math.sin(lean) * step, height + step, 0.02 + step * 0.1], { turn: [0.1, 0, lean + 0.5], ink: 0 })
    ),
  ];
  return [...loaf(-0.78, 0.28, 2.0), ...loaf(-0.56, 0.02, 2.2), painted(tube(0.36, 0.3, 0.6, 10), HEX.tomato, [-0.66, 1.3, 0.02])];
}

// THE TWINS: bunny-ear bows, one balloon each
function twinBalloons(firstHex, secondHex) {
  return [[-0.8, firstHex, 2.95], [0.8, secondHex, 3.2]].flatMap(([x, hex, y]) => [
    painted(wireBetween([x * 0.95, 1.4, -1.2], [x * 1.1, y - 0.36, -1.3], 0.02, 4), HEX.ink, undefined, { ink: 0.4 }),
    painted(ball(0.32, 12), hex, [x * 1.1, y, -1.3], { size: [1, 1.18, 1] }),
    painted(tube(0.02, 0.09, 0.12, 6), hex, [x * 1.1, y - 0.4, -1.3]),
  ]);
}

// DASH: twin 1950s tail fins with rocket lamps
function tailFins(colorHex, lampHex) {
  return [-0.82, 0.82].flatMap((x) => [
    painted(flatCutout([[1.3, 0], [-0.55, 0], [-0.78, 0.98], [-0.42, 0.98]], 0.15), colorHex, [x, 1.36, -0.92], { turn: [0, -Math.PI / 2, 0] }),
    painted(tube(0.15, 0.15, 0.3, 10), lampHex, [x, 1.62, -1.56], { turn: FORWARD }),
  ]);
}

// MR STACKLEBY: the manager's service bell on a pole
function serviceBell(bellHex) {
  return [
    painted(wireBetween([0.8, 0.7, -1.35], [0.8, 2.6, -1.35], 0.05, 6), HEX.wood),
    painted(dome(0.42, 14, 0.5), bellHex, [0.8, 2.6, -1.35]),
    painted(hoop(0.42, 0.06, 16), bellHex, [0.8, 2.6, -1.35], { turn: FORWARD }),
    painted(ball(0.1, 8), HEX.tomato, [0.8, 3.06, -1.35]),
  ];
}

const SILHOUETTES = {
  kit: ({ mainHex, stripeHex }) => pennantOnPole(HEX.ink, mainHex, stripeHex),
  nan: ({ mainHex }) => parasol(mainHex, HEX.paper),
  olga: () => chimneyStacks(HEX.tomato),
  theo: ({ mainHex, stripeHex }) => rearWing(mainHex, stripeHex),
  gus: () => gramophoneHorn(HEX.mustard),
  ines: () => baguettes(),
  twins: ({ mainHex }) => twinBalloons(mainHex, HEX.mustard),
  dash: ({ mainHex }) => tailFins(mainHex, HEX.mustard),
  stackleby: () => serviceBell(HEX.gold),
};

export function buildSilhouette(racerId, colors) {
  return SILHOUETTES[racerId](colors);
}
