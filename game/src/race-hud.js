import { PALETTE } from './tuning.js';

function formatRank(rank) {
  const n = Math.max(1, Math.round(Number(rank) || 1));
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}TH`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}ST`;
  if (mod10 === 2) return `${n}ND`;
  if (mod10 === 3) return `${n}RD`;
  return `${n}TH`;
}

function formatMultiplier(mult) {
  const m = Number.isFinite(mult) ? mult : 1;
  const rounded = Math.round(m * 10) / 10;
  return Number.isInteger(rounded) ? `×${rounded}` : `×${rounded.toFixed(1)}`;
}

function formatShoppingList(list) {
  if (!list) return { text: 'LIST 0/0', done: false, visible: false };
  if (typeof list === 'string') return { text: list, done: false, visible: true };
  if (Array.isArray(list)) {
    const total = list.length;
    const doneCount = list.filter((entry) => entry && entry.done).length;
    const labels = list.map((entry) => `${entry.done ? '✓' : '·'}${entry.shortLabel || entry.label || 'ITEM'}`);
    return {
      text: total > 0 ? `LIST ${doneCount}/${total} ${labels.join(' ')}` : 'LIST',
      done: total > 0 && doneCount >= total,
      visible: total > 0,
    };
  }
  const items = Array.isArray(list.items) ? list.items : [];
  const total = items.length || Number(list.total) || 0;
  const doneCount = Number.isFinite(list.completed)
    ? list.completed
    : items.filter((entry) => entry && entry.done).length;
  const labelText = items.length
    ? ` ${items.map((entry) => `${entry.done ? '✓' : '·'}${entry.shortLabel || entry.label || 'ITEM'}`).join(' ')}`
    : '';
  return {
    text: `LIST ${doneCount}/${total}${labelText}`,
    done: Boolean(list.done) || (total > 0 && doneCount >= total),
    visible: total > 0,
  };
}

