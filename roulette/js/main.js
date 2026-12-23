import { DENOMS, sumLog, total, describe, colorOf } from './rules.js';
import { TIMES, PHRASES, MAX_CARDS } from './engine.js';
import { Session, cleanCode } from './net.js';
import { Board } from './board.js';
import { card } from './cards.js';
import { defineChips, svg, fmt } from './chips.js';
import * as audio from './audio.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SEATS = ['#f0c04a', '#6fc3ee', '#f08fb1', '#9ee06f', '#f29a52', '#c3a2f5', '#5fe0c4', '#eae4d6'];

let session = null, state = null, wheel = null, denom = 25, deadline = null, duration = 1, spunKey = '', landing = 0, duelSeen = '', spoken = {}, lastTick = 0;

defineChips();
const board = new Board($('board'), {
  onBet: key => { audio.unlock(); send({ t: 'bet', key, amt: denom }); },
  onRemove: () => send({ t: 'undo' }),
  onHover: s => { hovered = s; hint(); },
});
let hovered = null;

document.fonts.load('700 60px "Bodoni Moda"').catch(() => {}).then(() => import('./wheel.js')).then(({ Wheel }) => {
  wheel = new Wheel($('wheel'), { onSound: i => audio.knock(i) });
  if (state) syncWheel(state);
}).catch(e => {
  console.error(e);
  $('wheel').append(el('p', 'net', 'La roue 3D demande WebGL, indisponible ici. Le tirage s’affiche quand même.'));
});

// ---------- accueil ----------
const params = new URLSearchParams(location.search);
$('name').value = localStorage.getItem('sz-name') || '';
if (params.get('table')) { $('join-code').value = cleanCode(params.get('table')); $('join').classList.add('primary'); }

function setUrl(code) {
  const u = new URL(location);
  code ? u.searchParams.set('table', code) : u.searchParams.delete('table');
  history.replaceState(null, '', u);
}
function busy(on, msg = '') {
  for (const id of ['create', 'join', 'solo']) $(id).disabled = on;
  $('lobby-msg').textContent = msg;
}
const explain = e => e.refused ? e.message
  : e.type === 'peer-unavailable' ? 'Aucune table avec ce code. Vérifie-le avec ton hôte.'
  : e.type === 'browser-incompatible' ? 'Ce navigateur ne permet pas le jeu à plusieurs.'
  : e.message === 'timeout' ? 'La table ne répond pas. Un réseau d’entreprise ou un VPN peut bloquer la connexion.'
  : 'Connexion impossible pour le moment. Réessaie dans un instant.';

function makeSession(name, code) {
  return new Session({
    name, code, onState: render, onError: toast,
    onStatus: s => { $('net').hidden = s !== 'reconnecting'; $('net').textContent = 'Reconnexion à la table…'; },
    onEnd: msg => { toLobby(); $('lobby-msg').textContent = msg; },
  });
}

async function enter(mode, restore) {
  const name = $('name').value.trim(), code = cleanCode($('join-code').value);
  if (mode === 'join' && code.length !== 6) return busy(false, 'Le code de table compte 6 caractères.');
  localStorage.setItem('sz-name', name);
  busy(true, mode === 'join' ? 'Connexion à la table…' : mode === 'create' ? 'Ouverture de la table…' : '');
  session = makeSession(name, code);
  try {
    if (mode === 'solo') await session.solo(restore);
    else await session[mode]();
    busy(false);
    setUrl(session.code && mode !== 'solo' ? session.code : null);
    showGame();
  } catch (e) {
    session.close(); session = state = null;
    busy(false, explain(e));
  }
}
$('lobby-form').addEventListener('submit', e => {
  e.preventDefault();
  audio.unlock();
  // Entrée dans le champ code = rejoindre
  enter(e.submitter?.value === 'create' && document.activeElement === $('join-code') ? 'join' : e.submitter?.value || 'create');
});

