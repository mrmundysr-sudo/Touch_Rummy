import { h, $, sleep, clamp } from '../core/dom.js';
import { prefs, stats, saveStats, saveGame, clearSavedGame, setPref } from '../core/store.js';
import { imageUrl, sceneConfig, character, cardFaceUrl, cardBackUrl, skin, t } from '../core/assets.js';
import { sfx } from '../core/audio.js';
import { haptic } from '../core/native.js';
import { newGame, draw, meld, layoff, discard, nextHand, checkMeld, checkLayoff, checkDiscard, canTakeDiscard, canDrawStock, stockLeft, handPoints } from '../engine/game.js';
import { chooseDraw, planPlay, hint } from '../engine/ai.js';
import { cardName, cardPoints, rankOf, suitOf, sortByRank, sortBySuit, RANK_NAMES, SUIT_NAMES } from '../engine/cards.js';
import { smartOrder } from '../engine/melds.js';
import { icon } from '../ui/icons.js';
import { cardEl, refreshCardEl, miniCards } from '../ui/cardview.js';
import { sceneBackdrop } from '../ui/backdrop.js';
import { openModal, closeAllModals, toast, confirmDialog } from '../ui/modal.js';
import { burstConfetti } from '../ui/confetti.js';

const SORT_MODES = ['suit', 'rank', 'smart'];
const SORT_LABEL = { suit: 'Suit', rank: 'Rank', smart: 'Smart', manual: 'Sort' };
const REASONS = {
  invalidMeld: 'Those cards don’t make a set or run',
  needDiscard: 'You need a card left to discard',
  meldFirst: 'Lay down a meld of your own first',
  illegalLayoff: 'That card doesn’t fit that meld',
  sameCard: 'You can’t discard the card you just took',
  mustPlay: 'Meld or lay off the card you picked up first',
  cannotUse: 'You couldn’t use that card right away',
  notYourTurn: 'Wait for your turn',
  notDrawPhase: 'You already drew this turn'
};

export class GameScreen {
  constructor(app) {
    this.app = app;
    this.root = $('#screen-game');
    this.state = null; this.order = []; this.selected = []; this.sortMode = prefs.sortMode || 'suit';
    this.busy = false; this.token = 0; this.holdTop = false; this.lastCounts = [];
    this.pick = null; this.hintTimer = 0; this.hintIds = []; this.hintPile = null; this.hintMeld = null;
    this.drag = null; this.meldEls = new Map(); this.handEls = new Map(); this.seatEls = [];
    this.arriving = new Set(); this.freshMelds = new Set(); this.melds = [];
  }

  // ------------------------------------------------------------------ lifecycle
  startNew() {
    const s = this.state = newGame({
      players: prefs.opponents + 1, target: prefs.target, scoring: prefs.scoring, aceInHand: prefs.aceInHand, meldOut: prefs.meldOut, difficulty: prefs.difficulty
    }, { human: prefs.playerName || 'You', boy: character('boy').name, girl: character('girl').name, dog: character('dog').name });
    this.order = []; this.selected = []; this.sortMode = prefs.sortMode;
    this.gameStats = { counted: false };
    this.build();
    this.beginHand(true);
  }
  resume(save) {
    this.state = save.state; this.order = save.ui?.order || []; this.sortMode = save.ui?.sortMode || prefs.sortMode; this.selected = [];
    this.build();
    this.syncOrder();
    this.render();
    this.loop();
  }
  destroy() { this.token++; this.busy = false; }
  persist() { if (this.state && !this.state.over) saveGame(this.state, { order: this.order, sortMode: this.sortMode }); }
  speed() { return prefs.speed === 'fast' ? 0.45 : 1; }
  async wait(ms, token = this.token) { await sleep(ms * this.speed()); return token === this.token; }

  // ------------------------------------------------------------------ DOM
  build() {
    const L = this.app.L = this.app.layoutFor(this.state.players.length - 1);
    this.L = L;
    const scene = sceneConfig(this.state.players.length - 1);
    this.scene = scene;
    this.root.replaceChildren();
    this.root.append(sceneBackdrop(scene.image, L));
    this.app.setSideBackdrop(scene.image);
    this.seatsEl = h('div#seats');
    this.hud = h('div#hud', {},
      h('button.iconbtn', { 'aria-label': 'Menu', onclick: () => { sfx('click'); this.openPause(); }, html: icon('menu') }),
      this.pill = h('div.pill'),
      h('button.iconbtn', { 'aria-label': 'Scores', onclick: () => { sfx('click'); this.openScores(); }, html: icon('trophy') }));
    this.meldsEl = h('div#melds', {}, this.meldsInner = h('div.inner'));
    this.statusEl = h('div#status', {}, h('span'));
    this.stockEl = h('div.pile.stock', { 'aria-label': 'Stock pile', onclick: () => this.onStock() }, h('div.stack'), h('div.lbl', {}, 'DRAW'));
    this.discardEl = h('div.pile.discardp', { 'aria-label': 'Discard pile', onclick: (e) => this.onDiscardPile(e) }, h('div.stack'), h('div.lbl', {}, 'DISCARD'));
    this.pilesEl = h('div#piles', {}, this.stockEl, this.discardEl);
    this.btnSort = h('button.abtn.ab-sort', { onclick: () => this.onSort() });
    this.btnHint = h('button.abtn.ab-hint', { onclick: () => this.onHint() }, h('span', { html: icon('hint') }), 'Hint');
    this.btnMeld = h('button.abtn.ab-meld', { onclick: () => this.onMeldButton() }, h('span', { html: icon('meld') }), 'Meld');
    this.btnDiscard = h('button.abtn.ab-discard', { onclick: () => this.onDiscardButton() }, h('span', { html: icon('discard') }), 'Discard');
    this.actionsEl = h('div#actions', {}, this.btnSort, this.btnHint, this.btnMeld, this.btnDiscard);
    this.handEl = h('div#hand');
    this.fxEl = h('div#fx');
    this.root.append(this.seatsEl, this.hud, this.meldsEl, this.statusEl, this.pilesEl, this.actionsEl, this.handEl, this.fxEl);
    this.meldsEl.addEventListener('pointerdown', () => {}, { passive: true });
    this.buildSeats();
    this.bindHand();
    this.meldEls.clear(); this.handEls.clear(); this.melds = [];
  }

