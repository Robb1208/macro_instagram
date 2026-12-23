// Réseau pair-à-pair (PeerJS / WebRTC). L'hôte détient l'identifiant de la table ; s'il part,
// un joueur restant reprend cet identifiant et relance l'arbitre depuis le dernier état reçu.
import { Table } from './engine.js';

const PREFIX = 'salon-zero-fr-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PING = 2000, SILENCE = 9000;
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ALPHABET[b % 32]).join('');
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

const sleep = ms => new Promise(r => setTimeout(r, ms));

function peerOptions() {
  // En local seulement : ?signal=9000 vise un serveur de signalisation de test.
  const port = new URLSearchParams(location.search).get('signal');
  return port && ['localhost', '127.0.0.1'].includes(location.hostname)
    ? { host: location.hostname, port: +port, path: '/', secure: false, debug: 0 } : { debug: 0 };
}

function openPeer(id) {
  return new Promise((ok, ko) => {
    const peer = id ? new window.Peer(id, peerOptions()) : new window.Peer(peerOptions());
    const timer = setTimeout(() => { peer.destroy(); ko(new Error('timeout')); }, 10000);
    peer.once('open', () => { clearTimeout(timer); ok(peer); });
    peer.on('error', e => { clearTimeout(timer); if (!peer.open) { peer.destroy(); ko(e); } });
  });
}

// L'identifiant public dérive d'un secret propre à l'onglet : voir l'identifiant d'un joueur
// ne permet pas de prendre sa place.
async function publicId(secret) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(secret)));
  return Array.from(new Uint8Array(h).slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
}

export class Session {
  constructor({ name, code, onState, onError, onStatus, onEnd }) {
    Object.assign(this, { name, code, onState, onError, onStatus, onEnd });
    this.secret = sessionStorage.getItem('sz-secret') || crypto.randomUUID();
    sessionStorage.setItem('sz-secret', this.secret);
    this.state = null;
    this.closed = false;
    this.onHide = () => this.goodbye();
    addEventListener('pagehide', this.onHide);
  }

  async solo(restore) {
    this.id = await publicId(this.secret);
    this.host(null, restore);
  }

  async create() {
    this.id = await publicId(this.secret);
    for (let i = 0; i < 3; i++) {
      this.code = newCode();
      try { return this.host(await openPeer(PREFIX + this.code)); }
      catch (e) { if (e.type !== 'unavailable-id') throw e; }
    }
    throw new Error('unavailable');
  }

  async join() {
    this.id = await publicId(this.secret);
    await this.connect();
  }

  async resume(state) {
    this.id = await publicId(this.secret);
    this.state = state;
    await this.recover();
  }

