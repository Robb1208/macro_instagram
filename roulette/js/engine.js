// Arbitre de la table. Tourne uniquement chez l'hôte ; les autres joueurs envoient des actions.
import { SPOTS, DENOMS, START_BALANCE, MAX_SPOT, sumLog, total, payout } from './rules.js';

export const TIMES = { bets: 30000, spin: 9600, lose: 5500, win: 10000, grace: 90000 };
export const MAX_PLAYERS = 8;
export const MAX_CARDS = 5;
export const PHRASES = ['Bien joué !', 'Aïe…', 'Tout sur le rouge', 'On se dépêche ?', 'Banco !'];

export function secureInt(max) {
  const limit = Math.floor(2 ** 32 / max) * max, buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % max;
}

export class Table {
  constructor({ rng = secureInt, now = () => Date.now(), onChange = () => {}, restore = null } = {}) {
    Object.assign(this, { rng, now, onChange });
    this.s = { phase: 'bets', round: 1, deadline: null, history: [], number: null, seed: 0, spinStart: 0, players: [] };
    if (restore) {
      const { left, elapsed, ...rest } = structuredClone(restore);
      this.s = { ...rest, deadline: left == null ? null : now() + Math.max(left, 1500), spinStart: now() - elapsed };
      for (const p of this.s.players) { p.on = false; p.offAt = now(); }
    }
  }

  snapshot() {
    const { deadline, spinStart, ...rest } = this.s, t = this.now();
    return structuredClone({ ...rest, left: deadline == null ? null : Math.max(0, deadline - t), elapsed: t - spinStart });
  }

  player(id) { return this.s.players.find(p => p.id === id); }

  join(id, name) {
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Joueur';
    let p = this.player(id);
    if (!p) {
      if (this.s.players.length >= MAX_PLAYERS) return 'La table est complète (8 joueurs).';
      const used = new Set(this.s.players.map(q => q.seat));
      let seat = 0;
      while (used.has(seat)) seat++;
      p = { id, seat, balance: START_BALANCE, log: [], prev: [], ready: false, win: 0, net: 0, staked: 0, gamble: null, rebuys: 0, say: null };
      this.s.players.push(p);
    }
    Object.assign(p, { name, on: true, offAt: 0 });
    this.onChange();
    return null;
  }

  leave(id) {
    const p = this.player(id);
    if (!p || !p.on) return;
    Object.assign(p, { on: false, offAt: this.now() });
    this.checkReady();
    this.checkGambles();
    this.onChange();
  }

  // Renvoie un message d'erreur destiné au joueur, ou null.
  act(id, m) {
    const p = this.player(id);
    if (!p || !m) return null;
    const err = this.apply(p, m);
    if (!err) this.onChange();
    return err;
  }

  place(p, group) {
    const bets = sumLog(p.log), sum = group.reduce((a, [, x]) => a + x, 0);
    if (!group.length) return 'Aucune mise à rejouer.';
    if (sum > p.balance) return 'Solde insuffisant.';
    for (const [k, a] of group) {
      bets[k] = (bets[k] || 0) + a;
      if (bets[k] > MAX_SPOT) return `Maximum ${MAX_SPOT} par emplacement.`;
    }
    p.balance -= sum;
    p.log.push(group);
    p.ready = false;
    if (this.s.deadline == null) this.s.deadline = this.now() + TIMES.bets;
    return null;
  }

  refund(p, groups) {
    for (const g of groups) for (const [, a] of g) p.balance += a;
    p.ready = false;
    if (this.s.players.every(q => !q.log.length)) this.s.deadline = null;
  }