  buildSeats() {
    const L = this.L, seats = this.scene.seats;
    this.seatEls = [];
    this.seatsEl.replaceChildren();
    const nOpp = seats.length;
    seats.forEach((sd, i) => {
      const p = i + 1;
      const px = (f) => f * L.Ws;
      const py = (f) => L.artTop + f * L.artH;
      const glowR = sd.glow.r * L.Ws;
      const glow = h('div.glow', { style: { left: px(sd.glow.x) + 'px', top: py(sd.glow.y) + 'px', width: glowR * 2 + 'px', height: glowR * 2 + 'px', transform: 'translate(-50%,-50%)' } });
      const bw = sd.bubble.w * L.Ws, bh = bw * (sd.bubble.trail === 'down' ? 0.8 : 0.72);
      const bimg = sd.bubble.trail === 'right' ? 'bubbleRight' : sd.bubble.trail === 'down' ? 'bubbleDown' : 'bubble';
      const count = h('div.count', { style: { fontSize: bh * (sd.bubble.trail === 'down' ? 0.42 : 0.5) + 'px', paddingBottom: bh * (sd.bubble.trail === 'down' ? 0.16 : 0.08) + 'px' } }, '0');
      const bubble = h('div.bubble', { style: { left: px(sd.bubble.x) + 'px', top: py(sd.bubble.y) + 'px', width: bw + 'px', height: bh + 'px' } },
        h('img', { src: imageUrl(bimg), alt: '' }), count);
      const pc = getComputedStyle(document.documentElement).getPropertyValue('--pc' + p) || '#fff';
      const nm = h('span.nm'); const sc = h('span.sc'); const dl = h('span.dealer', {}, 'D');
      const tag = h('div.tag', { style: { left: px(sd.tag.x) + 'px', top: py(sd.tag.y) + 'px', '--pcc': pc.trim() } }, nm, sc, dl);
      const bark = h('div.bark', { style: { left: px(sd.tag.x) + 'px', top: py(sd.tag.y) - L.u * 8 + 'px' } });
      this.seatsEl.append(glow, bubble, tag, bark);
      this.seatEls[p] = { glow, bubble, count, tag, nm, sc, dl, bark, cx: px(sd.bubble.x), cy: py(sd.bubble.y), bw, bh };
    });
    this.lastCounts = [];
  }

  relayout() {
    if (!this.state) return;
    const was = this.root.classList.contains('active');
    const L = this.L = this.app.L = this.app.layoutFor(this.state.players.length - 1);
    // rebuild static parts, keep state
    const sel = this.selected;
    this.build();
    this.selected = sel;
    this.syncOrder();
    this.render(true);
    if (!was) return;
  }
  applyFourColor() {
    this.root.querySelectorAll('.card').forEach((c) => { const id = c.dataset.id; if (id != null && !c.dataset.back) refreshCardEl(c, +id); });
  }

  // ------------------------------------------------------------------ hand flow
  async beginHand(first = false) {
    const token = ++this.token;
    this.selected = []; this.order = []; this.holdTop = false; this.busy = true;
    closeAllModals();
    this.syncOrder();
    // cards start hidden, then are dealt out
    this.arriving = new Set(this.state.players[0].hand);
    this.render();
    this.showTurnState(true);
    this.setStatus(`Hand ${this.state.handNo} — dealing…`);
    sfx('shuffle'); haptic('light');
    await this.dealAnimation(token);
    if (token !== this.token) return;
    this.arriving.clear();
    this.render();
    this.busy = false;
    sfx('deal');
    this.persist();
    this.loop();
  }

  async dealAnimation(token) {
    const st = this.state, n = st.players.length;
    const from = this.pileRect(this.stockEl);
    const promises = [];
    let k = 0;
    const step = 55 * this.speed();
    const handIds = this.order;
    for (let r = 0; r < 7; r++) {
      for (let q = 1; q <= n; q++) {
        const p = (st.dealer + q) % n; const delay = k++ * step;
        if (p === 0) {
          const id = handIds[r];
          const el = this.handEls.get(id);
          if (!el) continue;
          const toRect = el.getBoundingClientRect();
          promises.push(this.fly(from, toRect, id, { faceUp: false, ms: 320, delay, then: () => { this.arriving.delete(id); el.classList.remove('arriving'); sfx('cardDraw', { vol: .35, rate: 1.2 }); } }));
        } else {
          promises.push(this.fly(from, this.seatRect(p), 0, { faceUp: false, ms: 300, delay, scaleTo: 0.5 }));
        }
      }
    }
    await Promise.all(promises);
    if (token !== this.token) return;
    // the first discard card
    this.holdTop = true; this.renderPiles();
    await this.fly(from, this.pileRect(this.discardEl), st.discard[0], { faceUp: true, ms: 320 });
    this.holdTop = false; this.renderPiles(); sfx('cardPlace', { vol: .6 });
  }

  async loop() {
    const token = ++this.token;
    for (;;) {
      if (token !== this.token) return;
      const st = this.state;
      if (st.phase === 'handOver' || st.phase === 'gameOver') { await this.finishHand(token); return; }
      if (st.players[st.current].human) { this.beginHumanTurn(); return; }
      await this.aiTurn(st.current, token);
      if (token !== this.token) return;
      this.persist();
    }
  }

  beginHumanTurn() {
    this.busy = false;
    this.clearHint();
    this.render();
    this.showTurnState();
    sfx('ping', { vol: .55 }); haptic('select');
  }

  // ------------------------------------------------------------------ AI turn
  async aiTurn(p, token) {
    const st = this.state, P = st.players[p];
    this.busy = true;
    this.render();
    this.setStatus(`${P.name} is thinking…`);
    if (!(await this.wait(650, token))) return;
    // --- draw
    let from = chooseDraw(st, p);
    let r = draw(st, p, from);
    if (!r.ok && from === 'stock') { from = 'discard'; r = draw(st, p, 'discard'); }
    if (!r.ok) { from = 'stock'; r = draw(st, p, 'stock'); }
    if (!r.ok) return;
    if (r.events.some((e) => e.t === 'reshuffle')) { toast('Stock empty — shuffling the discard pile', 1800); sfx('shuffle'); }
    sfx('cardDraw'); sfx('opp', { vol: .5 });
    const srcRect = from === 'discard' ? this.pileRect(this.discardEl) : this.pileRect(this.stockEl);
    this.render();
    await this.fly(srcRect, this.seatRect(p), r.card, { faceUp: from === 'discard', ms: 420, scaleTo: 0.6 });
    this.bumpSeat(p);
    if (from === 'discard') this.bark(p, `Takes the ${this.shortName(r.card)}`);
    if (!(await this.wait(from === 'discard' ? 850 : 420, token))) return;
    // --- melds / lay-offs / discard
    const plan = planPlay(st, p);
    for (const a of plan) {
      if (token !== this.token) return;
      let res;
      if (a.type === 'meld') {
        res = meld(st, p, a.ids);
        if (!res.ok) continue;
        this.freshMelds.add(res.meld.id);
        sfx('meld'); this.voice(p, true, 0.5);
        this.bark(p, a.ids.length >= 4 ? 'Nice meld!' : 'Meld!');
        this.render(); this.popMeld(res.meld.id, p);
        if (!(await this.wait(900, token))) return;
      } else if (a.type === 'layoff') {
        res = layoff(st, p, a.meldId, a.ids);
        if (!res.ok) continue;
        sfx('layoff'); this.bark(p, 'Lay off');
        this.freshMelds.add(a.meldId);
        this.render(); this.popMeld(a.meldId, p, true);
        if (!(await this.wait(750, token))) return;
      } else {
        this.holdTop = true;
        res = discard(st, p, a.id);
        if (!res.ok) { this.holdTop = false; continue; }
        this.render();
        await this.fly(this.seatRect(p), this.pileRect(this.discardEl), a.id, { faceUp: true, ms: 420, scaleFrom: 0.5 });
        this.holdTop = false; sfx('cardPlace'); haptic('light');
        this.render();
        this.bumpSeat(p);
      }
      if (st.phase === 'handOver' || st.phase === 'gameOver') break;
    }
    this.busy = false;
  }

