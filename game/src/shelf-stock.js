// Shelf stock: who picks up what, empty spots that are filled again, the watermelon pyramid, and the count
// that proves no good was ever lost or made up.

import { SHELF_REFILL_SEC, SPIN_AND_DROP } from './tuning.js';
import { canFitItem, getGoodPrice, getPickupReach, pushBasketItem } from './cart-load.js';

const REFILL_CLEARANCE = 6;
const GOLD_ROTATION = Object.freeze(['tv', 'watermelon', 'soda', 'oil', 'tp', 'turkey', 'flour']);

// Besides the circuit's fixed golden apex good, every race gilds one more good. The kind rotates
// with the seed, so all golden album cards turn up within a few races. Only departments that sell
// vacuums have them in the rotation.
function gildRotatingGood(items, seed) {
  const rotation = items.some((item) => item.goodId === 'vacuum') ? [...GOLD_ROTATION, 'vacuum'] : GOLD_ROTATION;
  for (let i = 0; i < rotation.length; i++) {
    const goodId = rotation[(Math.abs(seed) + i) % rotation.length];
    const candidates = items.filter((item) => item.goodId === goodId && !item.golden);
    if (!candidates.length) continue;
    candidates[Math.floor(Math.abs(seed) / rotation.length) % candidates.length].golden = true;
    return;
  }
}

export function createShelfStock(circuit, seed = 1977) {
  const items = circuit.goodsPlacements.map((p) => ({
    uid: p.uid,
    goodId: p.goodId,
    golden: Boolean(p.golden),
    x: p.x,
    z: p.z,
    s: p.s,
    lateral: p.lateral,
    tag: p.tag,
    taken: false,
    takenBy: null,
  }));

  gildRotatingGood(items, seed);

  return {
    items,
    initialCount: items.length,
    pyramidCollapsed: false,
    pyramidMelonsAdded: 0,
  };
}

// A new good of the same kind for an empty spot. It has its own uid, because the old one is still in a cart,
// on the floor or used up.
function fillSpot(stock, spot) {
  spot.spotUid ??= spot.uid;
  spot.timesRefilled = (spot.timesRefilled ?? 0) + 1;
  spot.uid = `${spot.spotUid}-refill-${spot.timesRefilled}`;
  spot.taken = false;
  spot.takenBy = null;
  stock.restockedCount = (stock.restockedCount ?? 0) + 1;
}

// LAST BASKET fills a share of the empty spots at every count. Returns how many were filled.
export function restockShelves(stock, share, rng) {
  const empty = stock.items.filter((item) => item.taken);
  const refill = Math.ceil(empty.length * share);
  for (let i = 0; i < refill; i++) fillSpot(stock, empty.splice(rng.int(0, empty.length - 1), 1)[0]);
  return refill;
}

// In every other race an emptied spot is filled again after a while, once no cart stands on it. Only the first
// good of a golden spot is golden.
export function refillEmptySpots(stock, racers, dt) {
  const events = [];
  for (const spot of stock.items) {
    if (!spot.taken) continue;
    spot.emptySec = (spot.emptySec ?? 0) + dt;
    if (spot.emptySec < SHELF_REFILL_SEC || racers.some(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < REFILL_CLEARANCE)) continue;
    spot.emptySec = 0;
    spot.golden = false;
    fillSpot(stock, spot);
    events.push({ type: 'restock', uid: spot.uid, goodId: spot.goodId, x: spot.x, z: spot.z });
  }
  return events;
}

export function resolveShelfPickups(stock, racers) {
  const events = [];

  for (const stockItem of stock.items) {
    if (stockItem.taken) continue;

    // Nearest eligible cart wins if two carts touch simultaneously.
    let bestRacer = null;
    let bestD2 = Infinity;

    for (const racer of racers) {
      if (racer.finished || racer.spinTimer > 0) continue;
      const dx = racer.x - stockItem.x;
      const dz = racer.z - stockItem.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= bestD2 && d2 <= getPickupReach(racer) ** 2) {
        bestD2 = d2;
        bestRacer = racer;
      }
    }

    if (!bestRacer) continue;

    if (canFitItem(bestRacer.basket, stockItem)) {
      pushBasketItem(bestRacer.basket, stockItem);
      stockItem.taken = true;
      stockItem.takenBy = bestRacer.id;
      bestRacer.pickupBounce = 0.25;
      bestRacer.itemsPickedCount += 1;
      events.push({
        type: 'pickup',
        racerId: bestRacer.id,
        isPlayer: bestRacer.isPlayer,
        uid: stockItem.uid,
        goodId: stockItem.goodId,
        golden: stockItem.golden,
        price: getGoodPrice(stockItem),
        x: stockItem.x,
        z: stockItem.z,
      });
    } else if (bestRacer.isPlayer && bestRacer.fullAlertCooldown <= 0 && bestD2 <= SPIN_AND_DROP.pickupRadius ** 2) {
      bestRacer.fullAlertCooldown = 1.1;
      events.push({
        type: 'basket-full',
        racerId: bestRacer.id,
        isPlayer: true,
        x: stockItem.x,
        z: stockItem.z,
      });
    }
  }

  return events;
}

export function checkWatermelonPyramid(stock, circuit, racers, droppedGoods, rng) {
  if (stock.pyramidCollapsed || !circuit.watermelonPyramid) return [];
  const pyr = circuit.watermelonPyramid;
  const hitR = pyr.radius + 1.15;
  const hitRSq = hitR * hitR;

  let triggeredBy = null;
  for (const racer of racers) {
    if (racer.lap < pyr.triggerLap) continue;
    const dx = racer.x - pyr.x;
    const dz = racer.z - pyr.z;
    if (dx * dx + dz * dz <= hitRSq) {
      triggeredBy = racer;
      break;
    }
  }

  if (!triggeredBy) return [];

  stock.pyramidCollapsed = true;
  stock.pyramidMelonsAdded = pyr.melonCount;

  // Scatter 8 rolling watermelons across the aisle; after rolling they become pickupable!
  for (let i = 0; i < pyr.melonCount; i++) {
    const angle = (i / pyr.melonCount) * Math.PI * 2 + rng.range(-0.22, 0.22);
    const speed = rng.range(5.5, 9.5);
    droppedGoods.push({
      uid: `pyramid-melon-${i + 1}`,
      goodId: 'watermelon',
      golden: false,
      x: pyr.x + Math.cos(angle) * 1.4,
      z: pyr.z + Math.sin(angle) * 1.4,
      vx: Math.cos(angle) * speed,
      vz: Math.sin(angle) * speed,
      pickupDelay: 0.7,
      rollingHazardTimer: 3.0,
      ownerId: null,
      source: 'pyramid',
    });
  }

  return [
    {
      type: 'pyramid-collapse',
      racerId: triggeredBy.id,
      x: pyr.x,
      z: pyr.z,
    },
  ];
}

export function verifyGoodsConservation(stock, racers, droppedGoods, usedItemsCount) {
  let onShelf = 0;
  for (const item of stock.items) {
    if (!item.taken) onShelf++;
  }
  let inBaskets = 0;
  for (const r of racers) {
    inBaskets += r.basket.items.length;
  }
  const onFloor = droppedGoods.length;
  const expectedTotal = stock.initialCount + stock.pyramidMelonsAdded + (stock.restockedCount ?? 0) + (stock.deliveredCount ?? 0);
  const actualTotal = onShelf + inBaskets + onFloor + usedItemsCount;
  return {
    balanced: actualTotal === expectedTotal,
    expectedTotal,
    actualTotal,
    onShelf,
    inBaskets,
    onFloor,
    usedItemsCount,
  };
}