function showGame() {
  document.body.dataset.view = 'game';
  $('invite').hidden = !session.code;
  $('code').textContent = session.code || '';
  scrollTo(0, 0);
}
function toLobby() {
  session?.close();
  session = state = null; spunKey = ''; spoken = {}; clearTimeout(landing);
  document.body.dataset.view = 'lobby';
  $('duel').hidden = $('plaque').hidden = $('net').hidden = true;
  setUrl(null); busy(false);
}

// Rafraîchissement de page : on retrouve sa place, y compris si on hébergeait.
(async () => {
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem('sz-state')); } catch {}
  if (!saved) return;
  $('name').value = saved.name;
  if (!saved.code) return enter('solo', saved.s);
  busy(true, 'Retour à la table…');
  session = makeSession(saved.name, saved.code);
  await session.resume(saved.s);
  if (session?.role) { busy(false); setUrl(saved.code); showGame(); }
})();

// ---------- commandes ----------
function send(m) { session?.send(m); }
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400);
}
for (const d of DENOMS) {
  const b = el('button');
  b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `Jeton de ${d}`); b.dataset.d = d;
  svg('use', { href: `#chip-${d}`, x: -20, y: -20, width: 40, height: 40 }, svg('svg', { viewBox: '-20 -20 40 40' }, b));
  b.onclick = () => { denom = d; audio.unlock(); audio.tick(); rack(); };
  $('rack').append(b);
}
function rack() { for (const b of $('rack').children) b.setAttribute('aria-checked', +b.dataset.d === denom); }
rack();
for (const id of ['undo', 'clear', 'rebet', 'double']) $(id).onclick = () => send({ t: id });
$('ready').onclick = () => { audio.unlock(); send({ t: $('ready').dataset.act }); };
$('leave').onclick = toLobby;
$('help-open').onclick = () => $('help').showModal();
const muteLabel = () => { $('mute').textContent = audio.isMuted() ? 'Son coupé' : 'Son activé'; $('mute').setAttribute('aria-pressed', audio.isMuted()); };
$('mute').onclick = () => { audio.unlock(); audio.setMuted(!audio.isMuted()); muteLabel(); };
muteLabel();
$('invite').onclick = async () => {
  const u = new URL(location); u.searchParams.set('table', session.code);
  try { await navigator.clipboard.writeText(u); toast('Lien copié. Envoie-le à tes amis.'); }
  catch { prompt('Lien de la table :', u); }
};
for (const b of document.querySelectorAll('.pick')) b.onclick = () => { for (const x of document.querySelectorAll('.pick')) x.disabled = true; send({ t: 'gamble', color: b.dataset.c }); };
$('cash').onclick = () => send({ t: 'cash' });

const sayMenu = el('details', 'say-menu');
sayMenu.append(el('summary', '', 'Dire…'));
const sayList = el('div');
PHRASES.forEach((p, i) => { const b = el('button', '', p); b.onclick = () => { sayMenu.open = false; send({ t: 'say', i }); }; sayList.append(b); });
sayMenu.append(sayList);
addEventListener('click', e => { if (!sayMenu.contains(e.target)) sayMenu.open = false; });

// ---------- rendu ----------
function syncWheel(s) {
  if (s.phase === 'spin') wheel.launch(s.number, s.seed, s.elapsed);
  else if (s.history.length) wheel.rest(s.history[0]);
}

