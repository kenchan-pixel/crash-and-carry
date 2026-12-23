// Closed 2D/3D Catmull-Rom track spline sampler with arc-length lookup and lateral projection.

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1.x +
      (-p0.x + p2.x) * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
  const z =
    0.5 *
    (2 * p1.z +
      (-p0.z + p2.z) * t +
      (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
      (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
  const y =
    0.5 *
    (2 * (p1.y ?? 0) +
      (-(p0.y ?? 0) + (p2.y ?? 0)) * t +
      (2 * (p0.y ?? 0) - 5 * (p1.y ?? 0) + 4 * (p2.y ?? 0) - (p3.y ?? 0)) * t2 +
      (-(p0.y ?? 0) + 3 * (p1.y ?? 0) - 3 * (p2.y ?? 0) + (p3.y ?? 0)) * t3);
  const halfWidth =
    0.5 *
    (2 * (p1.w ?? 7.4) +
      (-(p0.w ?? 7.4) + (p2.w ?? 7.4)) * t +
      (2 * (p0.w ?? 7.4) - 5 * (p1.w ?? 7.4) + 4 * (p2.w ?? 7.4) - (p3.w ?? 7.4)) * t2 +
      (-(p0.w ?? 7.4) + 3 * (p1.w ?? 7.4) - 3 * (p2.w ?? 7.4) + (p3.w ?? 7.4)) * t3);
  return { x, y, z, halfWidth };
}

// Two rules for tracks that fold back on themselves. A cart is never looked for further along the lap than this,
// so the next aisle cannot claim it.
const FOLDED_REACH = 110; // metres
// And on the inside of a tight bend one step of the search falls short; without the rest a cart that leans on the
// inner shelf is put back to where it was, tick after tick.
const SETTLE_STEPS = 6;

export function createTrackSpline(controlPoints, samplesPerSegment = 24, { folded = false } = {}) {
  const count = controlPoints.length;
  const raw = [];
  for (let i = 0; i < count; i++) {
    const p0 = controlPoints[(i - 1 + count) % count];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % count];
    const p3 = controlPoints[(i + 2) % count];
    for (let s = 0; s < samplesPerSegment; s++) {
      raw.push(catmullRomPoint(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }

  const samples = [];
  let totalLength = 0;
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const cur = raw[i];
    const next = raw[(i + 1) % raw.length];
    if (i > 0) {
      totalLength += Math.hypot(cur.x - prev.x, cur.z - prev.z);
    }
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    const fwdX = tx / len;
    const fwdZ = tz / len;
    // Right vector in XZ plane (Y up): cross(fwd, up) = (-fwdZ, 0, fwdX)
    const rightX = -fwdZ;
    const rightZ = fwdX;
    samples.push({
      s: totalLength,
      x: cur.x,
      y: cur.y,
      z: cur.z,
      fwdX,
      fwdZ,
      rightX,
      rightZ,
      heading: Math.atan2(fwdX, fwdZ),
      halfWidth: Math.max(4.5, cur.halfWidth),
    });
  }
  const closeDist = Math.hypot(
    raw[0].x - raw[raw.length - 1].x,
    raw[0].z - raw[raw.length - 1].z
  );
  totalLength += closeDist;

  function wrapS(s) {
    let v = s % totalLength;
    if (v < 0) v += totalLength;
    return v;
  }

  function sampleAtS(sInput) {
    const s = wrapS(sInput);
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].s <= s) lo = mid;
      else hi = mid - 1;
    }
    const a = samples[lo];
    const b = samples[(lo + 1) % samples.length];
    const segLen = lo === samples.length - 1 ? totalLength - a.s : b.s - a.s;
    const t = segLen > 1e-6 ? (s - a.s) / segLen : 0;

    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const z = a.z + (b.z - a.z) * t;
    const fx = a.fwdX + (b.fwdX - a.fwdX) * t;
    const fz = a.fwdZ + (b.fwdZ - a.fwdZ) * t;
    const fl = Math.hypot(fx, fz) || 1;
    const fwdX = fx / fl;
    const fwdZ = fz / fl;
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
    return {
      s,
      x,
      y,
      z,
      fwdX,
      fwdZ,
      rightX,
      rightZ,
      heading: Math.atan2(fwdX, fwdZ),
      halfWidth,
    };
  }

  function pointAt(sInput, lateralOffset = 0) {
    const frame = sampleAtS(sInput);
    return {
      ...frame,
      x: frame.x + frame.rightX * lateralOffset,
      z: frame.z + frame.rightZ * lateralOffset,
      lateralOffset,
    };
  }

  function projectPoint(x, z, hintS = null) {
    let bestIdx = 0;
    let bestD2 = Infinity;

    if (hintS !== null && Number.isFinite(hintS)) {
      const approxIdx = Math.floor((wrapS(hintS) / totalLength) * samples.length);
      const searchWindow = 28;
      for (let d = -searchWindow; d <= searchWindow; d++) {
        const idx = (approxIdx + d + samples.length) % samples.length;
        const p = samples[idx];
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
    }

    if (bestD2 > 420) {
      const isTooFar = (s) => folded && hintS !== null && Math.abs(signedDeltaS(wrapS(hintS), s)) > FOLDED_REACH;
      for (let i = 0; i < samples.length; i++) {
        const p = samples[i];
        if (isTooFar(p.s)) continue;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
    }

    const p = samples[bestIdx];
    const dx = x - p.x;
    const dz = z - p.z;
    const along = dx * p.fwdX + dz * p.fwdZ;
    let refinedS = wrapS(p.s + along);
    let frame = sampleAtS(refinedS);
    for (let step = 0; folded && step < SETTLE_STEPS; step++) {
      refinedS = wrapS(refinedS + (x - frame.x) * frame.fwdX + (z - frame.z) * frame.fwdZ);
      frame = sampleAtS(refinedS);
    }
    const rdx = x - frame.x;
    const rdz = z - frame.z;
    const lateral = rdx * frame.rightX + rdz * frame.rightZ;
    return {
      s: refinedS,
      lateral,
      distance: Math.abs(lateral),
      frame,
    };
  }

  function signedDeltaS(fromS, toS) {
    let diff = toS - fromS;
    if (diff > totalLength * 0.5) diff -= totalLength;
    if (diff < -totalLength * 0.5) diff += totalLength;
    return diff;
  }

  return {
    samples,
    totalLength,
    wrapS,
    sampleAtS,
    pointAt,
    projectPoint,
    signedDeltaS,
  };
}
