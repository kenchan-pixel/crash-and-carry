// Everything on paper outside the race: title flyer, pause menu and the cards that open over them.

import { creditsCard } from './credits-card.js';
import { goodsAlbumCard } from './goods-album-card.js';
import { howToPlayCard } from './how-to-play-card.js';
import { controlOfKey, keyName } from './key-bindings.js';
import { myCartCard } from './my-cart-card.js';
import { walkMenu } from './menu-keys.js';
import { createPauseMenu } from './pause-menu.js';
import { createPlayerSettings } from './player-settings.js';
import { settingsCard } from './settings-card.js';
import { createShopperProgress } from './shopper-progress.js';
import { storeDirectoryCard } from './store-directory.js';
import { createTitleScreen } from './title-screen.js';
import { isTouchDevice } from './touch-controls.js';

const CARDS = { settings: settingsCard, howToPlay: howToPlayCard, album: goodsAlbumCard, credits: creditsCard, directory: storeDirectoryCard, myCart: myCartCard };

export function createStoreMenus({ titleRoot, pauseRoot, settingsRoot, callbacks, openProgressStorage, bestTimes }) {
  const settings = createPlayerSettings({ onChange: callbacks.onSettingsChange });
  const progress = createShopperProgress(openProgressStorage);
  let openMenu = null; // null | 'title' | 'pause'
  let returnFocusTo = null;
  let openName = '';

  const title = createTitleScreen(titleRoot, {
    progress,
    bestTimes,
    onStart: (choice) => leaveMenu(() => callbacks.onPlayRace(choice)),
    onCup: (choice) => leaveMenu(() => callbacks.onPlayCup(choice)),
    onOpenCard: openCard,
  });
  const pause = createPauseMenu(pauseRoot, {
    onResume: () => leaveMenu(callbacks.onResume),
    onRestart: () => leaveMenu(callbacks.onRestart),
    onLeave: () => leaveMenu(callbacks.onMainMenu),
    onOpenCard: openCard,
    keyFor,
  });

  function keyFor(control) {
    return keyName(settings.get().keys[control][0]);
  }

  function leaveMenu(next) {
    hideMenus();
    next();
  }

  function hideMenus() {
    closeCard();
    title.hide();
    pause.hide();
    openMenu = null;
  }

  function openCard(name) {
    const card = CARDS[name];
    returnFocusTo = document.activeElement;
    openName = name;
    settingsRoot.innerHTML = `
      <div class="counter${card.className ? ` counter--${card.className}` : ''}" role="dialog" aria-label="${card.title}">
        <div class="counter-card paper-card${card.wide ? ' counter-card--wide' : ''}${card.fullPage ? ' counter-card--page' : ''}">
          <div class="counter-title">${card.title}</div>
          <div class="counter-body">${card.html({ settings: settings.get(), progress: progress.load(), circuitId: title.pickedTrack() })}</div>
          <button type="button" class="print-btn print-btn--primary" data-action="back">${isTouchDevice ? 'BACK' : 'BACK [ESC]'}</button>
        </div>
      </div>`;
    card.wire?.(settingsRoot.querySelector('.counter-body'), {
      playerSettings: settings, shopperProgress: progress, onPrizeChange: callbacks.onPrizeChange, onPickTrack,
      onPlayCup: (cupId) => leaveMenu(() => callbacks.onPlayCup({ cupId })),
      onCartChange: callbacks.onCartChange, onTurnCart: callbacks.onTurnCart,
    });
    if (name === 'myCart') openGarage();
    const back = settingsRoot.querySelector('[data-action="back"]');
    back.addEventListener('click', closeCard);
    settingsRoot.hidden = false;
    back.focus({ preventScroll: true }); // a tall card opens at its top, not at its button
  }

  // The cart is seen where the title page or the receipt would lie, so those are cleared away meanwhile.
  function openGarage() {
    document.body.classList.add('is-in-garage');
    callbacks.onOpenGarage();
  }

  function leaveGarage() {
    document.body.classList.remove('is-in-garage');
    callbacks.onCloseGarage();
    if (openMenu === 'title') title.showRecords();
  }

  function onPickTrack(circuitId) {
    title.pickTrack(circuitId);
    closeCard();
    title.focusStart();
  }

  function closeCard() {
    if (settingsRoot.hidden) return;
    settingsRoot.hidden = true;
    if (openName === 'myCart') leaveGarage();
    if (openMenu === 'pause') pause.showKeys(); // they may just have been changed
    returnFocusTo?.focus();
  }

  function onKeyDown(event) {
    if (!settingsRoot.hidden) {
      if (event.code === 'Escape' && !event.repeat) {
        event.stopImmediatePropagation();
        closeCard();
      } else walkMenu(settingsRoot, event);
    } else if (openMenu === 'pause') {
      const control = controlOfKey(settings.get().keys, event.code);
      if (control === 'restart' && !event.repeat) {
        event.stopImmediatePropagation();
        leaveMenu(callbacks.onRestart);
      } else if (control === 'pause' && !event.repeat) {
        event.stopImmediatePropagation();
        leaveMenu(callbacks.onResume);
      } else walkMenu(pauseRoot, event);
    } else if (openMenu === 'title') {
      const nothingFocused = !titleRoot.contains(document.activeElement);
      if (nothingFocused && !event.repeat && ['Enter', 'Space'].includes(event.code)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        title.pressMain();
      } else walkMenu(titleRoot, event);
    }
  }
  window.addEventListener('keydown', onKeyDown);

  return {
    showTitle() {
      hideMenus();
      openMenu = 'title';
      title.show();
    },
    showPause() {
      hideMenus();
      openMenu = 'pause';
      pause.show();
    },
    openCard,
    hideMenus,
    isModalOpen: () => openMenu !== null || !settingsRoot.hidden,
    getSettings: settings.get,
    keyFor,
    loadProgress: progress.load,
    saveProgress: progress.save,
  };
}