  shortName(id) {
    const r = rankOf(id), s = suitOf(id);
    const rn = r === 1 ? 'Ace' : r > 10 ? RANK_NAMES[r - 1] : String(r);
    return `${rn} of ${SUIT_NAMES[s]}`.replace('Spades', '♠').replace('Hearts', '♥').replace('Diamonds', '♦').replace('Clubs', '♣').replace(' of ', '');
  }
  voice(p, good, prob = 1) {
    const ch = this.state.players[p].character; if (!ch) return;
    if (Math.random() > prob) return;
    const key = character(ch)[good ? 'yes' : 'ohno'];
    if (key) sfx(key, { voice: true, vol: .9 });
  }

  // ------------------------------------------------------------------ end of hand / game
  async finishHand(token) {
    const st = this.state, res = st.result;
    this.busy = true; this.render(); this.clearSelection();
    this.setStatus(res.draw ? 'No cards left — hand drawn' : `${st.players[res.winner].name} went out!`);
    stats.hands++;
    if (!res.draw) {
      const wp = st.players[res.winner];
      if (res.winner === 0) {
        stats.handsWon++; stats.points += res.gained; stats.bestHand = Math.max(stats.bestHand, res.gained);
        if (res.rummy) stats.rummies++;
      }
      if (res.rummy) { sfx('rummy'); haptic('success'); this.banner('RUMMY!', 'Double points', true); burstConfetti(this.fxEl, 90); }
      else if (res.winner === 0) { sfx('win', { vol: .8 }); haptic('success'); this.banner('OUT!', 'You went out', true); burstConfetti(this.fxEl, 50); }
      else { this.voice(res.winner, true); this.banner('OUT!', `${wp.name} went out`); sfx('loss', { vol: .5 }); haptic('warning'); }
    }
    if (st.over) this.recordGameEnd();
    saveStats();
    if (st.over) clearSavedGame(); else this.persist();
    if (!(await this.wait(1900, token))) return;
    await this.showHandResult();
  }

  recordGameEnd() {
    const st = this.state;
    if (this.gameStats.counted) return;
    this.gameStats.counted = true;
    stats.games++;
    const won = st.winner === 0;
    if (won) { stats.wins++; stats.streak++; stats.bestStreak = Math.max(stats.bestStreak, stats.streak); } else stats.streak = 0;
    const d = prefs.difficulty;
    stats.byDifficulty[d] = stats.byDifficulty[d] || { games: 0, wins: 0 };
    stats.byDifficulty[d].games++; if (won) stats.byDifficulty[d].wins++;
  }

  showHandResult() {
    const st = this.state, res = st.result;
    return new Promise((resolve) => {
      const rows = st.players.map((P, i) => {
        const won = !res.draw && res.winner === i;
        const d = res.deltas[i];
        const cards = P.hand.length ? h('div.cards', {}, miniCards(P.hand)) : h('div.cards', {}, h('span.nocards', {}, won ? 'Went out — no cards left!' : 'No cards'));
        return h('div.rrow' + (won ? '.w' : ''), {},
          h('div.top', {}, h('span', {}, `${P.name}${won ? ' ★' : ''}`),
            h('span', {}, d ? h('span.gain' + (d < 0 ? '.neg' : ''), {}, `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}`) : '', ' ', h('span.tot', {}, ` = ${P.score}`))),
          res.mode === 'table' ? h('div.sub', {}, `Laid down ${res.table[i]}${res.handPoints[i] ? ` · ${res.handPoints[i]} left in hand` : ''}`) : (!won && res.handPoints[i] ? h('div.sub', {}, `${res.handPoints[i]} left in hand`) : null),
          cards);
      });
      const title = res.draw ? 'Hand Drawn' : (st.over ? (st.winner === 0 ? 'You Win!' : `${st.players[st.winner].name} Wins`) : (res.winner === 0 ? 'Hand Won!' : 'Hand Over'));
      const body = h('div.center', {},
        res.rummy ? h('div.badge-rummy', {}, 'RUMMY! DOUBLE POINTS') : null,
        res.draw ? h('p', {}, res.mode === 'table' ? 'The stock ran out with nobody going out. Cards laid down count for you, cards left in hand count against you.' : 'The stock ran out twice with nobody going out. Nobody scores this hand.') : null,
        h('div.result-grid', {}, rows),
        h('p', { style: { marginTop: 'calc(var(--u)*2)', fontSize: '.85em', opacity: .8 } },
          st.over ? '' : (st.settings.target ? `First to ${st.settings.target} wins` : 'Single hand match')));
      const last = st.over;
      openModal({
        title, body, dismissable: false, className: 'results', onClose: () => resolve(),
        buttons: [{ label: last ? 'See Results' : (res.draw && !st.settings.target ? 'Deal Again' : 'Next Hand'), cls: last ? 'yellow' : 'green', onClick: () => { this.afterResult(); } }]
      });
    });
  }

  afterResult() {
    const st = this.state;
    if (st.over) { this.app.showEnd(st); return; }
    nextHand(st);
    this.order = []; this.selected = [];
    this.beginHand();
  }

  // ------------------------------------------------------------------ rendering
  render(full = false) {
    this.renderSeats();
    this.renderMelds();
    this.renderPiles();
    this.renderHand();
    this.renderActions();
    this.renderHud();
  }

