function formatMult(mult) {
  const m = Number.isFinite(mult) ? mult : 1;
  const r = Math.round(m * 10) / 10;
  return Number.isInteger(r) ? `×${r}` : `×${r.toFixed(1)}`;
}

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

const UPGRADE_SLOTS = Object.freeze([
  Object.freeze({ key: 'wheels', label: 'WHEELS' }),
  Object.freeze({ key: 'basket', label: 'BASKET' }),
  Object.freeze({ key: 'sneakers', label: 'KICKS' }),
  Object.freeze({ key: 'gloves', label: 'GLOVES' }),
]);

const MAX_UPGRADE_LEVEL = 3;

function sanitizeUpgradeLevels(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const clamp = (v) => Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(Number(v) || 0)));
  return {
    wheels: clamp(src.wheels),
    basket: clamp(src.basket),
    sneakers: clamp(src.sneakers),
    gloves: clamp(src.gloves),
  };
}

export function createCheckoutReceipt(container, callbacks = {}) {
  if (!container) throw new Error('createCheckoutReceipt requires a container element');

  let visible = false;
  let data = null;
  let elapsed = 0;
  let printedItems = 0;
  let stage = 0; // 0: items, 1: summary, 2: standings+stamps, 3: done
  let itemInterval = 0.28;
  let summaryDelay = 0.45;
  let finishDelay = 0.55;
  let refs = null;
  let stampState = null;

  function buildShell() {
    container.innerHTML = `
      <aside class="receipt-wrap" role="dialog" aria-label="CHECKOUT RECEIPT">
        <div class="receipt-edge receipt-edge--top" aria-hidden="true"></div>
        <div class="receipt-body" data-ref="body">
          <div class="receipt-head">
            <div class="receipt-title">CRASH &amp; CARRY</div>
            <div class="receipt-sub" data-ref="headerSub">CHECKOUT LANE #1</div>
          </div>

          <div class="receipt-list" data-ref="itemList"></div>
          <div class="receipt-bonus" data-ref="shopBonus" hidden>★ SHOPPING LIST COMPLETE ★</div>

          <div data-ref="summaryBlock" hidden>
            <div class="receipt-row">
              <span>GOODS SUBTOTAL</span>
              <span data-ref="goodsSub">$0</span>
            </div>
            <div class="receipt-row">
              <span data-ref="multLabel">FINISH BONUS</span>
              <span data-ref="multVal">×1</span>
            </div>
            <div class="receipt-total-box">
              <span class="receipt-total-label">TOTAL DUE</span>
              <span class="receipt-total-val" data-ref="totalDue">$0</span>
            </div>
          </div>

          <div data-ref="resultsBlock" hidden>
            <table class="receipt-standings" aria-label="TOP 5 STANDINGS">
              <thead>
                <tr>
                  <th>POS</th>
                  <th>RACER</th>
                  <th>GOODS</th>
                  <th>MULT</th>
                  <th>TOTAL</th>
                </tr>
              </thead>
              <tbody data-ref="standingsBody"></tbody>
            </table>

            <div class="cup-strip" data-ref="cupStrip" hidden></div>

            <div class="stamp-card">
              <div class="stamp-card-head">
                <span>LOYALTY STAMP CARD</span>
                <span data-ref="stampHint">COLLECT 6 STAMPS</span>
              </div>
              <div class="stamp-slots" data-ref="stampSlots"></div>
              <div class="stamp-upgrade-box" data-ref="upgradeBox" hidden>
                <div class="stamp-upgrade-head">REDEEM 6 STAMPS — PICK AN UPGRADE</div>
                <div class="stamp-upgrade-row" data-ref="upgradeRow"></div>
              </div>
            </div>
          </div>

          <div class="receipt-skip-hint" data-ref="skipHint">PRESS SPACE / CLICK TO PRINT FAST</div>

          <div class="receipt-actions" data-ref="actions" hidden>
            <button type="button" class="print-btn print-btn--primary" data-ref="btnAgain">RACE AGAIN</button>
            <button type="button" class="print-btn print-btn--teal" data-ref="btnMenu">MAIN MENU</button>
          </div>
        </div>
        <div class="receipt-edge receipt-edge--bottom" aria-hidden="true"></div>
      </aside>
    `;

    refs = {};
    container.querySelectorAll('[data-ref]').forEach((el) => {
      refs[el.dataset.ref] = el;
    });

    refs.btnAgain.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerPrimaryAction();
    });
    refs.btnMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onMainMenu?.();
    });
    refs.body.addEventListener('click', () => {
      if (stage < 3) skipAnimation();
    });
  }

  function appendItemRow(item, index) {
    const row = document.createElement('div');
    row.className = item.golden ? 'receipt-row is-golden' : 'receipt-row';
    const label = document.createElement('span');
    label.textContent = `${String(index + 1).padStart(2, '0')} ${item.label || 'ITEM'}${item.golden ? ' ★' : ''}`;
    const price = document.createElement('span');
    const numericPrice = Math.max(0, Math.round(Number(item.price) || 0));
    price.textContent = `$${numericPrice}`;
    row.append(label, price);
    refs.itemList.appendChild(row);
    refs.itemList.scrollTop = refs.itemList.scrollHeight;
    refs.body.scrollTop = refs.body.scrollHeight;
  }

  function renderStampCard() {
    if (!stampState) return;
    const { totalStamps, spentStamps, stampsEarned, upgrades, upgradeReady, redeemedNote } = stampState;
    const unspent = Math.max(0, totalStamps - spentStamps);
    const hasAnyAvailable = UPGRADE_SLOTS.some((s) => upgrades[s.key] < MAX_UPGRADE_LEVEL);
    const showPicker = Boolean(upgradeReady) && hasAnyAvailable;
    const filledSlots = showPicker
      ? 6
      : unspent >= 6
        ? 6
        : unspent % 6;
    const newStart = Math.max(0, filledSlots - Math.min(stampsEarned, filledSlots));

    if (redeemedNote) {
      refs.stampHint.textContent = redeemedNote;
    } else if (showPicker) {
      refs.stampHint.textContent = data?.nextUpgradeHint || 'UPGRADE READY! (6 STAMPS)';
    } else if (!hasAnyAvailable) {
      refs.stampHint.textContent = 'ALL UPGRADES MAXED!';
    } else {
      const rem = 6 - (unspent % 6);
      refs.stampHint.textContent =
        spentStamps === (Math.max(0, Math.round(Number(data?.spentStamps) || 0))) && data?.nextUpgradeHint
          ? data.nextUpgradeHint
          : `${rem} ${rem === 1 ? 'STAMP' : 'STAMPS'} TO UPGRADE`;
    }

    refs.stampSlots.innerHTML = '';
    for (let i = 0; i < 6; i += 1) {
      const slot = document.createElement('div');
      const isFilled = i < filledSlots;
      const isNew = isFilled && i >= newStart && stampsEarned > 0 && !redeemedNote;
      slot.className = `stamp-slot${isFilled ? ' is-stamped' : ''}${isNew ? ' is-new' : ''}`;
      slot.textContent = isFilled ? '★' : String(i + 1);
      refs.stampSlots.appendChild(slot);
    }

    refs.upgradeBox.hidden = !showPicker;
    refs.upgradeRow.innerHTML = '';
    if (showPicker) {
      for (const spec of UPGRADE_SLOTS) {
        const level = upgrades[spec.key];
        const isMax = level >= MAX_UPGRADE_LEVEL;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stamp-upgrade-btn${isMax ? ' is-max' : ''}`;
        btn.dataset.slot = spec.key;
        btn.disabled = isMax;
        btn.innerHTML = `<span class="stamp-upgrade-name">${spec.label}</span> <span class="stamp-upgrade-lv">${isMax ? 'MAX' : `LV ${level}`}</span>`;
        if (!isMax) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            handleSelectUpgrade(spec.key, spec.label);
          });
        }
        refs.upgradeRow.appendChild(btn);
      }
    }
  }

  function handleSelectUpgrade(slotKey, slotLabel) {
    if (!stampState || !stampState.upgradeReady) return;
    if (stampState.upgrades[slotKey] >= MAX_UPGRADE_LEVEL) return;

    const result = callbacks.onSelectUpgrade?.(slotKey);
    if (result && typeof result === 'object' && result.ok === false) {
      return;
    }

    const returnedProgress =
      result && typeof result === 'object'
        ? (result.progress && typeof result.progress === 'object' ? result.progress : result)
        : null;

    const nextUpgrades =
      returnedProgress && returnedProgress.upgrades && typeof returnedProgress.upgrades === 'object'
        ? sanitizeUpgradeLevels(returnedProgress.upgrades)
        : {
            ...stampState.upgrades,
            [slotKey]: Math.min(MAX_UPGRADE_LEVEL, stampState.upgrades[slotKey] + 1),
          };

    const nextTotalStamps =
      returnedProgress && Number.isFinite(Number(returnedProgress.totalStamps))
        ? Math.max(0, Math.round(Number(returnedProgress.totalStamps)))
        : stampState.totalStamps;

    const nextSpentStamps =
      returnedProgress && Number.isFinite(Number(returnedProgress.spentStamps))
        ? Math.max(0, Math.round(Number(returnedProgress.spentStamps)))
        : stampState.spentStamps + 6;

    const remainingUnspent = Math.max(0, nextTotalStamps - nextSpentStamps);
    const hasOpenSlot = UPGRADE_SLOTS.some((s) => nextUpgrades[s.key] < MAX_UPGRADE_LEVEL);
    const nextReady =
      returnedProgress && typeof returnedProgress.upgradeReady === 'boolean'
        ? returnedProgress.upgradeReady && hasOpenSlot
        : remainingUnspent >= 6 && hasOpenSlot;

    const newLv = nextUpgrades[slotKey];
    stampState = {
      ...stampState,
      totalStamps: nextTotalStamps,
      spentStamps: nextSpentStamps,
      stampsEarned: 0,
      upgrades: nextUpgrades,
      upgradeReady: nextReady,
      redeemedNote: `${slotLabel} ${newLv >= MAX_UPGRADE_LEVEL ? 'MAX!' : `LV ${newLv}!`}`,
    };

    renderStampCard();
    if (!nextReady) {
      refs.btnAgain.focus();
    }
  }

  function revealSummary() {
    refs.shopBonus.hidden = !data.shoppingListDone;
    refs.goodsSub.textContent = `$${Math.max(0, Math.round(Number(data.goodsValue) || 0))}`;
    refs.multLabel.textContent = data.multiplierLabel || 'CHECKOUT MULT';
    refs.multVal.textContent = formatMult(data.multiplier);
    refs.totalDue.textContent = `${Math.max(0, Math.round(Number(data.totalDue) || 0))}`;
    refs.summaryBlock.hidden = false;
    refs.body.scrollTop = refs.body.scrollHeight;
  }

  function triggerPrimaryAction() {
    const cup = data?.cupSummary;
    if (cup && typeof cup === 'object') {
      if (cup.finished && typeof callbacks.onNewCup === 'function') {
        callbacks.onNewCup(cup);
        return;
      }
      if (typeof callbacks.onNextCupRace === 'function') {
        callbacks.onNextCupRace(cup);
        return;
      }
    }
    callbacks.onRaceAgain?.();
  }

  function renderCupStrip(cup) {
    if (!cup || typeof cup !== 'object') {
      refs.cupStrip.hidden = true;
      refs.cupStrip.innerHTML = '';
      refs.btnAgain.textContent = 'RACE AGAIN';
      return;
    }

    const raceNumber = Math.max(1, Math.round(Number(cup.raceNumber) || 1));
    const totalRaces = Math.max(raceNumber, Math.round(Number(cup.totalRaces) || 5));
    const playerRank = Math.max(1, Math.round(Number(cup.playerCupRank) || 1));
    const playerPts = Math.max(0, Math.round(Number(cup.playerCupPoints) || 0));
    const topStandings = Array.isArray(cup.topStandings) ? cup.topStandings.slice(0, 4) : [];

    refs.cupStrip.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'cup-strip-head';
    const title = document.createElement('span');
    title.className = 'cup-strip-title';
    title.textContent = cup.finished ? 'FINAL CUP STANDINGS' : '5-RACE CUP STANDINGS';
    const summary = document.createElement('span');
    summary.className = 'cup-strip-summary';
    summary.textContent = `CUP RACE ${raceNumber}/${totalRaces} · RANK #${playerRank} · ${playerPts} PTS`;
    head.append(title, summary);
    refs.cupStrip.appendChild(head);

    if (topStandings.length > 0) {
      const leaders = document.createElement('div');
      leaders.className = 'cup-leaders';
      topStandings.forEach((entry, idx) => {
        const row = document.createElement('div');
        row.className = entry.isPlayer ? 'cup-leader-row is-player' : 'cup-leader-row';
        const nameEl = document.createElement('span');
        nameEl.textContent = `#${idx + 1} ${entry.name || 'RACER'}`;
        const ptsEl = document.createElement('span');
        ptsEl.textContent = `${Math.max(0, Math.round(Number(entry.cupPoints) || 0))} PTS`;
        row.append(nameEl, ptsEl);
        leaders.appendChild(row);
      });
      refs.cupStrip.appendChild(leaders);
    }

    refs.cupStrip.hidden = false;
    refs.btnAgain.textContent = cup.finished ? 'CUP COMPLETE · NEW CUP' : 'NEXT CUP RACE';
  }

  function revealResults() {
    const standings = Array.isArray(data.standings) ? data.standings.slice(0, 5) : [];
    refs.standingsBody.innerHTML = '';
    for (const rowData of standings) {
      const tr = document.createElement('tr');
      if (rowData.isPlayer) tr.className = 'is-player';
      const cols = [
        formatRank(rowData.rank),
        rowData.name || 'RACER',
        `$${Math.max(0, Math.round(Number(rowData.goodsValue) || 0))}`,
        formatMult(rowData.multiplier),
        `${Math.max(0, Math.round(Number(rowData.totalDue) || 0))}`,
      ];
      for (const text of cols) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      }
      refs.standingsBody.appendChild(tr);
    }

    renderCupStrip(data.cupSummary);

    const totalStamps = Math.max(0, Math.round(Number(data.totalStamps) || 0));
    const spentStamps = Math.max(0, Math.round(Number(data.spentStamps) || 0));
    const stampsEarned = Math.max(0, Math.round(Number(data.stampsEarned) || 0));
    const upgrades = sanitizeUpgradeLevels(data.upgrades);
    const upgradeReady = Boolean(data.upgradeReady);

    stampState = {
      totalStamps,
      spentStamps,
      stampsEarned,
      upgrades,
      upgradeReady,
      redeemedNote: '',
    };
    renderStampCard();

    refs.resultsBlock.hidden = false;
    refs.skipHint.hidden = true;
    refs.actions.hidden = false;
    refs.body.scrollTop = refs.body.scrollHeight;
    refs.btnAgain.focus();
  }

  function skipAnimation() {
    if (!visible || !data || stage >= 3) return;
    const items = Array.isArray(data.items) ? data.items : [];
    if (items.length === 0 && printedItems === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'receipt-row';
      emptyRow.textContent = 'NO GOODS SCANNED — EMPTY CART';
      refs.itemList.appendChild(emptyRow);
      printedItems = 1;
    } else {
      while (printedItems < items.length) {
        appendItemRow(items[printedItems], printedItems);
        printedItems += 1;
      }
    }
    if (stage < 1) revealSummary();
    if (stage < 2) revealResults();
    stage = 3;
  }

  function onKeyDown(e) {
    if (!visible) return;
    if (e.code === 'Space' || e.code === 'Enter') {
      if (stage < 3) {
        e.preventDefault();
        skipAnimation();
        return;
      }
      const active = document.activeElement;
      if (active && active.classList?.contains('stamp-upgrade-btn')) {
        return;
      }
      if (active !== refs.btnMenu) {
        e.preventDefault();
        triggerPrimaryAction();
      }
    } else if (e.code === 'Escape') {
      e.preventDefault();
      callbacks.onMainMenu?.();
    }
  }

  function show(receiptData = {}) {
    if (!refs) buildShell();
    data = receiptData;
    elapsed = 0;
    printedItems = 0;
    stage = 0;

    const items = Array.isArray(data.items) ? data.items : [];
    const totalItemBudget = items.length > 0 ? 3.8 : 0.4;
    itemInterval = items.length > 0 ? Math.max(0.14, Math.min(0.42, totalItemBudget / items.length)) : 0.4;
    summaryDelay = 0.75;
    finishDelay = 0.85;

    const circuitPart = data.circuitName ? ` · ${String(data.circuitName).toUpperCase()}` : '';
    refs.headerSub.textContent = `CHECKOUT LANE #1${circuitPart} · ${data.racerName || 'KIT'} ${formatRank(data.rank)}`;
    refs.itemList.innerHTML = '';
    refs.shopBonus.hidden = true;
    refs.summaryBlock.hidden = true;
    refs.resultsBlock.hidden = true;
    refs.cupStrip.hidden = true;
    refs.cupStrip.innerHTML = '';
    refs.btnAgain.textContent = 'RACE AGAIN';
    refs.upgradeBox.hidden = true;
    refs.actions.hidden = true;
    refs.skipHint.hidden = false;
    stampState = null;

    container.hidden = false;
    if (!visible) {
      visible = true;
      window.addEventListener('keydown', onKeyDown);
    }

    if (data.instant) {
      skipAnimation();
    }
  }

  function hide() {
    if (visible) {
      window.removeEventListener('keydown', onKeyDown);
      visible = false;
    }
    container.hidden = true;
  }

  function update(dt) {
    if (!visible || !data || stage >= 3) return;
    const stepDt = Math.max(0, Math.min(0.25, Number(dt) || 0));
    elapsed += stepDt;

    const items = Array.isArray(data.items) ? data.items : [];
    if (stage === 0) {
      if (items.length === 0) {
        if (elapsed >= itemInterval) {
          const emptyRow = document.createElement('div');
          emptyRow.className = 'receipt-row';
          emptyRow.textContent = 'NO GOODS SCANNED — EMPTY CART';
          refs.itemList.appendChild(emptyRow);
          printedItems = 1;
          elapsed = 0;
          stage = 1;
        }
        return;
      }
      while (printedItems < items.length && elapsed >= itemInterval) {
        elapsed -= itemInterval;
        const item = items[printedItems];
        appendItemRow(item, printedItems);
        callbacks.onBeep?.(item.price);
        printedItems += 1;
      }
      if (printedItems >= items.length) {
        elapsed = 0;
        stage = 1;
      }
      return;
    }

    if (stage === 1 && elapsed >= summaryDelay) {
      elapsed = 0;
      revealSummary();
      callbacks.onBeep?.(90);
      stage = 2;
      return;
    }

    if (stage === 2 && elapsed >= finishDelay) {
      elapsed = 0;
      revealResults();
      stage = 3;
    }
  }

  function isVisible() {
    return visible;
  }

  return { show, hide, skipAnimation, update, isVisible };
}
