// Where was this cart a moment ago? Lets smoke, sparks and skid marks appear at full length at once,
// even in a single frozen frame, by running the present drift backwards.

const DRIFT_TURN_RATE = 1.05;

// Repeatable 0..1 scatter for effect pieces, so every replay looks the same.
export function scatter(seed) {
  const wave = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return wave - Math.floor(wave);
}

export function cartPoseAgo(racer, secondsAgo, out) {
  const { x, z, speed, drift } = racer;
  const bend = drift.active ? drift.direction * DRIFT_TURN_RATE : 0;
  const heading = racer.heading + bend * secondsAgo;
  if (bend === 0) {
    out.x = x - Math.sin(heading) * speed * secondsAgo;
    out.z = z - Math.cos(heading) * speed * secondsAgo;
  } else {
    out.x = x + ((Math.cos(heading) - Math.cos(racer.heading)) * speed) / bend;
    out.z = z - ((Math.sin(heading) - Math.sin(racer.heading)) * speed) / bend;
  }
  out.travelHeading = heading;
  out.noseHeading = heading - drift.visualSlipRad;
  return out;
}

// Turns a point given in cart space (side: + is the driver's left, ahead: + is forward) into shop space.
export function besideCart(pose, side, ahead, out) {
  const sin = Math.sin(pose.noseHeading);
  const cos = Math.cos(pose.noseHeading);
  out.x = pose.x + cos * side + sin * ahead;
  out.z = pose.z - sin * side + cos * ahead;
  return out;
}
