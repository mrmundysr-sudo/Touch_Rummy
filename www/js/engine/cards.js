// Card primitives. A card is an integer id 0..51: suit = floor(id/13), rank = id%13+1 (1=Ace .. 13=King).
export const SUIT_CODES = ['S', 'H', 'D', 'C'];
export const SUIT_NAMES = ['Spades', 'Hearts', 'Diamonds', 'Clubs'];
export const RANK_CODES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
export const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const RANK_NAMES = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King'];

export const suitOf = (id) => (id / 13) | 0;
export const rankOf = (id) => (id % 13) + 1;
export const cardId = (suit, rank) => suit * 13 + rank - 1;
/** Two-character code used for artwork file names, e.g. "AS", "TH", "QD". */
export const cardCode = (id) => RANK_CODES[rankOf(id) - 1] + SUIT_CODES[suitOf(id)];
export const cardName = (id) => `${RANK_NAMES[rankOf(id) - 1]} of ${SUIT_NAMES[suitOf(id)]}`;
export function parseCode(code) {
  const r = RANK_CODES.indexOf(code[0].toUpperCase());
  const s = SUIT_CODES.indexOf(code[1].toUpperCase());
  if (r < 0 || s < 0) throw new Error('bad card code ' + code);
  return cardId(s, r + 1);
}

/** Point value of a card left in a hand (rules: Ace 1 or 15, face cards 10, everything else 5). */
export function cardPoints(id, aceValue = 15) {
  const r = rankOf(id);
  if (r === 1) return aceValue;
  return r >= 11 ? 10 : 5;
}

export function makeDeck() {
  return Array.from({ length: 52 }, (_, i) => i);
}

// ---- deterministic, serialisable RNG (mulberry32). The state lives in game state so saves replay exactly.
export function nextRand(holder) {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffleInPlace(holder, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(holder) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Sort helpers for the player's hand. */
export function sortByRank(ids) {
  return [...ids].sort((a, b) => rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b));
}
export function sortBySuit(ids) {
  return [...ids].sort((a, b) => suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b));
}
