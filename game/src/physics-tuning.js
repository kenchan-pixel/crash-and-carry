// Core simulation, cart handling, drift, fizz, slipstream, hazard, multiplier, and camera constants.

export const SIM = Object.freeze({
  fixedDt: 1 / 60,
  totalLaps: 3,
  racerCount: 8,
  countdownLeadInSec: 1.0,
  countdownBeepInterval: 0.8,
  countdownBeeps: 3,
});

export const CART = Object.freeze({
  width: 1.5,
  length: 2.8,
  radius: 1.05,
  baseTopSpeed: 30.0, // an empty cart; a full one reaches 23
  reverseMaxSpeed: 7.5,
  emptyZeroToTopSec: 1.6,
  brakeDecel: 26.0,
  coastDecel: 6.5,
  slowTurnRate: 2.5, // rad/s at walking pace, easing down to fastTurnRate at the empty cart's top speed
  fastTurnRate: 1.4,
  leastTurnRate: 1.15, // in a boost
  fullBiteSpeed: 9.0,
  overspeedEase: 3.2, // how quickly speed above the top runs off, for instance after a boost
  slowedEase: 6.0, // the same in oil, flour or paper
  loadCap: 20,
  speedPenaltyPerLoad: 7 / 30 / 20,
  accelPenaltyPerLoadSec: 0.08,
  turnPenaltyPerLoad: 0.008,
  pushPenaltyPerLoad: 0.012,
  wallImpactLoss: 0.5, // share of speed lost driving square into a shelf; a glancing brush costs almost nothing
  wallScrapeDecel: 5.0, // m/s lost per second while leaning on a shelf
  wallBounceRad: 0.05,
  wallHardHit: 0.42,
  wallPushPerTick: 0.9, // metres a shelf moves a cart back at most, so that nobody is ever seen to jump
  stuckSpeedThreshold: 1.4,
  stuckResetSec: 2.0,
  cartBumpSeparation: 2.15,
});

export const DRIFT = Object.freeze({
  minSpeed: 9.0,
  tierTimes: [0.55, 1.15, 1.9],
  boostDurations: [0.6, 1.0, 1.5],
  boostSpeeds: [6, 8, 10],
  boostKick: 46, // m/s² while a boost pushes: it must be felt in the first tenth of a second
  hopSec: 0.18,
  // The cart travels along an arc of turnRate rad/s; steering in or out changes it by steerRange.
  turnRate: 1.25,
  steerRange: 0.85,
  // How far the nose points into the bend, away from where the cart is going.
  slipRad: (30 * Math.PI) / 180,
  slipSteerRad: (5 * Math.PI) / 180,
});

// The soda bottle: 1 is one boost.
export const FIZZ = Object.freeze({
  most: 3,
  atStart: 1,
  perDriftTier: [0.25, 0.5, 0.8],
  slipstreamPerSec: 0.35,
  soda: 0.5,
  landedHit: 0.5,
  leaderPerSec: 0.02,
  lastPerSec: 0.12,
  boostSpeed: 9,
  boostSec: 1.3,
});

export const SLIPSTREAM = Object.freeze({
  nearest: 2.2, // metres to the cart in front, middle to middle
  farthest: 12,
  sideways: 1.8,
  buildSec: 0.5,
  leastSpeed: 10,
  speed: 3,
});

export const BOOST_PAD = Object.freeze({
  length: 7,
  width: 3.4,
  offLine: 2, // metres its middle keeps from the fast line
  boostSpeed: 7,
  boostSec: 0.9,
});

// What a cart in the back half of the field gets for letting go of a heavy good: the first figure for the
// foremost cart of that half, the second for the last one of all.
export const COMEBACK_THROW = Object.freeze({
  leastWeight: 4, // melon, turkey, vacuum, TV
  boostSpeed: [4, 6],
  boostSec: [0.5, 1.0],
});

export const RAM = Object.freeze({
  leastClosing: 3,
  wobbleSec: 0.35,
  shoveSpeed: 7,
  shoveFadePerSec: 7,
  restSec: 1.5,
});

