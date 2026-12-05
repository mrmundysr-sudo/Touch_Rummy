import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCode as C, cardPoints, makeDeck, rankOf, suitOf } from '../www/js/engine/cards.js';
import { classify, extend, bestPartition, candidateMelds, smartOrder } from '../www/js/engine/melds.js';
import { newGame, draw, meld, layoff, discard, nextHand, handPoints, startHand, HAND_SIZE } from '../www/js/engine/game.js';
import { playComputerTurn, chooseDraw, planPlay, hint } from '../www/js/engine/ai.js';

const ids = (s) => s.split(' ').map(C);

test('deck has 52 unique cards with correct suit/rank maths', () => {
  const d = makeDeck();
  assert.equal(new Set(d).size, 52);
  assert.equal(rankOf(C('AS')), 1); assert.equal(rankOf(C('KC')), 13);
  assert.equal(suitOf(C('AS')), 0); assert.equal(suitOf(C('KC')), 3);
});

test('card values follow the rules (Ace 1/15, face 10, others 5)', () => {
  assert.equal(cardPoints(C('AS'), 1), 1);
  assert.equal(cardPoints(C('AS'), 15), 15);
  for (const c of ['JH', 'QD', 'KC']) assert.equal(cardPoints(C(c)), 10);
  for (const c of ['2S', '5H', '9D', 'TC']) assert.equal(cardPoints(C(c)), 5);
});

test('sets: 3 or 4 of a kind in different suits', () => {
  assert.equal(classify(ids('7S 7H 7D'))?.type, 'set');
  assert.equal(classify(ids('7S 7H 7D 7C'))?.type, 'set');
  assert.equal(classify(ids('7S 7H')), null);
  assert.equal(classify(ids('7S 7H 8D')), null);
});

test('runs: consecutive same suit, ace low or high, never wraps', () => {
  assert.equal(classify(ids('4H 5H 6H'))?.type, 'run');
  assert.equal(classify(ids('6H 4H 5H')).cards.join(), ids('4H 5H 6H').join());
  assert.equal(classify(ids('AH 2H 3H'))?.type, 'run');
  assert.equal(classify(ids('QH KH AH'))?.aceHigh, true);
  assert.equal(classify(ids('KH AH 2H')), null, 'no wrap-around');
  assert.equal(classify(ids('4H 5H 7H')), null, 'gap');
  assert.equal(classify(ids('4H 5H 6S')), null, 'mixed suits');
  assert.equal(classify(ids('2H 3H')), null, 'too short');
  assert.equal(classify(ids('JH QH KH AH'))?.cards.at(-1), C('AH'));
});

test('lay-off extends runs at either end and sets to four; rejects illegal ones', () => {
  const run = classify(ids('4H 5H 6H'));
  assert.ok(extend(run, ids('7H')));
  assert.ok(extend(run, ids('3H')));
  assert.ok(extend(run, ids('7H 8H')));
  assert.equal(extend(run, ids('8H')), null);
  assert.equal(extend(run, ids('7S')), null);
  const set = classify(ids('9S 9H 9D'));
  assert.ok(extend(set, ids('9C')));
  assert.equal(extend(set, ids('9S')), null);
  assert.equal(extend(set, ids('8C')), null);
  const qk = classify(ids('QH KH JH'));
  assert.equal(extend(qk, ids('AH')).aceHigh, true);
  const low = classify(ids('2H 3H 4H'));
  assert.equal(extend(low, ids('AH')).aceHigh, false);
});

test('best partition minimises deadwood', () => {
  const p = bestPartition(ids('4H 5H 6H 9S 9D 9C KS'));
  assert.equal(p.melds.length, 2);
  assert.deepEqual(p.deadwood, [C('KS')]);
  assert.equal(p.deadValue, 10);
  // a card can only be in one meld: 5H shared by run and set — pick the better split
  const q = bestPartition(ids('5H 5S 5D 4H 6H 3H KC'), 15);
  assert.equal(q.deadValue, 20); // run 3-4-5-6H, leftovers 5S 5D KC
});

test('candidateMelds covers sub-runs and 4-sets', () => {
  const c = candidateMelds(ids('2H 3H 4H 5H')); // runs: 234, 345, 2345
  assert.equal(c.length, 3);
  const s = candidateMelds(ids('7S 7H 7D 7C')); // quad + four triples
  assert.equal(s.length, 5);
});

