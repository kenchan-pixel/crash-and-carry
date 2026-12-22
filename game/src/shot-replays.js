// Deterministic input recorder & replay scenarios for real-render browser testing and screenshots.
// Runs the exact same race simulation and HUD with recorded/scripted player inputs.

import { SIM } from './tuning.js';
import { getBasketLoad, getGoodPrice } from './cart-load.js';

export function createInputRecorder() {
  const frames = [];
  return {
    record(tick, input) {
      frames.push({
        tick,
        throttle: input.throttle,
        brake: input.brake,
        steer: input.steer,
        drift: input.drift,
        useItem: input.useItem,
      });
    },
    getFrames() {
      return frames;
    },
  };
}

// Built-in deterministic replay scripts (pure player inputs — never cheats physics or fakes HUD)
export function createScriptedInputProvider(mode) {
  let thrownMelon = false;

  return function getInput(sim) {
    const state = sim.state;
    const p = state.player;
    const circuit = state.circuit;

    if (mode === 'grid') {
      return { throttle: 0, brake: 0, steer: 0, drift: false, useItem: false };
    }

    const load = getBasketLoad(p.basket);
    const lookAhead = 14 + p.speed * 0.28;
    const fwdX = Math.sin(p.heading);
    const fwdZ = Math.cos(p.heading);

    // Lightweight EXPRESS shortcut run: grab 1 melon/soda, stay <=8 load, dive inside EXPRESS gate, bowl melon!
    if (mode === 'express') {
      const lane = circuit.expressLane;
      const inExpressWindow =
        p.trackS > circuit.spline.wrapS(lane.startS - 28) &&
        p.trackS < lane.endS;

      if (inExpressWindow && load <= 8) {
        const dEntry = Math.hypot(p.x - lane.entryPos.x, p.z - lane.entryPos.z);
        const dMid = Math.hypot(p.x - lane.midPos.x, p.z - lane.midPos.z);
        const wp =
          dEntry > 7 && p.trackS < lane.startS + 16
            ? lane.entryPos
            : dMid > 6 && p.trackS < (lane.startS + lane.endS) * 0.55
              ? lane.midPos
              : lane.exitPos;
        const dh = Math.atan2(wp.x - p.x, wp.z - p.z);
        let err = dh - p.heading;
        while (err > Math.PI) err -= Math.PI * 2;
        while (err < -Math.PI) err += Math.PI * 2;
        const steer = Math.max(-1, Math.min(1, -err * 2.4));

        let useItem = false;
        const top = p.basket.items[p.basket.items.length - 1];
        if (!thrownMelon && top && top.goodId === 'watermelon') {
          useItem = true;
          thrownMelon = true;
        }
        return { throttle: 1, brake: 0, steer, drift: false, useItem };
      }

      // Grab 1 watermelon before EXPRESS if under 4 load
      let targetPt = circuit.spline.pointAt(p.trackS + lookAhead, 2.2);
      if (load < 4) {
        let bestD = 26;
        for (const item of state.stock.items) {
          if (item.taken || item.goodId !== 'watermelon') continue;
          const dx = item.x - p.x;
          const dz = item.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d < bestD && (dx * fwdX + dz * fwdZ) / (d || 1) > 0.35) {
            bestD = d;
            targetPt = { x: item.x, z: item.z };
          }
        }
      }
      const dh = Math.atan2(targetPt.x - p.x, targetPt.z - p.z);
      let err = dh - p.heading;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      return {
        throttle: 1,
        brake: 0,
        steer: Math.max(-1, Math.min(1, -err * 2.2)),
        drift: Math.abs(err) > 0.36 && p.speed > 13.5,
        useItem: false,
      };
    }

    // Cover & Finish modes: actively scoop high-value goods until stacked (load >= 14), drift corners cleanly!
    const desiredLoad = mode === 'cover' ? 16 : 15;
    let targetPt = circuit.spline.pointAt(p.trackS + lookAhead, mode === 'cover' ? -1.4 : -0.8);

    if (load < desiredLoad) {
      let bestScore = -Infinity;
      for (const item of state.stock.items) {
        if (item.taken) continue;
        const dx = item.x - p.x;
        const dz = item.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 30 || d < 0.4) continue;
        const dot = (dx * fwdX + dz * fwdZ) / d;
        if (dot < 0.4) continue;
        const score = (getGoodPrice(item) + 18) / (d + 3.5);
        if (score > bestScore) {
          bestScore = score;
          targetPt = { x: item.x, z: item.z };
        }
      }
    }

    const desiredHeading = Math.atan2(targetPt.x - p.x, targetPt.z - p.z);
    let err = desiredHeading - p.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;

    const steer = Math.max(-1, Math.min(1, -err * 2.2));
    const drift = Math.abs(err) > 0.30 && p.speed > 12.5;
    const top = p.basket.items[p.basket.items.length - 1];
    // Use soda boost if behind on finish run to take 1ST across!
    const useItem = mode === 'finish' && top?.goodId === 'soda' && p.liveRank > 1 && p.drift.boostTimer <= 0;

    return { throttle: 1, brake: 0, steer, drift, useItem };
  };
}

