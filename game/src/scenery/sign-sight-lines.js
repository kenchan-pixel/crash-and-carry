// Decides which overhead signs may hang: seen from anywhere
// a shopper drives, no sign may stand in front of another.

const EYE_HEIGHT = 3.4;
const NEAREST = 12;
const FARTHEST_READ = 34;
const LOOK_STEP = 4;
const EYE_LINES = [-4.5, 0, 4.5]; // metres off the middle of the aisle

// A sign is { s, x, z, y, w, h }: where it hangs along the lap, its middle, its width and height.
export function createSightLines(spline) {
  const hanging = [];

  // Where a sign lands on the shopper's view, as slopes from the eye.
  function seenFrom(eye, lateral, sign) {
    const dx = sign.x - eye.x - eye.rightX * lateral;
    const dz = sign.z - eye.z - eye.rightZ * lateral;
    const ahead = dx * eye.fwdX + dz * eye.fwdZ;
    if (ahead < NEAREST) return null;
    return { x: (dx * eye.rightX + dz * eye.rightZ) / ahead, y: (sign.y - EYE_HEIGHT) / ahead, w: sign.w / ahead / 2, h: sign.h / ahead / 2 };
  }

  function cover(a, b) {
    const nearer = spline.signedDeltaS(a.s, b.s) >= 0 ? a : b;
    for (let back = NEAREST; back <= FARTHEST_READ; back += LOOK_STEP) {
      const eye = spline.sampleAtS(nearer.s - back);
      for (const lateral of EYE_LINES) {
        const p = seenFrom(eye, lateral, a);
        const q = seenFrom(eye, lateral, b);
        if (p && q && Math.abs(p.x - q.x) < p.w + q.w && Math.abs(p.y - q.y) < p.h + q.h) return true;
      }
    }
    return false;
  }

  const isFree = (sign) => hanging.every((other) => Math.abs(spline.signedDeltaS(sign.s, other.s)) > 75 || !cover(sign, other));

  return {
    // Fixed structures are simply there; everything hung later has to keep clear of them.
    addStructure: (sign) => hanging.push(sign),
    hangIfFree(sign) {
      if (!isFree(sign)) return false;
      hanging.push(sign);
      return true;
    },
  };
}
