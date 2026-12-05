import { cardFaceUrl, cardBackUrl } from '../core/assets.js';
import { cardName } from '../engine/cards.js';
import { h } from '../core/dom.js';

/** A card element. `back` renders the card back. Sized by its container (width/height 100%). */
export function cardEl(id, back = false) {
  const img = h('img', { src: back ? cardBackUrl() : cardFaceUrl(id), alt: back ? 'Card back' : cardName(id), draggable: 'false' });
  return h('div.card', { dataset: { id: String(id) }, 'aria-label': back ? 'Card back' : cardName(id) }, img);
}
export function refreshCardEl(el, id) {
  const img = el.querySelector('img');
  if (img) { img.src = cardFaceUrl(id); }
}
/** A small non-interactive card row used in help/results. */
export function miniCards(ids, cls = 'xc') {
  return ids.map((id) => h('div.' + cls, {}, cardEl(id)));
}