function rig(hands, discardTop, stock = []) {
  const g = newGame({ players: hands.length, seed: 1, scoring: 'classic' });
  g.players.forEach((p, i) => (p.hand = hands[i]));
  g.discard = [discardTop];
  g.stock = stock.length ? stock : [C('2C'), C('3C'), C('4C'), C('5C'), C('6C'), C('7C'), C('8C')];
  g.current = 0; g.phase = 'draw'; g.melds = []; g.takenFromDiscard = null;
  g.players.forEach((p) => { p.melded = false; p.meldedBeforeTurn = false; });
  g.result = null; g.over = false; g.reshuffles = 0;
  return g;
}

test('deal: 7 cards each, one card turned up, left of dealer starts', () => {
  for (const n of [2, 3, 4]) {
    const g = newGame({ players: n, seed: 42 });
    assert.ok(g.players.every((p) => p.hand.length === HAND_SIZE));
    assert.equal(g.discard.length, 1);
    assert.equal(g.stock.length, 52 - n * 7 - 1);
    assert.equal(g.current, (g.dealer + 1) % n);
  }
});

test('turn order: must draw before playing; cannot act out of turn', () => {
  const g = rig([ids('4H 5H 6H 9S 9D KC QC'), ids('2S 2D 8C 8D JH JD TS')], C('AS'));
  assert.equal(meld(g, 0, ids('4H 5H 6H')).error, 'notYourTurn');
  assert.equal(discard(g, 0, C('KC')).error, 'notYourTurn');
  assert.equal(draw(g, 1, 'stock').error, 'notYourTurn');
  assert.ok(draw(g, 0, 'stock').ok);
  assert.equal(draw(g, 0, 'stock').error, 'notDrawPhase');
});

test('lay-off is refused until the player has made a meld of their own', () => {
  const g = rig([ids('KC QC 8S 8D 2H 3D 9C'), ids('2S 2D 8C 8D JH JD TS')], C('AS'));
  g.melds.push({ id: 99, type: 'run', cards: ids('4H 5H 6H'), aceHigh: false, owner: 1 });
  draw(g, 0, 'stock');
  g.players[0].hand.push(C('7H'));
  assert.equal(layoff(g, 0, 99, [C('7H')]).error, 'meldFirst');
});

test('cannot discard the card just taken from the discard pile, but may use it in a meld', () => {
  const g = rig([ids('4H 5H 9S 9D KC QC 2D'), ids('2S 2D 8C 8D JH JD TS')], C('6H'));
  draw(g, 0, 'discard');
  assert.equal(discard(g, 0, C('6H')).error, 'sameCard');
  assert.ok(meld(g, 0, ids('4H 5H 6H')).ok);
  assert.ok(discard(g, 0, C('KC')).ok);
  assert.equal(g.current, 1);
});

test('standard rummy: cannot go out by melding every card (a spare discard is required)', () => {
  const g = rig([ids('4H 5H 6H 7H'), ids('2S 2D 8C 8D JH JD TS')], C('AS'), ids('9S 2C 3C 4C 5C'));
  g.players[0].hand = ids('4H 5H 6H');
  g.stock.push(C('9H')); // will draw 9H
  draw(g, 0, 'stock');
  assert.equal(meld(g, 0, ids('4H 5H 6H')).ok, true);       // leaves 9H -> fine
  const h = rig([ids('4H 5H 6H')], C('AS'));
  h.players = [h.players[0], { ...h.players[0], id: 1, hand: ids('2S 3S'), human: false }];
  h.players[0].hand = ids('4H 5H 6H'); h.stock = ids('KS');
  draw(h, 0, 'stock');
  h.players[0].hand = ids('4H 5H 6H');
  assert.equal(meld(h, 0, ids('4H 5H 6H')).error, 'needDiscard');
});

