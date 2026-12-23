// What a new shopper is asked to do on their FIRST DAY, one short order at a time. An order is over when the
// thing has been done, never because time has passed; whoever is stuck gets a plainer hint instead.

export const STAMP_SEC = 0.9; // how long DONE stays on the card before the next order
const HINT_AFTER_SEC = 12;
const GOODS_WANTED = 3;
const HEAVY_METRES = 60;

// done(seen): is it done? seen is what happened since the order was given, see watch() below.
// keys are the controls drawn on the card; say and plain get their printed names and whether it is a touch screen.
export const ORDERS = Object.freeze([
  {
    id: 'steer', title: 'TRY THE WHEEL', keys: ['left', 'right'],
    say: () => 'WELCOME! TURN LEFT, THEN RIGHT.',
    plain: ({ left, right }) => `TAP ${left}, THEN ${right}. THE DOORS WAIT FOR YOU.`,
    done: (seen) => seen.left && seen.right,
  },
  {
    id: 'push', title: 'PUSH OFF', keys: ['drive', 'drift'],
    say: ({ drive, drift }) => `TAP ${drive} ON EVERY BEEP, ${drift} ON GO.`,
    plain: () => 'NEARLY THERE: YOU HOP ON BY YOURSELF.',
    done: (seen) => seen.isSeated,
  },
  {
    id: 'grab', title: `GRAB ${GOODS_WANTED} GOODS`, keys: ['drive'],
    say: () => 'DRIVE RIGHT THROUGH THEM. GOODS ARE MONEY!',
    plain: ({ drive, touch }) => `${touch ? '' : `HOLD ${drive} AND `}STEER OVER ANYTHING WITH A PRICE TAG.`,
    count: (seen) => [Math.min(GOODS_WANTED, seen.goodsInCart), GOODS_WANTED],
    done: (seen) => seen.goodsInCart >= GOODS_WANTED,
  },
  {
    id: 'heavy', title: 'FEEL THE WEIGHT', keys: [],
    say: () => 'A FULL CART IS RICH BUT SLOW. SEE THE BAR BELOW? DRIVE ON.',
    plain: ({ drive, touch }) => (touch ? 'JUST LET THE CART ROLL ON A LITTLE.' : `HOLD ${drive} AND DRIVE ON A LITTLE.`),
    done: (seen) => seen.metres >= HEAVY_METRES,
  },
  {
    id: 'drift', title: 'DRIFT A BEND', keys: ['drift'], isHeld: true,
    say: ({ drift }) => `HOLD ${drift} WHILE YOU TURN. LET GO TO SHOOT OUT.`,
    plain: ({ drift }) => `STEER INTO A BEND, KEEP ${drift} DOWN UNTIL A PIP IS FULL, LET GO.`,
    done: (seen) => seen.events.has('drift-boost'),
  },
  {
    id: 'boost', title: 'POP THE BOTTLE', keys: ['boost'],
    say: ({ boost }) => `FULL OF FIZZ! TAP ${boost} TO BOOST.`,
    plain: ({ boost }) => `ONE TAP ON ${boost}. DRIFTING FILLS THE BOTTLE AGAIN.`,
    done: (seen) => seen.events.has('fizz-boost'),
  },
  {
    id: 'swap', title: 'SWAP YOUR GOODS', keys: ['swap'], goodsNeeded: 2,
    say: ({ swap }) => `TAP ${swap}: ANOTHER GOOD COMES TO THE TOP.`,
    plain: ({ swap }) => `ONE TAP ON ${swap}. WATCH THE CARD BOTTOM RIGHT.`,
    done: (seen) => seen.events.has('goods-swapped'),
  },
  {
    id: 'throw', title: 'THROW IT AT ME', keys: ['throw'], goodsNeeded: 1,
    say: ({ throw: key }) => `I AM RIGHT IN FRONT OF YOU. TAP ${key}!`,
    plain: ({ throw: key }) => `ONE TAP ON ${key}. IT COSTS YOU THE PRICE OF THE GOOD.`,
    done: (seen) => seen.events.has('item-used'),
  },
  {
    id: 'checkout', title: 'CHECK OUT', keys: ['drive'],
    say: () => 'CROSS THE LINE BEFORE ME: YOUR GOODS COUNT ×5!',
    plain: () => 'FOLLOW THE AISLE TO THE BIG CHECKOUT ARCH.',
    done: (seen) => seen.isFinished,
  },
]);

const freshlySeen = () => ({ left: false, right: false, hitBeat: false, isSeated: false, goodsInCart: 0, metres: 0, isFinished: false, events: new Set() });

// Works through the orders. watch() is called once per tick; order() is the one on the card now.
export function createOrderBook(orders = ORDERS) {
  const marks = []; // 'done' | 'missed' for every order that is over
  let seen = freshlySeen();
  let index = 0;
  let onOrderSec = 0;
  let stampSec = 0; // counts down while DONE is on the card

  function look({ input, events, player, dt }) {
    if (input.steer < -0.4) seen.left = true;
    if (input.steer > 0.4) seen.right = true;
    if (player.push.marks.includes('good')) seen.hitBeat = true;
    seen.isSeated = player.push.mode === 'seated';
    seen.goodsInCart = player.basket.items.length;
    seen.metres += Math.max(0, player.speed) * dt;
    seen.isFinished = player.finished;
    for (const event of events) if (event.isPlayer) seen.events.add(event.type);
  }

  function watch(tick) {
    if (stampSec > 0) {
      stampSec -= tick.dt;
      if (stampSec > 0 || index === orders.length - 1) return;
      index += 1;
      onOrderSec = 0;
      seen = freshlySeen();
    }
    if (marks.length > index) return;
    onOrderSec += tick.dt;
    look(tick);
    const order = orders[index];
    if (!order.done(seen)) return;
    marks.push(order.id === 'push' && !seen.hitBeat ? 'missed' : 'done');
    stampSec = STAMP_SEC;
  }

  return {
    watch,
    order: () => orders[index],
    read: () => ({
      order: orders[index],
      index,
      marks: [...marks],
      total: orders.length,
      stamp: marks[index] ?? null,
      count: orders[index].count?.(seen) ?? null,
      needsGoods: seen.goodsInCart < (orders[index].goodsNeeded ?? 0),
      isStuck: onOrderSec > HINT_AFTER_SEC,
    }),
  };
}
