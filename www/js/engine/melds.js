// Meld rules: sets (3-4 of a kind, different suits) and runs (3+ consecutive, one suit).
// Ace is low (A-2-3) or high (Q-K-A) but a run never wraps around (K-A-2 is illegal).
import { rankOf, suitOf, cardPoints } from './cards.js';

const consecutive = (rs) => rs.every((r, i) => i === 0 || r === rs[i - 1] + 1);

/** Returns {type, cards (ordered), aceHigh} when ids form a legal meld, else null. */
export function classify(ids) {
  const n = ids.length;
  if (n < 3) return null;
  const ranks = ids.map(rankOf);
  const suits = ids.map(suitOf);
  if (ranks.every((r) => r === ranks[0])) {
    if (n > 4 || new Set(suits).size !== n) return null;
    return { type: 'set', cards: [...ids].sort((a, b) => suitOf(a) - suitOf(b)), aceHigh: false };
  }
  if (suits.every((s) => s === suits[0])) {
    if (new Set(ranks).size !== n) return null;
    const sorted = [...ids].sort((a, b) => rankOf(a) - rankOf(b));
    if (consecutive(sorted.map(rankOf))) return { type: 'run', cards: sorted, aceHigh: false };
    if (rankOf(sorted[0]) === 1) {
      const hi = sorted.slice(1).concat(sorted[0]);
      if (consecutive(hi.map((c) => (rankOf(c) === 1 ? 14 : rankOf(c))))) return { type: 'run', cards: hi, aceHigh: true };
    }
  }
  return null;
}

export const isMeld = (ids) => classify(ids) !== null;

/** If `add` can be laid off on `meld` the result is the new meld shape, else null. */
export function extend(meld, add) {
  if (!add.length) return null;
  if (add.some((c) => meld.cards.includes(c))) return null;
  const res = classify(meld.cards.concat(add));
  return res && res.type === meld.type ? res : null;
}
export const canLayoff = (meld, add) => extend(meld, add) !== null;

/** Every legal meld (as arrays of card ids) that can be built from `hand`. */
export function candidateMelds(hand) {
  const idx = new Map(hand.map((c, i) => [c, i]));
  const out = [];
  const seen = new Set();
  const push = (cards) => {
    let mask = 0;
    for (const c of cards) mask |= 1 << idx.get(c);
    if (seen.has(mask)) return;
    seen.add(mask);
    out.push({ mask, cards });
  };
  // sets
  const byRank = new Map();
  for (const c of hand) {
    const r = rankOf(c);
    if (!byRank.has(r)) byRank.set(r, []);
    byRank.get(r).push(c);
  }
  for (const grp of byRank.values()) {
    if (grp.length < 3) continue;
    if (grp.length === 3) push(grp);
    else {
      push(grp);
      for (let skip = 0; skip < 4; skip++) push(grp.filter((_, i) => i !== skip));
    }
  }
  // runs (ace low line and ace high line)
  for (let s = 0; s < 4; s++) {
    const cardsOfSuit = hand.filter((c) => suitOf(c) === s);
    if (cardsOfSuit.length < 3) continue;
    for (const high of [false, true]) {
      const byVal = new Map();
      for (const c of cardsOfSuit) {
        let v = rankOf(c);
        if (high && v === 1) v = 14;
        byVal.set(v, c);
      }
      const vals = [...byVal.keys()].sort((a, b) => a - b);
      let i = 0;
      while (i < vals.length) {
        let j = i;
        while (j + 1 < vals.length && vals[j + 1] === vals[j] + 1) j++;
        for (let a = i; a <= j; a++) for (let b = a + 2; b <= j; b++) push(vals.slice(a, b + 1).map((v) => byVal.get(v)));
        i = j + 1;
      }
    }
  }
  return out;
}

/**
 * Best way to split a hand into melds + leftovers, minimising the point value of the leftovers.
 * Returns {melds:[[ids]], deadwood:[ids], deadValue}.
 */
export function bestPartition(hand, aceValue = 15) {
  const n = hand.length;
  if (n === 0) return { melds: [], deadwood: [], deadValue: 0 };
  const pts = hand.map((c) => cardPoints(c, aceValue));
  const cands = candidateMelds(hand);
  const byLow = Array.from({ length: n }, () => []);
  for (const m of cands) byLow[31 - Math.clz32(m.mask & -m.mask)].push(m);
  const memo = new Map();
  const choice = new Map();
  const solve = (mask) => {
    if (mask === 0) return 0;
    const hit = memo.get(mask);
    if (hit !== undefined) return hit;
    const i = 31 - Math.clz32(mask & -mask);
    let best = solve(mask & ~(1 << i)) + pts[i] * 100 + 1;
    let pick = null;
    for (const m of byLow[i]) {
      if ((m.mask & mask) !== m.mask) continue;
      const v = solve(mask & ~m.mask);
      if (v < best) { best = v; pick = m; }
    }
    memo.set(mask, best);
    choice.set(mask, pick);
    return best;
  };
  let mask = n >= 31 ? 0 : (1 << n) - 1;
  solve(mask);
  const melds = [];
  const deadwood = [];
  while (mask) {
    const i = 31 - Math.clz32(mask & -mask);
    const pick = choice.get(mask);
    if (pick) { melds.push(pick.cards); mask &= ~pick.mask; }
    else { deadwood.push(hand[i]); mask &= ~(1 << i); }
  }
  return { melds, deadwood, deadValue: deadwood.reduce((s, c) => s + cardPoints(c, aceValue), 0) };
}

/** Order a hand so likely melds sit together (melds first, then leftovers by rank). */
export function smartOrder(hand, aceValue = 15) {
  if (hand.length > 24) return [...hand];
  const { melds, deadwood } = bestPartition(hand, aceValue);
  const key = (m) => suitOf(m[0]) * 100 + rankOf(m[0]);
  const ordered = [...melds].sort((a, b) => key(a) - key(b)).flat();
  const rest = [...deadwood].sort((a, b) => rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b));
  return ordered.concat(rest);
}
