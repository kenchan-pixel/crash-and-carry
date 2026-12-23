// What the shopper wears: high-top kicks and grip gloves. They only matter on foot, in the push-start
// and when climbing back in after a spin. Lists read by level: [bare, level 1, level 2, level 3].

const KICKS = { fasterRun: [0, 0.6, 1.2, 1.8], narrowerTapSec: [0, 0.01, 0.02, 0.03] };
const GLOVES = { widerTapSec: [0, 0.03, 0.06, 0.09], weakerLaunch: [0, 0.03, 0.06, 0.09] };

export const SHOPPER_GEAR_SPECS = Object.freeze({
  sneakers: Object.freeze({
    label: 'KICKS',
    gives: (level) => `RUNS +${KICKS.fasterRun[level]} M/S AT THE START`,
    costs: (level) => `BEAT WINDOW -${KICKS.narrowerTapSec[level]}S`,
  }),
  gloves: Object.freeze({
    label: 'GLOVES',
    gives: (level) => `BEAT WINDOW +${GLOVES.widerTapSec[level]}S`,
    costs: (level) => `LAUNCH -${Math.round(GLOVES.weakerLaunch[level] * 100)}%`,
  }),
});

export function computeShopperGearMods({ sneakers = 0, gloves = 0 } = {}) {
  return {
    fasterRun: KICKS.fasterRun[sneakers],
    widerTapSec: GLOVES.widerTapSec[gloves] - KICKS.narrowerTapSec[sneakers],
    launchShare: 1 - GLOVES.weakerLaunch[gloves],
  };
}
