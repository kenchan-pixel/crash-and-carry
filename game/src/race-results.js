// Files a finished race: stamps, personal bests and, in the Cup, the points table. Returns the receipt to print.

import { listPrizes, prizesInUse } from './album-prizes.js';
import { CUP_SCHEDULE, createCupState, recordCupRaceResult } from './cup-progress.js';
import { newlyOpened } from './cart-style.js';
import { recordAlbumEvent } from './goods-album.js';
import { fileTrackTotal } from './track-records.js';

// `track` is given for the three-lap races that count for the grade of their track.
export function fileRaceResult(sim, menus, isCupRace, track = null) {
  const prevProg = menus.loadProgress();
  const rec = sim.getReceiptData(prevProg);
  const savePatch = {
    totalStamps: rec.totalStamps,
    racesCompleted: (prevProg.racesCompleted ?? 0) + 1,
    wins: (prevProg.wins ?? 0) + (rec.rank === 1 && !rec.timedOut ? 1 : 0),
    // Goods that a shopper sent home in LAST BASKET left behind were never rung up, and a SPREE keeps its own record
    bestTotalDue: Math.max(prevProg.bestTotalDue ?? 0, rec.outAfterLap || rec.spree ? 0 : rec.totalDue),
    bestSpree: Math.max(prevProg.bestSpree ?? 0, rec.spree ? rec.totalDue : 0),
  };
  const { trackTotals, trackRecord = null } = track ? fileTrackTotal(prevProg, track, rec.totalDue) : {};
  if (trackTotals) savePatch.trackTotals = trackTotals;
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
  const newAtMyCart = newlyOpened(prevProg, menus.loadProgress());
  return { ...rec, cupSummary, trackRecord, newAtMyCart, goldPaper: prizesInUse(prevProg).goldReceipt };
}

// The training counts for no record. Whoever sees it through for the first time gets one stamp as a welcome.
export function fileFirstDay(sim, menus) {
  const before = menus.loadProgress();
  const gift = before.firstDay === 'done' ? 0 : 1;
  const after = menus.saveProgress({ firstDay: 'done', totalStamps: before.totalStamps + gift });
  return { ...sim.getReceiptData(before), stampsEarned: gift, totalStamps: after.totalStamps };
}

// Returns the prize this card won, if any.
export function stampAlbumCard(menus, goodId, variant) {
  const before = menus.loadProgress();
  const { album, newlyUnlocked } = recordAlbumEvent(before.album, goodId, variant);
  if (!newlyUnlocked) return null;
  const after = menus.saveProgress({ album });
  const alreadyWon = new Set(listPrizes(before).filter(({ isWon }) => isWon).map(({ id }) => id));
  return listPrizes(after).find(({ id, isWon }) => isWon && !alreadyWon.has(id)) ?? null;
}
