// Starburst stickers as seen all over a discount flyer: price tags, "+$45" pops and comic hit words.
// All of them live on one printed sheet and always face the shopper, so any number costs one draw.

import * as THREE from 'three';
import { GOLDEN_GOOD_MULTIPLIER, GOODS_CATALOG, PALETTE } from './tuning.js';

const CELL = 256;
const COLUMNS = 5;
const ROWS = 4;
const INK_OF_TIER = { red: PALETTE.tomato, yellow: PALETTE.mustard, paper: PALETTE.paper };

export const priceSticker = (goodId, golden) => `${goodId}${golden ? ' gold' : ''}`;

function listStickers() {
  const stickers = [];
  for (const { id, price, tier } of Object.values(GOODS_CATALOG)) {
    stickers.push({
      key: priceSticker(id, false), text: `$${price}`, points: 14, depth: 0.82,
      fill: INK_OF_TIER[tier], ink: tier === 'red' ? PALETTE.paper : PALETTE.ink,
    });
    stickers.push({
      key: priceSticker(id, true), text: `$${price * GOLDEN_GOOD_MULTIPLIER}`, points: 8, depth: 0.74,
      fill: PALETTE.gold, ink: PALETTE.ink, rim: PALETTE.orange,
    });
  }
  const word = (text, fill, rim) => ({ key: text, text, points: 12, depth: 0.7, fill, ink: PALETTE.paper, rim });
  return [...stickers, word('SPIN!', PALETTE.tomato, PALETTE.mustard), word('SPLAT!', PALETTE.tomato, PALETTE.paper), word('CRASH!', PALETTE.orange, PALETTE.mustard)];
}

const STICKERS = listStickers();
const CELL_OF = new Map(STICKERS.map(({ key }, i) => [key, i]));

function burstPath(ctx, x, y, radius, depth, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 ? radius * depth : radius;
    ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
}

function printSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * COLUMNS;
  canvas.height = CELL * ROWS;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  STICKERS.forEach(({ text, points, depth, fill, ink, rim }, i) => {
    const x = ((i % COLUMNS) + 0.5) * CELL;
    const y = (Math.floor(i / COLUMNS) + 0.5) * CELL;
    burstPath(ctx, x, y, 122, depth, points);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    burstPath(ctx, x, y, 108, depth, points);
    ctx.fillStyle = rim ?? fill;
    ctx.fill();
    if (rim) {
      burstPath(ctx, x, y, 90, depth, points);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const isWord = !text.startsWith('$');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(isWord ? -0.14 : -0.06);
    ctx.font = `400 ${isWord ? 62 : text.length > 3 ? 70 : 84}px "Bowlby One"`;
    const { actualBoundingBoxAscent: rise } = ctx.measureText(text);
    if (ink === PALETTE.paper) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 16;
      ctx.strokeText(text, 0, rise / 2, 214);
    }
    ctx.fillStyle = ink;
    ctx.fillText(text, 0, rise / 2, 214);
    ctx.restore();
  });
  const sheet = new THREE.CanvasTexture(canvas);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
  return sheet;
}

function createStickerMaterial() {
  const material = new THREE.MeshBasicMaterial({ map: printSheet(), alphaTest: 0.4 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec2 sheetCell;\nattribute vec4 placement;\nattribute vec2 rollAndPull;\nvoid main() {')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + sheetCell) / vec2(${COLUMNS}.0, ${ROWS}.0);`)
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = viewMatrix * vec4(placement.xyz, 1.0);
        float c = cos(rollAndPull.x), s = sin(rollAndPull.x);
        mvPosition.xy += mat2(c, s, -s, c) * position.xy * placement.w;
        mvPosition.xyz *= 1.0 - min(0.6, rollAndPull.y / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;`
      );
  };
  return material;
}

let stickerMaterial = null;

export function createStickerBatch(capacity) {
  stickerMaterial ??= createStickerMaterial();
  const geometry = new THREE.InstancedBufferGeometry();
  const square = new THREE.PlaneGeometry(2, 2);
  geometry.index = square.index;
  geometry.setAttribute('position', square.attributes.position);
  geometry.setAttribute('uv', square.attributes.uv);
  const cells = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  const placements = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const rolls = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  geometry.setAttribute('sheetCell', cells);
  geometry.setAttribute('placement', placements);
  geometry.setAttribute('rollAndPull', rolls);
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, stickerMaterial);
  mesh.frustumCulled = false;
  let count = 0;

  return {
    mesh,
    clear() {
      count = 0;
    },
    // `pull` lifts the sticker towards the eye (in metres) without changing its size on screen.
    stick(key, x, y, z, radius, roll = 0, pull = 0) {
      if (count >= capacity) return;
      const cell = CELL_OF.get(key);
      cells.setXY(count, cell % COLUMNS, ROWS - 1 - Math.floor(cell / COLUMNS));
      placements.setXYZW(count, x, y, z, radius);
      rolls.setXY(count, roll, pull);
      count += 1;
    },
    print() {
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      cells.needsUpdate = placements.needsUpdate = rolls.needsUpdate = true;
    },
  };
}