export function createRaceHud(container) {
  if (!container) throw new Error('createRaceHud requires a container element');

  container.innerHTML = `
    <header class="hud-top" aria-label="RACE STATUS">
      <div class="hud-top-group">
        <div class="price-chip price-chip--lap" data-ref="lap">LAP 1/3</div>
        <div class="price-chip price-chip--rank" data-ref="rank">1ST</div>
        <div class="price-chip price-chip--track" data-ref="track">FRESH HALL</div>
        <div class="price-chip price-chip--gap" data-ref="gap">--</div>
      </div>
      <div class="hud-top-group hud-shop-list">
        <div class="price-chip price-chip--shop" data-ref="shopList" hidden>LIST 0/0</div>
      </div>
    </header>

    <div class="hud-toast" data-ref="toast" hidden role="status" aria-live="polite">
      <div class="hud-toast-title" data-ref="toastTitle"></div>
      <div class="hud-toast-sub" data-ref="toastSub"></div>
    </div>

    <div class="hud-countdown" data-ref="countdown" hidden></div>
    <div class="hud-first-tip" data-ref="firstTip" hidden></div>

    <div class="hud-push-prompt" data-ref="pushPrompt" hidden role="status" aria-live="polite">
      <div class="push-torn push-torn--top" aria-hidden="true"></div>
      <div class="push-inner">
        <div class="push-head">
          <span class="push-headline" data-ref="pushHeadline">PUSH 1 OF 4 · TAP W!</span>
          <span class="push-feedback" data-ref="pushFeedback" hidden></span>
        </div>
        <div class="push-row">
          <div class="push-steps" data-ref="pushSteps"></div>
          <div class="push-beat-track" aria-hidden="true">
            <div class="push-beat-zone"></div>
            <div class="push-beat-fill" data-ref="pushBeatFill"></div>
            <div class="push-beat-marker" data-ref="pushBeatMarker"></div>
          </div>
        </div>
      </div>
      <div class="push-torn push-torn--bottom" aria-hidden="true"></div>
    </div>

    <footer class="hud-bottom" aria-label="CART TELEMETRY">
      <div class="hud-bottom-main">
        <div class="hud-panel">
          <div class="hud-load-head">
            <span>CART LOAD</span>
            <span data-ref="loadText">LOAD 0/20</span>
          </div>
          <div class="hud-load-bar" data-ref="loadBar"></div>
        </div>

        <div class="hud-equation" data-ref="equation">
          <span class="eq-goods" data-ref="goodsVal">$0</span>
          <span class="mult-star" data-ref="multStar">×5</span>
          <span class="eq-total" data-ref="totalDue">= 0</span>
        </div>

        <div class="hud-right-cluster">
          <div class="hud-panel hud-next-item" data-ref="nextItemBox">
            <span class="hud-keycap">E</span>
            <div class="hud-item-meta">
              <span class="hud-item-name" data-ref="nextItemName">EMPTY CART</span>
              <span class="hud-item-price" data-ref="nextItemPrice">GRAB GOODS</span>
            </div>
          </div>
          <div class="hud-panel hud-speed">
            <span class="hud-speed-val" data-ref="speedVal">0</span>
            <span class="hud-speed-unit">M/S</span>
          </div>
        </div>
      </div>

      <div class="hud-ticker" data-ref="ticker">
        <span class="hud-ticker-tag" data-ref="tickerTag">CRASH &amp; CARRY</span>
        <span class="hud-ticker-text" data-ref="tickerText">AISLE OPEN — FILL YOUR CART!</span>
      </div>
    </footer>
  `;

  const refs = {};
  container.querySelectorAll('[data-ref]').forEach((el) => {
    refs[el.dataset.ref] = el;
  });

  let builtLoadCap = 0;
  let loadCells = [];
  let builtPushSteps = 0;
  let pushStepCells = [];
  let toastTimer = null;
  const cache = Object.create(null);

  function ensurePushSteps(totalSteps) {
    const safeSteps = Math.max(1, Math.min(6, Math.round(totalSteps || 4)));
    if (safeSteps === builtPushSteps) return;
    builtPushSteps = safeSteps;
    refs.pushSteps.innerHTML = '';
    pushStepCells = [];
    for (let i = 0; i < safeSteps; i += 1) {
      const box = document.createElement('span');
      box.className = 'push-step-box';
      box.textContent = i === safeSteps - 1 ? 'HOP' : String(i + 1);
      refs.pushSteps.appendChild(box);
      pushStepCells.push(box);
    }
  }

  ensurePushSteps(4);

  function setText(key, el, value) {
    const next = String(value);
    if (cache[key] !== next) {
      cache[key] = next;
      el.textContent = next;
    }
  }

  function ensureLoadCells(cap) {
    const safeCap = Math.max(1, Math.min(40, Math.round(cap || 20)));
    if (safeCap === builtLoadCap) return;
    builtLoadCap = safeCap;
    refs.loadBar.innerHTML = '';
    loadCells = [];
    for (let i = 0; i < safeCap; i += 1) {
      const cell = document.createElement('span');
      cell.className = 'hud-load-cell';
      refs.loadBar.appendChild(cell);
      loadCells.push(cell);
    }
  }

  ensureLoadCells(20);

  function clearToast() {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    refs.toast.hidden = true;
  }

  function showToast(title, sub = '', accentColor = PALETTE.orange) {
    clearToast();
    refs.toastTitle.textContent = String(title || '');
    refs.toastSub.textContent = String(sub || '');
    refs.toastSub.hidden = !sub;
    refs.toast.style.borderTopColor = accentColor || PALETTE.orange;
    refs.toast.style.backgroundColor = PALETTE.paper;
    refs.toastTitle.style.color = accentColor || PALETTE.ink;
    refs.toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      toastTimer = null;
      refs.toast.hidden = true;
    }, 1200);
  }

  function update(hudState = {}) {
    const lap = Math.max(1, Math.round(Number(hudState.lap) || 1));
    const totalLaps = Math.max(1, Math.round(Number(hudState.totalLaps) || 3));
    const rank = Math.max(1, Math.round(Number(hudState.rank) || 1));
    const goodsValue = Math.max(0, Math.round(Number(hudState.goodsValue) || 0));
    const multiplier = Number.isFinite(hudState.multiplier) ? hudState.multiplier : 1;
    const totalDue = Math.max(0, Math.round(Number(hudState.totalDue) || 0));
    const loadCap = Math.max(1, Math.round(Number(hudState.loadCap) || 20));
    const load = Math.max(0, Math.min(loadCap, Math.round(Number(hudState.load) || 0)));
    const speed = Math.max(0, Math.round(Number(hudState.speed) || 0));

    setText('lap', refs.lap, `LAP ${lap}/${totalLaps}`);
    setText('rank', refs.rank, formatRank(rank));
    refs.rank.classList.toggle('is-first', rank === 1);
    setText('track', refs.track, hudState.trackName || 'FRESH HALL');
    setText('gap', refs.gap, hudState.gapText || (rank === 1 ? 'LEAD' : '--'));

    const shopInfo = formatShoppingList(hudState.shoppingList);
    refs.shopList.hidden = !shopInfo.visible;
    if (shopInfo.visible) {
      setText('shopList', refs.shopList, shopInfo.text);
      refs.shopList.classList.toggle('is-done', shopInfo.done);
    }

    setText('goodsVal', refs.goodsVal, `$${goodsValue}`);
    setText('multStar', refs.multStar, formatMultiplier(multiplier));
    refs.multStar.classList.toggle('is-dropping', Boolean(hudState.multiplierDropping));
    setText('totalDue', refs.totalDue, `= ${totalDue}`);
    refs.equation.classList.toggle('is-wide', totalDue >= 10000);

    ensureLoadCells(loadCap);
    setText('loadText', refs.loadText, `LOAD ${load}/${loadCap}`);
    if (cache.loadFilled !== `${load}/${loadCap}`) {
      cache.loadFilled = `${load}/${loadCap}`;
      const ratio = load / loadCap;
      for (let i = 0; i < loadCells.length; i += 1) {
        const filled = i < load;
        const c = loadCells[i];
        c.classList.toggle('is-filled', filled);
        c.classList.toggle('is-mid', filled && ratio > 0.4 && ratio <= 0.75);
        c.classList.toggle('is-heavy', filled && ratio > 0.75 && ratio < 1);
        c.classList.toggle('is-max', filled && ratio >= 1);
      }
    }

    const nextItem = hudState.nextItem;
    if (nextItem && (nextItem.label || nextItem.shortLabel)) {
      const itemLabel = nextItem.label || nextItem.shortLabel;
      const itemPrice = Math.max(0, Math.round(Number(nextItem.price) || 0));
      const goldenTag = nextItem.golden ? ' ★' : '';
      setText('nextItemName', refs.nextItemName, `${itemLabel}${goldenTag}`);
      setText('nextItemPrice', refs.nextItemPrice, `$${itemPrice}`);
      refs.nextItemBox.classList.toggle('is-golden', Boolean(nextItem.golden));
    } else {
      setText('nextItemName', refs.nextItemName, 'EMPTY CART');
      setText('nextItemPrice', refs.nextItemPrice, 'GRAB GOODS');
      refs.nextItemBox.classList.remove('is-golden');
    }

    setText('speedVal', refs.speedVal, `${speed}`);

    const isFinalLap = lap >= totalLaps && totalLaps > 1;
    refs.ticker.classList.toggle('is-final-lap', isFinalLap);
    setText('tickerTag', refs.tickerTag, 'CRASH & CARRY');
    setText(
      'tickerText',
      refs.tickerText,
      isFinalLap
        ? 'EVERYTHING MUST GO FAST!'
        : hudState.broadcastText ||
            `LAP ${lap}/${totalLaps} · $${goodsValue} CART · ${formatRank(rank)} OF ${hudState.racerCount || 8}`
    );

    const countdown = hudState.countdownText ? String(hudState.countdownText) : '';
    refs.countdown.hidden = !countdown;
    if (countdown) {
      setText('countdown', refs.countdown, countdown);
      refs.countdown.classList.toggle('is-go', /GO|SHOP/i.test(countdown));
    }

    const pushPrompt = hudState.pushPrompt && typeof hudState.pushPrompt === 'object' ? hudState.pushPrompt : null;
    refs.pushPrompt.hidden = !pushPrompt;
    if (pushPrompt) {
      const totalSteps = Math.max(1, Math.min(6, Math.round(Number(pushPrompt.totalSteps) || 4)));
      const step = Math.max(1, Math.min(totalSteps, Math.round(Number(pushPrompt.step) || 1)));
      const isHopStep = Boolean(pushPrompt.isHopStep);
      const progress = Math.max(0, Math.min(1, Number(pushPrompt.progress) || 0));
      const feedback = pushPrompt.feedback ? String(pushPrompt.feedback) : '';
      const autoPush = Boolean(pushPrompt.autoPush);

      ensurePushSteps(totalSteps);
      refs.pushPrompt.classList.toggle('is-hop', isHopStep);

      const headline = isHopStep
        ? `STEP ${step} OF ${totalSteps} · PRESS SPACE TO JUMP ON!`
        : `PUSH ${step} OF ${totalSteps} · TAP W!`;
      setText('pushHeadline', refs.pushHeadline, headline);

      const badgeText = autoPush ? (feedback ? `AUTO · ${feedback}` : 'AUTO PUSH') : feedback;
      refs.pushFeedback.hidden = !badgeText;
      if (badgeText) {
        setText('pushFeedback', refs.pushFeedback, badgeText);
        refs.pushFeedback.classList.toggle('is-good', /GOOD|PERFECT/i.test(badgeText));
        refs.pushFeedback.classList.toggle('is-warn', /EARLY|OFF|CLUMSY|MISS/i.test(badgeText));
      }

      const stepKey = `${step}/${totalSteps}/${isHopStep ? 1 : 0}`;
      if (cache.pushStepKey !== stepKey) {
        cache.pushStepKey = stepKey;
        for (let i = 0; i < pushStepCells.length; i += 1) {
          const box = pushStepCells[i];
          const isDone = i < step - 1;
          const isCurrent = i === step - 1;
          box.classList.toggle('is-done', isDone);
          box.classList.toggle('is-current', isCurrent);
          box.classList.toggle('is-hop-cell', isCurrent && isHopStep);
        }
      }

      const pct = Math.round(progress * 100);
      if (cache.pushProgress !== pct) {
        cache.pushProgress = pct;
        refs.pushBeatFill.style.width = `${pct}%`;
        refs.pushBeatMarker.style.left = `${pct}%`;
        refs.pushBeatFill.classList.toggle('is-sweet', pct >= 70);
      }
    }

    const tip = !pushPrompt && hudState.firstTip ? String(hudState.firstTip) : '';
    refs.firstTip.hidden = !tip;
    if (tip) setText('firstTip', refs.firstTip, tip);
  }

  function show() {
    container.hidden = false;
  }

  function hide() {
    clearToast();
    container.hidden = true;
  }

  return { show, hide, update, showToast, clearToast };
}
