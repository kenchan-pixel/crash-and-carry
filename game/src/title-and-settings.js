import { createCupState, sanitizeCupState, CUP_SCHEDULE } from './cup-progress.js';
import { createEmptyAlbum, sanitizeAlbum, getAlbumSummary } from './goods-album.js';

const SETTINGS_KEY = 'crash_and_carry_settings_v1';
const PROGRESS_KEY = 'crash_and_carry_progress_v1';

const QUICK_TRACKS = Object.freeze([
  Object.freeze({ id: 'fresh-hall', label: 'FRESH HALL' }),
  Object.freeze({ id: 'frozen-vault', label: 'FROZEN VAULT' }),
  Object.freeze({ id: 'loading-bay', label: 'LOADING BAY' }),
  Object.freeze({ id: 'closing-bell', label: 'CLOSING BELL' }),
]);

const DEFAULT_SETTINGS = Object.freeze({
  musicVolume: 0.55,
  sfxVolume: 0.8,
  announceVolume: 0.85,
  reducedMotion: false,
  quality: 'high',
  autoPush: false,
});

const DEFAULT_UPGRADES = Object.freeze({
  wheels: 0,
  basket: 0,
  sneakers: 0,
  gloves: 0,
});

const DEFAULT_PROGRESS = Object.freeze({
  bestTotalDue: 0,
  racesCompleted: 0,
  wins: 0,
  totalStamps: 0,
  spentStamps: 0,
  upgrades: DEFAULT_UPGRADES,
  cup: createCupState(),
  album: createEmptyAlbum(),
});

function clamp01(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

function clampUpgradeLevel(val) {
  const n = Math.floor(Number(val) || 0);
  return Math.max(0, Math.min(3, n));
}

function sanitizeUpgrades(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    wheels: clampUpgradeLevel(src.wheels),
    basket: clampUpgradeLevel(src.basket),
    sneakers: clampUpgradeLevel(src.sneakers),
    gloves: clampUpgradeLevel(src.gloves),
  };
}

function sanitizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const quality = src.quality === 'low' || src.quality === 'medium' || src.quality === 'high' ? src.quality : 'high';
  return {
    musicVolume: clamp01(src.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clamp01(src.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    announceVolume: clamp01(src.announceVolume, DEFAULT_SETTINGS.announceVolume),
    reducedMotion: Boolean(src.reducedMotion),
    quality,
    autoPush: Boolean(src.autoPush),
  };
}

function sanitizeProgress(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    bestTotalDue: Math.max(0, Math.round(Number(src.bestTotalDue) || 0)),
    racesCompleted: Math.max(0, Math.round(Number(src.racesCompleted) || 0)),
    wins: Math.max(0, Math.round(Number(src.wins) || 0)),
    totalStamps: Math.max(0, Math.round(Number(src.totalStamps) || 0)),
    spentStamps: Math.max(0, Math.round(Number(src.spentStamps) || 0)),
    upgrades: sanitizeUpgrades(src.upgrades),
    cup: sanitizeCupState(src.cup),
    album: sanitizeAlbum(src.album),
  };
}

function cloneProgress(p) {
  return {
    ...p,
    upgrades: { ...p.upgrades },
    cup: sanitizeCupState(p.cup),
    album: sanitizeAlbum(p.album),
  };
}

