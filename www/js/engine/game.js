// Standard Rummy rules engine. Pure data in / data out so it can be saved, replayed, tested and simulated.
import { makeDeck, shuffleInPlace, cardPoints, nextRand } from './cards.js';
import { classify, extend, canLayoff, candidateMelds } from './melds.js';

export const HAND_SIZE = 7;
export const DEFAULT_SETTINGS = Object.freeze({
  players: 2,          // 2..4 (human + computer opponents)
  target: 100,         // target score, 0 = single hand
  aceInHand: 15,       // value of an Ace left in hand (1 or 15)
  scoring: 'table',    // 'table': cards you laid down count for you, cards left in hand count against you | 'classic': winner collects the others' hands
  meldOut: false,      // variant: may go out by melding/laying off every card (no final discard needed)
  difficulty: 'medium' // easy | medium | hard
});
export const CHARACTERS = { 2: ['boy'], 3: ['boy', 'girl'], 4: ['boy', 'dog', 'girl'] };

const err = (error) => ({ ok: false, error });

export function newGame(opts = {}, names = {}) {
  const settings = { ...DEFAULT_SETTINGS, ...opts };
  settings.players = Math.min(4, Math.max(2, settings.players | 0));
  const seed = opts.seed ?? ((Math.random() * 4294967296) | 0);
  const chars = CHARACTERS[settings.players];
  const players = [];
  for (let i = 0; i < settings.players; i++) {
    players.push({
      id: i,
      human: i === 0,
      name: i === 0 ? names.human || 'You' : (names[chars[i - 1]] || chars[i - 1]),
      character: i === 0 ? null : chars[i - 1],
      hand: [], score: 0, handsWon: 0,
      tablePts: 0,            // value of the cards this player has laid down this hand
      melded: false,          // has laid down at least one meld this hand
      meldedBeforeTurn: false // had melded before the current turn started (for "going rummy")
    });
  }
  const state = {
    v: 1, settings, players, rng: seed | 0,
    dealer: 0, current: 0, phase: 'draw', handNo: 0,
    stock: [], discard: [], melds: [], nextMeldId: 1,
    takenFromDiscard: null, mustPlay: null, pickups: players.map(() => []),
    reshuffles: 0, idle: 0, result: null, winner: null, over: false
  };
  state.dealer = Math.floor(nextRand(state) * settings.players);
  startHand(state);
  return state;
}

export function startHand(state) {
  const n = state.players.length;
  if (state.handNo > 0) state.dealer = (state.dealer + 1) % n;
  state.handNo++;
  state.stock = shuffleInPlace(state, makeDeck());
  state.discard = [];
  state.melds = [];
  state.nextMeldId = 1;
  state.takenFromDiscard = null;
  state.mustPlay = null;
  state.pickups = state.players.map(() => []);
  state.reshuffles = 0;
  state.idle = 0;
  state.result = null;
  for (const p of state.players) { p.hand = []; p.tablePts = 0; p.melded = false; p.meldedBeforeTurn = false; }
  for (let r = 0; r < HAND_SIZE; r++) {
    for (let k = 1; k <= n; k++) state.players[(state.dealer + k) % n].hand.push(state.stock.pop());
  }
  state.discard.push(state.stock.pop());
  state.current = (state.dealer + 1) % n; // player to the dealer's left starts, play continues clockwise
  state.phase = 'draw';
  return state;
}

const aceVal = (state) => state.settings.aceInHand;
export const handPoints = (state, p) => state.players[p].hand.reduce((s, c) => s + cardPoints(c, aceVal(state)), 0);
export const stockLeft = (state) => state.stock.length + Math.max(0, state.discard.length - 1);

function reshuffleIfNeeded(state, events) {
  if (state.stock.length > 0 || state.discard.length <= 1 || state.reshuffles >= 1) return;
  state.reshuffles++;
  const top = state.discard.pop();
  state.stock = shuffleInPlace(state, state.discard.splice(0));
  state.discard = [top];
  events.push({ t: 'reshuffle' });
}

export function canDrawStock(state) { return state.stock.length > 0 || (state.reshuffles < 1 && state.discard.length > 1); }

/**
 * Can the player take discard-pile position `idx` (0 = bottom, length-1 = top)?
 * Taking a deeper card also takes every card above it, and the chosen card must be melded or
 * laid off the same turn, so it has to be usable straight away.
 */