// What the store does to every cart at the line, see lap-tune-up.js.
export const TUNE_UP = Object.freeze({ topSpeed: 0.035, most: 2, fizz: 1 });

export const SHELF_REFILL_SEC = 10;

export const SPIN_AND_DROP = Object.freeze({
  spinDurationSec: 0.9,
  invulnerableAfterSpinSec: 1.0,
  dropTargetLoad: 4,
  dropScatterSpeedMin: 4.5,
  dropScatterSpeedMax: 8.5,
  dropPickupDelaySec: 0.55,
  pickupRadius: 1.55,
  oilLastsSec: 14,
  oilSlowDurationSec: 0.9,
  oilSlowFactor: 0.58,
  tpSlowDurationSec: 1.0,
  tpSlowFactor: 0.68,
  flourSlowDurationSec: 1.5,
  flourSlowFactor: 0.72,
  flourCloudDurationSec: 2.2,
  vacuumDurationSec: 3.0,
  vacuumRadius: 5.5,
});

export const SURFACE = Object.freeze({
  iceGripFactor: 0.75,
  iceDriftChargeBonus: 1.2,
  conveyorBoostSpeed: 3.0,
});

export const MULTIPLIER = Object.freeze({
  firstAcross: 5.0,
  trailingStart: 3.0,
  decayPerSec: 0.5,
  floor: 1.0,
  gateCloseSec: 30.0,
});

export const EXPRESS_LANE = Object.freeze({
  maxLoad: 8,
  barrierSlowDurationSec: 0.8,
  barrierSpeedFactor: 0.45,
  barrierShove: 9, // m/s back towards the road
});

// A heavy cart at speed goes through the gate and the stock behind it, and leaves a flat road for everybody.
export const SMASH = Object.freeze({
  minLoad: 14,
  minSpeed: 15,
  sideReach: 2.2, // metres beside the gate that still count as a hit
  speedKept: 0.9, // the crash costs the one who does it
  fizz: 1, // boosts it shakes into their bottle
  padSec: 0.9, // the arrow pad at the end of an open lane
  padSpeed: 7,
  rivalsFromLap: 2, // the player gets the first lap to find out
});

// The jump in the lane, in metres from the gate on. A cart at leastSpeed or faster always clears the pile.
export const RAMP = Object.freeze({
  behindGate: 2,
  length: 9,
  rise: 1.7,
  flight: 22,
  arch: 2.2, // how far the middle of the flight rises above the straight line down
  leastSpeed: 20,
  beltPull: 45, // m/s² the ramp gives a cart that is slower than that
  sideRoom: 1.5, // metres beside the middle of the lane, so that a cart stays over the pile
  stuntRoom: 6, // too close to the landing to start a stunt
  landing: { boostSec: 0.6, boostSpeed: 6 },
  stuntLanding: { boostSec: 1.0, boostSpeed: 8 },
});

export const CAMERA = Object.freeze({
  chaseBack: 6.4, // standing still; the camera moves in as the lens opens, so the cart keeps its size
  chaseHeight: 3.45,
  chaseLookAhead: 9.0,
  lookHeight: 0.1,
  riseWithJump: 0.55, // share of a cart's height the camera and its aim go up with it
  lookUpInJump: 0.7,
  boostPullBack: 1.0,
  yawPerSec: 9,
  lookIntoBendSec: 0.16,
  baseFov: 58,
  topSpeedFov: 70,
  boostFov: 81,
  calmFov: 66,
  fullBoost: 9, // m/s of boost that opens the lens all the way
  speedBuzz: 0.012,
  jolt: 0.3,
  jumpMetres: 3,
  glidePerSec: 4.5,
  driftLateralShift: 0.7,
  tallStackHeightBonus: 0.35,
  tallStackThreshold: 12,
  gridBack: 11.2,
  gridHeight: 6.7,
  gridRight: 2.5,
  finishFront: 7.6,
  finishTooNear: 4.2,
  finishHeight: 2.5,
  finishFov: 57,
  finishOpenAisleYaw: 0.42,
});
