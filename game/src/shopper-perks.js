// What each shopper's cart does better than the other seven, whoever is driving it. Upgrades come on top.

export const SHOPPER_PERKS = Object.freeze({
  kit: Object.freeze({ label: 'THIRSTY', text: 'STARTS WITH 2 BOOSTS', startFizz: 1 }),
  nan: Object.freeze({ label: 'BIG BASKET', text: 'HOLDS 2 MORE LOAD', extraLoad: 2 }),
  olga: Object.freeze({ label: 'HARD HEAD', text: 'SPINS 25% SHORTER', shorterSpin: 0.25 }),
  theo: Object.freeze({ label: 'LIGHT FEET', text: 'TOP SPEED +2%', topSpeed: 0.02 }),
  gus: Object.freeze({ label: 'LONG ARMS', text: 'GRABS FROM 25% FURTHER', extraReach: 0.25 }),
  ines: Object.freeze({ label: 'SIDEWAYS', text: 'DRIFTS CHARGE 15% FASTER', driftCharge: 0.15 }),
  twins: Object.freeze({ label: 'TWO TO PUSH', text: 'START BOOST +40%', launch: 0.4 }),
  dash: Object.freeze({ label: 'LAST DROP', text: 'SODA BOOSTS LAST 20% LONGER', longerSoda: 0.2 }),
});

const NO_PERK = Object.freeze({});

export const perkOf = (shopperId) => SHOPPER_PERKS[shopperId] ?? NO_PERK;
