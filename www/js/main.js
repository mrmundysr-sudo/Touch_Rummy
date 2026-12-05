import { $, sleep } from './core/dom.js';
import { initStore, prefs, stats, onPrefsChange, loadGame } from './core/store.js';
import { initSkin, imageUrl, setFourColor, sceneConfig } from './core/assets.js';
import { audio, sfx } from './core/audio.js';
import { setHaptics, hideSplash, immersive, onBackButton, onAppState, exitApp } from './core/native.js';
import { computeLayout, applyLayout } from './ui/layout.js';
import { closeTopModal, hasModal, openModal } from './ui/modal.js';
import { openHelp, openSettings, openStats } from './ui/dialogs.js';
import { buildTitle } from './screens/title.js';
import { buildEnd } from './screens/end.js';
import { GameScreen } from './screens/game.js';

const stage = $('#stage');
const app = {
  stage, L: null, current: 'title', game: null,
  layoutFor(nOpp) {
    const L = computeLayout(window.innerWidth, window.innerHeight, nOpp);
    applyLayout(stage, L);
    return L;
  },
  setSideBackdrop(key) { $('#app').style.setProperty('--sidebg', `url("${imageUrl(key)}")`); },
  show(name) {
    app.current = name;
    for (const n of ['title', 'game', 'end']) $('#screen-' + n).classList.toggle('active', n === name);
    $('#screen-' + name).classList.add('fadein');
    setTimeout(() => $('#screen-' + name)?.classList.remove('fadein'), 400);
  },
  async showTitle() {
    app.game?.destroy();
    app.layoutFor(2);
    await buildTitle(app);
    app.show('title');
  },
  startGame() {
    app.game?.destroy();
    app.game = new GameScreen(app);
    app.show('game');
    app.game.startNew();
  },
  continueGame(save) {
    app.game?.destroy();
    app.game = new GameScreen(app);
    app.show('game');
    app.game.resume(save);
  },
  showEnd(state) {
    app.game?.destroy();
    app.layoutFor(2);
    buildEnd(app, state);
    app.show('end');
  },
  openHelp() { return openHelp(); },
  openSettings() { return openSettings(app); },
  openStats() { return openStats(); },
  refreshCards() { app.game?.applyFourColor(); }
};
window.__touchRummy = app; // handy for debugging / automated tests

function applyPrefs() {
  audio.setPrefs(prefs); setHaptics(prefs.haptics); setFourColor(prefs.fourColor);
}

let resizeT = 0;
function onResize() {
  clearTimeout(resizeT);
  resizeT = setTimeout(async () => {
    if (app.current === 'game' && app.game?.state) { app.game.relayout(); }
    else if (app.current === 'title') { await app.showTitle(); }
    else if (app.current === 'end' && app.lastEnd) { /* static layout, nothing to do */ }
    else app.layoutFor(2);
  }, 120);
}

async function boot() {
  await initStore();
  await initSkin();
  applyPrefs();
  onPrefsChange(() => applyPrefs());
  app.layoutFor(2);
  await buildTitle(app);
  app.show('title');
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  // unlock web-audio on the first touch
  const unlock = () => { audio.unlock(); window.removeEventListener('pointerdown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
  onAppState((active) => { audio.setActive(active); if (!active && app.game?.state) app.game.persist(); });
  onBackButton(() => {
    if (closeTopModal()) return;
    if (app.current === 'game') app.game.openPause();
    else if (app.current === 'end') app.showTitle();
    else exitApp();
  });
  await immersive();
  await sleep(120);
  $('#boot').classList.add('gone');
  setTimeout(() => $('#boot')?.remove(), 600);
  hideSplash();
  // first run: show the rules
  if (!prefs.seenHelp) { /* shown at first game start */ }
}
boot().catch((e) => { console.error(e); const b = $('#boot'); if (b) b.querySelector('.boot-text').textContent = 'Error: ' + e.message; });
