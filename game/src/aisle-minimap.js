// Aisle map, top right: track outline, EXPRESS shortcut and VALUE LINE printed once and again when a gate goes down,
// eight dots every frame.

import { expressLanesOf } from './express-lane.js';
import { isSmashed } from './smashed-gate.js';
import { inkOf } from './sliding-rows.js';
import { PALETTE } from './tuning.js';
import { valueLinesOf } from './value-line.js';

const MARGIN = 0.09;

// Turns world x/z into map pixels with the start straight pointing up. Wide circuits lie on their side, except the
// ones drawn as a picture: a fish is only a fish the right way up.
function fitTrack({ spline: { samples }, isPicture }, width, height) {
  const across = samples.map((p) => -p.x);
  const down = samples.map((p) => -p.z);
  const spanX = Math.max(...across) - Math.min(...across);
  const spanY = Math.max(...down) - Math.min(...down);
  const sideways = spanX > spanY && !isPicture;
  const [spanW, spanH] = sideways ? [spanY, spanX] : [spanX, spanY];
  const inset = Math.min(width, height) * MARGIN;
  const scale = Math.min((width - inset * 2) / spanW, (height - inset * 2) / spanH);
  const midX = (Math.max(...across) + Math.min(...across)) / 2;
  const midY = (Math.max(...down) + Math.min(...down)) / 2;
  return ({ x, z }) => {
    const dx = (-x - midX) * scale;
    const dy = (-z - midY) * scale;
    return sideways ? [width / 2 - dy, height / 2 + dx] : [width / 2 + dx, height / 2 + dy];
  };
}

function strokeThrough(ctx, points, color, thickness, closed) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (closed) ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.stroke();
}

function printAisles(ctx, circuit, place, unit, smashes) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const { spline } = circuit;
  for (const lane of expressLanesOf(circuit)) {
    const { entryPos, midPos, exitPos } = lane;
    const shortcut = [entryPos, midPos, exitPos].map(place);
    strokeThrough(ctx, shortcut, PALETTE.ink, unit * 1.6, false);
    strokeThrough(ctx, shortcut, isSmashed(smashes, lane) ? PALETTE.tomato : PALETTE.avocado, unit, false);
  }
  const loop = spline.samples.map(place);
  strokeThrough(ctx, loop, PALETTE.ink, unit * 1.9, true);
  strokeThrough(ctx, loop, PALETTE.mustard, unit * 1.1, true);
  ctx.lineCap = 'butt';
  for (const { startS, length } of valueLinesOf(circuit)) {
    const strip = [0, 0.25, 0.5, 0.75, 1].map((share) => place(spline.pointAt(startS + length * share)));
    strokeThrough(ctx, strip, PALETTE.orangeMuted, unit * 1.1, false);
  }
  ctx.lineCap = 'round';

  const edge = spline.sampleAtS(0).halfWidth * 1.7;
  const finishLine = [place(spline.pointAt(0, -edge)), place(spline.pointAt(0, edge))];
  strokeThrough(ctx, finishLine, PALETTE.ink, unit * 1.5, false);
  strokeThrough(ctx, finishLine, PALETTE.paper, unit * 0.7, false);
}

function drawDot(ctx, [x, y], radius, fill, rule) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = rule;
  ctx.stroke();
}

export function createAisleMinimap(canvas) {
  const ctx = canvas.getContext('2d');
  const sheet = document.createElement('canvas');
  let printedCircuit = null;
  let printedSmashes = 0;
  let place = null;
  let unit = 1;

  function preparePrint(circuit, smashes) {
    const density = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * density);
    const height = Math.round(canvas.clientHeight * density);
    const openLanes = smashes?.size ?? 0;
    if (circuit === printedCircuit && openLanes === printedSmashes && width === sheet.width && height === sheet.height) return;
    printedCircuit = circuit;
    printedSmashes = openLanes;
    canvas.width = sheet.width = width;
    canvas.height = sheet.height = height;
    unit = width / 26;
    place = fitTrack(circuit, width, height);
    printAisles(sheet.getContext('2d'), circuit, place, unit, smashes);
  }

  function update(circuit, racers, ghostPose = null, smashes = null) {
    if (!canvas.clientWidth) return;
    preparePrint(circuit, smashes);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sheet, 0, 0);
    if (ghostPose) drawDot(ctx, place(ghostPose), unit * 1.05, PALETTE.teal, unit * 0.4);
    let player = null;
    for (const racer of racers) {
      if (racer.isPlayer) player = racer;
      else drawDot(ctx, place(racer), unit * 1.05, inkOf(racer), unit * 0.4);
    }
    drawDot(ctx, place(player), unit * 1.8, PALETTE.paper, unit * 0.45);
    drawDot(ctx, place(player), unit * 1.15, inkOf(player), unit * 0.35);
  }

  return { update };
}
