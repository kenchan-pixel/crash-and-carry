// Pooled 1970s low-poly race VFX: drift smoke puffs, 3-tier sparks, twin boost ribbons,
// finish-arch paper confetti, and floating pickup/crossed-out drop price-tag flashes.

import * as THREE from 'three';
import { HEX, PALETTE } from './tuning.js';
import { createGoodsCrowd } from './goods-crowd.js';

const MAX_SMOKE = 64;
const MAX_SPARKS = 72;
const MAX_RIBBONS = 96;
const MAX_CONFETTI = 90;
const MAX_POPS = 16;

const POP_TEX_CACHE = new Map();
const CONFETTI_HEX = [HEX.orange, HEX.mustard, HEX.tomato, HEX.teal, HEX.paper, HEX.gold];

function getPopTexture(label, crossedOut, golden) {
  const key = `${label}|${crossedOut ? 1 : 0}|${golden ? 1 : 0}`;
  if (POP_TEX_CACHE.has(key)) return POP_TEX_CACHE.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(6, 10, 180, 76);
  ctx.fillStyle = crossedOut ? PALETTE.paper : (golden ? PALETTE.gold : PALETTE.mustard);
  ctx.fillRect(12, 16, 168, 64);

  ctx.fillStyle = crossedOut ? PALETTE.tomato : PALETTE.ink;
  ctx.font = '900 42px "Barlow Condensed", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 96, 50);

  if (crossedOut) {
    ctx.strokeStyle = PALETTE.tomato;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(22, 70);
    ctx.lineTo(170, 26);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  POP_TEX_CACHE.set(key, tex);
  return tex;
}

function makePool(count) {
  return Array.from({ length: count }, () => ({
    active: false, age: 0, life: 1,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0,
    scale: 1, colorHex: HEX.paper,
  }));
}

export function createEffectsManager(scene) {
  const group = new THREE.Group();
  group.name = 'race_effects';

  const smokePool = makePool(MAX_SMOKE);
  const sparkPool = makePool(MAX_SPARKS);
  const ribbonPool = makePool(MAX_RIBBONS);
  const confettiPool = makePool(MAX_CONFETTI);

  const smokeInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.24, 0), new THREE.MeshLambertMaterial({ color: HEX.paper, flatShading: true }), MAX_SMOKE);
  const sparkInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_SPARKS);
  const ribbonInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.04, 0.95), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_RIBBONS);
  const confettiInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.02, 0.16), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_CONFETTI);
  for (const inst of [smokeInst, sparkInst, ribbonInst, confettiInst]) {
    inst.frustumCulled = false;
    group.add(inst);
  }

  const popPool = Array.from({ length: MAX_POPS }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, opacity: 0 }));
    sprite.visible = false;
    group.add(sprite);
    return { active: false, age: 0, life: 0.85, x: 0, y: 0, z: 0, sprite };
  });
  const goods = createGoodsCrowd();
  group.add(goods.group);
  scene.add(group);
  scene.onBeforeRender = (_renderer, _scene, camera) => goods.gather(scene, camera);

  let smokeCursor = 0, sparkCursor = 0, ribbonCursor = 0, confettiCursor = 0, popCursor = 0;
  let emitClock = 0, randState = 1337, confettiBurstDone = false;
  const dummy = new THREE.Object3D();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const tmpColor = new THREE.Color();

  const nextRand = () => {
    randState = (randState * 1664525 + 1013904223) >>> 0;
    return randState / 4294967296;
  };

  function spawnParticle(pool, idx, opts) {
    const p = pool[idx % pool.length];
    p.active = true; p.age = 0; p.life = opts.life;
    p.x = opts.x; p.y = opts.y; p.z = opts.z;
    p.vx = opts.vx ?? 0; p.vy = opts.vy ?? 0; p.vz = opts.vz ?? 0;
    p.rx = opts.rx ?? 0; p.ry = opts.ry ?? 0; p.rz = opts.rz ?? 0;
    p.vrx = opts.vrx ?? 0; p.vry = opts.vry ?? 0; p.vrz = opts.vrz ?? 0;
    p.scale = opts.scale ?? 1; p.colorHex = opts.colorHex ?? HEX.paper;
  }

  function spawnPop(x, y, z, label, crossedOut = false, golden = false) {
    const slot = popPool[popCursor++ % MAX_POPS];
    slot.active = true; slot.age = 0; slot.life = 0.85;
    slot.x = x; slot.y = y; slot.z = z;
    slot.sprite.material.map = getPopTexture(label, crossedOut, golden);
    slot.sprite.material.opacity = 1;
    slot.sprite.material.needsUpdate = true;
    slot.sprite.visible = true;
  }

  function triggerFinishConfetti(originX, originZ) {
    if (confettiBurstDone) return;
    confettiBurstDone = true;
    for (let i = 0; i < MAX_CONFETTI; i++) {
      const ang = nextRand() * Math.PI * 2, spd = 2.5 + nextRand() * 8.5;
      spawnParticle(confettiPool, confettiCursor++, {
        life: 2.2 + nextRand() * 1.4,
        x: originX + (nextRand() - 0.5) * 9, y: 5.5 + nextRand() * 2.5, z: originZ + (nextRand() - 0.5) * 3,
        vx: Math.cos(ang) * spd, vy: 2.0 + nextRand() * 5.0, vz: Math.sin(ang) * spd,
        vrx: (nextRand() - 0.5) * 9, vry: (nextRand() - 0.5) * 9, vrz: (nextRand() - 0.5) * 9,
        scale: 0.9 + nextRand() * 0.6, colorHex: CONFETTI_HEX[i % CONFETTI_HEX.length],
      });
    }
  }

  function reset() {
    confettiBurstDone = false;
    emitClock = 0;
    for (const [pool, inst] of [[smokePool, smokeInst], [sparkPool, sparkInst], [ribbonPool, ribbonInst], [confettiPool, confettiInst]]) {
      for (let i = 0; i < pool.length; i++) { pool[i].active = false; inst.setMatrixAt(i, zeroMat); }
      inst.instanceMatrix.needsUpdate = true;
    }
    for (const p of popPool) { p.active = false; p.sprite.visible = false; }
  }

  function update(racers = [], events = [], dt = 1 / 60, reducedMotion = false) {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    emitClock += safeDt;

    if (Array.isArray(events)) {
      for (const ev of events) {
        if (!ev) continue;
        if (ev.type === 'pickup') {
          const price = ev.price ?? 10;
          spawnPop(ev.x ?? 0, 2.1, ev.z ?? 0, ev.golden ? `+$${price}★` : `+$${price}`, false, Boolean(ev.golden));
        } else if (ev.type === 'drop') {
          spawnPop(ev.x ?? 0, 2.2, ev.z ?? 0, ev.price ? `-$${ev.price}` : 'DROP!', true, false);
        } else if ((ev.type === 'finish' || ev.type === 'raceFinish' || ev.type === 'playerFinish') && !reducedMotion) {
          triggerFinishConfetti(ev.x ?? 0, ev.z ?? 0);
        }
      }
    }

    const emitTick = emitClock >= 0.045;
    if (emitTick) emitClock = 0;

    for (const r of racers) {
      if (!r) continue;
      if (r.isPlayer && r.finished && !reducedMotion) triggerFinishConfetti(r.x ?? 0, r.z ?? 0);
      if (!emitTick) continue;

      const h = r.heading ?? 0, fwdX = Math.sin(h), fwdZ = Math.cos(h), rightX = -fwdZ, rightZ = fwdX;
      const rearX = (r.x ?? 0) - fwdX * 1.15, rearZ = (r.z ?? 0) - fwdZ * 1.15;

      if (r.drift?.active && (r.speed ?? 0) > 8) {
        const tier = r.drift.tier ?? 0, sideSign = r.drift.direction >= 0 ? -1 : 1;
        spawnParticle(smokePool, smokeCursor++, {
          life: 0.42,
          x: rearX + rightX * sideSign * 0.65, y: 0.25, z: rearZ + rightZ * sideSign * 0.65,
          vx: -fwdX * 1.4 + (nextRand() - 0.5) * 1.2, vy: 1.1 + nextRand() * 0.6, vz: -fwdZ * 1.4 + (nextRand() - 0.5) * 1.2,
          scale: 0.9 + tier * 0.22, colorHex: HEX.paper,
        });
        if (tier > 0 && !reducedMotion) {
          const sparkColor = tier === 1 ? HEX.mustard : (tier === 2 ? HEX.orange : HEX.tomato);
          for (let s = 0; s < (tier === 3 ? 2 : 1); s++) {
            const wSide = s % 2 === 0 ? -0.68 : 0.68;
            spawnParticle(sparkPool, sparkCursor++, {
              life: 0.24 + tier * 0.06,
              x: rearX + rightX * wSide, y: 0.2, z: rearZ + rightZ * wSide,
              vx: -fwdX * (4 + tier * 2) + (nextRand() - 0.5) * 3.2, vy: 1.5 + nextRand() * (1.8 + tier), vz: -fwdZ * (4 + tier * 2) + (nextRand() - 0.5) * 3.2,
              scale: 0.75 + tier * 0.42, colorHex: sparkColor,
            });
          }
        }
      }

      if ((r.drift?.boostTimer ?? 0) > 0 && !reducedMotion) {
        for (const [side, colHex] of [[-0.58, HEX.tomato], [0.58, HEX.mustard]]) {
          spawnParticle(ribbonPool, ribbonCursor++, {
            life: 0.24, x: rearX + rightX * side, y: 0.28, z: rearZ + rightZ * side, ry: h, scale: 1.0, colorHex: colHex,
          });
        }
      }
    }

    const stepInstanced = (pool, inst, gravity, mode, useColor) => {
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) { inst.setMatrixAt(i, zeroMat); continue; }
        p.age += safeDt;
        if (p.age >= p.life) { p.active = false; inst.setMatrixAt(i, zeroMat); continue; }
        const t = p.age / p.life;
        p.vy += gravity * safeDt;
        p.x += p.vx * safeDt; p.y = Math.max(0.05, p.y + p.vy * safeDt); p.z += p.vz * safeDt;
        p.rx += p.vrx * safeDt; p.ry += p.vry * safeDt; p.rz += p.vrz * safeDt;
        const sc = mode === 'smoke' ? p.scale * (0.6 + t * 1.1) * (1 - t) : (mode === 'ribbon' ? p.scale * (1 - t) : p.scale * (1 - t * 0.85));
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, p.rz);
        dummy.scale.set(sc, mode === 'ribbon' ? 1 : sc, mode === 'ribbon' ? 1 : sc);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        if (useColor) inst.setColorAt(i, tmpColor.setHex(p.colorHex));
      }
      inst.instanceMatrix.needsUpdate = true;
      if (useColor && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    };

    stepInstanced(smokePool, smokeInst, 0.8, 'smoke', false);
    stepInstanced(sparkPool, sparkInst, -9.5, 'spark', true);
    stepInstanced(ribbonPool, ribbonInst, 0, 'ribbon', true);
    stepInstanced(confettiPool, confettiInst, -4.2, 'confetti', true);

    for (const p of popPool) {
      if (!p.active) continue;
      p.age += safeDt;
      if (p.age >= p.life) { p.active = false; p.sprite.visible = false; continue; }
      const t = p.age / p.life;
      const sc = t < 0.15 ? 0.5 + (t / 0.15) * 0.7 : 1.2 - (t - 0.15) * 0.25;
      p.sprite.position.set(p.x, p.y + t * 1.6, p.z);
      p.sprite.scale.set(1.55 * sc, 0.78 * sc, 1);
      p.sprite.material.opacity = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
    }
  }

  reset();
  return { update, reset };
}