export function canTakeDiscard(state, p, idx) {
  const n = state.discard.length;
  if (!Number.isInteger(idx) || idx < 0 || idx >= n) return false;
  if (idx === n - 1) return true;
  const me = state.players[p];
  const taken = state.discard.slice(idx);
  const card = taken[0];
  const hand = me.hand.concat(taken);
  const spare = (len) => hand.length - len >= 1 || state.settings.meldOut;
  if (candidateMelds(hand).some((m) => m.cards.includes(card) && spare(m.cards.length))) return true;
  return me.melded && hand.length >= 2 && state.melds.some((m) => canLayoff(m, [card]));
}

/** Draw phase: from 'stock', or from 'discard' at position `idx` (default: the top card). */
export function draw(state, p, from, idx) {
  if (state.phase !== 'draw') return err('notDrawPhase');
  if (state.current !== p) return err('notYourTurn');
  const events = [];
  let card, cards;
  if (from === 'discard') {
    if (!state.discard.length) return err('discardEmpty');
    if (idx === undefined) idx = state.discard.length - 1;
    if (!canTakeDiscard(state, p, idx)) return err('cannotUse');
    cards = state.discard.splice(idx);
    card = cards[0];
    if (cards.length === 1) { state.takenFromDiscard = card; state.mustPlay = null; }
    else { state.takenFromDiscard = null; state.mustPlay = card; }
    state.pickups[p].push(...cards);
  } else {
    reshuffleIfNeeded(state, events);
    if (!state.stock.length) return err('stockEmpty');
    card = state.stock.pop();
    cards = [card];
    state.takenFromDiscard = null;
    state.mustPlay = null;
    state.idle = 0;
  }
  state.players[p].hand.push(...cards);
  state.phase = 'play';
  events.push({ t: 'draw', p, from, card, cards });
  return { ok: true, card, cards, events };
}

/** After removing `removed` cards the player must still be able to finish the turn with a discard. */
function leavesValidHand(state, p, removed) {
  const rest = state.players[p].hand.filter((c) => !removed.includes(c));
  if (rest.length === 0) return state.settings.meldOut;
  return rest.some((c) => c !== state.takenFromDiscard);
}

function inHand(state, p, ids) {
  const hand = state.players[p].hand;
  return ids.length > 0 && new Set(ids).size === ids.length && ids.every((c) => hand.includes(c));
}

export function checkMeld(state, p, ids) {
  if (state.phase !== 'play' || state.current !== p) return err('notYourTurn');
  if (!inHand(state, p, ids)) return err('notInHand');
  const m = classify(ids);
  if (!m) return err('invalidMeld');
  if (!leavesValidHand(state, p, ids)) return err('needDiscard');
  return { ok: true, meld: m };
}

export function meld(state, p, ids) {
  const chk = checkMeld(state, p, ids);
  if (!chk.ok) return chk;
  const pl = state.players[p];
  pl.hand = pl.hand.filter((c) => !ids.includes(c));
  const m = { id: state.nextMeldId++, type: chk.meld.type, cards: chk.meld.cards, aceHigh: chk.meld.aceHigh, owner: p };
  state.melds.push(m);
  pl.melded = true;
  pl.tablePts += ids.reduce((a, c) => a + cardPoints(c, aceVal(state)), 0);
  state.idle = 0;
  const events = [{ t: 'meld', p, meldId: m.id, cards: [...m.cards] }];
  if (pl.hand.length === 0) events.push(...goOut(state, p));
  return { ok: true, meld: m, events };
}

export function checkLayoff(state, p, meldId, ids) {
  if (state.phase !== 'play' || state.current !== p) return err('notYourTurn');
  if (!state.players[p].melded) return err('meldFirst'); // rule: no lay-offs until you have a meld of your own
  if (!inHand(state, p, ids)) return err('notInHand');
  const m = state.melds.find((x) => x.id === meldId);
  if (!m) return err('noSuchMeld');
  const ext = extend(m, ids);
  if (!ext) return err('illegalLayoff');
  if (!leavesValidHand(state, p, ids)) return err('needDiscard');
  return { ok: true, ext, meld: m };
}

export function layoff(state, p, meldId, ids) {
  const chk = checkLayoff(state, p, meldId, ids);
  if (!chk.ok) return chk;
  const pl = state.players[p];
  pl.hand = pl.hand.filter((c) => !ids.includes(c));
  pl.tablePts += ids.reduce((a, c) => a + cardPoints(c, aceVal(state)), 0);
  chk.meld.cards = chk.ext.cards;
  chk.meld.aceHigh = chk.ext.aceHigh;
  state.idle = 0;
  const events = [{ t: 'layoff', p, meldId, cards: [...ids] }];
  if (pl.hand.length === 0) events.push(...goOut(state, p));
  return { ok: true, meld: chk.meld, events };
}