  renderHud() {
    const st = this.state;
    const tgt = st.settings.target ? `First to ${st.settings.target}` : 'Single hand';
    this.pill.innerHTML = `<small>Hand ${st.handNo} · ${tgt}</small><b>${st.players[0].score} pts</b>`;
  }

  renderSeats() {
    const st = this.state;
    for (let p = 1; p < st.players.length; p++) {
      const S = this.seatEls[p]; if (!S) continue;
      const P = st.players[p], n = P.hand.length;
      S.count.textContent = String(n);
      S.count.classList.toggle('low', n > 0 && n <= 3);
      S.nm.textContent = P.name; S.sc.textContent = String(P.score);
      S.dl.style.display = st.dealer === p ? '' : 'none';
      const active = st.current === p && st.phase !== 'handOver' && st.phase !== 'gameOver';
      S.glow.classList.toggle('on', active); S.bubble.classList.toggle('turn', active); S.tag.classList.toggle('turn', active);
      if (this.lastCounts[p] != null && this.lastCounts[p] !== n) this.bumpSeat(p);
      this.lastCounts[p] = n;
    }
  }
  bumpSeat(p) { const S = this.seatEls[p]; if (!S) return; S.bubble.classList.remove('bump'); void S.bubble.offsetWidth; S.bubble.classList.add('bump'); }
  bark(p, text) {
    const S = this.seatEls[p]; if (!S) return;
    S.bark.textContent = text; S.bark.classList.add('show');
    clearTimeout(S.barkT); S.barkT = setTimeout(() => S.bark.classList.remove('show'), 1300);
  }

  renderPiles() {
    const st = this.state;
    // stock
    const stack = this.stockEl.querySelector('.stack'); stack.replaceChildren();
    const left = stockLeft(st);
    const n = left === 0 ? 0 : left < 8 ? 1 : left < 20 ? 2 : 3;
    for (let i = 0; i < n; i++) { const c = h('div', { style: { transform: `translate(${(n - 1 - i) * 0.5}px, ${(n - 1 - i) * -1.1}px)` } }, cardEl(0, true)); c.querySelector('.card').dataset.back = '1'; stack.append(c); }
    this.stockEl.classList.toggle('empty', n === 0);
    let badge = this.stockEl.querySelector('.badge'); if (!badge) { badge = h('div.badge'); this.stockEl.append(badge); }
    badge.textContent = String(left); badge.style.display = left ? '' : 'none';
    // discard: every card stays visible in a fan; the stock nudges left when the run gets long
    const dst = this.discardEl.querySelector('.stack'); dst.replaceChildren();
    const pile = this.holdTop ? st.discard.slice(0, -1) : st.discard;
    const L = this.L, u = L.u, pcw = L.piles.cw, pch = L.piles.ch, N = pile.length;
    const R = L.Ws - u * 2, stock0 = (L.Ws - (2 * pcw + 9 * u)) / 2;
    let sL = stock0, gap = 9 * u, step = pcw * 0.5;
    const over = () => sL + pcw + gap + pcw + Math.max(0, N - 1) * step - R;
    if (N > 1) {
      let o = over(); if (o > 0) step = Math.max(pcw * 0.3, step - o / (N - 1));
      o = over(); if (o > 0) gap -= Math.min(o, 6 * u);
      o = over(); if (o > 0) sL -= Math.min(o, sL - u * 2);
      o = over(); if (o > 0) step = Math.max(5, step - o / (N - 1));
    }
    const fanL = sL + pcw + gap, fanW = pcw + Math.max(0, N - 1) * step;
    this.stockEl.style.left = sL + 'px';
    this.discardEl.style.left = fanL + 'px';
    this.discardEl.style.width = fanW + 'px';
    const myDraw = st.current === 0 && !this.busy && st.phase === 'draw' && !this.holdTop;
    if (!myDraw || this.pick >= N) this.pick = null;
    pile.forEach((id, i) => {
      const cls = ['dc'];
      if (this.pick != null && i >= this.pick) cls.push('sel');
      if (myDraw && !canTakeDiscard(st, 0, i)) cls.push('no');
      dst.append(h('div', { class: cls.join(' '), 'data-i': String(i), style: { left: i * step + 'px', width: pcw + 'px', height: pch + 'px', zIndex: i + 1 } }, cardEl(id)));
    });
    this.discardEl.classList.toggle('empty', N === 0);
    this.discardEl.dataset.top = N ? pile[N - 1] : '';
    const mine = st.current === 0 && !this.busy && st.phase === 'draw';
    this.stockEl.classList.toggle('pulse', mine || this.hintPile === 'stock');
    this.discardEl.classList.toggle('pulse', (mine && pile.length > 0 && !this.holdTop) || this.hintPile === 'discard');
  }

  // hand ------------------------------------------------------------
  syncOrder() {
    const hand = this.state.players[0].hand;
    this.order = this.order.filter((id) => hand.includes(id));
    const fresh = hand.filter((id) => !this.order.includes(id));
    if (fresh.length) {
      if (prefs.autoSort && this.sortMode !== 'manual') { this.order = this.order.concat(fresh); this.applySort(this.sortMode); }
      else this.order = this.order.concat(fresh);
    }
  }
  applySort(mode) {
    const ids = [...this.order];
    if (mode === 'rank') this.order = sortByRank(ids);
    else if (mode === 'smart') this.order = smartOrder(ids, this.state.settings.aceInHand);
    else this.order = sortBySuit(ids);
  }
  handMetrics() {
    const L = this.L, n = this.order.length, cw = L.hand.cw;
    const avail = L.Ws * 0.97;
    const step = n <= 1 ? 0 : Math.min(cw * 0.66, (avail - cw) / (n - 1));
    const total = step * (n - 1) + cw;
    return { cw, step, x0: (L.Ws - total) / 2, lift: L.hand.ch * 0.2 };
  }
  renderHand() {
    const st = this.state, hand = st.players[0].hand;
    this.order = this.order.filter((id) => hand.includes(id));
    for (const id of hand) if (!this.order.includes(id)) this.order.push(id);
    this.selected = this.selected.filter((id) => hand.includes(id));
    for (const [id, el] of this.handEls) if (!hand.includes(id)) { el.remove(); this.handEls.delete(id); }
    for (const id of this.order) {
      if (!this.handEls.has(id)) {
        const el = h('div.hcard', { dataset: { id: String(id) }, role: 'button', 'aria-label': cardName(id) }, cardEl(id));
        el.querySelector('.card').append(h('div.dim'));
        this.handEls.set(id, el); this.handEl.append(el);
      }
    }
    this.layoutHand();
  }
  layoutHand() {
    const m = this.handMetrics();
    const st = this.state;
    const canAct = st.current === 0 && !this.busy && st.phase === 'play';
    this.order.forEach((id, i) => {
      const el = this.handEls.get(id); if (!el || (this.drag && this.drag.id === id && this.drag.mode)) return;
      const sel = this.selected.includes(id);
      el.style.transform = `translate3d(${m.x0 + i * m.step}px, ${sel ? -m.lift : 0}px, 0)`;
      el.style.zIndex = String(i + (sel ? 50 : 0));
      el.classList.toggle('selected', sel);
      el.classList.toggle('arriving', this.arriving.has(id));
      el.classList.toggle('hint', this.hintIds.includes(id));
      el.classList.toggle('locked', canAct && id === st.takenFromDiscard);
    });
  }