function render(s) {
  const prev = state, me = s.players.find(p => p.id === session.id);
  state = s;
  if (!me) return;
  deadline = s.left == null ? null : performance.now() + s.left;
  duration = s.phase === 'result' ? TIMES.win : TIMES[s.phase];

  const key = `${s.round}:${s.seed}`;
  if (s.phase === 'spin' && spunKey !== key) {
    spunKey = key;
    wheel?.launch(s.number, s.seed, s.elapsed);
    audio.roll((6600 - s.elapsed) / 1000);
    if (matchMedia('(max-width: 860px)').matches) scrollTo({ top: 0, behavior: 'smooth' });
    clearTimeout(landing);
    landing = setTimeout(() => plaque(s.number), Math.max(0, 8150 - s.elapsed));
  }
  if (!prev && s.phase !== 'spin') wheel && syncWheel(s);
  if (s.phase === 'bets') $('plaque').hidden = true;
  if (s.phase === 'result') {
    if ($('plaque').hidden) plaque(s.number);
    if (prev?.phase === 'spin' && me.net > 0) audio.win();
  }
  const count = p => p.players.reduce((n, q) => n + q.log.length, 0);
  if (prev && s.phase === 'bets' && count(s) > count(prev)) audio.chip();

  const showing = s.phase === 'result';
  board.render(s.players.map(p => ({ id: p.id, bets: sumLog(p.log), color: SEATS[p.seat], mine: p === me })), showing ? s.number : null, s.phase === 'bets');
  seats(s, me); controls(s, me); duel(s, me); hint();

  const h = s.history.join();
  if ($('history').dataset.h !== h) { $('history').dataset.h = h; $('history').replaceChildren(...s.history.slice(0, 24).map(n => el('li', 'bg-' + colorOf(n), n))); }
}

function plaque(n) {
  const p = $('plaque');
  p.firstElementChild.textContent = n;
  p.firstElementChild.className = 'bg-' + colorOf(n);
  p.lastElementChild.textContent = n ? describe(n).split(', ').slice(1).join(', ').replace(/^./, c => c.toUpperCase()) : 'Zéro';
  p.hidden = false;
}

// Résultat du coup, quitte ou double compris.
const netOf = p => p.gamble ? p.gamble.stake : p.net;

function seats(s, me) {
  const multi = s.players.length > 1;
  $('seats').replaceChildren(...s.players.map(p => {
    const li = el('li', 'seat' + (p.on ? '' : ' off'));
    li.style.setProperty('--c', SEATS[p.seat]);
    li.append(el('span', 'disc', p.name[0].toUpperCase()));
    const box = el('div'), staked = total(sumLog(p.log));
    box.append(el('strong', '', p === me && multi ? `${p.name} (toi)` : p.name));
    let line = fmt(p.balance), cls = '';
    if (!p.on) line = 'Déconnecté';
    else if (s.phase === 'result' && p.staked && p.log.length) {
      const net = netOf(p);
      line = `${fmt(p.balance)}  (${net > 0 ? '+' : ''}${fmt(net)})`; cls = net > 0 ? 'net-up' : net < 0 ? 'net-down' : '';
    } else if (staked) line = `${fmt(p.balance)}, mise ${fmt(staked)}`;
    box.append(el('span', cls, line));
    li.append(box);
    if (p !== me && p.gamble?.cards.length) li.append(card(p.gamble.cards.at(-1)));
    if (s.phase === 'bets' && p.ready && multi) { const d = el('i', 'ok'); d.title = 'Prêt'; li.append(d); }
    if (p.say) {
      const old = spoken[p.id];
      if (!old || old.n !== p.say.n) spoken[p.id] = { n: p.say.n, at: old || p.say.n === 1 ? performance.now() : -1e9 };
      const age = performance.now() - spoken[p.id].at;
      if (age < 3400) { const b = el('span', 'bubble', PHRASES[p.say.i]); b.style.animationDelay = `-${age}ms`; li.append(b); }
    }
    return li;
  }), ...(multi ? [sayMenu] : []));
}