export function createTitleAndSettings({ titleRoot, pauseRoot, settingsRoot, callbacks = {} }) {
  let storageBlocked = false;
  const memoryStore = Object.create(null);

  function safeRead(key) {
    if (storageBlocked) {
      return memoryStore[key] || null;
    }
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : (memoryStore[key] || null);
    } catch {
      storageBlocked = true;
      return memoryStore[key] || null;
    }
  }

  function safeWrite(key, value) {
    memoryStore[key] = value;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      storageBlocked = true;
    }
  }

  let settings = sanitizeSettings(safeRead(SETTINGS_KEY));
  let progress = sanitizeProgress(safeRead(PROGRESS_KEY));
  let titleVisible = false;
  let pauseVisible = false;
  let settingsVisible = false;
  let settingsMode = 'settings';
  let returnTarget = 'none';
  let selectedCircuit = 'fresh-hall';
  let selectedReverse = false;
  let currentSaveNote = null;

  const applyBodyPrefs = () => {
    if (document.body) document.body.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
  };

  const getSettings = () => ({ ...settings });

  function updateSetting(patch) {
    settings = sanitizeSettings({ ...settings, ...patch });
    safeWrite(SETTINGS_KEY, settings);
    applyBodyPrefs();
    callbacks.onSettingsChange?.(getSettings());
  }

  function loadProgress() {
    progress = sanitizeProgress(safeRead(PROGRESS_KEY) || progress);
    return cloneProgress(progress);
  }

  function saveProgress(patch = {}) {
    const cur = loadProgress();
    const mergedUpgrades =
      patch.upgrades && typeof patch.upgrades === 'object'
        ? { ...cur.upgrades, ...patch.upgrades }
        : cur.upgrades;
    const nextCup = patch.cup !== undefined ? sanitizeCupState(patch.cup) : cur.cup;
    const nextAlbum = patch.album !== undefined ? sanitizeAlbum(patch.album) : cur.album;
    const next = sanitizeProgress({
      ...cur,
      ...patch,
      upgrades: mergedUpgrades,
      cup: nextCup,
      album: nextAlbum,
      bestTotalDue: Math.max(cur.bestTotalDue, Number(patch.bestTotalDue) || 0),
    });
    progress = next;
    safeWrite(PROGRESS_KEY, next);
    return cloneProgress(next);
  }

  function getQuickRaceOpts() {
    return {
      mode: 'quick',
      circuitId: selectedCircuit,
      reverse: selectedReverse,
    };
  }

  function renderTitle(saveNote) {
    if (saveNote !== undefined) currentSaveNote = saveNote;
    const p = loadProgress();
    const cupInProgress = Boolean(p.cup.active && !p.cup.finished);
    const cupRaceNum = Math.min(CUP_SCHEDULE.length, Math.max(1, (p.cup.raceIndex || 0) + 1));
    const albumSummary = getAlbumSummary(p.album);

    const trackPillsHtml = QUICK_TRACKS.map(
      (t) => `<button type="button" class="track-pill${selectedCircuit === t.id ? ' is-active' : ''}" data-circuit="${t.id}" aria-pressed="${selectedCircuit === t.id}">${t.label}</button>`
    ).join('');

    const cupButtonsHtml = cupInProgress
      ? `<div class="menu-row-cup">
          <button type="button" class="print-btn print-btn--teal" data-action="cup">CONTINUE CUP (RACE ${cupRaceNum}/${CUP_SCHEDULE.length})</button>
          <button type="button" class="print-btn print-btn--compact" data-action="new-cup">NEW CUP</button>
        </div>`
      : `<button type="button" class="print-btn print-btn--teal" data-action="cup">START 5-RACE CUP</button>`;

    titleRoot.innerHTML = `
      <section class="title-screen" aria-label="TITLE SCREEN">
        <div class="circular-card circular-card--title">
          <div class="title-kicker">1978 SUPERMARKET WEEKLY SPECIAL</div>
          <h1 class="title-logo">CRASH &amp;<br>CARRY</h1>
          <div class="title-sub">BUY ONE, GET WRECKED</div>
          <div class="title-meta" data-ref="meta"></div>
          <div class="track-picker" role="group" aria-label="QUICK RACE AISLE SELECTOR">
            <div class="track-picker-head">
              <span>QUICK RACE AISLE</span>
              <button type="button" class="track-pill track-pill--rev${selectedReverse ? ' is-active' : ''}" data-action="toggle-reverse" aria-pressed="${selectedReverse}">REV${selectedReverse ? ' ON' : ''}</button>
            </div>
            <div class="track-picker-pills">${trackPillsHtml}</div>
          </div>
          <div class="menu-stack" role="menu">
            <button type="button" class="print-btn print-btn--primary" data-action="play">PLAY QUICK RACE</button>
            ${cupButtonsHtml}
            <button type="button" class="print-btn print-btn--mustard print-btn--compact" data-action="album">GOODS ALBUM (${albumSummary.unlockedCount}/${albumSummary.totalCount})</button>
            <div class="menu-row-split">
              <button type="button" class="print-btn print-btn--compact" data-action="settings">CONTROLS &amp; SETTINGS</button>
              <button type="button" class="print-btn print-btn--compact" data-action="credits">CREDITS</button>
            </div>
          </div>
        </div>
      </section>`;

    const meta = titleRoot.querySelector('[data-ref="meta"]');
    const addPill = (text, warn = false) => {
      const span = document.createElement('span');
      span.className = warn ? 'meta-pill meta-pill--warn' : 'meta-pill';
      span.textContent = text;
      meta.appendChild(span);
    };
    if (currentSaveNote) addPill(String(currentSaveNote), true);
    else if (storageBlocked) addPill('THIS VISIT ONLY', true);
    if (p.bestTotalDue > 0) addPill(`BEST $${p.bestTotalDue}`);
    if (p.totalStamps > 0) addPill(`STAMPS ${p.totalStamps}`);
    if (albumSummary.unlockedCount > 0) addPill(`ALBUM ${albumSummary.unlockedCount}/${albumSummary.totalCount}`);
    meta.hidden = meta.childElementCount === 0;

    titleRoot.querySelectorAll('[data-circuit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCircuit = btn.dataset.circuit;
        renderTitle();
        titleRoot.querySelector(`[data-circuit="${selectedCircuit}"]`)?.focus();
      });
    });

    titleRoot.querySelector('[data-action="toggle-reverse"]').addEventListener('click', () => {
      selectedReverse = !selectedReverse;
      renderTitle();
      titleRoot.querySelector('[data-action="toggle-reverse"]')?.focus();
    });

    titleRoot.querySelector('[data-action="play"]').addEventListener('click', () => {
      hideTitle();
      callbacks.onPlayRace?.(getQuickRaceOpts());
    });

    titleRoot.querySelector('[data-action="cup"]').addEventListener('click', () => {
      hideTitle();
      callbacks.onPlayCup?.({ mode: 'cup' });
    });

    const newCupBtn = titleRoot.querySelector('[data-action="new-cup"]');
    if (newCupBtn) {
      newCupBtn.addEventListener('click', () => {
        saveProgress({ cup: createCupState() });
        hideTitle();
        callbacks.onPlayCup?.({ mode: 'cup', reset: true });
      });
    }

    titleRoot.querySelector('[data-action="album"]').addEventListener('click', () => {
      returnTarget = 'title';
      settingsMode = 'album';
      showSettings();
    });

    titleRoot.querySelector('[data-action="settings"]').addEventListener('click', () => {
      returnTarget = 'title';
      settingsMode = 'settings';
      showSettings();
    });

    titleRoot.querySelector('[data-action="credits"]').addEventListener('click', () => {
      returnTarget = 'title';
      settingsMode = 'credits';
      showSettings();
    });
  }

  function renderPause() {
    pauseRoot.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-label="PAUSED">
        <div class="circular-card modal-card">
          <div class="modal-banner modal-banner--pause">AISLE PAUSED</div>
          <div class="menu-stack">
            <button type="button" class="print-btn print-btn--primary" data-action="resume">RESUME RACE [ESC]</button>
            <button type="button" class="print-btn" data-action="restart">INSTANT RESTART [R]</button>
            <button type="button" class="print-btn" data-action="settings">CONTROLS &amp; SETTINGS</button>
            <button type="button" class="print-btn print-btn--teal" data-action="menu">MAIN MENU</button>
          </div>
        </div>
      </div>`;

    pauseRoot.querySelector('[data-action="resume"]').addEventListener('click', () => { hidePause(); callbacks.onResume?.(); });
    pauseRoot.querySelector('[data-action="restart"]').addEventListener('click', () => { hidePause(); callbacks.onRestart?.(); });
    pauseRoot.querySelector('[data-action="settings"]').addEventListener('click', () => {
      returnTarget = 'pause';
      settingsMode = 'settings';
      showSettings();
    });
    pauseRoot.querySelector('[data-action="menu"]').addEventListener('click', () => { hidePause(); callbacks.onMainMenu?.(); });
  }

  function renderSettingsModal() {
    if (settingsMode === 'album') {
      const p = loadProgress();
      const summary = getAlbumSummary(p.album);
      const milestonesHtml = summary.milestones
        .map(
          (m) =>
            `<div class="album-milestone${m.unlocked ? ' is-unlocked' : ''}">${m.at} CARDS · ${m.label}</div>`
        )
        .join('');
      const cardsHtml = summary.entries
        .map(
          (e) => `
          <div class="album-card">
            <div class="album-card-head">
              <span class="album-card-name">${e.label}</span>
              <span class="album-card-meta">$${e.price} · WT ${e.weight}</span>
            </div>
            <div class="album-stamps">
              <span class="album-stamp${e.normal ? ' is-unlocked' : ''}">GOT</span>
              <span class="album-stamp${e.golden ? ' is-unlocked is-gold' : ''}">2× GOLD</span>
              <span class="album-stamp${e.hit ? ' is-unlocked is-used' : ''}">USED</span>
            </div>
          </div>`
        )
        .join('');

      settingsRoot.innerHTML = `
        <div class="modal-backdrop" role="dialog" aria-label="GOODS ALBUM">
          <div class="circular-card modal-card modal-card--album">
            <div class="modal-banner modal-banner--album">GOODS ALBUM · ${summary.unlockedCount} / ${summary.totalCount} CARDS</div>
            <div class="album-milestones">${milestonesHtml}</div>
            <div class="album-grid">${cardsHtml}</div>
            <button type="button" class="print-btn print-btn--primary" data-action="back">BACK</button>
          </div>
        </div>`;
      settingsRoot.querySelector('[data-action="back"]').addEventListener('click', hideSettings);
      return;
    }

    if (settingsMode === 'credits') {
      settingsRoot.innerHTML = `
        <div class="modal-backdrop" role="dialog" aria-label="CREDITS">
          <div class="circular-card modal-card">
            <div class="modal-banner">STORE CREDITS &amp; LICENSES</div>
            <div class="credits-list">
              <div class="credits-item">CRASH &amp; CARRY: BUY ONE, GET WRECKED — 100% OFFLINE BUILD</div>
              <div class="credits-item">THREE.JS 3D ENGINE — MIT LICENSE</div>
              <div class="credits-item">BOWLBY ONE — SIL OPEN FONT LICENSE 1.1</div>
              <div class="credits-item">BARLOW CONDENSED (700/800) — SIL OPEN FONT LICENSE 1.1</div>
              <div class="credits-item">IBM PLEX MONO (600) — SIL OPEN FONT LICENSE 1.1</div>
              <div class="credits-item">SYNTH AUDIO — PROCEDURAL WEB AUDIO API (ZERO SAMPLES)</div>
            </div>
            <button type="button" class="print-btn print-btn--primary" data-action="back">BACK</button>
          </div>
        </div>`;
      settingsRoot.querySelector('[data-action="back"]').addEventListener('click', hideSettings);
      return;
    }

    const pct = (v) => `${Math.round(v * 100)}%`;
    settingsRoot.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-label="CONTROLS AND SETTINGS">
        <div class="circular-card modal-card">
          <div class="modal-banner">CONTROLS &amp; SETTINGS</div>
          <div class="controls-grid">
            <div>W / UP : GAS</div><div>S / DOWN : BRAKE / REV</div>
            <div>A / D / ARROWS : STEER</div><div>W (BEAT) + SPACE : PUSH START</div>
            <div>SPACE / SHIFT : DRIFT BOOST</div><div>E / F / CLICK : THROW ITEM</div>
            <div>R : RESTART</div><div>ESC : PAUSE / BACK</div>
          </div>
          <div class="setting-row"><label for="opt-music">MUSIC VOLUME</label><input id="opt-music" type="range" min="0" max="1" step="0.05" value="${settings.musicVolume}"><span class="setting-val" data-val="music">${pct(settings.musicVolume)}</span></div>
          <div class="setting-row"><label for="opt-sfx">SFX VOLUME</label><input id="opt-sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}"><span class="setting-val" data-val="sfx">${pct(settings.sfxVolume)}</span></div>
          <div class="setting-row"><label for="opt-ann">PA ANNOUNCE</label><input id="opt-ann" type="range" min="0" max="1" step="0.05" value="${settings.announceVolume}"><span class="setting-val" data-val="ann">${pct(settings.announceVolume)}</span></div>
          <div class="setting-row">
            <span>VISUAL QUALITY</span>
            <div class="chip-group">
              ${['low', 'medium', 'high'].map((q) => `<button type="button" class="opt-chip${settings.quality === q ? ' is-active' : ''}" data-quality="${q}">${q}</button>`).join('')}
            </div>
          </div>
          <div class="setting-row"><span>REDUCED MOTION</span><button type="button" class="opt-chip${settings.reducedMotion ? ' is-active' : ''}" data-toggle="reducedMotion">${settings.reducedMotion ? 'ON' : 'OFF'}</button></div>
          <div class="setting-row"><span>AUTO PUSH-START</span><button type="button" class="opt-chip${settings.autoPush ? ' is-active' : ''}" data-toggle="autoPush">${settings.autoPush ? 'ON' : 'OFF'}</button></div>
          <button type="button" class="print-btn print-btn--primary" data-action="back">BACK</button>
        </div>
      </div>`;

    [['opt-music', 'musicVolume', 'music'], ['opt-sfx', 'sfxVolume', 'sfx'], ['opt-ann', 'announceVolume', 'ann']].forEach(([id, key, valKey]) => {
      const input = settingsRoot.querySelector(`#${id}`);
      const label = settingsRoot.querySelector(`[data-val="${valKey}"]`);
      input.addEventListener('input', () => {
        const num = Number(input.value);
        updateSetting({ [key]: num });
        label.textContent = pct(num);
      });
    });
    settingsRoot.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => { updateSetting({ quality: btn.dataset.quality }); renderSettingsModal(); });
    });
    settingsRoot.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => { const k = btn.dataset.toggle; updateSetting({ [k]: !settings[k] }); renderSettingsModal(); });
    });
    settingsRoot.querySelector('[data-action="back"]').addEventListener('click', hideSettings);
  }

  const focusFirst = (root) => (root?.querySelector('[data-action="play"]') || root?.querySelector('button'))?.focus();
  function moveFocus(root, delta) {
    const btns = Array.from(root.querySelectorAll('button'));
    if (!btns.length) return;
    const idx = btns.indexOf(document.activeElement);
    btns[idx < 0 ? 0 : (idx + delta + btns.length) % btns.length].focus();
  }

  window.addEventListener('keydown', (e) => {
    if (settingsVisible) {
      if (e.repeat) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); hideSettings(); }
      return;
    }
    if (pauseVisible) {
      if (e.code === 'Escape') {
        if (e.repeat) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        hidePause();
        callbacks.onResume?.();
      } else if (e.code === 'KeyR') {
        if (e.repeat) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        hidePause();
        callbacks.onRestart?.();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); moveFocus(pauseRoot, 1); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); moveFocus(pauseRoot, -1); }
      return;
    }
    if (titleVisible) {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); moveFocus(titleRoot, 1); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); moveFocus(titleRoot, -1); }
      else if (!e.repeat && (e.code === 'Enter' || e.code === 'Space') && !titleRoot.contains(document.activeElement)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        hideTitle();
        callbacks.onPlayRace?.(getQuickRaceOpts());
      }
    }
  });

  applyBodyPrefs();

  function showTitle(saveNote) {
    hidePause();
    hideSettings();
    renderTitle(saveNote);
    titleRoot.hidden = false;
    titleVisible = true;
    focusFirst(titleRoot);
  }
  function hideTitle() { titleRoot.hidden = true; titleVisible = false; }
  function showPause() {
    hideSettings();
    renderPause();
    pauseRoot.hidden = false;
    pauseVisible = true;
    focusFirst(pauseRoot);
  }
  function hidePause() { pauseRoot.hidden = true; pauseVisible = false; }
  function showSettings() {
    renderSettingsModal();
    settingsRoot.hidden = false;
    settingsVisible = true;
    focusFirst(settingsRoot);
  }
  function hideSettings() {
    settingsRoot.hidden = true;
    settingsVisible = false;
    settingsMode = 'settings';
    if (returnTarget === 'pause' && pauseVisible) focusFirst(pauseRoot);
    else if (returnTarget === 'title' && titleVisible) focusFirst(titleRoot);
    returnTarget = 'none';
  }
  const isModalOpen = () => Boolean(titleVisible || pauseVisible || settingsVisible);

  return {
    showTitle, hideTitle, showPause, hidePause, showSettings, hideSettings,
    getSettings, loadProgress, saveProgress, isModalOpen,
  };
}