  // melds area -------------------------------------------------------
  renderMelds() {
    const st = this.state, L = this.L;
    const mw = L.meld.cw, mh = mw * 1.4;
    const zoneW = this.meldsEl.clientWidth || (L.Ws - L.u * 4), zoneH = this.meldsEl.clientHeight || L.meld.h;
    const groups = st.melds.map((m) => ({ m, n: m.cards.length }));
    // choose the largest scale at which everything fits without scrolling
    let scale = 1, rowsInfo = null;
    const pack = (sc) => {
      const cw = mw * sc, step = cw * (0.52), pad = L.u * 2, gap = L.u * 1.6, rowH = cw * 1.4 + L.u * 3.2;
      let x = 0, y = 0; const pos = [];
      for (const g of groups) {
        const w = cw + (g.n - 1) * step + pad;
        if (x + w > zoneW && x > 0) { x = 0; y += rowH + gap * 0.5; }
        pos.push({ x, y, w, cw, step }); x += w + gap;
      }
      return { pos, height: y + rowH };
    };
    for (; scale >= 0.6; scale -= 0.04) { rowsInfo = pack(scale); if (rowsInfo.height <= zoneH + 1) break; }
    if (scale < 0.6) { scale = 0.6; rowsInfo = pack(scale); }
    this.meldsInner.style.height = Math.max(zoneH, rowsInfo.height) + 'px';
    const seen = new Set();
    groups.forEach((g, i) => {
      const { m } = g, p = rowsInfo.pos[i]; seen.add(m.id);
      let el = this.meldEls.get(m.id);
      if (!el) {
        el = h('div.meld', { dataset: { id: String(m.id) }, onclick: () => this.onMeldTap(m.id) });
        el.style.setProperty('--pcc', `var(--pc${m.owner % 4})`);
        this.meldEls.set(m.id, el); this.meldsInner.append(el);
      }
      el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.width = p.w + 'px'; el.style.height = p.cw * 1.4 + L.u * 3.2 + 'px';
      // cards (diff by id to preserve DOM for animations)
      const have = new Map([...el.querySelectorAll('.mc')].map((c) => [+c.dataset.id, c]));
      m.cards.forEach((cid, k) => {
        let c = have.get(cid);
        if (!c) { c = h('div.mc', { dataset: { id: String(cid) } }, cardEl(cid)); el.append(c); }
        have.delete(cid);
        c.style.width = p.cw + 'px'; c.style.height = p.cw * 1.4 + 'px'; c.style.left = L.u + k * p.step + 'px';
        c.style.zIndex = String(k);
        c.classList.toggle('arriving', this.arriving.has(cid));
      });
      for (const c of have.values()) c.remove();
      el.classList.toggle('fresh', this.freshMelds.has(m.id));
    });
    for (const [id, el] of this.meldEls) if (!seen.has(id)) { el.remove(); this.meldEls.delete(id); }
    if (this.freshMelds.size) setTimeout(() => { this.freshMelds.clear(); this.meldEls.forEach((e) => e.classList.remove('fresh')); }, 700);
    let empty = this.meldsEl.querySelector('.empty');
    if (!groups.length) {
      if (!empty) { empty = h('div.empty', {}, h('div.dash'), h('span', {}, 'Melds will appear here')); this.meldsEl.append(empty); }
    } else empty?.remove();
    this.updateTargets();
  }
  updateTargets() {
    const st = this.state;
    const canAct = st.current === 0 && !this.busy && st.phase === 'play' && this.selected.length > 0;
    for (const [id, el] of this.meldEls) {
      const ok = canAct && checkLayoff(st, 0, id, this.selected).ok;
      el.classList.toggle('target', ok || this.hintMeld === id);
    }
  }

  // actions / status --------------------------------------------------
  renderActions() {
    const st = this.state;
    const mine = st.current === 0 && !this.busy;
    const play = mine && st.phase === 'play';
    const meldOk = play && this.selected.length >= 3 && checkMeld(st, 0, this.selected).ok;
    const discOk = play && this.selected.length === 1 && checkDiscard(st, 0, this.selected[0]).ok;
    this.btnSort.innerHTML = `${icon('sort')}<span>${SORT_LABEL[this.sortMode] || 'Sort'}</span>`;
    this.btnMeld.classList.toggle('off', !meldOk); this.btnMeld.classList.toggle('ready', meldOk);
    this.btnDiscard.classList.toggle('off', !discOk); this.btnDiscard.classList.toggle('ready', discOk && this.selected.length === 1 && false);
    this.btnHint.classList.toggle('off', !(mine && (st.phase === 'draw' || play)));
    this.updateTargets();
  }
  setStatus(text, attn = false) {
    this.statusEl.firstElementChild.textContent = text;
    this.statusEl.classList.toggle('attn', attn);
  }
  showTurnState(dealing = false) {
    const st = this.state;
    if (dealing) return;
    if (st.current !== 0) { this.setStatus(`${st.players[st.current].name} is playing…`); return; }
    if (st.phase === 'draw') this.setStatus('Your turn — draw, or tap any discard', true);
    else if (st.mustPlay != null && st.players[0].hand.includes(st.mustPlay)) this.setStatus(`Play the ${this.shortName(st.mustPlay)} in a meld first`, true);
    else if (st.melds.length === 0 && !st.players[0].melded) this.setStatus('Meld sets or runs, then discard one', true);
    else this.setStatus('Meld, lay off, then discard to finish', true);
  }

  // ------------------------------------------------------------------ input: piles & buttons
  guard() { return this.state && !this.busy && this.state.current === 0 && !this.dragBlock; }
  err(msg) { sfx('error', { vol: .6 }); haptic('warning'); toast(msg, 1700, 'warn'); }

