import { h } from '../core/dom.js';
import { prefs, stats, setPref, resetStats, saveStats } from '../core/store.js';
import { sfx, audio } from '../core/audio.js';
import { setHaptics, haptic } from '../core/native.js';
import { t, setFourColor } from '../core/assets.js';
import { APP_VERSION } from '../core/version.js';
import { parseCode } from '../engine/cards.js';
import { cardEl } from './cardview.js';
import { openModal, confirmDialog, toast } from './modal.js';

const ex = (codes, cls = '') => h('div.exgrp' + (cls ? '.' + cls : ''), {}, codes.split(' ').map((c) => h('div.xc', {}, cardEl(parseCode(c)))));

export function openHelp(onClose) {
  const pages = [
    { title: 'The Goal', body: () => h('div', {},
      h('p', {}, 'Be the first to get rid of all your cards. You start with ', h('b', {}, '7 cards'), ' (2–4 players, one standard 52-card deck).'),
      h('p', {}, 'Make ', h('b', {}, 'melds'), ' — sets and runs — lay them on the table, and finish by discarding your last card. When someone goes out, the others add up the cards left in their hands and the winner scores that total.'),
      h('p', {}, 'Play several hands until someone reaches the target score (100 by default).')) },
    { title: 'Your Turn', body: () => h('div', {},
      h('h3', {}, '1. Draw'), h('p', {}, 'Take the top card of the ', h('b', {}, 'stock'), ' (face-down) or any card in the ', h('b', {}, 'discard pile'), '. Taking a deeper card also takes every card above it, and you must play that card in a meld or lay-off the same turn (tap it twice to confirm).'),
      h('h3', {}, '2. Meld (optional)'), h('p', {}, 'Select 3 or more cards and tap ', h('b', {}, 'Meld'), ' to lay them face-up. You may hold your melds back for strategy.'),
      h('h3', {}, '3. Lay off (optional)'), h('p', {}, 'Add cards from your hand to any meld on the table — yours or an opponent’s — as long as it stays legal. Tap a glowing meld, or drag a card onto it. You can’t lay off until you’ve made a meld of your own.'),
      h('h3', {}, '4. Discard'), h('p', {}, 'End your turn by discarding one card. If you took the discard pile’s top card this turn, you can’t throw that same card back.')) },
    { title: 'Sets & Runs', body: () => h('div', {},
      h('h3', {}, 'Set'), h('p', {}, '3 or 4 cards of the same rank, all different suits.'),
      h('div.ex', {}, ex('7S 7H 7D', 'ok'), ex('KS KD KC KH', 'ok')),
      h('h3', {}, 'Run'), h('p', {}, '3 or more cards in a row, all the same suit. Ace can be low (A-2-3) or high (Q-K-A) — but runs never wrap around (K-A-2 is not allowed).'),
      h('div.ex', {}, ex('4H 5H 6H 7H', 'ok'), ex('QS KS AS', 'ok')),
      h('div.ex', {}, ex('KD AD 2D', 'bad'), ex('4C 5C 7C', 'bad'))) },
    { title: 'Going Out', body: () => h('div', {},
      h('p', {}, 'You win the hand by getting rid of every card. In standard rummy you must have a spare card to discard — you can’t just meld your last cards (switch on "Go out by melding all cards" in Settings for the common variant).'),
      h('p', {}, 'Once someone goes out the hand is over — nobody else can meld or lay off.'),
      h('h3', {}, 'Scoring'),
      h('table.ptable', {}, h('tbody', {}, h('tr', {}, h('td', {}, 'Ace'), h('td', {}, `1 or 15`)), h('tr', {}, h('td', {}, 'King, Queen, Jack'), h('td', {}, '10')), h('tr', {}, h('td', {}, '2 – 10'), h('td', {}, '5')))),
      h('p', {}, 'Every card you lay down (melds and lay-offs) scores for you. Every card left in your hand when the hand ends counts against you. Everyone’s hand total is added to their score. (Switch to Classic scoring in Settings to have the winner collect the other players’ hands instead.)'),
      h('h3', {}, 'Going Rummy'), h('p', {}, 'Lay down every card in a single turn without having made any earlier meld that hand and you go ', h('b', {}, 'rummy'), ' — double what you laid down!')) },
    { title: 'Touch Controls', body: () => h('div', {},
      h('ul', {},
        h('li', {}, h('b', {}, 'Tap'), ' a card to select it — tap again to deselect. Select several to meld.'),
        h('li', {}, h('b', {}, 'Drag sideways'), ' in your hand to rearrange cards.'),
        h('li', {}, h('b', {}, 'Drag up'), ' a card onto the discard pile to discard it, or onto a glowing meld to lay it off.'),
        h('li', {}, h('b', {}, 'Tap the piles'), ' to draw. With a card selected, tap the discard pile to discard it.'),
        h('li', {}, h('b', {}, 'Sort'), ' cycles suit / rank / smart (groups likely melds).'),
        h('li', {}, h('b', {}, 'Hint'), ' shows a good next move.')),
      h('p', {}, 'Have fun — and watch out for Biscuit!')) }
  ];
  let page = 0;
  const body = h('div');
  const dots = h('div.pagedots');
  const render = () => {
    body.replaceChildren(pages[page].body());
    dots.replaceChildren(...pages.map((_, i) => h('i', { class: i === page ? 'on' : '' })));
    m.panel.querySelector('.panel-title').textContent = pages[page].title;
    prev.classList.toggle('disabled', page === 0);
    next.textContent = page === pages.length - 1 ? 'Got it!' : 'Next';
  };
  const prev = h('button.btn.purple', { onclick: () => { if (page > 0) { sfx('click'); page--; render(); } } }, 'Back');
  const next = h('button.btn.green', { onclick: () => { sfx('click'); if (page < pages.length - 1) { page++; render(); } else m.close(); } }, 'Next');
  const m = openModal({ title: pages[0].title, body: h('div', {}, body, dots), buttons: null, className: 'help', onClose });
  m.panel.append(h('div.panel-buttons', {}, prev, next));
  render();
  return m;
}

