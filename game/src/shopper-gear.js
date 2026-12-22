// What the shopper wears: high-top kicks and grip gloves. They only matter on foot, in the push-start
// and when climbing back in after a spin. Lists read by level: [bare, level 1, level 2, level 3].

import { PUSH_TUNING } from './push-start.js';

const KICKS = { extraPush: [0, 0.07, 0.14, 0.2], quickerBeatSec: [0, 0.01, 0.02, 0.03] };
const GLOVES = { widerHopSec: [0, 0.014, 0.027, 0.04], shorterBoostSec: [0, 0.03, 0.07, 0.1] };

export const SHOPPER_GEAR_SPECS = Object.freeze({
  sneakers: Object.freeze({
    label: 'KICKS',
    gives: (level) => `+${KICKS.extraPush[level]} M/S PER PUSH`,
    costs: (level) => `BEAT ${KICKS.quickerBeatSec[level]}S FASTER`,
  }),
  gloves: Object.freeze({
    label: 'GLOVES',
    gives: (level) => `HOP TIMING +${GLOVES.widerHopSec[level]}S`,
    costs: (level) => `HOP BOOST -${GLOVES.shorterBoostSec[level]}S`,
  }),
});

export function computeShopperGearMods({ sneakers = 0, gloves = 0 } = {}) {
  return {
    pushImpulse: PUSH_TUNING.goodImpulse + KICKS.extraPush[sneakers],
    stepIntervalSec: PUSH_TUNING.baseStepIntervalSec - KICKS.quickerBeatSec[sneakers],
    hopWindowSec: PUSH_TUNING.hopWindowSec + GLOVES.widerHopSec[gloves],
    hopBoostDurationSec: PUSH_TUNING.hopBoostDurationSec - GLOVES.shorterBoostSec[gloves],
  };
}
