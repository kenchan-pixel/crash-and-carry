// Multi-department 1970s discount-supermarket 3D scenery builder:
// themed lighting, checkerboard floor, curbed spline road, instanced shelves (NO outlines),
// rafters/skylights, hanging signs, Checkout Arch, EXPRESS lane, plus department-specific
// landmarks & animated hazards (Watermelon Pyramid, Ice Zones + Chest Freezers + Fog,
// Delivery Truck + Conveyor Belt + Forklifts, 11:58 Clock + Security Shutters + Dim Pulse).

import * as THREE from 'three';
import { EXPRESS_LANE, FRESH_HALL, HEX, PALETTE } from './tuning.js';
import { getBasketLoad } from './cart-load.js';
import { aimSkylightSun, createPrintMaterial, createSkylightSun, setStoreDim } from './halftone-print.js';
import { createMatteMaterial, getVertexColorMatteMaterial, mergeColoredParts } from './ink-outline.js';

const box = (w, h, d, colorHex, pos, rot) => ({
  geo: new THREE.BoxGeometry(w, h, d),
  colorHex,
  pos,
  rot,
});

const cyl = (rt, rb, h, segs, colorHex, pos, rot) => ({
  geo: new THREE.CylinderGeometry(rt, rb, h, segs),
  colorHex,
  pos,
  rot,
});

function mergeAndDispose(parts) {
  const merged = mergeColoredParts(parts);
  for (const p of parts) p.geo.dispose();
  return merged;
}

function getSharedVertexMat() {
  const mat = getVertexColorMatteMaterial();
  mat.userData.shared = true;
  return mat;
}

function getSharedSolidMat(colorHex, options = {}) {
  const mat = createMatteMaterial(colorHex, options);
  // ink-outline.js caches createMatteMaterial whenever !map && !polygonOffset
  if (!options.map && !options.polygonOffset) {
    mat.userData.shared = true;
  }
  return mat;
}

function hexToCss(hex) {
  return `#${(hex >>> 0).toString(16).padStart(6, '0')}`;
}

