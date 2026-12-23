// What the eye sees between two ticks of the rules. The rules run 60 times a second and screens as often as they
// like, so every cart is drawn a little further along its way, and time runs slower for the last metres to the till.

const SLOW_FROM_SEC = 0.16; // before the line, in the time of the race
const SLOWEST = 0.35;

// How fast the race runs on the screen: 1, or slower while the player rolls over the finish line.
export function flowOfTime({ phase, player, totalLaps, circuit }, reducedMotion) {
  if (reducedMotion || phase !== 'racing' || player.finished || player.lap < totalLaps || player.sector !== 3) return 1;
  const left = circuit.totalLength - player.trackS;
  return left < player.speed * SLOW_FROM_SEC ? SLOWEST : 1;
}

// Moves every cart ahead by `sec`, calls draw() and puts them back where the rules left them.
export function drawAhead(racers, sec, draw) {
  const places = racers.map(({ x, z, heading }) => ({ x, z, heading }));
  for (const racer of racers) {
    if (racer.finished) continue;
    racer.heading -= racer.spinTimer > 0 ? 0 : racer.drift.turnRate * sec;
    racer.x += Math.sin(racer.heading) * racer.speed * sec;
    racer.z += Math.cos(racer.heading) * racer.speed * sec;
  }
  draw();
  racers.forEach((racer, i) => Object.assign(racer, places[i]));
}
