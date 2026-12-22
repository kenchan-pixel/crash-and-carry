// Fresh Hall 1970s sunlit discount-supermarket environment:
// warm lighting, checkerboard floor, curbed spline road, instanced shelves (NO outlines),
// rafters/skylights, hanging signs, Checkout Arch, EXPRESS lane, & Watermelon Pyramid.

import * as THREE from 'three';
import { EXPRESS_LANE, FRESH_HALL, HEX, PALETTE } from './tuning.js';
import { getBasketLoad } from './cart-load.js';
import { createMatteMaterial, getVertexColorMatteMaterial, mergeColoredParts } from './ink-outline.js';

const box = (w, h, d, colorHex, pos) => ({ geo: new THREE.BoxGeometry(w, h, d), colorHex, pos });

function makeCanvasTex(w, h, drawFn, repeat = false) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  drawFn(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; }
  return tex;
}

const createSignTexture = (text, bg, fg, w = 512, h = 160) => makeCanvasTex(w, h, (ctx) => {
  ctx.fillStyle = PALETTE.ink; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = bg; ctx.fillRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = PALETTE.paper; ctx.lineWidth = 6; ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.fillStyle = fg;
  ctx.font = `900 ${Math.round(h * 0.48)}px "Bowlby One", "Barlow Condensed", "Arial Black", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w * 0.5, h * 0.53, w - 56);
});

const createStripeTexture = (colorA, colorB, cols, rows = 1) => makeCanvasTex(256, rows > 1 ? 64 : 32, (ctx, w, h) => {
  const cw = w / cols, ch = h / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
    ctx.fillRect(x * cw, y * ch, cw, ch);
  }
}, true);

function distToSegmentSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return (px - (ax + dx * t)) ** 2 + (pz - (az + dz * t)) ** 2;
}

function buildRoadRibbonMesh(spline) {
  const samples = spline.samples;
  const positions = new Float32Array(samples.length * 18);
  const uvs = new Float32Array(samples.length * 12);
  let pPtr = 0;
  let uPtr = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    const aw = a.halfWidth + 0.15, bw = b.halfWidth + 0.15;
    const alx = a.x - a.rightX * aw, alz = a.z - a.rightZ * aw, arx = a.x + a.rightX * aw, arz = a.z + a.rightZ * aw;
    const blx = b.x - b.rightX * bw, blz = b.z - b.rightZ * bw, brx = b.x + b.rightX * bw, brz = b.z + b.rightZ * bw;
    positions.set([alx, 0.015, alz, blx, 0.015, blz, arx, 0.015, arz, arx, 0.015, arz, blx, 0.015, blz, brx, 0.015, brz], pPtr);
    // World-aligned 2m tile UVs so the road renders bright 1970s checkerboard tiles cleanly
    uvs.set([
      alx / 4, alz / 4, blx / 4, blz / 4, arx / 4, arz / 4,
      arx / 4, arz / 4, blx / 4, blz / 4, brx / 4, brz / 4,
    ], uPtr);
    pPtr += 18;
    uPtr += 12;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const roadTex = createStripeTexture(PALETTE.floorA, PALETTE.floorB, 2, 2);
  return new THREE.Mesh(geo, createMatteMaterial(0xffffff, { map: roadTex, side: THREE.DoubleSide, polygonOffset: true }));
}

function buildCurbsInstanced(spline, expressLane) {
  const step = 2.6, items = [];
  for (let i = 0; i < Math.floor(spline.totalLength / step); i++) {
    const f = spline.sampleAtS(i * step);
    for (const side of [-1, 1]) {
      const x = f.x + f.rightX * side * (f.halfWidth + 0.35), z = f.z + f.rightZ * side * (f.halfWidth + 0.35);
      if (Math.hypot(x - expressLane.entryPos.x, z - expressLane.entryPos.z) < 6.5 ||
          Math.hypot(x - expressLane.exitPos.x, z - expressLane.exitPos.z) < 6.5) continue;
      items.push({ x, z, heading: f.heading, colorHex: i % 2 === 0 ? HEX.teal : HEX.paper });
    }
  }
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.24, step * 0.96), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), items.length);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  items.forEach((it, i) => {
    dummy.position.set(it.x, 0.12, it.z); dummy.rotation.set(0, it.heading, 0); dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix); inst.setColorAt(i, col.setHex(it.colorHex));
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  return inst;
}

function buildShelvesInstanced(spline, expressLane) {
  const spacing = FRESH_HALL.shelfSpacing, samples = spline.samples, placements = [];
  for (let i = 0; i < Math.floor(spline.totalLength / spacing); i++) {
    const f = spline.sampleAtS(i * spacing);
    for (const side of [-1, 1]) {
      const sx = f.x + f.rightX * side * (f.halfWidth + 1.65), sz = f.z + f.rightZ * side * (f.halfWidth + 1.65);
      if (distToSegmentSq(sx, sz, expressLane.entryPos.x, expressLane.entryPos.z, expressLane.midPos.x, expressLane.midPos.z) < 34 ||
          distToSegmentSq(sx, sz, expressLane.midPos.x, expressLane.midPos.z, expressLane.exitPos.x, expressLane.exitPos.z) < 34) continue;
      let overlaps = false;
      for (let k = 0; k < samples.length; k += 2) {
        const sp = samples[k], c = sp.halfWidth + 0.9;
        if ((sx - sp.x) ** 2 + (sz - sp.z) ** 2 < c * c) { overlaps = true; break; }
      }
      if (!overlaps) placements.push({ x: sx, z: sz, heading: f.heading, side, index: i });
    }
  }
  // NO ink outlines on shelves! Pure instanced matte geometry (3 draw calls total)
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, FRESH_HALL.wallHeight, spacing * 0.92), mat, placements.length);
  const goodsInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.52, spacing * 0.78), mat, placements.length * 2);
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.14, spacing * 0.94), new THREE.MeshBasicMaterial({ color: 0xffffff }), placements.length * 2);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const stockPalette = [HEX.paper, HEX.mustard, HEX.avocado, HEX.wood, HEX.paperLight];

  placements.forEach((p, i) => {
    // Left/outer accents in muted orange/wood, right shelves in teal so bright orange player pops
    const frameHex = p.side > 0 ? HEX.teal : (p.index % 3 === 0 ? HEX.orangeMuted : HEX.wood);
    dummy.position.set(p.x, FRESH_HALL.wallHeight * 0.5, p.z); dummy.rotation.set(0, p.heading, 0); dummy.updateMatrix();
    frames.setMatrixAt(i, dummy.matrix); frames.setColorAt(i, col.setHex(frameHex));

    const inward = -p.side, rightX = -Math.cos(p.heading), rightZ = Math.sin(p.heading);
    for (let tier = 0; tier < 2; tier++) {
      const idx = i * 2 + tier, yBase = tier === 0 ? 1.05 : 1.98;
      dummy.position.set(p.x + rightX * inward * 0.62, yBase + 0.25, p.z + rightZ * inward * 0.62); dummy.updateMatrix();
      goodsInst.setMatrixAt(idx, dummy.matrix); goodsInst.setColorAt(idx, col.setHex(stockPalette[(p.index + tier * 2) % stockPalette.length]));
      dummy.position.set(p.x + rightX * inward * 0.78, yBase - 0.06, p.z + rightZ * inward * 0.78); dummy.updateMatrix();
      strips.setMatrixAt(idx, dummy.matrix); strips.setColorAt(idx, col.setHex((p.index + tier) % 2 === 0 ? HEX.mustard : HEX.paper));
    }
  });
  for (const inst of [frames, goodsInst, strips]) { inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; }
  const grp = new THREE.Group();
  grp.add(frames, goodsInst, strips);
  return grp;
}

function buildCheckoutArch(spline) {
  const f = spline.sampleAtS(0), span = f.halfWidth * 2 + 2.2, halfSpan = span * 0.5;
  const archGroup = new THREE.Group();
  archGroup.position.set(f.x, 0, f.z); archGroup.rotation.y = f.heading;
  archGroup.add(new THREE.Mesh(mergeColoredParts([
    box(1.15, 6.8, 1.15, HEX.tomato, [-halfSpan, 3.4, 0]), box(1.15, 6.8, 1.15, HEX.tomato, [halfSpan, 3.4, 0]),
    box(span + 1.4, 1.35, 1.25, HEX.tomato, [0, 6.6, 0]), box(1.25, 0.55, 1.25, HEX.mustard, [-halfSpan, 1.2, 0]),
    box(1.25, 0.55, 1.25, HEX.mustard, [halfSpan, 1.2, 0]), box(span + 1.5, 0.25, 1.32, HEX.paper, [0, 5.9, 0]),
  ]), getVertexColorMatteMaterial()));

  const stripTex = createStripeTexture(PALETTE.ink, PALETTE.paper, 8, 2);
  stripTex.repeat.set(2, 1);
  const finishStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(f.halfWidth * 2, 2.4).rotateX(-Math.PI * 0.5),
    createMatteMaterial(0xffffff, { map: stripTex, unlit: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  );
  finishStrip.position.y = 0.025;
  archGroup.add(finishStrip);

  const tex5 = createSignTexture('CHECKOUT  ×5', PALETTE.mustard, PALETTE.ink, 640, 160);
  const tex3 = createSignTexture('CHECKOUT  ×3', PALETTE.tomato, PALETTE.paper, 640, 160);
  const signMat = createMatteMaterial(0xffffff, { map: tex5, unlit: true, side: THREE.DoubleSide });
  const signGeo = new THREE.PlaneGeometry(span * 0.72, 2.1);
  const finishArchSign = new THREE.Mesh(signGeo, signMat);
  finishArchSign.position.set(0, 6.65, -0.68); finishArchSign.rotation.y = Math.PI;
  const backSign = new THREE.Mesh(signGeo, signMat);
  backSign.position.set(0, 6.65, 0.68);
  archGroup.add(finishArchSign, backSign);

  let currentMult = 5;
  finishArchSign.userData.setMultiplier = (mult) => {
    const next = mult <= 3.5 ? 3 : 5;
    if (next === currentMult) return;
    currentMult = next; signMat.map = next === 3 ? tex3 : tex5; signMat.needsUpdate = true;
  };
  return { archGroup, finishArchSign };
}

function buildExpressLane(expressLane) {
  const expressGroup = new THREE.Group();
  const { entryPos, midPos, exitPos, gatePos, halfWidth } = expressLane;
  const stripeMat = createMatteMaterial(HEX.mustard, { unlit: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const [a, b] of [[entryPos, midPos], [midPos, exitPos]]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 1.85, Math.hypot(b.x - a.x, b.z - a.z) + 2).rotateX(-Math.PI * 0.5), stripeMat);
    mesh.position.set((a.x + b.x) * 0.5, 0.022, (a.z + b.z) * 0.5); mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    expressGroup.add(mesh);
  }
  const gateGroup = new THREE.Group();
  gateGroup.position.set(gatePos.x, 0, gatePos.z); gateGroup.rotation.y = gatePos.heading;
  const gateSpan = halfWidth * 2 + 1.2;
  gateGroup.add(new THREE.Mesh(mergeColoredParts([
    box(0.6, 4.6, 0.6, HEX.avocado, [-gateSpan * 0.5, 2.3, 0]),
    box(0.6, 4.6, 0.6, HEX.avocado, [gateSpan * 0.5, 2.3, 0]),
    box(gateSpan + 0.8, 1.1, 0.7, HEX.avocado, [0, 4.5, 0]),
  ]), getVertexColorMatteMaterial()));

  const gateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(gateSpan + 0.2, 1.25),
    createMatteMaterial(0xffffff, { map: createSignTexture('EXPRESS ≤8', PALETTE.mustard, PALETTE.ink, 512, 128), unlit: true, side: THREE.DoubleSide })
  );
  gateSign.position.set(0, 4.52, -0.4); gateSign.rotation.y = Math.PI;
  gateGroup.add(gateSign);

  const expressBarrierMesh = new THREE.Group();
  expressBarrierMesh.position.set(-gateSpan * 0.5 + 0.2, 1.35, 0);
  const barGeo = new THREE.BoxGeometry(gateSpan - 0.5, 0.26, 0.16).translate((gateSpan - 0.5) * 0.5, 0, 0);
  expressBarrierMesh.add(new THREE.Mesh(barGeo, createMatteMaterial(0xffffff, { map: createStripeTexture(PALETTE.tomato, PALETTE.paper, 8, 1), unlit: true })));
  gateGroup.add(expressBarrierMesh); expressGroup.add(gateGroup);
  return { expressGroup, expressBarrierMesh };
}

function buildWatermelonPyramid(pyramid) {
  const pyramidGroup = new THREE.Group();
  pyramidGroup.position.set(pyramid.x, 0, pyramid.z);
  pyramidGroup.add(new THREE.Mesh(mergeColoredParts([
    box(2.8, 0.62, 2.8, HEX.wood, [0, 0.31, 0]), box(2.94, 0.16, 2.94, HEX.avocado, [0, 0.64, 0]),
  ]), getVertexColorMatteMaterial()));

  const melonGeo = new THREE.SphereGeometry(0.32, 10, 7).scale(1.18, 0.88, 0.98);
  const melonsInst = new THREE.InstancedMesh(melonGeo, createMatteMaterial(0xffffff, { map: createStripeTexture(PALETTE.avocado, PALETTE.ink, 12, 1), flatShading: true }), 14);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const [grid, y] of [[3, 0.98], [2, 1.5], [1, 2.02]]) {
    const start = -((grid - 1) * 0.72) * 0.5;
    for (let ix = 0; ix < grid; ix++) for (let iz = 0; iz < grid; iz++) {
      dummy.position.set(start + ix * 0.72, y, start + iz * 0.72);
      dummy.rotation.set(0, (ix * 1.1 + iz * 0.7) % Math.PI, 0);
      dummy.updateMatrix(); melonsInst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  melonsInst.instanceMatrix.needsUpdate = true;
  pyramidGroup.add(melonsInst);
  pyramidGroup.userData.melonsStack = melonsInst;
  return pyramidGroup;
}

export function buildFreshHallScene(scene, circuit) {
  const group = new THREE.Group();
  group.name = 'fresh_hall_scenery';

  // Warm sunlit lighting (NO shadow maps — locked 60 FPS!)
  scene.background = new THREE.Color(HEX.paper);
  scene.fog = new THREE.Fog(HEX.paper, 130, 310);
  const keyLight = new THREE.DirectionalLight(HEX.paper, 0.92);
  keyLight.position.set(-48, 82, -52);
  const fillLight = new THREE.DirectionalLight(HEX.floorA, 0.32);
  fillLight.position.set(55, 42, 60);
  group.add(new THREE.HemisphereLight(HEX.paper, HEX.floorB, 0.94), keyLight, fillLight);

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of circuit.spline.samples) {
    if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z; if (s.z > maxZ) maxZ = s.z;
  }
  const margin = 44, w = maxX - minX + margin * 2, d = maxZ - minZ + margin * 2;
  const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5;

  const floorTex = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = PALETTE.floorA; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = PALETTE.floorB; ctx.fillRect(0, 0, 64, 64); ctx.fillRect(64, 64, 64, 64);
  }, true);
  floorTex.magFilter = THREE.NearestFilter;
  floorTex.repeat.set(Math.round(w / 4), Math.round(d / 4));
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI * 0.5), createMatteMaterial(0xffffff, { map: floorTex, flatShading: false }));
  floorMesh.position.set(cx, 0, cz);
  group.add(floorMesh, buildRoadRibbonMesh(circuit.spline), buildCurbsInstanced(circuit.spline, circuit.expressLane), buildShelvesInstanced(circuit.spline, circuit.expressLane));

  // Wooden rafters + sunlit dusk skylights
  const rafterCount = 10;
  const rafters = new THREE.InstancedMesh(new THREE.BoxGeometry(w, 0.65, 0.9), createMatteMaterial(HEX.wood), rafterCount);
  const skylights = new THREE.InstancedMesh(new THREE.PlaneGeometry(14, 7).rotateX(Math.PI * 0.5), createMatteMaterial(HEX.paper, { unlit: true }), rafterCount * 2);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rafterCount; i++) {
    const z = minZ - margin * 0.5 + (i / (rafterCount - 1)) * (d - margin);
    dummy.position.set(cx, 12.6, z); dummy.updateMatrix(); rafters.setMatrixAt(i, dummy.matrix);
    dummy.position.set(cx - w * 0.2, 13.1, z); dummy.updateMatrix(); skylights.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(cx + w * 0.2, 13.1, z); dummy.updateMatrix(); skylights.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  rafters.instanceMatrix.needsUpdate = true; skylights.instanceMatrix.needsUpdate = true;
  group.add(rafters, skylights);

  // Perimeter backdrop walls & hanging 1-word department signs
  group.add(new THREE.Mesh(mergeColoredParts([
    box(w, 13, 1.5, HEX.paperLight, [cx, 6.5, cz - d * 0.5]), box(w, 13, 1.5, HEX.paperLight, [cx, 6.5, cz + d * 0.5]),
    box(1.5, 13, d, HEX.paperLight, [cx - w * 0.5, 6.5, cz]), box(1.5, 13, d, HEX.paperLight, [cx + w * 0.5, 6.5, cz]),
    box(w, 2.4, 1.8, HEX.teal, [cx, 1.2, cz - d * 0.5]), box(w, 2.4, 1.8, HEX.teal, [cx, 1.2, cz + d * 0.5]),
    box(1.8, 2.4, d, HEX.teal, [cx - w * 0.5, 1.2, cz]), box(1.8, 2.4, d, HEX.teal, [cx + w * 0.5, 1.2, cz]),
  ]), getVertexColorMatteMaterial()));

  const signGeo = new THREE.PlaneGeometry(8.5, 2.6);
  for (const [label, sFrac, bg, fg] of [['AISLE 1', 0.05, PALETTE.orange, PALETTE.paper], ['DAIRY', 0.17, PALETTE.teal, PALETTE.paper], ['PRODUCE', 0.34, PALETTE.avocado, PALETTE.paper], ['BAKERY', 0.58, PALETTE.mustard, PALETTE.ink]]) {
    const f = circuit.spline.sampleAtS(sFrac * circuit.totalLength);
    const sign = new THREE.Mesh(signGeo, createMatteMaterial(0xffffff, { map: createSignTexture(label, bg, fg), unlit: true, side: THREE.DoubleSide }));
    sign.position.set(f.x, 8.8, f.z); sign.rotation.y = f.heading + Math.PI;
    group.add(sign);
  }

  const { archGroup, finishArchSign } = buildCheckoutArch(circuit.spline);
  const { expressGroup, expressBarrierMesh } = buildExpressLane(circuit.expressLane);
  const pyramidGroup = buildWatermelonPyramid(circuit.watermelonPyramid);
  group.add(archGroup, expressGroup, pyramidGroup);
  scene.add(group);

  let barrierAngle = 1.35;
  function updateScenery(raceState, dt = 1 / 60) {
    if (!raceState) return;
    const safeDt = Math.min(0.1, Math.max(0, dt));
    const firstFinished = Boolean(
      raceState.firstFinished || raceState.firstFinisher ||
      (raceState.multiplier != null && raceState.multiplier <= 3.5) ||
      (raceState.activeMultiplier != null && raceState.activeMultiplier <= 3.5)
    );
    finishArchSign.userData.setMultiplier(firstFinished ? 3 : 5);

    let playerLoad = raceState.playerLoad;
    if (playerLoad == null) {
      const p = raceState.player ?? raceState.racers?.find((r) => r.isPlayer);
      playerLoad = p ? (p.load ?? (p.basket ? getBasketLoad(p.basket) : 0)) : 0;
    }
    const targetAngle = playerLoad > EXPRESS_LANE.maxLoad ? 0.0 : 1.35;
    barrierAngle += (targetAngle - barrierAngle) * Math.min(1, safeDt * 10);
    expressBarrierMesh.rotation.z = barrierAngle;
    if (pyramidGroup.userData.melonsStack) pyramidGroup.userData.melonsStack.visible = !raceState.pyramidCollapsed;
  }

  return { group, pyramidGroup, expressBarrierMesh, finishArchSign, updateScenery };
}
