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

            <div class="stamp-card">
              <div class="stamp-card-head">
                <span>LOYALTY STAMP CARD</span>
                <span data-ref="stampHint">COLLECT 6 STAMPS</span>
              </div>
              <div class="stamp-slots" data-ref="stampSlots"></div>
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
      callbacks.onRaceAgain?.();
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
    refs.body.scrollTop = refs.body.scrollHeight;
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

    const totalStamps = Math.max(0, Math.round(Number(data.totalStamps) || 0));
    const stampsEarned = Math.max(0, Math.round(Number(data.stampsEarned) || 0));
    const filledSlots = totalStamps === 0 ? 0 : totalStamps % 6 === 0 ? 6 : totalStamps % 6;
    const newStart = Math.max(0, filledSlots - Math.min(stampsEarned, filledSlots));

    refs.stampHint.textContent = data.nextUpgradeHint || `${filledSlots}/6 STAMPS`;
    refs.stampSlots.innerHTML = '';
    for (let i = 0; i < 6; i += 1) {
      const slot = document.createElement('div');
      const isFilled = i < filledSlots;
      const isNew = isFilled && i >= newStart && stampsEarned > 0;
      slot.className = `stamp-slot${isFilled ? ' is-stamped' : ''}${isNew ? ' is-new' : ''}`;
      slot.textContent = isFilled ? '★' : String(i + 1);
      refs.stampSlots.appendChild(slot);
    }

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
      if (document.activeElement !== refs.btnMenu) {
        e.preventDefault();
        callbacks.onRaceAgain?.();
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

    refs.headerSub.textContent = `${data.racerName || 'KIT'} · FINISHED ${formatRank(data.rank)}`;
    refs.itemList.innerHTML = '';
    refs.shopBonus.hidden = true;
    refs.summaryBlock.hidden = true;
    refs.resultsBlock.hidden = true;
    refs.actions.hidden = true;
    refs.skipHint.hidden = false;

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