function controls(s, me) {
  const open = s.phase === 'bets', staked = total(sumLog(me.log)), broke = open && me.balance < DENOMS[0] && !me.log.length;
  $('balance').textContent = fmt(me.balance);
  $('staked').textContent = fmt(staked);
  for (const b of $('rack').children) b.disabled = !open || +b.dataset.d > me.balance;
  $('undo').disabled = $('clear').disabled = !open || !me.log.length;
  $('double').disabled = !open || !me.log.length || staked > me.balance;
  $('rebet').disabled = !open || !!me.log.length || !me.prev.length || me.prev.reduce((a, [, x]) => a + x, 0) > me.balance;
  const r = $('ready'), solo = s.players.filter(p => p.on).length < 2;
  r.dataset.act = broke ? 'rebuy' : 'ready';
  r.textContent = broke ? 'Reprendre 2 000' : solo ? 'Lancer la bille' : me.ready && open ? 'Prêt, annuler' : 'Je suis prêt';
  r.classList.toggle('on', me.ready && open);
  r.disabled = !open || (!broke && !s.players.some(p => p.log.length));
  $('phase').textContent = open ? 'Faites vos jeux' : s.phase === 'spin' ? 'Rien ne va plus' : describe(s.number).replace(/^./, c => c.toUpperCase());
}

function hint() {
  if (!state) return;
  const s = state, me = s.players.find(p => p.id === session?.id);
  if (!me) return;
  let t = '';
  if (s.phase === 'bets') {
    const sec = deadline == null ? null : Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
    t = hovered ? `${hovered.label}, paie ${hovered.pays} pour 1${sec == null ? '' : ` (${sec} s)`}` : sec == null ? 'La première mise lance le compte à rebours' : `Départ de la bille dans ${sec} s`;
  } else if (s.phase === 'spin') t = 'La bille tourne';
  else if (me.log.length) { const net = netOf(me); t = net > 0 ? `Tu gagnes ${fmt(net)}` : net < 0 ? `Tu perds ${fmt(-net)}` : 'Coup nul'; }
  if ($('hint').textContent !== t) $('hint').textContent = t;
}

function duel(s, me) {
  const g = me.gamble, box = $('duel');
  const id = `${s.round}:${g?.cards.length}:${g?.done}`;
  if (s.phase !== 'result' || !g || (g.done && !g.cards.length)) { box.hidden = true; duelSeen = ''; return; }
  if (duelSeen === id) return;
  const fresh = duelSeen !== '' && g.cards.length && !duelSeen.startsWith(`${s.round}:${g.cards.length}:`);
  duelSeen = id;
  const text = $('duel-text');
  const last = g.cards.at(-1);
  text.replaceChildren();
  if (last && !last.ok) text.append('Perdu. La banque reprend ton bénéfice, ta mise de départ est sauve.');
  else if (g.done) text.append(g.cards.length === MAX_CARDS ? 'Cinq bonnes cartes ! ' : 'Encaissé. ', el('b', '', `+${fmt(g.stake)}`));
  else text.append(last ? 'Gagné ! ' : 'Bénéfice du coup : ', el('b', '', `+${fmt(g.stake)}`), el('br'), `De quelle couleur est la prochaine carte ? Tu vises ${fmt(g.stake * 2)}.`);
  const cards = g.cards.map((c, i) => card(c, fresh && i === g.cards.length - 1));
  if (!g.done) cards.push(card(null));
  $('duel-cards').replaceChildren(...cards);
  $('duel-acts').hidden = $('cash').hidden = g.done;
  for (const b of document.querySelectorAll('.pick')) b.disabled = false;
  $('cash').textContent = `Garder mes ${fmt(g.stake)}`;
  if (fresh) { audio.flip(); if (last.ok) setTimeout(audio.win, 350); }
  box.hidden = false;
}

(function loop() {
  requestAnimationFrame(loop);
  if (!state) return;
  const left = deadline == null ? 0 : Math.max(0, deadline - performance.now()), bar = $('bar');
  bar.style.transform = `scaleX(${state.phase === 'spin' ? 0 : Math.min(1, left / duration)})`;
  const hurry = state.phase === 'bets' && deadline != null && left < 6000;
  bar.classList.toggle('hurry', hurry);
  const sec = Math.ceil(left / 1000);
  if (sec !== lastTick) { lastTick = sec; hint(); if (hurry && sec > 0) audio.tick(); }
})();
