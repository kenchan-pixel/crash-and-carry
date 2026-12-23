// Static single-frame ?replay=... boot path for deterministic screenshot captures.

import { createRaceSimulation } from './race-rules.js';
import { getBasketLoad } from './cart-load.js';
import { playReplay } from './shot-replays.js';
import { SIM } from './physics-tuning.js';

export function runReplayMode(ctx, session) {
  const { replayReq, stage, ui, hud, chaseCamera, lapClock, receipt, renderer, scene, camera } = ctx;
  session.openDepartment(replayReq.circuitId, replayReq.reverse);
  ctx.currentRaceMode = replayReq.rules;
  ctx.sim = createRaceSimulation(ctx.circuit, {
    seed: replayReq.seed,
    startInTitle: false,
    houseRules: session.houseRulesFor(ctx.currentRaceMode),
  });
  stage.setTheField(ctx.sim, { chromePaint: false });
  ui.hideMenus();
  hud.show();
  chaseCamera.snapTo('grid', ctx.sim.state.player, ctx.circuit);
  const showReplayTick = (events, dt) => {
    if (events.length > 0) session.handleRaceEvents(events);
    session.showRace(dt, events);
    session.refreshHud(dt); // tick by tick, so that a notice stays up for as long as it does in play
    chaseCamera.update(session.getCameraMode(false), ctx.sim.state.player, ctx.circuit, dt);
  };
  playReplay(ctx.sim, replayReq, {
    onVisibleTick: showReplayTick,
    onHiddenTick: (events) => {
      if (events.some((ev) => ev.type === 'lap-advance' && ev.isPlayer)) lapClock.crossLine(ctx.sim.state.raceElapsedSec);
    },
  });
  if (ctx.sim.state.phase === 'finished') {
    for (let i = 0; i < 330; i++) {
      receipt.update(SIM.fixedDt);
      showReplayTick([], SIM.fixedDt);
    }
  }
  session.refreshHud();
  renderer.render(scene, camera);

  window.__CRASH_CARRY_DEBUG__ = () => ({
    phase: ctx.sim.state.phase,
    tick: ctx.sim.state.tick,
    lap: ctx.sim.state.player.lap,
    rank: ctx.sim.state.player.liveRank,
    load: getBasketLoad(ctx.sim.state.player.basket),
    totalDue: ctx.sim.state.player.finalTotalDue,
    driftTier: ctx.sim.state.player.drift.tier,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  });
}
