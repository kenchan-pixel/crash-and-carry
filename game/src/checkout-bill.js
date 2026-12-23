// The bill at the end of a race: final standings, stamps earned and every line the receipt prints.

import { getGoodPrice, getGoodSpec } from './cart-load.js';
import { getStampCardView } from './stamp-card.js';
import { computeStampsEarned, sortFinalStandings } from './time-multiplier.js';

export function rankStandings(state, houseRules, toRow) {
  return houseRules?.standings?.(state, toRow) ?? sortFinalStandings(state.racers.map(toRow));
}

export function printedGoods(items) {
  return items.map((it) => ({
    goodId: it.goodId,
    label: it.golden ? `GOLD ${getGoodSpec(it.goodId).label}` : getGoodSpec(it.goodId).label,
    golden: it.golden,
    price: getGoodPrice(it),
  }));
}

export function writeBill(state, circuit, houseRules, progressBefore = { totalStamps: 0 }) {
  const sorted = rankStandings(state, houseRules, (r) => ({
    id: r.id,
    name: r.name,
    number: r.number,
    isPlayer: r.isPlayer,
    goodsValue: r.finalGoodsValue,
    multiplier: r.finishMultiplier,
    totalDue: r.finalTotalDue,
    finishTime: r.finishTime,
    finishOrder: r.finishOrder,
    timedOut: r.timedOut,
  }));
  const standings = sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
  const playerStanding = standings.find((s) => s.isPlayer) ?? standings[0];
  // Stamps and the shopping list are for shoppers who reach the checkout.
  const { timedOut, outAfterLap } = state.player;
  const checkedOut = !timedOut && !outAfterLap;
  const shoppingListDone = checkedOut && state.shoppingList.isDone(state.player);
  const stampsEarned = !checkedOut ? 0 : computeStampsEarned(playerStanding.totalDue, shoppingListDone);
  const totalStamps = (progressBefore.totalStamps ?? 0) + stampsEarned;
  const stampView = getStampCardView({
    ...progressBefore,
    totalStamps,
  });
  const rem = 6 - (stampView.unspent % 6 || 6);
  const nextUpgradeHint =
    stampView.readyCount > 0
      ? 'UPGRADE READY — PICK BELOW!'
      : `${rem} ${rem === 1 ? 'STAMP' : 'STAMPS'} TO UPGRADE`;

  return {
    rank: playerStanding.rank,
    finishOrder: state.player.finishOrder ?? 1,
    racerName: state.player.name,
    circuitName: circuit.name,
    items: printedGoods(state.player.basket.items),
    goodsValue: playerStanding.goodsValue,
    multiplier: playerStanding.multiplier,
    multiplierLabel:
      timedOut ? 'CHECKOUT CLOSED' : state.player.finishOrder === 1 ? 'FIRST ACROSS' : 'CHECKOUT CLOCK',
    timedOut,
    totalDue: playerStanding.totalDue,
    standings,
    stampsEarned,
    totalStamps,
    spentStamps: stampView.spentStamps,
    upgradeReady: stampView.readyCount > 0,
    upgrades: stampView.upgrades,
    nextUpgradeHint,
    shoppingListLabel: state.shoppingList.label,
    shoppingListDone,
    trip: state.trip,
    ...houseRules?.receiptFields?.(state),
  };
}