const sw = (key, onChange) => {
  const el = h('button.switch' + (prefs[key] ? '.on' : ''), { role: 'switch', 'aria-checked': String(!!prefs[key]) });
  el.addEventListener('click', () => { setPref(key, !prefs[key]); el.classList.toggle('on', prefs[key]); el.setAttribute('aria-checked', String(!!prefs[key])); sfx('click'); haptic('select'); onChange?.(prefs[key]); });
  return el;
};
const seg = (key, options, onChange) => {
  const wrap = h('div.mini-seg');
  options.forEach(([val, label]) => {
    const b = h('button' + (prefs[key] === val ? '.on' : ''), { onclick: () => { setPref(key, val); [...wrap.children].forEach((c) => c.classList.remove('on')); b.classList.add('on'); sfx('click'); onChange?.(val); } }, label);
    wrap.append(b);
  });
  return wrap;
};
const row = (label, sub, ctl) => h('div.row', {}, h('div.lab', {}, label, sub ? h('small', {}, sub) : null), ctl);

export function openSettings(app, inGame) {
  const apply = () => { audio.setPrefs(prefs); setHaptics(prefs.haptics); };
  const body = h('div', {},
    row('Sound effects', null, sw('sfx', apply)),
    row('Music', null, sw('music', apply)),
    row('Character voices', null, sw('voices', apply)),
    row('Vibration', 'Haptic feedback', sw('haptics', apply)),
    row('Four-colour cards', 'Easier to tell suits apart', sw('fourColor', (on) => { setFourColor(on); app.refreshCards(); })),
    row('Auto-sort new cards', null, sw('autoSort')),
    row('Game speed', null, seg('speed', [['normal', 'Normal'], ['fast', 'Fast']])),
    h('h3', { style: { marginTop: 'calc(var(--u)*3)' } }, 'Rules for new games'),
    row('Target score', 'Hands are played until someone reaches it', seg('target', [[50, '50'], [100, '100'], [200, '200'], [300, '300'], [0, '1 hand']])),
    row('Scoring', 'Table: laid-down cards score, cards left in hand cost you. Classic: winner takes the others’ hands', seg('scoring', [['table', 'Table'], ['classic', 'Classic']])),
    row('Ace left in hand', 'Value of an unplayed Ace', seg('aceInHand', [[15, '15'], [1, '1']])),
    row('Go out by melding all cards', 'Variant: no final discard needed', sw('meldOut')),
    h('div', { style: { marginTop: 'calc(var(--u)*3)', textAlign: 'center', opacity: .6, fontSize: '.8em' } }, `${t('appName', 'Touch Rummy')} v${APP_VERSION}`));
  return openModal({ title: 'Settings', body, buttons: [{ label: 'Done', cls: 'green' }] });
}

export function openStats() {
  const wr = stats.games ? Math.round((stats.wins / stats.games) * 100) : 0;
  const cell = (v, l) => h('div.stat', {}, h('b', {}, String(v)), h('span', {}, l));
  const d = stats.byDifficulty || {};
  const dr = (k, n) => d[k] ? `${d[k].wins}/${d[k].games}` : '0/0';
  openModal({
    title: 'Statistics',
    body: h('div', {}, h('div.statgrid', {},
      cell(stats.games, 'Games'), cell(stats.wins, 'Wins'), cell(wr + '%', 'Win rate'), cell(stats.bestStreak, 'Best streak'),
      cell(stats.handsWon, 'Hands won'), cell(stats.rummies, 'Rummies'), cell(stats.bestHand, 'Best hand'), cell(stats.points, 'Points scored')),
      h('p.center', { style: { marginTop: 'calc(var(--u)*3)', opacity: .85 } }, `Easy ${dr('easy')} · Medium ${dr('medium')} · Hard ${dr('hard')}`)),
    buttons: [{ label: 'Reset', cls: 'pink', keepOpen: true, onClick: async () => { if (await confirmDialog('Reset statistics?', 'This cannot be undone.', 'Reset', 'Cancel')) { resetStats(); toast('Statistics reset'); return true; } return false; } }, { label: 'Close', cls: 'green' }]
  });
}