function makeCanvasTex(w, h, drawFn, repeat = false) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  drawFn(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

function drawSignBanner(ctx, x, y, w, h, text, bg, fg) {
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
  ctx.strokeStyle = PALETTE.paper;
  ctx.lineWidth = 6;
  ctx.strokeRect(x + 18, y + 18, w - 36, h - 36);
  ctx.fillStyle = fg;
  ctx.font = `900 ${Math.round(h * 0.48)}px "Bowlby One", "Barlow Condensed", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w * 0.5, y + h * 0.53, w - 56);
}

const createSignTexture = (text, bg, fg, w = 512, h = 160) =>
  makeCanvasTex(w, h, (ctx) => drawSignBanner(ctx, 0, 0, w, h, text, bg, fg));

// Dual-row single texture so switching states only shifts UV offset (zero orphaned textures!)
function createDualSignTexture(topSpec, bottomSpec, w = 640, h = 160) {
  const tex = makeCanvasTex(
    w,
    h * 2,
    (ctx) => {
      drawSignBanner(ctx, 0, 0, w, h, topSpec.text, topSpec.bg, topSpec.fg);
      drawSignBanner(ctx, 0, h, w, h, bottomSpec.text, bottomSpec.bg, bottomSpec.fg);
    },
    false
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1, 0.5);
  tex.offset.set(0, 0.5); // top half initially (UV y=0.5..1.0 corresponds to canvas top)
  return tex;
}

const createStripeTexture = (colorA, colorB, cols, rows = 1) =>
  makeCanvasTex(
    256,
    rows > 1 ? 64 : 32,
    (ctx, w, h) => {
      const cw = w / cols;
      const ch = h / rows;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
          ctx.fillRect(x * cw, y * ch, cw, ch);
        }
      }
    },
    true
  );

function distToSegmentSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return (px - (ax + dx * t)) ** 2 + (pz - (az + dz * t)) ** 2;
}

function resolveTheme(circuit) {
  const t = circuit.theme ?? {};
  const floorAHex = t.floorAHex ?? HEX.floorA;
  const floorBHex = t.floorBHex ?? HEX.floorB;
  return {
    primaryHex: t.primaryHex ?? HEX.orange,
    secondaryHex: t.secondaryHex ?? HEX.teal,
    floorAHex,
    floorBHex,
    floorACss: t.floorACss ?? hexToCss(floorAHex),
    floorBCss: t.floorBCss ?? hexToCss(floorBHex),
    ceilingHex: t.ceilingHex ?? HEX.paperLight,
    fogHex: t.fogHex ?? HEX.paper,
    isFreshHall: circuit.id === FRESH_HALL.id,
  };
}

function buildRoadRibbonMesh(spline, theme) {
  const samples = spline.samples;
  const positions = new Float32Array(samples.length * 18);
  const uvs = new Float32Array(samples.length * 12);
  let pPtr = 0;
  let uPtr = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const aw = a.halfWidth + 0.15;
    const bw = b.halfWidth + 0.15;
    const alx = a.x - a.rightX * aw;
    const alz = a.z - a.rightZ * aw;
    const arx = a.x + a.rightX * aw;
    const arz = a.z + a.rightZ * aw;
    const blx = b.x - b.rightX * bw;
    const blz = b.z - b.rightZ * bw;
    const brx = b.x + b.rightX * bw;
    const brz = b.z + b.rightZ * bw;
    positions.set(
      [alx, 0.015, alz, blx, 0.015, blz, arx, 0.015, arz, arx, 0.015, arz, blx, 0.015, blz, brx, 0.015, brz],
      pPtr
    );
    uvs.set(
      [alx / 4, alz / 4, blx / 4, blz / 4, arx / 4, arz / 4, arx / 4, arz / 4, blx / 4, blz / 4, brx / 4, brz / 4],
      uPtr
    );
    pPtr += 18;
    uPtr += 12;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const roadTex = createStripeTexture(theme.floorACss, theme.floorBCss, 2, 2);
  return new THREE.Mesh(
    geo,
    createMatteMaterial(0xffffff, { map: roadTex, side: THREE.DoubleSide, polygonOffset: true })
  );
}

// Reusable spline-following ribbon strip between startS and endS (supports wrap-around)
function buildZoneRibbonGeometry(spline, startS, endS, y, widthInset = 0.25, uvLengthScale = 1 / 4) {
  const L = spline.totalLength;
  const span = spline.wrapS(endS - startS);
  const segCount = Math.max(8, Math.ceil(span / 2.2));
  const positions = new Float32Array(segCount * 18);
  const uvs = new Float32Array(segCount * 12);
  let pPtr = 0;
  let uPtr = 0;
  let accLen = 0;
  for (let i = 0; i < segCount; i++) {
    const sA = spline.wrapS(startS + (i / segCount) * span);
    const sB = spline.wrapS(startS + ((i + 1) / segCount) * span);
    const a = spline.sampleAtS(sA);
    const b = spline.sampleAtS(sB);
    const segLen = span / segCount;
    const vA = accLen * uvLengthScale;
    const vB = (accLen + segLen) * uvLengthScale;
    accLen += segLen;

    const aw = Math.max(2.0, a.halfWidth - widthInset);
    const bw = Math.max(2.0, b.halfWidth - widthInset);
    const alx = a.x - a.rightX * aw;
    const alz = a.z - a.rightZ * aw;
    const arx = a.x + a.rightX * aw;
    const arz = a.z + a.rightZ * aw;
    const blx = b.x - b.rightX * bw;
    const blz = b.z - b.rightZ * bw;
    const brx = b.x + b.rightX * bw;
    const brz = b.z + b.rightZ * bw;
    positions.set(
      [alx, y, alz, blx, y, blz, arx, y, arz, arx, y, arz, blx, y, blz, brx, y, brz],
      pPtr
    );
    uvs.set([0, vA, 0, vB, 1, vA, 1, vA, 0, vB, 1, vB], uPtr);
    pPtr += 18;
    uPtr += 12;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function buildCurbsInstanced(spline, expressLane, theme) {
  const step = 2.6;
  const items = [];
  const accentHex = theme.isFreshHall ? HEX.teal : theme.secondaryHex;
  for (let i = 0; i < Math.floor(spline.totalLength / step); i++) {
    const f = spline.sampleAtS(i * step);
    for (const side of [-1, 1]) {
      const x = f.x + f.rightX * side * (f.halfWidth + 0.35);
      const z = f.z + f.rightZ * side * (f.halfWidth + 0.35);
      if (
        expressLane &&
        (Math.hypot(x - expressLane.entryPos.x, z - expressLane.entryPos.z) < 6.5 ||
          Math.hypot(x - expressLane.exitPos.x, z - expressLane.exitPos.z) < 6.5)
      ) {
        continue;
      }
      items.push({ x, z, heading: f.heading, colorHex: i % 2 === 0 ? accentHex : HEX.paper });
    }
  }
  const inst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 0.24, step * 0.96),
    createPrintMaterial({ color: 0xffffff, flatShading: true }),
    items.length
  );
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    dummy.position.set(it.x, 0.12, it.z);
    dummy.rotation.set(0, it.heading, 0);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, col.setHex(it.colorHex));
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  return inst;
}

function buildShelvesInstanced(circuit, theme) {
  const spline = circuit.spline;
  const expressLane = circuit.expressLane;
  const spacing = circuit.shelfSpacing ?? FRESH_HALL.shelfSpacing;
  const wallHeight = circuit.wallHeight ?? FRESH_HALL.wallHeight;
  const samples = spline.samples;
  const placements = [];
  const forkliftCrossings = circuit.forkliftCrossings ?? [];

  for (let i = 0; i < Math.floor(spline.totalLength / spacing); i++) {
    const sPos = i * spacing;
    // Leave clean bays open around forklift crossings so forklifts emerge smoothly
    let nearForklift = false;
    for (const fl of forkliftCrossings) {
      if (Math.abs(spline.signedDeltaS(sPos, fl.s)) < 6.2) {
        nearForklift = true;
        break;
      }
    }
    if (nearForklift) continue;

    const f = spline.sampleAtS(sPos);
    for (const side of [-1, 1]) {
      const sx = f.x + f.rightX * side * (f.halfWidth + 1.65);
      const sz = f.z + f.rightZ * side * (f.halfWidth + 1.65);
      if (
        expressLane &&
        (distToSegmentSq(sx, sz, expressLane.entryPos.x, expressLane.entryPos.z, expressLane.midPos.x, expressLane.midPos.z) < 34 ||
          distToSegmentSq(sx, sz, expressLane.midPos.x, expressLane.midPos.z, expressLane.exitPos.x, expressLane.exitPos.z) < 34)
      ) {
        continue;
      }
      let overlaps = false;
      for (let k = 0; k < samples.length; k += 2) {
        const sp = samples[k];
        const c = sp.halfWidth + 0.9;
        if ((sx - sp.x) ** 2 + (sz - sp.z) ** 2 < c * c) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) placements.push({ x: sx, z: sz, heading: f.heading, side, index: i });
    }
  }

  // NO ink outlines on shelves! Pure instanced matte geometry (3 draw calls total)
  const frameMat = createPrintMaterial({ color: 0xffffff, flatShading: true });
  const goodsMat = createPrintMaterial({ color: 0xffffff, flatShading: true });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, wallHeight, spacing * 0.92), frameMat, placements.length);
  const goodsInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.52, spacing * 0.78), goodsMat, placements.length * 2);
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.14, spacing * 0.94), stripMat, placements.length * 2);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const stockPalette = theme.isFreshHall
    ? [HEX.paper, HEX.mustard, HEX.avocado, HEX.wood, HEX.paperLight]
    : [HEX.paper, theme.primaryHex, theme.secondaryHex, HEX.wood, HEX.paperLight];
  const leftAccent = theme.isFreshHall ? HEX.orangeMuted : theme.primaryHex;
  const rightFrame = theme.isFreshHall ? HEX.teal : theme.secondaryHex;

  placements.forEach((p, i) => {
    const frameHex = p.side > 0 ? rightFrame : p.index % 3 === 0 ? leftAccent : HEX.wood;
    dummy.position.set(p.x, wallHeight * 0.5, p.z);
    dummy.rotation.set(0, p.heading, 0);
    dummy.updateMatrix();
    frames.setMatrixAt(i, dummy.matrix);
    frames.setColorAt(i, col.setHex(frameHex));

    const inward = -p.side;
    const rightX = -Math.cos(p.heading);
    const rightZ = Math.sin(p.heading);
    for (let tier = 0; tier < 2; tier++) {
      const idx = i * 2 + tier;
      const yBase = tier === 0 ? 1.05 : 1.98;
      dummy.position.set(p.x + rightX * inward * 0.62, yBase + 0.25, p.z + rightZ * inward * 0.62);
      dummy.updateMatrix();
      goodsInst.setMatrixAt(idx, dummy.matrix);
      goodsInst.setColorAt(idx, col.setHex(stockPalette[(p.index + tier * 2) % stockPalette.length]));
      dummy.position.set(p.x + rightX * inward * 0.78, yBase - 0.06, p.z + rightZ * inward * 0.78);
      dummy.updateMatrix();
      strips.setMatrixAt(idx, dummy.matrix);
      strips.setColorAt(idx, col.setHex((p.index + tier) % 2 === 0 ? HEX.mustard : HEX.paper));
    }
  });
  for (const inst of [frames, goodsInst, strips]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }
  const grp = new THREE.Group();
  grp.add(frames, goodsInst, strips);
  return grp;
}

function buildCheckoutArch(spline) {
  const f = spline.sampleAtS(0);
  const span = f.halfWidth * 2 + 2.2;
  const halfSpan = span * 0.5;
  const archGroup = new THREE.Group();
  archGroup.position.set(f.x, 0, f.z);
  archGroup.rotation.y = f.heading;
  archGroup.add(
    new THREE.Mesh(
      mergeAndDispose([
        box(1.15, 6.8, 1.15, HEX.tomato, [-halfSpan, 3.4, 0]),
        box(1.15, 6.8, 1.15, HEX.tomato, [halfSpan, 3.4, 0]),
        box(span + 1.4, 1.35, 1.25, HEX.tomato, [0, 6.6, 0]),
        box(1.25, 0.55, 1.25, HEX.mustard, [-halfSpan, 1.2, 0]),
        box(1.25, 0.55, 1.25, HEX.mustard, [halfSpan, 1.2, 0]),
        box(span + 1.5, 0.25, 1.32, HEX.paper, [0, 5.9, 0]),
      ]),
      getSharedVertexMat()
    )
  );

  const stripTex = createStripeTexture(PALETTE.ink, PALETTE.paper, 8, 2);
  stripTex.repeat.set(2, 1);
  const finishStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(f.halfWidth * 2, 2.4).rotateX(-Math.PI * 0.5),
    createMatteMaterial(0xffffff, {
      map: stripTex,
      unlit: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  finishStrip.position.y = 0.025;
  archGroup.add(finishStrip);

  const dualTex = createDualSignTexture(
    { text: 'CHECKOUT  ×5', bg: PALETTE.mustard, fg: PALETTE.ink },
    { text: 'CHECKOUT  ×3', bg: PALETTE.tomato, fg: PALETTE.paper },
    640,
    160
  );
  const signMat = createMatteMaterial(0xffffff, { map: dualTex, unlit: true, side: THREE.DoubleSide });
  const signGeo = new THREE.PlaneGeometry(span * 0.72, 2.1);
  const finishArchSign = new THREE.Mesh(signGeo, signMat);
  finishArchSign.position.set(0, 6.65, -0.68);
  finishArchSign.rotation.y = Math.PI;
  const backSign = new THREE.Mesh(signGeo, signMat);
  backSign.position.set(0, 6.65, 0.68);
  archGroup.add(finishArchSign, backSign);

  let currentMult = 5;
  finishArchSign.userData.setMultiplier = (mult) => {
    const next = mult <= 3.5 ? 3 : 5;
    if (next === currentMult) return;
    currentMult = next;
    dualTex.offset.y = next === 3 ? 0 : 0.5;
  };
  return { archGroup, finishArchSign };
}

function buildExpressLane(expressLane) {
  const expressGroup = new THREE.Group();
  const { entryPos, midPos, exitPos, gatePos, halfWidth } = expressLane;
  const stripeMat = createMatteMaterial(HEX.mustard, {
    unlit: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const [a, b] of [
    [entryPos, midPos],
    [midPos, exitPos],
  ]) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(halfWidth * 1.85, Math.hypot(b.x - a.x, b.z - a.z) + 2).rotateX(-Math.PI * 0.5),
      stripeMat
    );
    mesh.position.set((a.x + b.x) * 0.5, 0.022, (a.z + b.z) * 0.5);
    mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    expressGroup.add(mesh);
  }
  const gateGroup = new THREE.Group();
  gateGroup.position.set(gatePos.x, 0, gatePos.z);
  gateGroup.rotation.y = gatePos.heading;
  const gateSpan = halfWidth * 2 + 1.2;
  gateGroup.add(
    new THREE.Mesh(
      mergeAndDispose([
        box(0.6, 4.6, 0.6, HEX.avocado, [-gateSpan * 0.5, 2.3, 0]),
        box(0.6, 4.6, 0.6, HEX.avocado, [gateSpan * 0.5, 2.3, 0]),
        box(gateSpan + 0.8, 1.1, 0.7, HEX.avocado, [0, 4.5, 0]),
      ]),
      getSharedVertexMat()
    )
  );

  const gateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(gateSpan + 0.2, 1.25),
    createMatteMaterial(0xffffff, {
      map: createSignTexture('EXPRESS ≤8', PALETTE.mustard, PALETTE.ink, 512, 128),
      unlit: true,
      side: THREE.DoubleSide,
    })
  );
  gateSign.position.set(0, 4.52, -0.4);
  gateSign.rotation.y = Math.PI;
  gateGroup.add(gateSign);

  const expressBarrierMesh = new THREE.Group();
  expressBarrierMesh.position.set(-gateSpan * 0.5 + 0.2, 1.35, 0);
  const barGeo = new THREE.BoxGeometry(gateSpan - 0.5, 0.26, 0.16).translate((gateSpan - 0.5) * 0.5, 0, 0);
  expressBarrierMesh.add(
    new THREE.Mesh(
      barGeo,
      createMatteMaterial(0xffffff, { map: createStripeTexture(PALETTE.tomato, PALETTE.paper, 8, 1), unlit: true })
    )
  );
  gateGroup.add(expressBarrierMesh);
  expressGroup.add(gateGroup);
  return { expressGroup, expressBarrierMesh };
}

function buildWatermelonPyramid(pyramid) {
  const pyramidGroup = new THREE.Group();
  pyramidGroup.position.set(pyramid.x, 0, pyramid.z);
  pyramidGroup.add(
    new THREE.Mesh(
      mergeAndDispose([
        box(2.8, 0.62, 2.8, HEX.wood, [0, 0.31, 0]),
        box(2.94, 0.16, 2.94, HEX.avocado, [0, 0.64, 0]),
      ]),
      getSharedVertexMat()
    )
  );

  const melonGeo = new THREE.SphereGeometry(0.32, 10, 7).scale(1.18, 0.88, 0.98);
  const melonsInst = new THREE.InstancedMesh(
    melonGeo,
    createMatteMaterial(0xffffff, { map: createStripeTexture(PALETTE.avocado, PALETTE.ink, 12, 1), flatShading: true }),
    14
  );
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const [grid, y] of [
    [3, 0.98],
    [2, 1.5],
    [1, 2.02],
  ]) {
    const start = -((grid - 1) * 0.72) * 0.5;
    for (let ix = 0; ix < grid; ix++) {
      for (let iz = 0; iz < grid; iz++) {
        dummy.position.set(start + ix * 0.72, y, start + iz * 0.72);
        dummy.rotation.set(0, (ix * 1.1 + iz * 0.7) % Math.PI, 0);
        dummy.updateMatrix();
        melonsInst.setMatrixAt(idx++, dummy.matrix);
      }
    }
  }
  melonsInst.instanceMatrix.needsUpdate = true;
  pyramidGroup.add(melonsInst);
  pyramidGroup.userData.melonsStack = melonsInst;
  return pyramidGroup;
}

// --- Department 2: Frozen Vault landmarks & ice overlays ---

function buildIceZones(spline, iceZones) {
  const grp = new THREE.Group();
  const iceTex = makeCanvasTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = PALETTE.frostGlow;
      ctx.fillRect(0, 0, w, h);
      // Crisp diagonal icy sheen bands
      ctx.fillStyle = PALETTE.frostFloorA;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.lineTo(w, 64);
      ctx.lineTo(w, 86);
      ctx.lineTo(0, 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(0, 0, 8, h);
      ctx.fillRect(w - 8, 0, 8, h);
    },
    true
  );
  const iceMat = createMatteMaterial(0xffffff, {
    map: iceTex,
    unlit: true,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const zone of iceZones) {
    const geo = buildZoneRibbonGeometry(spline, zone.startS, zone.endS, 0.026, 0.35, 1 / 6);
    grp.add(new THREE.Mesh(geo, iceMat));
  }
  return grp;
}

function buildChestFreezers(spline, chestFreezerS) {
  const grp = new THREE.Group();
  const bodyGeo = mergeAndDispose([
    box(2.2, 1.05, 8.6, HEX.paper, [0, 0.525, 0]),
    box(2.34, 0.18, 8.75, HEX.teal, [0, 0.96, 0]),
    box(2.3, 0.2, 8.7, HEX.rivalNavy, [0, 0.1, 0]),
  ]);
  const glowGeo = new THREE.PlaneGeometry(1.75, 8.0).rotateX(-Math.PI * 0.5);
  const bodyMat = getSharedVertexMat();
  const glowMat = new THREE.MeshBasicMaterial({ color: HEX.frostGlow });

  for (const s of chestFreezerS) {
    const f = spline.sampleAtS(s);
    for (const side of [-1, 1]) {
      const fx = f.x + f.rightX * side * (f.halfWidth + 2.9);
      const fz = f.z + f.rightZ * side * (f.halfWidth + 2.9);
      const bank = new THREE.Group();
      bank.position.set(fx, 0, fz);
      bank.rotation.y = f.heading;
      bank.add(new THREE.Mesh(bodyGeo, bodyMat));
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.y = 1.08;
      bank.add(glow);
      grp.add(bank);
    }
  }
  return grp;
}

// --- Department 3: Loading Bay truck, conveyor belts & forklifts ---

function buildDeliveryTruck(spline, truckS) {
  const f = spline.sampleAtS(truckS);
  const truckGroup = new THREE.Group();
  // Park cleanly outside the outer aisle edge so it frames Truck Bend dramatically
  const side = -1;
  const tx = f.x + f.rightX * side * (f.halfWidth + 5.6);
  const tz = f.z + f.rightZ * side * (f.halfWidth + 5.6);
  truckGroup.position.set(tx, 0, tz);
  truckGroup.rotation.y = f.heading + 0.15;

  const truckGeo = mergeAndDispose([
    // Cream cargo box with mustard racing stripe
    box(3.4, 3.6, 8.2, HEX.paper, [0, 2.55, -1.6]),
    box(3.48, 0.55, 8.28, HEX.mustard, [0, 2.2, -1.6]),
    box(3.48, 0.35, 8.28, HEX.tomato, [0, 1.55, -1.6]),
    // Chunky 1970s tomato-red cab
    box(3.1, 2.6, 3.2, HEX.tomato, [0, 2.05, 4.1]),
    box(3.0, 1.25, 1.5, HEX.tomato, [0, 1.38, 6.2]),
    // Windshield & bumper
    box(2.7, 0.95, 0.14, HEX.teal, [0, 2.65, 5.72]),
    box(3.3, 0.36, 0.45, HEX.ink, [0, 0.72, 7.05]),
    // Headlights
    box(0.45, 0.3, 0.12, HEX.mustard, [-1.05, 1.35, 6.98]),
    box(0.45, 0.3, 0.12, HEX.mustard, [1.05, 1.35, 6.98]),
    // 4 chunky wheels
    cyl(0.68, 0.68, 0.55, 10, HEX.ink, [-1.62, 0.68, 4.9], [0, 0, Math.PI * 0.5]),
    cyl(0.68, 0.68, 0.55, 10, HEX.ink, [1.62, 0.68, 4.9], [0, 0, Math.PI * 0.5]),
    cyl(0.68, 0.68, 0.55, 10, HEX.ink, [-1.62, 0.68, -3.6], [0, 0, Math.PI * 0.5]),
    cyl(0.68, 0.68, 0.55, 10, HEX.ink, [1.62, 0.68, -3.6], [0, 0, Math.PI * 0.5]),
  ]);
  truckGroup.add(new THREE.Mesh(truckGeo, getSharedVertexMat()));
  return truckGroup;
}

function buildConveyorZones(spline, conveyorZones) {
  const grp = new THREE.Group();
  const chevronTex = makeCanvasTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(0, 0, w, h);
      // Side guide rails
      ctx.fillStyle = PALETTE.mustard;
      ctx.fillRect(0, 0, 10, h);
      ctx.fillRect(w - 10, 0, 10, h);
      // Bold forward-pointing yellow chevrons
      ctx.strokeStyle = PALETTE.mustard;
      ctx.lineWidth = 14;
      ctx.lineCap = 'square';
      for (const cy of [34, 98]) {
        ctx.beginPath();
        ctx.moveTo(22, cy + 20);
        ctx.lineTo(w * 0.5, cy - 18);
        ctx.lineTo(w - 22, cy + 20);
        ctx.stroke();
      }
    },
    true
  );
  const beltMat = createMatteMaterial(0xffffff, {
    map: chevronTex,
    unlit: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const zone of conveyorZones) {
    const geo = buildZoneRibbonGeometry(spline, zone.startS, zone.endS, 0.028, 1.2, 1 / 3.5);
    grp.add(new THREE.Mesh(geo, beltMat));
  }
  return { conveyorGroup: grp, chevronTex };
}

function buildForkliftCrossings(forkliftCrossings) {
  const grp = new THREE.Group();
  const entries = [];

  const forkliftGeo = mergeAndDispose([
    // Chunky yellow counterweight body
    box(1.5, 1.15, 2.2, HEX.mustard, [0, 0.85, -0.25]),
    box(1.54, 0.24, 2.24, HEX.ink, [0, 0.42, -0.25]),
    // Roll-cage overhead posts & roof
    box(0.14, 1.4, 0.14, HEX.ink, [-0.62, 2.05, -0.95]),
    box(0.14, 1.4, 0.14, HEX.ink, [0.62, 2.05, -0.95]),
    box(0.14, 1.4, 0.14, HEX.ink, [-0.62, 2.05, 0.4]),
    box(0.14, 1.4, 0.14, HEX.ink, [0.62, 2.05, 0.4]),
    box(1.42, 0.14, 1.55, HEX.ink, [0, 2.75, -0.28]),
    // Vertical mast & forks facing +Z
    box(0.16, 2.6, 0.16, HEX.ink, [-0.46, 1.45, 0.96]),
    box(0.16, 2.6, 0.16, HEX.ink, [0.46, 1.45, 0.96]),
    box(1.08, 0.22, 0.14, HEX.ink, [0, 0.45, 1.04]),
    box(0.16, 0.08, 1.35, HEX.paperLight, [-0.36, 0.22, 1.68]),
    box(0.16, 0.08, 1.35, HEX.paperLight, [0.36, 0.22, 1.68]),
    // Pallet crate carried on forks
    box(1.1, 0.78, 1.0, HEX.wood, [0, 0.68, 1.62]),
    // 4 stout wheels
    cyl(0.38, 0.38, 0.28, 10, HEX.ink, [-0.78, 0.38, 0.55], [0, 0, Math.PI * 0.5]),
    cyl(0.38, 0.38, 0.28, 10, HEX.ink, [0.78, 0.38, 0.55], [0, 0, Math.PI * 0.5]),
    cyl(0.34, 0.34, 0.26, 10, HEX.ink, [-0.78, 0.34, -0.88], [0, 0, Math.PI * 0.5]),
    cyl(0.34, 0.34, 0.26, 10, HEX.ink, [0.78, 0.34, -0.88], [0, 0, Math.PI * 0.5]),
  ]);

  const beaconGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.28, 8);
  const signGeo = new THREE.PlaneGeometry(3.2, 1.25);
  const postGeo = new THREE.BoxGeometry(0.24, 3.8, 0.24);
  const crossStripeTex = createStripeTexture(PALETTE.mustard, PALETTE.ink, 10, 1);

  for (const fl of forkliftCrossings) {
    // Painted crossing floor strip
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(fl.halfWidth * 2 + 1.2, 2.2).rotateX(-Math.PI * 0.5),
      createMatteMaterial(0xffffff, {
        map: crossStripeTex,
        unlit: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    strip.position.set(fl.x, 0.024, fl.z);
    strip.rotation.y = fl.heading;
    grp.add(strip);

    // Dual-state flashing warning sign (top=amber idle, bottom=bright red warning!)
    const warnTex = createDualSignTexture(
      { text: 'FORKLIFT', bg: PALETTE.mustard, fg: PALETTE.ink },
      { text: '!! CROSSING !!', bg: PALETTE.tomato, fg: PALETTE.paper },
      384,
      128
    );
    const warnMat = createMatteMaterial(0xffffff, { map: warnTex, unlit: true, side: THREE.DoubleSide });
    const postMat = getSharedSolidMat(HEX.ink);

    for (const side of [-1, 1]) {
      const px = fl.x + fl.rightX * side * (fl.halfWidth + 1.25);
      const pz = fl.z + fl.rightZ * side * (fl.halfWidth + 1.25);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, 1.9, pz);
      grp.add(post);

      const sign = new THREE.Mesh(signGeo, warnMat);
      sign.position.set(px, 3.55, pz);
      sign.rotation.y = fl.heading + Math.PI;
      grp.add(sign);
    }

    // Animated forklift unit
    const unit = new THREE.Group();
    unit.add(new THREE.Mesh(forkliftGeo, getSharedVertexMat()));
    const beaconMat = new THREE.MeshBasicMaterial({ color: HEX.mustard });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 2.95, -0.28);
    unit.add(beacon);

    const parkLat = -(fl.halfWidth + 3.4);
    unit.position.set(fl.x + fl.rightX * parkLat, 0, fl.z + fl.rightZ * parkLat);
    unit.rotation.y = Math.atan2(fl.rightX, fl.rightZ);
    grp.add(unit);

    entries.push({ fl, unit, beaconMat, warnTex });
  }

  return { forkliftGroup: grp, forkliftEntries: entries };
}

// --- Department 4: Closing Bell 11:58 Wall Clock & Descending Security Shutters ---

function buildClosingClock(spline, clockS) {
  const f = spline.sampleAtS(clockS);
  const span = f.halfWidth * 2 + 2.4;
  const clockGroup = new THREE.Group();
  clockGroup.position.set(f.x, 0, f.z);
  clockGroup.rotation.y = f.heading;

  // Overhead gantry holding the giant retro 11:58 supermarket clock
  clockGroup.add(
    new THREE.Mesh(
      mergeAndDispose([
        box(0.8, 8.6, 0.8, HEX.wood, [-span * 0.5, 4.3, 0]),
        box(0.8, 8.6, 0.8, HEX.wood, [span * 0.5, 4.3, 0]),
        box(span + 1.2, 0.85, 0.85, HEX.tomato, [0, 8.4, 0]),
        box(5.6, 5.6, 0.72, HEX.tomato, [0, 8.5, 0]),
        box(5.2, 5.2, 0.78, HEX.mustard, [0, 8.5, 0]),
      ]),
      getSharedVertexMat()
    )
  );

  const clockTex = makeCanvasTex(384, 384, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(14, 14, w - 28, h - 28);
    // Retro round dial ring inside square bezel
    ctx.strokeStyle = PALETTE.tomato;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 152, 0, Math.PI * 2);
    ctx.stroke();
    // Hour ticks
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 7;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * 124, cy - Math.cos(a) * 124);
      ctx.lineTo(cx + Math.sin(a) * 142, cy - Math.cos(a) * 142);
      ctx.stroke();
    }
    // Clock hands pointing to 11:58
    const hourAngle = ((11 + 58 / 60) / 12) * Math.PI * 2;
    const minAngle = (58 / 60) * Math.PI * 2;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(hourAngle) * 74, cy - Math.cos(hourAngle) * 74);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.tomato;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(minAngle) * 114, cy - Math.cos(minAngle) * 114);
    ctx.stroke();

    // Bold digital 11:58 callout badge across lower half
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(72, 232, 240, 86);
    ctx.fillStyle = PALETTE.tomato;
    ctx.fillRect(78, 238, 228, 74);
    ctx.fillStyle = PALETTE.paper;
    ctx.font = '900 58px "Bowlby One", "Barlow Condensed", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('11:58', cx, 278);
  });

  const faceMat = createMatteMaterial(0xffffff, { map: clockTex, unlit: true, side: THREE.DoubleSide });
  const faceGeo = new THREE.PlaneGeometry(4.6, 4.6);
  const frontFace = new THREE.Mesh(faceGeo, faceMat);
  frontFace.position.set(0, 8.5, -0.44);
  frontFace.rotation.y = Math.PI;
  const backFace = new THREE.Mesh(faceGeo, faceMat);
  backFace.position.set(0, 8.5, 0.44);
  clockGroup.add(frontFace, backFace);
  return clockGroup;
}

function buildSecurityShutters(shutterGates) {
  const grp = new THREE.Group();
  const entries = [];
  const curtainHeight = 3.8;

  const shutterTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = PALETTE.paperLight;
    ctx.fillRect(0, 0, w, h);
    // Horizontal corrugated steel slats (1970s warm matte palette)
    for (let y = 0; y < h - 34; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? PALETTE.bayFloorB : PALETTE.rivalSage;
      ctx.fillRect(0, y, w, 10);
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(0, y + 10, w, 3);
    }
    // Bold yellow/ink hazard stripe along bottom lip of shutter
    const stripeY = h - 34;
    ctx.fillStyle = PALETTE.mustard;
    ctx.fillRect(0, stripeY, w, 34);
    ctx.fillStyle = PALETTE.ink;
    for (let x = -34; x < w + 34; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, stripeY);
      ctx.lineTo(x + 18, stripeY);
      ctx.lineTo(x + 2, h);
      ctx.lineTo(x - 16, h);
      ctx.closePath();
      ctx.fill();
    }
  });

  const curtainMat = createMatteMaterial(0xffffff, { map: shutterTex, flatShading: true });

  for (const sg of shutterGates) {
    const gate = new THREE.Group();
    gate.position.set(sg.x, 0, sg.z);
    gate.rotation.y = sg.heading;
    const span = sg.halfWidth * 2 + 1.2;

    // Steel side guide tracks & overhead shutter roll housing
    gate.add(
      new THREE.Mesh(
        mergeAndDispose([
          box(0.75, 7.6, 0.9, HEX.ink, [-span * 0.5, 3.8, 0]),
          box(0.75, 7.6, 0.9, HEX.ink, [span * 0.5, 3.8, 0]),
          box(span + 1.1, 1.5, 1.15, HEX.tomato, [0, 7.35, 0]),
          box(span + 1.2, 0.25, 1.2, HEX.mustard, [0, 6.55, 0]),
        ]),
        getSharedVertexMat()
      )
    );

    const initHeight = sg.lapHeights?.[0] ?? 4.2;
    const curtainMesh = new THREE.Mesh(new THREE.BoxGeometry(span - 0.3, curtainHeight, 0.24), curtainMat);
    curtainMesh.position.set(0, initHeight + curtainHeight * 0.5, 0);
    gate.add(curtainMesh);
    grp.add(gate);

    entries.push({
      sg,
      curtainMesh,
      curtainHeight,
      currentHeight: initHeight,
    });
  }

  return { shutterGroup: grp, shutterEntries: entries };
}

function resolveScene(explicitScene, root) {
  if (explicitScene) return explicitScene;
  let cur = root.parent;
  while (cur) {
    if (cur.isScene) return cur;
    cur = cur.parent;
  }
  return null;
}

export function buildStoreScenery(sceneOrCircuit, maybeCircuit) {
  const explicitScene = maybeCircuit ? sceneOrCircuit : null;
  const circuit = maybeCircuit ?? sceneOrCircuit;
  const theme = resolveTheme(circuit);

  const group = new THREE.Group();
  group.name = `${circuit.id || 'store'}_scenery`;

  // Warm / themed sunlit lighting (NO shadow maps — locked 60 FPS!)
  const baseBgHex = circuit.fogStartLap ? theme.floorAHex : HEX.paper;
  if (explicitScene) {
    explicitScene.background = new THREE.Color(baseBgHex);
    explicitScene.fog = null;
  }

  const sun = createSkylightSun();
  group.add(sun, sun.target);
  setStoreDim(0);
  let storeDim = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of circuit.spline.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }
  const margin = 48;
  const w = maxX - minX + margin * 2;
  const d = maxZ - minZ + margin * 2;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const floorTex = makeCanvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = theme.floorACss;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = theme.floorBCss;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillRect(64, 64, 64, 64);
    },
    true
  );
  floorTex.magFilter = THREE.NearestFilter;
  floorTex.repeat.set(Math.round(w / 4), Math.round(d / 4));
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI * 0.5),
    createMatteMaterial(0xffffff, { map: floorTex, flatShading: false })
  );
  floorMesh.position.set(cx, 0, cz);
  group.add(
    floorMesh,
    buildRoadRibbonMesh(circuit.spline, theme),
    buildCurbsInstanced(circuit.spline, circuit.expressLane, theme),
    buildShelvesInstanced(circuit, theme)
  );

  // Wooden rafters + sunlit skylights
  const rafterCount = 10;
  const rafters = new THREE.InstancedMesh(new THREE.BoxGeometry(w, 0.65, 0.9), getSharedSolidMat(HEX.wood), rafterCount);
  const skylights = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(14, 7).rotateX(Math.PI * 0.5),
    getSharedSolidMat(theme.ceilingHex, { unlit: true }),
    rafterCount * 2
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rafterCount; i++) {
    const z = minZ - margin * 0.5 + (i / (rafterCount - 1)) * (d - margin);
    dummy.position.set(cx, 12.6, z);
    dummy.updateMatrix();
    rafters.setMatrixAt(i, dummy.matrix);
    dummy.position.set(cx - w * 0.2, 13.1, z);
    dummy.updateMatrix();
    skylights.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(cx + w * 0.2, 13.1, z);
    dummy.updateMatrix();
    skylights.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  rafters.instanceMatrix.needsUpdate = true;
  skylights.instanceMatrix.needsUpdate = true;
  group.add(rafters, skylights);

  // Perimeter backdrop walls
  group.add(
    new THREE.Mesh(
      mergeAndDispose([
        box(w, 13, 1.5, theme.ceilingHex, [cx, 6.5, cz - d * 0.5]),
        box(w, 13, 1.5, theme.ceilingHex, [cx, 6.5, cz + d * 0.5]),
        box(1.5, 13, d, theme.ceilingHex, [cx - w * 0.5, 6.5, cz]),
        box(1.5, 13, d, theme.ceilingHex, [cx + w * 0.5, 6.5, cz]),
        box(w, 2.4, 1.8, theme.secondaryHex, [cx, 1.2, cz - d * 0.5]),
        box(w, 2.4, 1.8, theme.secondaryHex, [cx, 1.2, cz + d * 0.5]),
        box(1.8, 2.4, d, theme.secondaryHex, [cx - w * 0.5, 1.2, cz]),
        box(1.8, 2.4, d, theme.secondaryHex, [cx + w * 0.5, 1.2, cz]),
      ]),
      getSharedVertexMat()
    )
  );

  // Hanging department signs (Fresh Hall keeps classic 4 signs; other departments use circuit.corners)
  const signGeo = new THREE.PlaneGeometry(8.5, 2.6);
  const signSpecs = theme.isFreshHall
    ? [
        ['AISLE 1', 0.05, PALETTE.orange, PALETTE.paper],
        ['DAIRY', 0.17, PALETTE.teal, PALETTE.paper],
        ['PRODUCE', 0.34, PALETTE.avocado, PALETTE.paper],
        ['BAKERY', 0.58, PALETTE.mustard, PALETTE.ink],
      ]
    : (circuit.corners ?? []).slice(0, 6).map((c, idx) => {
        const bgPalette = [
          hexToCss(theme.primaryHex),
          hexToCss(theme.secondaryHex),
          PALETTE.mustard,
          PALETTE.avocado,
        ];
        const bg = bgPalette[idx % bgPalette.length];
        const fg = bg === PALETTE.mustard ? PALETTE.ink : PALETTE.paper;
        return [c.name, c.sFrac, bg, fg];
      });

  for (const [label, sFrac, bg, fg] of signSpecs) {
    const f = circuit.spline.sampleAtS(sFrac * circuit.totalLength);
    const signMat = createMatteMaterial(0xffffff, {
      map: createSignTexture(label, bg, fg),
      unlit: true,
      side: THREE.FrontSide,
    });
    const holder = new THREE.Group();
    holder.position.set(f.x, 8.8, f.z);
    holder.rotation.y = f.heading + Math.PI;
    const frontFace = new THREE.Mesh(signGeo, signMat);
    frontFace.position.z = 0.03;
    const backFace = new THREE.Mesh(signGeo, signMat);
    backFace.position.z = -0.03;
    backFace.rotation.y = Math.PI;
    holder.add(frontFace, backFace);
    group.add(holder);
  }

  group.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !o.material.isMeshBasicMaterial; } });
  floorMesh.castShadow = false;
  // Core Checkout Arch & EXPRESS lane
  const { archGroup, finishArchSign } = buildCheckoutArch(circuit.spline);
  group.add(archGroup);

  let expressBarrierMesh = null;
  if (circuit.expressLane) {
    const exp = buildExpressLane(circuit.expressLane);
    expressBarrierMesh = exp.expressBarrierMesh;
    group.add(exp.expressGroup);
  }

  // Department 1: Fresh Hall Watermelon Pyramid
  let pyramidGroup = null;
  if (circuit.watermelonPyramid) {
    pyramidGroup = buildWatermelonPyramid(circuit.watermelonPyramid);
    group.add(pyramidGroup);
  }

  // Department 2: Frozen Vault Ice Zones & Chest Freezers
  if (circuit.iceZones?.length) {
    group.add(buildIceZones(circuit.spline, circuit.iceZones));
  }
  if (circuit.landmarks?.chestFreezerS?.length) {
    group.add(buildChestFreezers(circuit.spline, circuit.landmarks.chestFreezerS));
  }

  // Department 3: Loading Bay Truck, Conveyor Belts & Forklifts
  if (typeof circuit.landmarks?.truckS === 'number') {
    group.add(buildDeliveryTruck(circuit.spline, circuit.landmarks.truckS));
  }
  let conveyorTex = null;
  if (circuit.conveyorZones?.length) {
    const conv = buildConveyorZones(circuit.spline, circuit.conveyorZones);
    conveyorTex = conv.chevronTex;
    group.add(conv.conveyorGroup);
  }
  let forkliftEntries = [];
  if (circuit.forkliftCrossings?.length) {
    const flBuilt = buildForkliftCrossings(circuit.forkliftCrossings);
    forkliftEntries = flBuilt.forkliftEntries;
    group.add(flBuilt.forkliftGroup);
  }

  // Department 4: Closing Bell 11:58 Clock & Security Shutters
  if (typeof circuit.landmarks?.clockS === 'number') {
    group.add(buildClosingClock(circuit.spline, circuit.landmarks.clockS));
  }
  let shutterEntries = [];
  if (circuit.shutterGates?.length) {
    const shBuilt = buildSecurityShutters(circuit.shutterGates);
    shutterEntries = shBuilt.shutterEntries;
    group.add(shBuilt.shutterGroup);
  }

  if (explicitScene) {
    explicitScene.add(group);
  }

  const frostFog = circuit.fogStartLap ? new THREE.FogExp2(theme.fogHex ?? HEX.frostFloorB, 0.008) : null;
  let barrierAngle = 1.35;
  let elapsed = 0;
  let bgApplied = Boolean(explicitScene);

  function updateScenery(raceState, dtOrTime = 1 / 60) {
    if (!raceState) return;
    if (raceState.player) aimSkylightSun(sun, raceState.player.x + Math.sin(raceState.player.heading) * 22, raceState.player.z + Math.cos(raceState.player.heading) * 22);
    const safeDt = dtOrTime > 0 && dtOrTime <= 0.25 ? dtOrTime : 1 / 60;
    elapsed += safeDt;
    const simTime = raceState.raceElapsedSec ?? raceState.raceTime ?? (dtOrTime > 0.25 ? dtOrTime : elapsed);

    const firstFinished = Boolean(
      raceState.firstFinished ||
        raceState.firstFinisher ||
        (raceState.multiplier != null && raceState.multiplier <= 3.5) ||
        (raceState.activeMultiplier != null && raceState.activeMultiplier <= 3.5)
    );
    finishArchSign.userData.setMultiplier(firstFinished ? 3 : 5);

    let playerLoad = raceState.playerLoad;
    if (playerLoad == null) {
      const p = raceState.player ?? raceState.racers?.find((r) => r.isPlayer);
      playerLoad = p ? p.load ?? (p.basket ? getBasketLoad(p.basket) : 0) : 0;
    }
    if (expressBarrierMesh) {
      const targetAngle = playerLoad > EXPRESS_LANE.maxLoad ? 0.0 : 1.35;
      barrierAngle += (targetAngle - barrierAngle) * Math.min(1, safeDt * 10);
      expressBarrierMesh.rotation.z = barrierAngle;
    }

    if (pyramidGroup?.userData.melonsStack) {
      pyramidGroup.userData.melonsStack.visible = !raceState.pyramidCollapsed;
    }

    // Compute highest active lap across field for department Lap 2+ environmental shifts
    let maxLap = raceState.maxLap ?? 1;
    if (raceState.maxLap == null) {
      if (raceState.racers?.length) {
        for (const r of raceState.racers) {
          if ((r.lap ?? 1) > maxLap) maxLap = r.lap;
        }
      } else {
        maxLap = raceState.player?.lap ?? raceState.lap ?? 1;
      }
    }

    // Frozen Vault Lap 2+ soft freezer fog (clear fog on lap 1 or non-fog tracks!)
    const targetScene = resolveScene(explicitScene, group);
    if (targetScene) {
      if (!bgApplied) {
        targetScene.background = new THREE.Color(baseBgHex);
        bgApplied = true;
      }
      if (circuit.fogStartLap && maxLap >= circuit.fogStartLap) {
        if (targetScene.fog !== frostFog) targetScene.fog = frostFog;
      } else if (targetScene.fog !== null) {
        targetScene.fog = null;
      }
    }

    // Loading Bay animated conveyor belt chevrons
    if (conveyorTex) {
      conveyorTex.offset.y = (conveyorTex.offset.y - safeDt * 2.2) % 1;
    }

    // Loading Bay animated forklifts & flashing warning signs
    if (forkliftEntries.length > 0) {
      const extStates = raceState.forkliftStates;
      for (let i = 0; i < forkliftEntries.length; i++) {
        const { fl, unit, beaconMat, warnTex } = forkliftEntries[i];
        const ext = Array.isArray(extStates)
          ? extStates.find((s) => s.id === fl.id) ?? extStates[i]
          : extStates?.[fl.id];

        let warning = false;
        const travelSpan = fl.halfWidth + 3.4;

        if (ext) {
          if (typeof ext.x === 'number' && typeof ext.z === 'number') {
            unit.position.set(ext.x, 0, ext.z);
          } else if (typeof ext.lateral === 'number') {
            unit.position.set(fl.x + fl.rightX * ext.lateral, 0, fl.z + fl.rightZ * ext.lateral);
          }
          const dir = ext.dir ?? 1;
          unit.rotation.y =
            typeof ext.heading === 'number'
              ? ext.heading
              : Math.atan2(fl.rightX * dir, fl.rightZ * dir);
          warning = Boolean(ext.warning || ext.crossing || ext.active);
        } else {
          const isUnlocked = maxLap >= (fl.activeFromLap ?? 1);
          const period = fl.periodSec ?? 8.0;
          const warnSec = fl.warnSec ?? 1.5;
          const crossSec = 2.4;
          const idleSec = Math.max(0.5, period - warnSec - crossSec);
          const cycleIndex = Math.floor(simTime / period);
          const cycleT = ((simTime % period) + period) % period;
          const dir = cycleIndex % 2 === 0 ? 1 : -1;

          let lat = -dir * travelSpan;
          if (isUnlocked) {
            if (cycleT >= idleSec && cycleT < idleSec + warnSec) {
              warning = true;
            } else if (cycleT >= idleSec + warnSec) {
              warning = true;
              const p = Math.min(1, (cycleT - idleSec - warnSec) / crossSec);
              lat = (-dir + 2 * dir * p) * travelSpan;
            }
          }
          unit.position.set(fl.x + fl.rightX * lat, 0, fl.z + fl.rightZ * lat);
          unit.rotation.y = Math.atan2(fl.rightX * dir, fl.rightZ * dir);
        }

        const flashOn = warning && Math.floor(simTime * 8) % 2 === 0;
        warnTex.offset.y = flashOn ? 0 : 0.5;
        beaconMat.color.setHex(flashOn ? HEX.tomato : HEX.mustard);
      }
    }

    // Closing Bell descending security shutters per lap
    if (shutterEntries.length > 0) {
      const lapIdx = Math.max(0, maxLap - 1);
      for (const entry of shutterEntries) {
        const heights = entry.sg.lapHeights ?? [4.2, 3.6, 3.0];
        const targetH =
          raceState.shutterHeights?.[entry.sg.id] ??
          heights[Math.min(heights.length - 1, lapIdx)];
        entry.currentHeight += (targetH - entry.currentHeight) * Math.min(1, safeDt * 4.5);
        entry.curtainMesh.position.y = entry.currentHeight + entry.curtainHeight * 0.5;
      }
    }

    // Closing Bell Lap 2+ warm dim pulse (always clearly readable, never pitch black!)
    if (circuit.lightsOutLap) {
      const pulse = Math.sin(simTime * 3.0) * 0.08;
      const targetDim = maxLap >= circuit.lightsOutLap ? 0.62 - pulse : 0;
      storeDim += (targetDim - storeDim) * Math.min(1, safeDt * 4);
      setStoreDim(storeDim);
    }
  }

  return { group, root: group, pyramidGroup, expressBarrierMesh, finishArchSign, updateScenery };
}

// Backwards-compatible alias for Fresh Hall callers
export function buildFreshHallScene(scene, circuit) {
  return buildStoreScenery(scene, circuit);
}