test('variant: meldOut lets a player go out by melding all cards', () => {
  const g = rig([ids('4H 5H 6H 9S'), ids('2S 3D 8C')], C('AS'), ids('KS'));
  g.settings.meldOut = true; g.settings.target = 0;
  g.players[0].hand = ids('4H 5H 6H');
  g.stock = [C('KS')];
  draw(g, 0, 'stock'); g.players[0].hand = ids('4H 5H 6H');
  const r = meld(g, 0, ids('4H 5H 6H'));
  assert.ok(r.ok); assert.equal(g.phase, 'gameOver');
  assert.equal(g.result.winner, 0);
});

test('going out by discarding the last card scores opponents hand points', () => {
  const g = rig([ids('4H 5H 6H 7S'), ids('KS 2D 8C 8D'), ids('AS 3S')], C('9C'), ids('JC'));
  g.settings.aceInHand = 15; g.settings.target = 0;
  g.players[0].melded = true; g.players[0].meldedBeforeTurn = true; // earlier melds => not rummy
  g.melds.push({ id: 1, type: 'run', cards: ids('2H 3H 4H'), aceHigh: false, owner: 0 });
  g.players[0].hand = ids('7S');
  draw(g, 0, 'stock');  // JC
  g.players[0].hand = ids('7S');
  assert.ok(discard(g, 0, C('7S')).ok);
  assert.equal(g.phase, 'gameOver');
  const base = 10 + 5 + 5 + 5 + 15 + 5;
  assert.equal(g.result.rummy, false);
  assert.equal(g.result.gained, base);
  assert.equal(g.players[0].score, base);
});

test('going rummy (all cards in one turn, no earlier melds) doubles the score', () => {
  const g = rig([ids('4H 5H 6H 9S 9D 9C KS'), ids('2S 2D 8C QD'), ids('7S 3D')], C('AD'), ids('JC 3C'));
  g.settings.aceInHand = 1; g.settings.target = 0;
  g.players[0].hand = ids('4H 5H 6H 9S 9D 9C');
  draw(g, 0, 'stock'); // 3C
  assert.ok(meld(g, 0, ids('4H 5H 6H')).ok);
  assert.ok(meld(g, 0, ids('9S 9D 9C')).ok);
  assert.ok(discard(g, 0, C('3C')).ok);
  const base = 5 + 5 + 5 + 10 + 5 + 5;
  assert.equal(g.result.rummy, true);
  assert.equal(g.result.gained, base * 2);
});

test('target score continues the match with a new hand; reaching it ends the game', () => {
  const g = rig([ids('4H 5H 6H 7S'), ids('KS KD KC QD')], C('9C'), ids('JC 2C'));
  g.settings.target = 30;
  g.players[0].melded = g.players[0].meldedBeforeTurn = true;
  g.melds.push({ id: 1, type: 'run', cards: ids('2H 3H 4H'), aceHigh: false, owner: 0 });
  g.players[0].hand = ids('7S');
  draw(g, 0, 'stock'); g.players[0].hand = ids('7S');
  discard(g, 0, C('7S'));
  assert.equal(g.result.gained, 40);
  assert.equal(g.over, true); // 40 >= 30
  const h = rig([ids('4H 5H 6H 7S'), ids('KS 2D')], C('9C'), ids('JC 2C'));
  h.settings.target = 100;
  h.players[0].melded = h.players[0].meldedBeforeTurn = true;
  h.melds.push({ id: 1, type: 'run', cards: ids('2H 3H 4H'), aceHigh: false, owner: 0 });
  h.players[0].hand = ids('7S'); draw(h, 0, 'stock'); h.players[0].hand = ids('7S'); discard(h, 0, C('7S'));
  assert.equal(h.over, false);
  assert.equal(h.phase, 'handOver');
  const dealer = h.dealer;
  nextHand(h);
  assert.equal(h.phase, 'draw'); assert.equal(h.dealer, (dealer + 1) % 2);
  assert.ok(h.players.every((p) => p.hand.length === 7));
  assert.equal(h.players[0].score, 15);
});

test('empty stock is refilled from the discard pile (top card stays)', () => {
  const g = rig([ids('4H 5H 9S 9D KC QC 2D'), ids('2S 2D 8C 8D JH JD TS')], C('AS'));
  g.stock = [];
  g.discard = ids('3S 4S 5S 6S 7S');
  const r = draw(g, 0, 'stock');
  assert.ok(r.ok);
  assert.equal(g.discard.length, 1);
  assert.equal(g.discard[0], C('7S'));
  assert.ok(r.events.some((e) => e.t === 'reshuffle'));
});

