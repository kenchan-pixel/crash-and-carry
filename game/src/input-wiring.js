// Browser keyboard, pointer, wheel, visibility, and resize bindings for CRASH & CARRY.

export function bindRaceInputs(ctx, session) {
  const { audio, controls, ui, receipt, resumeCount, canvas } = ctx;

  window.addEventListener('keydown', (e) => {
    audio.unlock();
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const control = controls.controlOf(e.code);
    if (ctx.replayReq) {
      if (control === 'restart' || control === 'pause') session.leaveReplay();
      return;
    }
    const isRacingOrCounting = session.isRaceRunning() || resumeCount.isRunning();
    if (control && isRacingOrCounting) {
      e.preventDefault();
      controls.keyDown(e.code);
    }
    if (e.code === 'Escape' && ctx.currentRaceMode === 'first-day' && isRacingOrCounting) {
      return session.returnToTitle();
    }
    if (!control || e.repeat) return;
    if (session.isRaceRunning()) controls.tap(control);
    if (control === 'horn' && session.isRaceRunning()) session.honk();
    if (control === 'pause') session.pauseRace();
    if (control === 'restart') {
      if (isRacingOrCounting) session.startFreshRace(ctx.currentSeed);
      else if (receipt.isVisible() && !ui.isModalOpen()) session.continueFromReceipt();
    }
  });

  window.addEventListener('keyup', (e) => controls.keyUp(e.code));
  window.addEventListener('blur', () => {
    controls.letGo();
  });
  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (e.button === 0 && !ctx.isTouchDevice && ctx.sim && ctx.sim.state.phase === 'racing' && !ctx.paused && !ui.isModalOpen()) {
      controls.tap('throw');
    }
  });
  window.addEventListener('wheel', (e) => {
    if (session.isRaceRunning()) controls.swapWithWheel(e);
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      controls.letGo();
      if (ctx.sim && (ctx.sim.state.phase === 'racing' || ctx.sim.state.phase === 'grid')) {
        session.pauseRace();
      }
    }
  });

  window.addEventListener('resize', () => session.applyRendererSettings(ui.getSettings()));
}
