// Computer players. Decisions are planned on a clone of the state using the real rules engine,
// so the AI can never make an illegal move.
import { rankOf, suitOf, cardPoints, nextRand } from './cards.js';
import { bestPartition, canLayoff } from './melds.js';
import { draw, meld, layoff, discard, checkDiscard, handPoints } from './game.js';

export const LEVELS = {
  easy:   { takeMeld: 0.55, takeLayoff: 0.5, meldProb: 0.8, layoffProb: 0.55, outProb: 0.9,  track: false, hold: false, noise: 3.0 },
  medium: { takeMeld: 0.97, takeLayoff: 0.9, meldProb: 1.0, layoffProb: 1.0,  outProb: 1.0,  track: false, hold: false, noise: 0.8 },
  hard:   { takeMeld: 1.0,  takeLayoff: 1.0, meldProb: 1.0, layoffProb: 1.0,  outProb: 1.0,  track: true,  hold: true,  noise: 0.0 }
};
const cfgOf = (state) => LEVELS[state.settings.difficulty] || LEVELS.medium;

/** Cards the AI can "see": its hand, the whole discard pile (face-up) and every meld. */
function seenSet(state, p, trackAll) {
  const s = new Set(state.players[p].hand);
  for (const m of state.melds) for (const c of m.cards) s.add(c);
  if (trackAll) for (const c of state.discard) s.add(c);
  else if (state.discard.length) s.add(state.discard[state.discard.length - 1]);
  return s;
}

/** How useful is keeping `card`? (potential to become part of a meld). Higher = keep. */
function keepScore(card, hand, seen, state, p, cfg) {
  const r = rankOf(card), su = suitOf(card);
  const avail = (rank, suit) => {
    const id = suit * 13 + rank - 1;
    return rank >= 1 && rank <= 13 && !seen.has(id) ? 1 : 0;
  };
  let s = 0;
  for (const o of hand) {
    if (o === card) continue;
    if (rankOf(o) === r) { // pair for a set
      let outs = 0;
      for (let k = 0; k < 4; k++) if (k !== su && k !== suitOf(o)) outs += avail(r, k);
      s += 2 * outs + 1;
    }
    if (suitOf(o) === su) {
      const d = rankOf(o) - r;
      if (Math.abs(d) === 1) {
        const lo = Math.min(r, rankOf(o)), hi = Math.max(r, rankOf(o));
        let outs = 0;
        if (lo - 1 >= 1) outs += avail(lo - 1, su); else if (lo === 1) outs += 0;
        if (hi + 1 <= 13) outs += avail(hi + 1, su); else if (hi === 13) outs += avail(1, su); // K-A high
        s += 2.2 * outs + 1;
      } else if (Math.abs(d) === 2) {
        s += 1.6 * avail(Math.min(r, rankOf(o)) + 1, su) + 0.4;
      } else if ((r === 1 && rankOf(o) >= 12) || (rankOf(o) === 1 && r >= 12)) {
        s += 0.8; // Q/K with an ace
      }
    }
  }
  s -= cardPoints(card, state.settings.aceInHand) / 12; // prefer shedding expensive cards
  if (cfg.track) {
    // other players picked up cards from the pile: they are probably collecting neighbours
    for (let q = 0; q < state.players.length; q++) {
      if (q === p) continue;
      for (const pc of state.pickups[q]) {
        if (rankOf(pc) === r) s += 1.5;
        if (suitOf(pc) === su && Math.abs(rankOf(pc) - r) <= 2) s += 1.0;
      }
    }
    // a card that fits an existing table meld is valuable to opponents who have melded
    if (state.melds.some((m) => canLayoff(m, [card]))) s += 1.2;
  }
  return s;
}

/** 'stock' or 'discard' */
export function chooseDraw(state, p, level, rnd = () => nextRand(state)) {
  const cfg = level ? LEVELS[level] : cfgOf(state);
  const top = state.discard[state.discard.length - 1];
  if (top === undefined) return 'stock';
  const me = state.players[p];
  const withTop = bestPartition(me.hand.concat(top), state.settings.aceInHand);
  if (withTop.melds.some((m) => m.includes(top))) return rnd() < cfg.takeMeld ? 'discard' : 'stock';
  if (me.melded && state.melds.some((m) => canLayoff(m, [top]))) return rnd() < cfg.takeLayoff ? 'discard' : 'stock';
  if (cfg.track && state.stock.length > 0) {
    const seen = seenSet(state, p, true);
    const sc = keepScore(top, me.hand, seen, state, p, cfg);
    if (sc >= 5.5) return 'discard';
  }
  return 'stock';
}

function cloneState(state) { return structuredClone(state); }