  apply(p, m) {
    const s = this.s;
    if (m.t === 'say') {
      if (!Number.isInteger(m.i) || !PHRASES[m.i]) return null;
      p.say = { i: m.i, n: (p.say?.n || 0) + 1 };
      return null;
    }
    if (m.t === 'gamble' || m.t === 'cash') return this.gamble(p, m);
    if (s.phase !== 'bets') return 'Rien ne va plus.';
    switch (m.t) {
      case 'bet':
        if (!Object.hasOwn(SPOTS, m.key) || !DENOMS.includes(m.amt)) return 'Mise invalide.';
        return this.place(p, [[m.key, m.amt]]);
      case 'rebet': return p.log.length ? 'Efface tes mises avant de rejouer.' : this.place(p, p.prev);
      case 'double': return this.place(p, Object.entries(sumLog(p.log)));
      case 'undo': if (p.log.length) this.refund(p, [p.log.pop()]); return null;
      case 'clear': { const g = p.log; p.log = []; this.refund(p, g); return null; }
      case 'ready':
        if (s.players.every(q => !q.log.length)) return 'Place au moins une mise.';
        p.ready = !p.ready;
        this.checkReady();
        return null;
      case 'rebuy':
        if (p.balance >= DENOMS[0] || p.log.length) return 'Il te reste des jetons.';
        p.balance = START_BALANCE; p.rebuys++;
        return null;
    }
    return null;
  }

  checkReady() {
    const s = this.s, on = s.players.filter(p => p.on);
    if (s.phase === 'bets' && on.length && on.every(p => p.ready) && s.players.some(p => p.log.length)) this.spin();
  }

  spin() {
    const s = this.s;
    Object.assign(s, { phase: 'spin', number: this.rng(37), seed: this.rng(1e6), spinStart: this.now(), deadline: this.now() + TIMES.spin });
  }

  settle() {
    const s = this.s;
    for (const p of s.players) {
      const bets = sumLog(p.log);
      p.staked = total(bets);
      p.win = payout(bets, s.number);
      p.net = p.win - p.staked;
      p.balance += p.win;
      if (p.log.length) p.prev = Object.entries(bets);
      p.gamble = p.net > 0 ? { stake: p.net, cards: [], done: !p.on } : null;
    }
    s.history = [s.number, ...s.history].slice(0, 60);
    s.phase = 'result';
    s.deadline = this.now() + (s.players.some(p => p.gamble && !p.gamble.done) ? TIMES.win : TIMES.lose);
  }

  gamble(p, m) {
    const g = p.gamble;
    if (this.s.phase !== 'result' || !g || g.done) return 'Trop tard pour doubler.';
    if (m.t === 'cash') g.done = true;
    else {
      if (m.color !== 'red' && m.color !== 'black') return null;
      const suit = this.rng(4), rank = this.rng(13) + 1; // 0 pique, 1 cœur, 2 trèfle, 3 carreau
      const ok = (suit % 2 ? 'red' : 'black') === m.color;
      g.cards.push({ suit, rank, ok });
      if (ok) { p.balance += g.stake; g.stake *= 2; g.done = g.cards.length >= MAX_CARDS; }
      else { p.balance -= g.stake; g.stake = 0; g.done = true; }
      this.s.deadline = this.now() + TIMES.win;
    }
    this.checkGambles();
    return null;
  }

  checkGambles() {
    const s = this.s, played = s.players.filter(p => p.gamble);
    if (s.phase === 'result' && played.length && played.every(p => p.gamble.done || !p.on)) {
      s.deadline = Math.min(s.deadline, this.now() + 3200);
    }
  }

  tick() {
    const s = this.s, t = this.now();
    const before = s.players.length;
    if (s.phase === 'bets') s.players = s.players.filter(p => p.on || t - p.offAt < TIMES.grace || p.log.length);
    if (s.players.length !== before) this.onChange();
    if (s.deadline == null || t < s.deadline) return;
    if (s.phase === 'bets') this.spin();
    else if (s.phase === 'spin') this.settle();
    else {
      Object.assign(s, { phase: 'bets', deadline: null, round: s.round + 1 });
      for (const p of s.players) Object.assign(p, { log: [], ready: false, gamble: null });
    }
    this.onChange();
  }
}
