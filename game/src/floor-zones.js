// Special floors of the department stores: conveyor belts across the whole aisle and rounded ice patches
// that leave a dry line beside them. The painted floor uses the same outline as the rule.

const ICE_BITE_PER_SEC = 3.2;

const zoneLength = (zone, totalLength) => (zone.endS - zone.startS + totalLength) % totalLength;

// Half width of a patch at `t` (0 = start, 1 = end of the zone): long straight flanks, rounded ends.
export function patchHalfWidth(zone, t) {
  return zone.halfWidth * Math.max(0, 1 - Math.abs(2 * t - 1) ** 4) ** 0.25;
}

export function isInZone(racer, zones, totalLength) {
  if (!zones) return false;
  for (const zone of zones) {
    const t = ((racer.trackS - zone.startS + totalLength) % totalLength) / zoneLength(zone, totalLength);
    if (t > 1) continue;
    if (zone.halfWidth === undefined) return true;
    if (Math.abs(racer.lateralOffset - zone.lateral) <= patchHalfWidth(zone, t)) return true;
  }
  return false;
}

// On ice a cart keeps travelling the way it was going and only slowly follows its nose.
export function slideOnIce(racer, onIce, wantedHeading, dt) {
  if (!onIce) {
    if (racer.slideHeading !== undefined) racer.slideHeading = undefined;
    return wantedHeading;
  }
  const from = racer.slideHeading ?? wantedHeading;
  const turn = Math.atan2(Math.sin(wantedHeading - from), Math.cos(wantedHeading - from));
  racer.slideHeading = from + turn * Math.min(1, dt * ICE_BITE_PER_SEC);
  return racer.slideHeading;
}