  host(peer, restore = null) {
    this.role = 'host';
    this.peer = peer;
    this.conns = new Map();
    this.table = new Table({ restore, onChange: () => this.broadcast() });
    this.table.join(this.id, this.name);
    this.timers = [setInterval(() => this.table.tick(), 200)];
    this.onStatus('online');
    if (!peer) return;
    this.timers.push(setInterval(() => {
      for (const [conn, c] of this.conns) {
        if (Date.now() - c.seen > SILENCE) this.drop(conn);
        else if (conn.open) conn.send({ t: 'ping' });
      }
    }, PING));
    peer.on('connection', conn => this.accept(conn));
    peer.on('disconnected', () => { if (!this.closed && this.peer === peer && !peer.destroyed) setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 1500); });
    peer.on('error', e => {
      // Un autre joueur a repris la table pendant notre absence : on redevient simple joueur.
      if (e.type === 'unavailable-id' && this.peer === peer && !this.closed) { this.teardown(); this.recover(); }
    });
  }

  accept(conn) {
    const c = { id: null, seen: Date.now() };
    this.conns.set(conn, c);
    conn.on('data', async m => {
      if (!m || typeof m !== 'object') return;
      c.seen = Date.now();
      if (m.t === 'ping') return;
      if (m.t === 'hello') {
        if (c.id) return;
        const id = await publicId(m.secret);
        for (const [other, o] of this.conns) if (o.id === id && other !== conn) {
          o.id = null;
          if (other.open) other.send({ t: 'refused', m: 'Ta place a été ouverte dans un autre onglet.' });
          setTimeout(() => this.drop(other), 500);
        }
        const err = id === this.id ? 'Cette place est déjà prise.' : this.table.join(id, m.name);
        if (err) { conn.send({ t: 'refused', m: err }); setTimeout(() => this.drop(conn), 500); return; }
        c.id = id;
        this.sendTo(conn);
      } else if (c.id) {
        const err = this.table.act(c.id, m);
        if (err) conn.send({ t: 'err', m: err });
      }
    });
    conn.on('close', () => this.drop(conn));
    conn.on('error', () => this.drop(conn));
  }

  drop(conn) {
    const c = this.conns.get(conn);
    if (!c) return;
    this.conns.delete(conn);
    conn.close();
    if (c.id) this.table.leave(c.id);
  }

  sendTo(conn) { if (conn.open) conn.send({ t: 'state', s: this.table.snapshot() }); }

  broadcast() {
    const s = this.table.snapshot();
    for (const [conn, c] of this.conns) if (c.id && conn.open) conn.send({ t: 'state', s });
    this.receive(s);
  }

  receive(s) {
    this.state = s;
    try { sessionStorage.setItem('sz-state', JSON.stringify({ code: this.code || null, name: this.name, s })); } catch {}
    this.onState(s);
  }

  async connect() {
    const peer = await openPeer();
    if (this.closed) return peer.destroy();
    await new Promise((ok, ko) => {
      const conn = peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
      let live = false, seen = Date.now();
      const fail = e => {
        clearTimeout(timer); clearInterval(beat);
        if (this.peer === peer) this.peer = null;
        peer.destroy();
        if (this.closed) return;
        if (!live) return ko(e);
        live = false;
        if (e.refused) this.end(e.message); else this.recover();
      };
      const timer = setTimeout(() => fail(new Error('timeout')), 12000);
      const beat = setInterval(() => {
        if (!live) return;
        if (Date.now() - seen > SILENCE) fail(new Error('silence'));
        else if (conn.open) conn.send({ t: 'ping' });
      }, PING);
      peer.on('error', e => { if (!live) fail(e); });
      conn.on('open', () => conn.send({ t: 'hello', secret: this.secret, name: this.name }));
      conn.on('close', () => fail(new Error('closed')));
      conn.on('data', m => {
        seen = Date.now();
        if (m.t === 'state') {
          if (!live) {
            live = true; clearTimeout(timer);
            Object.assign(this, { role: 'guest', peer, conn });
            this.onStatus('online'); ok();
          }
          this.receive(m.s);
        } else if (m.t === 'err') this.onError(m.m);
        else if (m.t === 'bye') fail(new Error('bye'));
        else if (m.t === 'refused') { const e = new Error(m.m); e.refused = true; fail(e); }
      });
    });
  }

  // Rejoindre la table, ou la reprendre si plus personne ne l'héberge.
  async recover() {
    this.onStatus('reconnecting');
    const others = (this.state?.players || []).filter(p => p.on || p.id === this.id);
    const rank = Math.max(0, others.findIndex(p => p.id === this.id));
    for (let i = 0; i < 14 && !this.closed; i++) {
      try { return await this.connect(); }
      catch (e) {
        if (this.closed) return;
        if (e.refused) return this.end(e.message);
        if (e.type === 'peer-unavailable' && i >= rank && this.state) {
          try {
            const peer = await openPeer(PREFIX + this.code);
            if (this.closed) return peer.destroy();
            return this.host(peer, this.state);
          } catch {}
        }
      }
      await sleep(1200 + Math.random() * 600);
    }
    if (!this.closed) this.end('La connexion à la table est perdue.');
  }

  send(m) {
    if (this.role === 'host') {
      const err = this.table?.act(this.id, m);
      if (err) this.onError(err);
    } else if (this.conn?.open) this.conn.send(m);
  }

  goodbye() {
    if (this.role === 'host') for (const conn of this.conns?.keys() || []) if (conn.open) conn.send({ t: 'bye' });
    this.peer?.destroy();
  }

  teardown() {
    this.timers?.forEach(clearInterval);
    this.peer?.destroy();
    Object.assign(this, { timers: [], peer: null, table: null, conns: new Map(), role: null });
  }

  end(reason) { this.close(); this.onEnd(reason); }

  close() {
    this.closed = true;
    removeEventListener('pagehide', this.onHide);
    this.goodbye();
    this.teardown();
    sessionStorage.removeItem('sz-state');
  }
}
