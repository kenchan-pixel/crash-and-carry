// Deterministic PRNG (Mulberry32) for reproducible races, item drops, and screenshot replays.

export function createSeededRandom(seed = 1977) {
  let state = (seed >>> 0) || 1;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(min, max) {
    return min + next() * (max - min);
  }

  function int(min, maxInclusive) {
    return Math.floor(range(min, maxInclusive + 1));
  }

  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  return { next, range, int, pick };
}