export function checkDiscard(state, p, id) {
  if (state.phase !== 'play' || state.current !== p) return err('notYourTurn');
  if (!state.players[p].hand.includes(id)) return err('notInHand');
  if (state.mustPlay != null && state.players[p].hand.includes(state.mustPlay)) return err('mustPlay'); // the card picked from deep in the pile must be melded first
  if (id === state.takenFromDiscard) return err('sameCard'); // cannot throw back the card just taken from the discard pile
  return { ok: true };
}

export function discard(state, p, id) {
  const chk = checkDiscard(state, p, id);
  if (!chk.ok) return chk;
  const pl = state.players[p];
  pl.hand = pl.hand.filter((c) => c !== id);
  state.discard.push(id);
  const events = [{ t: 'discard', p, card: id }];
  if (pl.hand.length === 0) events.push(...goOut(state, p));
  else events.push(...endTurn(state));
  return { ok: true, events };
}

function endTurn(state) {
  const n = state.players.length;
  // Safety net: nobody has drawn from the stock or melded for several rounds (cards just circulating).
  state.idle++;
  if (state.idle >= n * 4) return endHandDrawn(state);
  // Stock exhausted for the second time (the discard pile was already recycled once): the hand is a draw.
  if (state.stock.length === 0 && (state.reshuffles >= 1 || state.discard.length <= 1)) return endHandDrawn(state);
  state.current = (state.current + 1) % n;
  state.phase = 'draw';
  state.takenFromDiscard = null;
  state.mustPlay = null;
  state.players[state.current].meldedBeforeTurn = state.players[state.current].melded;
  return [{ t: 'turn', p: state.current }];
}

/** Apply a finished hand's points. `winner` is null for a drawn hand. */
function settle(state, winner, rummy) {
  const table = state.settings.scoring !== 'classic';
  const left = state.players.map((x, i) => handPoints(state, i));
  const tbl = state.players.map((x) => x.tablePts);
  let deltas;
  if (table) {
    deltas = state.players.map((x, i) => tbl[i] - left[i]);
    if (rummy && winner != null) deltas[winner] += tbl[winner]; // going rummy doubles what you laid down
  } else {
    deltas = state.players.map(() => 0);
    if (winner != null) {
      const base = left.reduce((a, b, i) => a + (i === winner ? 0 : b), 0);
      deltas[winner] = rummy ? base * 2 : base;
    }
  }
  state.players.forEach((x, i) => { x.score += deltas[i]; });
  if (winner != null) state.players[winner].handsWon++;
  state.phase = 'handOver';
  state.result = { winner, draw: winner == null, rummy, mode: table ? 'table' : 'classic', deltas, table: tbl, handPoints: left, gained: winner == null ? 0 : deltas[winner] };
  const events = [];
  const target = state.settings.target;
  if (target === 0) finishGame(state);
  else if (state.players.some((x) => x.score >= target)) {
    const top = Math.max(...state.players.map((x) => x.score));
    if (state.players.filter((x) => x.score === top).length === 1) finishGame(state);
  }
  if (state.over) events.push({ t: 'gameOver', winner: state.winner });
  return events;
}

function endHandDrawn(state) {
  return [{ t: 'handOver', draw: true }, ...settle(state, null, false)];
}
function goOut(state, p) {
  const rummy = !state.players[p].meldedBeforeTurn; // everything laid down in a single turn, no earlier melds
  const events = [{ t: 'out', p, rummy }];
  events.push(...settle(state, p, rummy));
  events[0].gained = state.result.gained;
  return events;
}

function finishGame(state) {
  const top = Math.max(...state.players.map((x) => x.score));
  const leaders = state.players.filter((x) => x.score === top);
  state.over = true;
  state.winner = leaders[0].id; // ties are impossible when target>0 (play on)
  if (state.settings.target === 0) state.winner = leaders.length === 1 ? leaders[0].id : (state.result?.winner ?? leaders[0].id);
  state.phase = 'gameOver';
}

/** Advance after a finished hand. */
export function nextHand(state) {
  if (state.phase !== 'handOver') return err('notHandOver');
  startHand(state);
  return { ok: true };
}

export const isHumanTurn = (state) => state.players[state.current].human && (state.phase === 'draw' || state.phase === 'play');
export const lowestScoreLeader = (state) => [...state.players].sort((a, b) => b.score - a.score)[0];