test('stock exhausted a second time ends the hand as a draw with no score', () => {
  const g = rig([ids('4H 5H 9S 9D KC QC 2D'), ids('2S 2D 8C 8D JH JD TS')], C('AS'), ids('3S'));
  g.reshuffles = 1;
  draw(g, 0, 'stock'); // takes the last stock card
  const r = discard(g, 0, C('KC'));
  assert.ok(r.ok);
  assert.equal(g.phase, 'handOver');
  assert.equal(g.result.draw, true);
  assert.deepEqual(g.players.map((p) => p.score), [0, 0]);
});

test('hint returns a legal suggestion', () => {
  const g = newGame({ players: 2, seed: 3 });
  g.current = 0;
  const h = hint(g, 0);
  assert.equal(h.kind, 'draw');
});

for (const diff of ['easy', 'medium', 'hard']) {
  test(`simulation (${diff}): 200 full games end legally, cards are conserved`, () => {
    let hands = 0, rummys = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const n = 2 + (seed % 3);
      const g = newGame({ players: n, seed, difficulty: diff, target: 100 });
      let guard = 0;
      while (!g.over) {
        if (++guard > 20000) assert.fail('game did not end, seed ' + seed);
        if (g.phase === 'handOver') { hands++; if (g.result.rummy) rummys++; nextHand(g); continue; }
        playComputerTurn(g, g.current);
        const total = g.stock.length + g.discard.length + g.melds.reduce((s, m) => s + m.cards.length, 0) + g.players.reduce((s, p) => s + p.hand.length, 0);
        assert.equal(total, 52, `card conservation, seed ${seed}`);
      }
      assert.ok(g.players.some((p) => p.score >= 100));
    }
    assert.ok(hands > 200);
  });
}

test('deep discard pick takes every card above and the chosen card must be melded', () => {
  const st = newGame({ players: 2, seed: 7 });
  const p = st.current;
  // hand has 7C 8C, discard pile (bottom->top): 9C, KD, 2S
  st.players[p].hand = [6 + 26, 7 + 26, 0, 14, 15, 30, 40]; // 7C 8C + fillers (ids: clubs=suit 2)
  const nineC = 8 + 26, kd = 12 + 13 + 13 * 0, twoS = 1;
  st.discard = [nineC, 25, twoS];
  assert.equal(draw(st, p, 'discard', 5).ok, false); // out of range
  const r = draw(st, p, 'discard', 0);
  assert.ok(r.ok);
  assert.equal(r.cards.length, 3);
  assert.equal(st.discard.length, 0);
  assert.equal(st.mustPlay, nineC);
  assert.equal(discard(st, p, 0).error, 'mustPlay');
  const m = meld(st, p, [6 + 26, 7 + 26, nineC]);
  assert.ok(m.ok);
  assert.ok(discard(st, p, 0).ok);
});

test('deep pick refused when the chosen card is unusable', () => {
  const st = newGame({ players: 2, seed: 3 });
  const p = st.current;
  st.players[p].hand = [0, 14, 28, 3, 17, 31, 45];
  st.discard = [12, 1, 2];
  assert.equal(draw(st, p, 'discard', 0).error, 'cannotUse');
});

test('table scoring: laid-down cards score for you, cards left in hand count against you', () => {
  const g = rig([ids('4H 5H 6H 9S 9D 9C'), ids('KD 2D 8C'), ids('AS 3S')], C('AD'), ids('JC 3C'));
  g.settings.scoring = 'table'; g.settings.target = 0;
  g.players[1].tablePts = 20; // opponent 1 had laid 20 down earlier
  assert.ok(draw(g, 0, 'stock').ok);
  assert.ok(meld(g, 0, ids('4H 5H 6H')).ok);
  assert.ok(meld(g, 0, ids('9S 9D 9C')).ok);
  assert.ok(discard(g, 0, C('3C')).ok);
  assert.equal(g.result.mode, 'table');
  assert.equal(g.result.rummy, true);
  assert.deepEqual(g.result.deltas, [60, 0, -20]); // 30 doubled for rummy; 20-20; 0-20
  assert.deepEqual(g.players.map((p) => p.score), [60, 0, -20]);
});