  async onStock() {
    const st = this.state;
    if (st.current !== 0 || this.busy) return;
    if (st.phase !== 'draw') return this.err('Discard a card to end your turn');
    if (!canDrawStock(st)) return this.err('The stock is empty — take the top discard');
    await this.humanDraw('stock');
  }
  async onDiscardPile(e) {
    const st = this.state;
    if (st.current !== 0 || this.busy) return;
    if (st.phase === 'draw') {
      const n = st.discard.length;
      if (!n) return this.err('The discard pile is empty');
      const dc = e?.target?.closest?.('.dc');
      const idx = dc ? +dc.dataset.i : n - 1;
      if (idx === n - 1) return this.humanDraw('discard', idx);
      const name = this.shortName(st.discard[idx]);
      if (!canTakeDiscard(st, 0, idx)) return this.err(`You can’t use the ${name} right away`);
      if (this.pick !== idx) {
        this.pick = idx; this.renderPiles(); sfx('ping', { vol: .4 });
        return toast(`Take ${n - idx} cards — you must play the ${name} this turn. Tap again to confirm`, 2600);
      }
      this.pick = null;
      return this.humanDraw('discard', idx);
    }
    if (this.selected.length === 1) return this.humanDiscard(this.selected[0]);
    this.err(this.selected.length ? 'Select just one card to discard' : 'Select a card to discard');
  }
  onDiscardButton() {
    const st = this.state;
    if (!this.guard() || st.phase !== 'play') return this.err(st.phase === 'draw' && st.current === 0 ? 'Draw a card first' : 'Wait for your turn');
    if (this.selected.length !== 1) return this.err(this.selected.length ? 'Select just one card to discard' : 'Select a card to discard');
    this.humanDiscard(this.selected[0]);
  }
  onMeldButton() {
    const st = this.state;
    if (!this.guard() || st.phase !== 'play') return this.err(st.phase === 'draw' && st.current === 0 ? 'Draw a card first' : 'Wait for your turn');
    if (this.selected.length < 3) return this.err('Select at least 3 cards to meld');
    this.humanMeld(this.selected);
  }
  onMeldTap(meldId) {
    const st = this.state;
    if (!this.guard() || st.phase !== 'play') return;
    if (!this.selected.length) return this.err('Select cards from your hand, then tap a meld to lay off');
    this.humanLayoff(meldId, this.selected);
  }
  onSort() {
    sfx('click'); haptic('select');
    const i = SORT_MODES.indexOf(this.sortMode);
    this.sortMode = SORT_MODES[(i + 1) % SORT_MODES.length];
    if (this.sortMode === 'manual') this.sortMode = 'suit';
    setPref('sortMode', this.sortMode);
    this.applySort(this.sortMode);
    this.renderHand(); this.renderActions();
    toast(`Sorted by ${SORT_LABEL[this.sortMode].toLowerCase()}`, 900);
    this.persist();
  }

  // ------------------------------------------------------------------ human actions
  async humanDraw(from, idx) {
    const st = this.state;
    let srcRects;
    if (from === 'discard') {
      const els = [...this.discardEl.querySelectorAll('.dc')];
      const start = idx ?? st.discard.length - 1;
      srcRects = els.slice(start).map((el) => el.getBoundingClientRect());
    } else srcRects = [this.pileRect(this.stockEl)];
    const r = draw(st, 0, from, idx);
    if (!r.ok) return this.err(REASONS[r.error] || 'You can’t do that now');
    this.busy = true; this.clearHint(); this.pick = null;
    if (r.events.some((e) => e.t === 'reshuffle')) { toast('Stock empty — shuffling the discard pile', 1800); sfx('shuffle'); }
    sfx('cardDraw'); haptic('light');
    const ids = r.cards, id = r.card;
    this.arriving = new Set(ids);
    this.syncOrder(); this.render();
    await Promise.all(ids.map((cid, k) => {
      const el = this.handEls.get(cid);
      return el ? this.fly(srcRects[k] || srcRects[0], el.getBoundingClientRect(), cid, { faceUp: true, ms: 360, delay: k * 70 }) : null;
    }));
    this.arriving.clear(); this.busy = false;
    this.render(); this.showTurnState(); this.persist();
    if (from === 'discard') { this.selected = []; }
    if (ids.length > 1) this.setStatus(`Play the ${this.shortName(id)} in a meld first`, true);
    else this.setStatus(from === 'discard' ? `You took the ${this.shortName(id)} — meld, lay off or discard` : 'Meld, lay off, then discard to finish', true);
  }

  async humanDiscard(id, fromRect) {
    const st = this.state;
    const chk = checkDiscard(st, 0, id);
    if (!chk.ok) return this.err(REASONS[chk.error] || 'You can’t do that');
    const el = this.handEls.get(id);
    const src = fromRect || (el ? el.getBoundingClientRect() : this.pileRect(this.discardEl));
    this.busy = true; this.clearHint();
    this.selected = this.selected.filter((x) => x !== id);
    this.holdTop = true;
    const r = discard(st, 0, id);
    this.render();
    haptic('medium');
    await this.fly(src, this.pileRect(this.discardEl), id, { faceUp: true, ms: 300 });
    this.holdTop = false; sfx('cardPlace');
    this.render(); this.persist();
    this.loop();
  }

  async humanMeld(ids) {
    const st = this.state;
    const chk = checkMeld(st, 0, ids);
    if (!chk.ok) return this.err(REASONS[chk.error] || 'Those cards don’t make a meld');
    const rects = new Map(ids.map((id) => [id, this.handEls.get(id)?.getBoundingClientRect()]));
    this.busy = true; this.clearHint();
    const r = meld(st, 0, ids);
    this.selected = [];
    this.arriving = new Set(ids);
    this.freshMelds.add(r.meld.id);
    this.render();
    sfx('meld'); haptic('success'); this.voice(1, false, 0.0);
    await this.flyToMeld(ids, rects);
    this.arriving.clear(); this.busy = false;
    this.render(); this.persist();
    if (st.phase === 'handOver' || st.phase === 'gameOver') return this.loop();
    this.showTurnState();
  }

  async humanLayoff(meldId, ids, rectsIn) {
    const st = this.state;
    const chk = checkLayoff(st, 0, meldId, ids);
    if (!chk.ok) {
      const el = this.meldEls.get(meldId);
      if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
      return this.err(REASONS[chk.error] || 'That doesn’t fit');
    }
    const rects = rectsIn || new Map(ids.map((id) => [id, this.handEls.get(id)?.getBoundingClientRect()]));
    this.busy = true; this.clearHint();
    const r = layoff(st, 0, meldId, ids);
    this.selected = this.selected.filter((x) => !ids.includes(x));
    this.arriving = new Set(ids);
    this.render();
    sfx('layoff'); haptic('success');
    await this.flyToMeld(ids, rects);
    this.arriving.clear(); this.busy = false;
    this.render(); this.persist();
    if (st.phase === 'handOver' || st.phase === 'gameOver') return this.loop();
    this.showTurnState();
  }

