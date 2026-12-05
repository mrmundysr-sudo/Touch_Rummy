import { h, $ } from '../core/dom.js';
import { prefs, setPref, loadGame, clearSavedGame } from '../core/store.js';
import { imageUrl, t } from '../core/assets.js';
import { sfx, audio } from '../core/audio.js';
import { haptic } from '../core/native.js';
import { icon } from '../ui/icons.js';
import { coverBackdrop } from '../ui/backdrop.js';
import { confirmDialog } from '../ui/modal.js';
import { APP_VERSION } from '../core/version.js';

export async function buildTitle(app) {
  const root = $('#screen-title');
  const save = await loadGame();
  root.replaceChildren();
  root.append(coverBackdrop('splash'), h('div.vignette'));
  app.setSideBackdrop('splash');

  const logo = h('img.logo', { src: imageUrl('logo'), alt: t('appName', 'Touch Rummy') });
  const tiles = [1, 2, 3].map((n) => h('button.opp-tile' + (prefs.opponents === n ? '.on' : ''), {
    'aria-label': `${n} opponent${n > 1 ? 's' : ''}`,
    onclick: () => { setPref('opponents', n); tiles.forEach((tl, i) => tl.classList.toggle('on', i + 1 === n)); sfx('click'); haptic('select'); }
  }, h('img', { src: imageUrl('oppBtn' + n), alt: String(n) })));
  const diffs = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
  const dseg = h('div.seg', {}, diffs.map(([k, label]) => h('button' + (prefs.difficulty === k ? '.on' : ''), {
    onclick: (e) => { setPref('difficulty', k); [...dseg.children].forEach((c) => c.classList.remove('on')); e.currentTarget.classList.add('on'); sfx('click'); }
  }, label)));

  const startNew = async () => {
    audio.unlock(); sfx('click'); haptic('medium');
    if (save && !(await confirmDialog('Start a new game?', 'Your saved game will be replaced.', 'New Game', 'Cancel'))) return;
    await clearSavedGame();
    app.startGame();
  };
  const ui = h('div.title-ui', {},
    save ? h('button.btn.big.yellow', { onclick: () => { audio.unlock(); sfx('click'); haptic('medium'); app.continueGame(save); } }, 'Continue') : null,
    h('button.btn.big.green', { onclick: startNew }, save ? 'New Game' : 'Play'),
    h('div.opp-row', {}, h('span.lbl', {}, 'OPPONENTS'), ...tiles),
    dseg,
    h('div.icon-row', {},
      h('button.iconbtn', { 'aria-label': 'How to play', onclick: () => { sfx('click'); app.openHelp(); }, html: icon('help') }),
      h('button.iconbtn', { 'aria-label': 'Settings', onclick: () => { sfx('click'); app.openSettings(); }, html: icon('gear') }),
      h('button.iconbtn', { 'aria-label': 'Statistics', onclick: () => { sfx('click'); app.openStats(); }, html: icon('stats') })),
    h('div.title-meta', {}, `v${APP_VERSION}`));
  root.append(logo, ui);
}