export function parseReplayQuery(search = '') {
  const params = new URLSearchParams(search);
  const replay = params.get('replay');
  const seed = Number(params.get('seed') ?? 1977);
  const ticks = Number(params.get('ticks') ?? 0);
  const circuitId = params.get('circuit') || 'fresh-hall';
  const reverse = params.get('reverse') === '1' || params.get('reverse') === 'true';
  if (!replay) return null;
  return {
    mode: replay,
    circuitId,
    reverse,
    seed: Number.isFinite(seed) ? seed : 1977,
    targetTicks: Number.isFinite(ticks) && ticks > 0 ? ticks : null,
  };
}

export function advanceSimulationToReplayTarget(sim, mode, explicitTicks = null) {
  const provider = createScriptedInputProvider(mode);
  if (mode === 'grid') {
    // Advance past countdown into active Push-Start Step 3 of 4 so all 8 shoppers are visibly pushing carts!
    sim.startRace();
    const steps = explicitTicks ?? 192;
    for (let i = 0; i < steps; i++) {
      const p = sim.state.player;
      const isHop = p.push.stepIndex === p.push.totalSteps - 1;
      const onBeat = p.push.mode === 'pushing' && Math.abs(p.push.beatTimer) < 0.035;
      sim.step(
        {
          throttle: 1,
          brake: 0,
          steer: 0,
          drift: false,
          useItem: false,
          pushTap: !isHop && onBeat,
          hopTap: isHop && onBeat,
        },
        SIM.fixedDt
      );
    }
    return;
  }

  sim.startRace();
  const maxTicks = explicitTicks ?? (mode === 'finish' ? 9200 : mode === 'express' ? 2400 : 2800);

  for (let t = 0; t < maxTicks; t++) {
    const baseInput = provider(sim);
    const p = sim.state.player;
    const isHop = p.push.stepIndex === p.push.totalSteps - 1;
    const onBeat = p.push.mode === 'pushing' && Math.abs(p.push.beatTimer) < 0.035;
    const input = {
      ...baseInput,
      pushTap: !isHop && onBeat,
      hopTap: isHop && onBeat,
    };
    sim.step(input, SIM.fixedDt);
    const sFrac = p.trackS / sim.state.circuit.totalLength;

    if (mode === 'finish' && sim.state.phase === 'finished') {
      break;
    }
    if (!explicitTicks && mode === 'cover') {
      // Capture an overflowing basket actively drifting through a bend with rivals cleanly ahead (no bumper overlap!)
      const load = getBasketLoad(p.basket);
      let nearbyRivals = 0;
      let tooClose = false;
      for (const r of sim.state.racers) {
        if (r.isPlayer) continue;
        const d = Math.hypot(r.x - p.x, r.z - p.z);
        if (d < 4.4) tooClose = true;
        if (d >= 4.4 && d < 28) nearbyRivals += 1;
      }
      if (!tooClose && load >= 12 && p.drift.active && nearbyRivals >= 1 && t > 520) {
        break;
      }
      if (!tooClose && t > 1420 && load >= 12 && nearbyRivals >= 1) {
        break;
      }
    }
    if (!explicitTicks && mode === 'express') {
      // Capture lightweight cart right at the EXPRESS green gate / mustard lane!
      const gate = sim.state.circuit.expressLane.gatePos;
      const dGate = Math.hypot(p.x - gate.x, p.z - gate.z);
      if (t > 320 && dGate < 9.5 && getBasketLoad(p.basket) <= 8) {
        break;
      }
      if (p.lap >= 2 && sFrac > 0.13 && sFrac < 0.24 && getBasketLoad(p.basket) <= 8) {
        break;
      }
    }
  }
}