  async flyToMeld(ids, rects) {
    const jobs = ids.map((id, i) => {
      const target = this.meldsEl.querySelector(`.mc[data-id="${id}"]`);
      const from = rects.get(id);
      if (!target || !from) return Promise.resolve();
      return this.fly(from, target.getBoundingClientRect(), id, { faceUp: true, ms: 380, delay: i * 55, then: () => { this.arriving.delete(id); target.classList.remove('arriving'); } });
    });
    await Promise.all(jobs);
  }

  // ------------------------------------------------------------------ selection & hint
  toggleSelect(id) {
    const i = this.selected.indexOf(id);
    if (i >= 0) this.selected.splice(i, 1); else this.selected.push(id);
    this.clearHint(true);
    sfx('select', { vol: .8 }); haptic('select');
    this.layoutHand(); this.renderActions();
  }
  clearSelection() { this.selected = []; this.layoutHand(); this.renderActions(); }

  clearHint(keepToast) {
    clearTimeout(this.hintTimer);
    const had = this.hintIds.length || this.hintPile || this.hintMeld;
    this.hintIds = []; this.hintPile = null; this.hintMeld = null;
    if (had) { this.layoutHand(); this.renderPiles(); this.updateTargets(); }
  }
  onHint() {
    const st = this.state;
    if (!this.guard() || (st.phase !== 'draw' && st.phase !== 'play')) return this.err('Wait for your turn');
    sfx('hint', { vol: .7 }); haptic('light');
    this.clearHint();
    const hnt = hint(st, 0);
    if (hnt.kind === 'draw') {
      this.hintPile = hnt.from;
      const top = st.discard[st.discard.length - 1];
      toast(hnt.from === 'discard' ? `The ${this.shortName(top)} helps — take it` : 'Draw from the stock pile', 2200);
    } else {
      const a = hnt.actions[0];
      if (a.type === 'meld') { this.selected = [...a.ids]; this.hintIds = [...a.ids]; toast('These cards make a meld — tap Meld', 2400); }
      else if (a.type === 'layoff') { this.selected = [...a.ids]; this.hintIds = [...a.ids]; this.hintMeld = a.meldId; toast('This card fits a meld — tap the glowing meld', 2400); }
      else { this.selected = [a.id]; this.hintIds = [a.id]; this.hintPile = 'discard'; toast('Discard this card to finish your turn', 2400); }
    }
    this.layoutHand(); this.renderPiles(); this.renderActions();
    this.hintTimer = setTimeout(() => this.clearHint(), 4500);
  }

