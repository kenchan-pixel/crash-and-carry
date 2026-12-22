// Files a finished race: stamps, personal bests and, in the Cup, the points table. Returns the receipt to print.

import { CUP_SCHEDULE, createCupState, recordCupRaceResult } from './cup-progress.js';
import { recordAlbumEvent } from './goods-album.js';

export function fileRaceResult(sim, menus, isCupRace) {
  const prevProg = menus.loadProgress();
  const rec = sim.getReceiptData(prevProg);
  const savePatch = {
    totalStamps: rec.totalStamps,
    racesCompleted: (prevProg.racesCompleted ?? 0) + 1,
    wins: (prevProg.wins ?? 0) + (rec.rank === 1 && !rec.timedOut ? 1 : 0),
    bestTotalDue: Math.max(prevProg.bestTotalDue ?? 0, rec.totalDue),
  };
  let cupSummary = null;
  if (isCupRace) {
    const prevCup = prevProg.cup && prevProg.cup.active && !prevProg.cup.finished
      ? prevProg.cup
      : { ...createCupState(), active: true };
    const cupRes = recordCupRaceResult(prevCup, rec.standings);
    savePatch.cup = cupRes.cupState;
    const playerIdx = cupRes.standings.findIndex((s) => s.isPlayer);
    cupSummary = {
      raceNumber: cupRes.cupState.completedRaces,
      totalRaces: CUP_SCHEDULE.length,
      finished: cupRes.cupState.finished,
      playerCupRank: playerIdx >= 0 ? playerIdx + 1 : 1,
      playerCupPoints: playerIdx >= 0 ? cupRes.standings[playerIdx].cupPoints : 0,
      topStandings: cupRes.standings.slice(0, 4),
    };
  }
  menus.saveProgress(savePatch);
  return { ...rec, cupSummary };
}

export function stampAlbumCard(menus, goodId, variant) {
  if (!goodId) return;
  const { album, newlyUnlocked } = recordAlbumEvent(menus.loadProgress().album, goodId, variant);
  if (newlyUnlocked) menus.saveProgress({ album });
}
