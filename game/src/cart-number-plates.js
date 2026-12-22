// Racing number plates: the race number as large as the plate allows, printed on paper.

import * as THREE from 'three';
import { PALETTE } from './tuning.js';
import { createMatteMaterial, dissolveNearEye } from './ink-outline.js';

const WIDTH = 256;
const HEIGHT = 160;
const plateMaterials = new Map();
let plateGeometry = null;

function drawPlate(number) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = PALETTE.paper;
  ctx.beginPath();
  ctx.roundRect(12, 12, WIDTH - 24, HEIGHT - 24, 22);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '400 128px "Bowlby One"';
  ctx.textAlign = 'center';
  const text = String(number);
  const { actualBoundingBoxAscent: rise, actualBoundingBoxDescent: fall } = ctx.measureText(text);
  ctx.fillText(text, WIDTH / 2, HEIGHT / 2 + (rise - fall) / 2, WIDTH - 48);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createNumberPlate(number, { dissolves }) {
  if (!plateMaterials.has(number)) {
    const material = createMatteMaterial(0xffffff, { map: drawPlate(number), unlit: true });
    plateMaterials.set(number, dissolves ? dissolveNearEye(material, 'number-plate') : material);
  }
  plateGeometry ??= new THREE.PlaneGeometry(0.86, 0.5375);
  return new THREE.Mesh(plateGeometry, plateMaterials.get(number));
}