  // ------------------------------------------------------------------ pointer handling for the hand
  bindHand() {
    const el = this.handEl;
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointercancel', (e) => this.onUp(e, true));
  }
  cardAtPoint(x) {
    // topmost card whose horizontal slice contains x (cards overlap; later cards sit on top)
    const m = this.handMetrics(); const rect = this.handEl.getBoundingClientRect();
    const rx = x - rect.left;
    let idx = -1;
    for (let i = this.order.length - 1; i >= 0; i--) {
      const left = m.x0 + i * m.step;
      if (rx >= left && rx <= left + m.cw) { idx = i; break; }
    }
    return idx;
  }
  onDown(e) {
    if (!this.state || this.drag) return;
    const idx = this.cardAtPoint(e.clientX);
    if (idx < 0) return;
    const rect = this.handEl.getBoundingClientRect();
    if (e.clientY < rect.top - 6) return;
    const id = this.order[idx];
    this.handEl.setPointerCapture(e.pointerId);
    this.drag = { id, idx, pid: e.pointerId, sx: e.clientX, sy: e.clientY, mode: null, base: this.handMetrics(), lastIdx: idx };
  }
  onMove(e) {
    const d = this.drag; if (!d || d.pid !== e.pointerId) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    const el = this.handEls.get(d.id);
    if (!d.mode) {
      if (Math.hypot(dx, dy) < 9) return;
      const canPlay = this.state.current === 0 && !this.busy && this.state.phase === 'play';
      if (dy < -12 && Math.abs(dy) > Math.abs(dx) * 0.7 && canPlay) d.mode = 'lift';
      else if (Math.abs(dx) > 9) d.mode = 'reorder';
      else return;
      el.classList.add('dragging');
      if (d.mode === 'lift') haptic('light');
    }
    const m = d.base;
    if (d.mode === 'reorder') {
      const left = clamp(m.x0 + d.idx * m.step + dx, m.x0 - m.cw * 0.2, m.x0 + (this.order.length - 1) * m.step + m.cw * 0.2);
      el.style.transform = `translate3d(${left}px, ${this.selected.includes(d.id) ? -m.lift : 0}px, 0)`;
      const newIdx = clamp(Math.round((left - m.x0) / Math.max(1, m.step)), 0, this.order.length - 1);
      if (newIdx !== d.lastIdx) {
        this.order.splice(d.lastIdx, 1); this.order.splice(newIdx, 0, d.id); d.lastIdx = newIdx;
        this.sortMode = 'manual';
        sfx('select', { vol: .5 }); haptic('select');
        this.layoutHand();
      }
    } else {
      const left = m.x0 + d.idx * m.step + dx;
      el.style.transform = `translate3d(${left}px, ${dy}px, 0) scale(1.06)`;
      this.updateDropTargets(e.clientX, e.clientY, d);
    }
  }
  updateDropTargets(x, y, d) {
    const st = this.state;
    d.drop = null;
    const dp = this.discardEl.getBoundingClientRect();
    const pad = this.L.u * 4;
    const inDiscard = x > dp.left - pad && x < dp.right + pad && y > dp.top - pad && y < dp.bottom + pad;
    this.discardEl.classList.toggle('drop', inDiscard);
    if (inDiscard) d.drop = { kind: 'discard' };
    const ids = this.selected.includes(d.id) && this.selected.length > 1 ? this.selected : [d.id];
    for (const [mid, mel] of this.meldEls) {
      const r = mel.getBoundingClientRect();
      const over = !inDiscard && x > r.left && x < r.right && y > r.top - 4 && y < r.bottom + 4;
      const ok = over && checkLayoff(st, 0, mid, ids).ok;
      mel.classList.toggle('drop', ok);
      if (ok) d.drop = { kind: 'meld', id: mid, ids };
    }
  }
  clearDropTargets() { this.discardEl.classList.remove('drop'); this.meldEls.forEach((m) => m.classList.remove('drop')); }
  onUp(e, cancelled) {
    const d = this.drag; if (!d || d.pid !== e.pointerId) return;
    this.drag = null;
    try { this.handEl.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    const el = this.handEls.get(d.id);
    el?.classList.remove('dragging');
    this.clearDropTargets();
    if (!d.mode) {
      if (!cancelled) this.toggleSelect(d.id);
      return;
    }
    if (d.mode === 'reorder') { this.layoutHand(); this.renderActions(); this.persist(); return; }
    // lift: dropped somewhere?
    const rect = el.getBoundingClientRect();
    if (!cancelled && d.drop?.kind === 'discard') { this.humanDiscard(d.id, rect); return; }
    if (!cancelled && d.drop?.kind === 'meld') {
      const rects = new Map(d.drop.ids.map((id) => [id, id === d.id ? rect : this.handEls.get(id)?.getBoundingClientRect()]));
      this.humanLayoff(d.drop.id, d.drop.ids, rects); return;
    }
    const dpR = this.discardEl.getBoundingClientRect();
    if (!cancelled && e.clientX > dpR.left - this.L.u * 4 && e.clientX < dpR.right + this.L.u * 4 && e.clientY > dpR.top - this.L.u * 4 && e.clientY < dpR.bottom + this.L.u * 4) { this.humanDiscard(d.id, rect); return; }
    this.layoutHand(); // spring back
  }

  // ------------------------------------------------------------------ animation helpers
  stageRect() { return this.app.stage.getBoundingClientRect(); }
  pileRect(el) {
    if (el === this.discardEl) { const last = [...el.querySelectorAll('.dc')].pop(); if (last) return last.getBoundingClientRect(); }
    return el.querySelector('.stack').getBoundingClientRect();
  }
  seatRect(p) {
    const S = this.seatEls[p], sr = this.stageRect();
    const w = this.L.piles.cw * 0.7, hh = w * 1.4;
    return { left: sr.left + S.cx - w / 2, top: sr.top + S.cy - hh / 2, width: w, height: hh };
  }
  /** Fly a card clone between two viewport rects. */
  fly(from, to, id, { faceUp = true, ms = 360, delay = 0, then, scaleTo, scaleFrom } = {}) {
    return new Promise((resolve) => {
      const sr = this.stageRect();
      const w = from.width, hh = from.height;
      const el = h('div.fly', { style: { width: w + 'px', height: hh + 'px', opacity: 0 } }, cardEl(id, !faceUp));
      this.fxEl.append(el);
      const fx = from.left - sr.left, fy = from.top - sr.top;
      const sx = (to.width / w) * (scaleTo || 1), sy = (to.height / hh) * (scaleTo || 1);
      const tx = to.left - sr.left + (to.width - w * sx) / 2, ty = to.top - sr.top + (to.height - hh * sy) / 2;
      const s0 = scaleFrom || 1;
      const anim = el.animate([
        { transform: `translate(${fx}px, ${fy}px) scale(${s0})`, opacity: 1, offset: 0 },
        { transform: `translate(${(fx + tx) / 2}px, ${(fy + ty) / 2 - 18}px) scale(${(s0 + sx) / 2 * 1.06})`, opacity: 1, offset: 0.55 },
        { transform: `translate(${tx}px, ${ty}px) scale(${sx})`, opacity: 1, offset: 1 }
      ], { duration: ms * this.speed() + 40, delay: delay, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'both' });
      const done = () => { el.remove(); then?.(); resolve(); };
      anim.onfinish = done; anim.oncancel = done;
      setTimeout(() => { if (el.isConnected) done(); }, ms * 2 + delay + 300);
    });
  }
  popMeld(meldId, p, soft) {
    const el = this.meldEls.get(meldId); if (!el) return;
    const S = this.seatEls[p]; if (!S) return;
    const sr = this.stageRect(), mr = el.getBoundingClientRect();
    const dx = (sr.left + S.cx) - (mr.left + mr.width / 2), dy = (sr.top + S.cy) - (mr.top + mr.height / 2);
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.25)`, opacity: 0 }, { transform: 'translate(0,0) scale(1.06)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: soft ? 380 : 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  banner(text, sub, gold) {
    const b = h('div.banner' + (gold ? '.gold' : ''), {}, text, sub ? h('small', {}, sub) : null);
    this.fxEl.append(b); setTimeout(() => b.remove(), 1800);
  }

  // ------------------------------------------------------------------ menus
  openScores() {
    const st = this.state;
    const rows = [...st.players].map((p) => ({ p, i: p.id })).sort((a, b) => b.p.score - a.p.score).map(({ p, i }) => h('div.srow', {},
      h('span.av', { style: { '--pcc': `var(--pc${i % 4})`, backgroundColor: `var(--pc${i % 4})` } }, p.human ? 'Y' : p.name[0]),
      h('span.nm', {}, p.name + (st.dealer === i ? ' (dealer)' : '')), h('span.pt', {}, String(p.score))));
    openModal({
      title: 'Scoreboard',
      body: h('div', {}, h('div.standings', { style: { background: 'transparent', border: 0, padding: 0, backdropFilter: 'none' } }, rows),
        h('p.center', { style: { marginTop: 'calc(var(--u)*3)', opacity: .8 } }, st.settings.target ? `Hand ${st.handNo} · first to ${st.settings.target} points wins` : `Single hand match`)),
      buttons: [{ label: 'Close', cls: 'green' }]
    });
  }
  openPause() {
    const mk = (label, cls, fn) => h('button.btn.' + cls, { style: { width: '100%' }, onclick: () => { sfx('click'); fn(); } }, label);
    let m;
    m = openModal({
      title: 'Paused', className: 'small',
      body: h('div', { style: { display: 'flex', flexDirection: 'column', gap: 'calc(var(--u)*3)' } },
        mk('Resume', 'green', () => m.close()),
        mk('How to Play', 'purple', () => this.app.openHelp()),
        mk('Settings', 'orange', () => this.app.openSettings()),
        mk('Scoreboard', 'yellow', () => this.openScores()),
        mk('Quit to Menu', 'pink', async () => { if (await confirmDialog('Quit game?', 'Your game is saved — you can continue it from the main menu.', 'Quit', 'Stay')) { m.close(); this.persist(); this.app.showTitle(); } }))
    });
  }
}
