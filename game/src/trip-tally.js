// What the player did on the way round, for one line on the receipt: jumps, gates smashed, rivals hit and tier 3
// drifts. Their lowest place at a lap line shows how far back a winner has come from.

const HITS = new Set(['spin-hit', 'oil-slip', 'tp-snag', 'ram']);

export const createTripTally = () => ({ jumps: 0, smashes: 0, rivalsHit: 0, topDrifts: 0, lowestPlace: 1 });

export function tallyTrip(tally, events, playerId) {
  for (const { type, racerId, attackerId, tier, place } of events) {
    if (HITS.has(type) && attackerId === playerId && racerId !== playerId) tally.rivalsHit += 1;
    if (racerId !== playerId) continue;
    if (type === 'lap-advance') tally.lowestPlace = Math.max(tally.lowestPlace, place ?? 1);
    if (type === 'jump') tally.jumps += 1;
    if (type === 'gate-smashed') tally.smashes += 1;
    if (type === 'drift-boost' && tier === 3) tally.topDrifts += 1;
  }
}

const some = (count, one, many) => (count > 0 ? [`${count} ${count === 1 ? one : many}`] : []);

// "2 JUMPS · 3 HITS · 1 TOP DRIFT", or null after a quiet lap round the shop.
export function tripInWords({ jumps, smashes, rivalsHit, topDrifts }) {
  const parts = [...some(jumps, 'JUMP', 'JUMPS'), ...some(smashes, 'GATE SMASHED', 'GATES SMASHED'), ...some(rivalsHit, 'HIT', 'HITS'), ...some(topDrifts, 'TOP DRIFT', 'TOP DRIFTS')];
  return parts.join(' · ') || null;
}
