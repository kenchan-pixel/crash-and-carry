// Who hit whom with what, in words: a hit the shopper lands is cheered, a hit they take says what it was.

import { shortName } from './price-lettering.js';
import { PALETTE } from './tuning.js';

const WEAPON = { watermelon: 'MELON', 'pyramid-melon': 'A FALLING MELON', turkey: 'TURKEY', oil: 'OIL', peas: 'FROZEN PEAS', flour: 'FLOUR', tp: 'TOILET ROLL', forklift: 'A FORKLIFT' };
const LANDED = {
  'spin-hit': (name) => `${name} SPUN OUT!`,
  'oil-slip': (name) => `${name} SLIPPED!`,
  'tp-snag': (name) => `${name} TANGLED!`,
  'flour-cloud': (name) => `${name} CAN'T SEE!`,
  'shield-block': (name) => `${name} BLOCKED IT!`,
};
const TAKEN = {
  'spin-hit': ['SPIN OUT!', 'watermelon'],
  'oil-slip': ['YOU SLIPPED!', 'oil'],
  'tp-snag': ['TANGLED UP!', 'tp'],
  'flour-cloud': ['FLOUR CLOUD!', 'flour'],
};
const LANDED_WITH = { 'oil-slip': 'oil', 'tp-snag': 'tp', 'flour-cloud': 'flour' };

const goods = (count) => `${count} ${count === 1 ? 'GOOD' : 'GOODS'}`;

function reportLanded(event, victim) {
  const title = LANDED[event.type](shortName(victim.name));
  if (event.type === 'shield-block') return { title, sub: 'THEIR TV TOOK THE HIT', color: PALETTE.teal };
  if (event.droppedCount > 0) return { title, sub: `${goods(event.droppedCount)} ON THE FLOOR: GRAB THEM`, color: PALETTE.tomato };
  return { title, sub: `YOUR ${WEAPON[event.sourceKind ?? LANDED_WITH[event.type]] ?? 'THROW'} GOT THEM`, color: PALETTE.tomato };
}

function reportTaken(event, attacker) {
  const [title, usualWeapon] = TAKEN[event.type];
  const weapon = WEAPON[event.sourceKind ?? usualWeapon] ?? 'A CRASH';
  const from = attacker && !attacker.isPlayer ? `${shortName(attacker.name)}'S ${weapon}` : weapon;
  return { title, sub: event.droppedCount > 0 ? `${from}: YOU DROPPED ${goods(event.droppedCount)}` : from, color: PALETTE.tomato };
}

// { title, sub, color } for a hit the player landed or took, null for everybody else's.
export function reportHit(event, { player, racers }) {
  const find = (id) => (id === player.id ? player : racers.find((racer) => racer.id === id));
  if (event.isPlayer) return event.type in TAKEN ? reportTaken(event, find(event.attackerId)) : null;
  if (event.attackerId !== player.id || !(event.type in LANDED)) return null;
  const victim = find(event.racerId);
  return victim ? reportLanded(event, victim) : null;
}