/** Can the player empty their hand this turn? Returns the action list or null. */
function findGoOut(state, p) {
  const sim0 = state;
  const hand = sim0.players[p].hand;
  const tried = new Set();
  const order = [...hand].sort((a, b) => cardPoints(b) - cardPoints(a));
  const options = sim0.settings.meldOut ? [null, ...order] : order;
  for (const d of options) {
    if (d !== null && checkDiscard(sim0, p, d).ok === false) continue;
    const key = d === null ? 'x' : d;
    if (tried.has(key)) continue; tried.add(key);
    const rest = d === null ? hand : hand.filter((c) => c !== d);
    const part = bestPartition(rest, sim0.settings.aceInHand);
    // simulate: lay all melds down, lay off leftovers, then discard d
    const sim = cloneState(sim0);
    const actions = [];
    let ok = true;
    // when discarding d last the hand must keep d until the end: meld the others first
    for (const m of part.melds) {
      const r = meldGuarded(sim, p, m, d);
      if (!r) { ok = false; break; }
      actions.push({ type: 'meld', ids: m });
    }
    if (!ok) continue;
    let left = part.deadwood.slice();
    let progress = true;
    while (left.length && progress) {
      progress = false;
      for (const c of [...left]) {
        for (const mm of sim.melds) {
          if (!canLayoff(mm, [c])) continue;
          const r = layoffGuarded(sim, p, mm.id, [c], d);
          if (r) { actions.push({ type: 'layoff', meldId: mm.id, ids: [c] }); left = left.filter((x) => x !== c); progress = true; break; }
        }
      }
    }
    if (left.length) continue;
    if (d !== null) {
      const r = discard(sim, p, d);
      if (!r.ok) continue;
      actions.push({ type: 'discard', id: d });
    } else if (sim.players[p].hand.length !== 0) continue;
    return actions;
  }
  return null;
}

// meld/layoff that never consumes the planned final discard card `keep`
function meldGuarded(sim, p, ids, keep) {
  if (keep !== null && ids.includes(keep)) return false;
  const r = meld(sim, p, ids);
  return r.ok;
}
function layoffGuarded(sim, p, meldId, ids, keep) {
  if (keep !== null && ids.includes(keep)) return false;
  const r = layoff(sim, p, meldId, ids);
  return r.ok;
}

/** Plan the rest of the turn after drawing: array of {type:'meld'|'layoff'|'discard'}. */
export function planPlay(state, p, level, rnd = () => nextRand(state), opts = {}) {
  const cfg = level ? LEVELS[level] : cfgOf(state);
  const out = findGoOut(state, p);
  if (out && (opts.hint || rnd() < cfg.outProb)) return out;

  const sim = cloneState(state);
  const me = sim.players[p];
  const actions = [];
  const part = bestPartition(me.hand, sim.settings.aceInHand);

  // Hard AI may hold back melds to try for a "rummy" (double points) when nobody is close to going out.
  let hold = false;
  if (cfg.hold && !opts.hint && !me.melded && part.melds.length >= 2 && part.deadwood.length <= 2) {
    const minOpp = Math.min(...sim.players.filter((x) => x.id !== p).map((x) => x.hand.length));
    if (minOpp >= 5 && rnd() < 0.6) hold = true;
  }
  if (!hold) {
    for (const m of part.melds) {
      if (rnd() > cfg.meldProb) continue;
      if (meld(sim, p, m).ok) actions.push({ type: 'meld', ids: m });
    }
    if (me.melded) {
      let progress = true;
      while (progress) {
        progress = false;
        const cards = [...me.hand].sort((a, b) => cardPoints(b) - cardPoints(a));
        for (const c of cards) {
          if (rnd() > cfg.layoffProb) continue;
          for (const mm of sim.melds) {
            if (!canLayoff(mm, [c])) continue;
            if (layoff(sim, p, mm.id, [c]).ok) { actions.push({ type: 'layoff', meldId: mm.id, ids: [c] }); progress = true; break; }
          }
          if (progress) break;
        }
      }
    }
  }
  // discard the least useful card
  const seen = seenSet(sim, p, cfg.track);
  let best = null, bestScore = Infinity;
  for (const c of me.hand) {
    if (checkDiscard(sim, p, c).ok === false) continue;
    let sc = keepScore(c, me.hand, seen, sim, p, cfg);
    if (hold === false && part.melds.some((m) => m.includes(c)) && me.melded === false) sc += 4;
    if (hold && part.melds.some((m) => m.includes(c))) sc += 6;
    if (cfg.noise) sc += (rnd() - 0.5) * cfg.noise * 2;
    if (sc < bestScore) { bestScore = sc; best = c; }
  }
  if (best === null) best = me.hand.find((c) => checkDiscard(sim, p, c).ok);
  actions.push({ type: 'discard', id: best });
  return actions;
}

/** Hint for the human: {kind:'draw', from} or an action list. */
export function hint(state, p) {
  if (state.phase === 'draw') return { kind: 'draw', from: chooseDraw(state, p, 'hard', () => 0) };
  return { kind: 'play', actions: planPlay(state, p, 'hard', () => 0, { hint: true }) };
}

/** Run a complete computer turn directly on `state` (used by tests / simulations). */
export function playComputerTurn(state, p) {
  const events = [];
  const from = chooseDraw(state, p);
  let r = draw(state, p, from);
  if (!r.ok && from === 'stock') r = draw(state, p, 'discard');
  if (!r.ok) r = draw(state, p, 'stock');
  if (!r.ok) throw new Error('AI cannot draw: ' + r.error);
  events.push(...r.events);
  for (const a of planPlay(state, p)) {
    let res;
    if (a.type === 'meld') res = meld(state, p, a.ids);
    else if (a.type === 'layoff') res = layoff(state, p, a.meldId, a.ids);
    else res = discard(state, p, a.id);
    if (!res.ok) throw new Error('AI planned illegal action ' + JSON.stringify(a) + ': ' + res.error);
    events.push(...res.events);
    if (state.phase === 'handOver' || state.phase === 'gameOver') break;
  }
  return events;
}
export { handPoints };
