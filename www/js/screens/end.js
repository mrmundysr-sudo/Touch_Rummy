import { h, $ } from '../core/dom.js';
import { imageUrl, character } from '../core/assets.js';
import { sfx } from '../core/audio.js';
import { haptic } from '../core/native.js';
import { coverBackdrop } from '../ui/backdrop.js';
import { burstConfetti } from '../ui/confetti.js';

export function buildEnd(app, state) {
  const root = $('#screen-end');
  const won = state.winner === 0;
  root.replaceChildren();
  root.append(coverBackdrop(won ? 'win' : 'loss'));
  app.setSideBackdrop(won ? 'win' : 'loss');
  const order = [...state.players].sort((a, b) => b.score - a.score);
  const rows = order.map((p, i) => {
    const ch = p.character ? character(p.character) : null;
    const av = h('span.av', { style: { backgroundColor: `var(--pc${p.id % 4})`, '--pcc': `var(--pc${p.id % 4})` } }, p.human ? 'Y' : '');
    if (ch && imageUrl(ch.image)) { av.style.backgroundImage = `url(${imageUrl(ch.image)})`; av.style.backgroundSize = '170%'; av.style.backgroundPosition = '50% 8%'; }
    return h('div.srow' + (p.id === state.winner ? '.win' : ''), {}, h('span.rk', {}, String(i + 1)), av, h('span.nm', {}, p.name), h('span.pt', {}, String(p.score)));
  });
  const ui = h('div.end-ui', {},
    h('div.standings', {}, rows),
    h('div.endrow', {},
      h('button.btn.big.green', { onclick: () => { sfx('click'); haptic('medium'); app.startGame(); } }, 'Play Again'),
      h('button.btn.big.purple', { style: { padding: '0 calc(var(--u)*6)' }, onclick: () => { sfx('click'); app.showTitle(); } }, 'Menu')));
  root.append(ui);
  sfx(won ? 'win' : 'loss'); haptic(won ? 'success' : 'warning');
  if (won) setTimeout(() => { const host = h('div', { style: { position: 'absolute', inset: 0, pointerEvents: 'none' } }); root.append(host); burstConfetti(host, 140); setTimeout(() => burstConfetti(host, 100), 900); }, 250);
}
