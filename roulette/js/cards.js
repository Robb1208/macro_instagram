// Cartes à jouer dessinées en SVG (disposition classique des enseignes, figures en médaillon).
import { svg } from './chips.js';
const SUIT = [
  'M0-10C3-5 9-2 9 3.4 9 7.4 4 8.6 1.4 5.2 1.6 8 2.4 9.4 4 10H-4C-2.4 9.4-1.6 8-1.4 5.2-4 8.6-9 7.4-9 3.4-9-2-3-5 0-10Z',
  'M0 10C-3 5-9 1-9-4.4-9-8 -6-9.6-3.8-9.2-1.8-8.9-.5-7.4 0-5.6 .5-7.4 1.8-8.9 3.8-9.2 6-9.6 9-8 9-4.4 9 1 3 5 0 10Z',
  'M0-10A4.6 4.6 0 0 1 3.7-2.6 4.7 4.7 0 1 1 1.4 4.6C1.6 7.6 2.4 9.4 4 10H-4C-2.4 9.4-1.6 7.6-1.4 4.6A4.7 4.7 0 1 1-3.7-2.6 4.6 4.6 0 0 1 0-10Z',
  'M0-10C2-6 5-2.6 7.4 0 5 2.6 2 6 0 10-2 6-5 2.6-7.4 0-5-2.6-2-6 0-10Z',
];
const NAMES = ['pique', 'cœur', 'trèfle', 'carreau'];
const RANK = r => ({ 1: 'A', 11: 'V', 12: 'D', 13: 'R' })[r] || String(r);
const L = -15, C = 0, D = 15;
const PIPS = {
  2: [[C, -32], [C, 32]], 3: [[C, -32], [C, 0], [C, 32]],
  4: [[L, -32], [D, -32], [L, 32], [D, 32]], 5: [[L, -32], [D, -32], [C, 0], [L, 32], [D, 32]],
  6: [[L, -32], [D, -32], [L, 0], [D, 0], [L, 32], [D, 32]], 7: [[L, -32], [D, -32], [C, -16], [L, 0], [D, 0], [L, 32], [D, 32]],
  8: [[L, -32], [D, -32], [C, -16], [L, 0], [D, 0], [C, 16], [L, 32], [D, 32]],
  9: [[L, -33], [D, -33], [L, -11], [D, -11], [C, 0], [L, 11], [D, 11], [L, 33], [D, 33]],
  10: [[L, -33], [D, -33], [C, -22], [L, -11], [D, -11], [L, 11], [D, 11], [C, 22], [L, 33], [D, 33]],
};
const CROWN = {
  11: 'M-11 4C-6-2 6-2 11 4L9-5C5-9-5-9-9-5ZM8-6C12-16 17-13 14-8', // toque à plume
  12: 'M-11 4-13-7-6-2 0-11 6-2 13-7 11 4Z',
  13: 'M-11 4-12-6-6-3-3-9H-1.2V-12H-3.4V-14H-1.2V-16H1.2V-14H3.4V-12H1.2V-9H3L6-3 12-6 11 4Z',
};

function face({ suit, rank }) {
  const color = suit % 2 ? '#b01824' : '#17151a';
  const s = svg('svg', { viewBox: '-35 -50 70 100', class: 'face', role: 'img', 'aria-label': `${RANK(rank)} de ${NAMES[suit]}` });
  const pip = (x, y, k, parent = s, flip) => svg('path', { d: SUIT[suit], fill: color, transform: `translate(${x} ${y}) scale(${flip ? -k : k})` }, parent);
  for (const rot of [0, 180]) {
    const g = svg('g', { transform: `rotate(${rot})` }, s);
    svg('text', { x: -28.5, y: -36.5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: color, class: 'chip-num', 'letter-spacing': rank === 10 ? -1.4 : 0 }, g).textContent = RANK(rank);
    pip(-28.5, -29, .42, g);
  }
  if (rank === 1) pip(0, 0, 2);
  else if (rank <= 10) for (const [x, y] of PIPS[rank]) pip(x, y, .72, s, y > 0);
  else {
    svg('rect', { x: -21, y: -41, width: 42, height: 82, rx: 2, fill: '#fbf3df', stroke: '#b98a35', 'stroke-width': .8 }, s);
    svg('path', { d: 'M-21 14 21-14', stroke: '#b98a35', 'stroke-width': .8 }, s);
    for (const rot of [0, 180]) {
      const g = svg('g', { transform: `rotate(${rot})` }, s);
      pip(-14, -33, .5, g);
      svg('path', { d: CROWN[rank], fill: '#d5a340', stroke: '#6e4a10', 'stroke-width': .7, 'stroke-linejoin': 'round', transform: 'translate(3 -25) scale(.8)' }, g);
      svg('text', { x: 3, y: -4, 'text-anchor': 'middle', 'font-size': 21, 'font-weight': 700, fill: color, class: 'chip-num' }, g).textContent = RANK(rank);
    }
  }
  return s;
}

function back() {
  const s = svg('svg', { viewBox: '-35 -50 70 100', class: 'back', 'aria-hidden': 'true' });
  const d = svg('defs', {}, s), p = svg('pattern', { id: 'card-back', width: 8, height: 8, patternUnits: 'userSpaceOnUse' }, d);
  svg('path', { d: 'M4 0 8 4 4 8 0 4Z', fill: 'none', stroke: '#e6c27a', 'stroke-width': .7 }, p);
  svg('circle', { cx: 4, cy: 4, r: .9, fill: '#e6c27a' }, p);
  svg('rect', { x: -31, y: -46, width: 62, height: 92, rx: 2.5, fill: '#6d1220' }, s);
  svg('rect', { x: -28, y: -43, width: 56, height: 86, fill: 'url(#card-back)', stroke: '#e6c27a', 'stroke-width': .9 }, s);
  svg('circle', { r: 12, fill: '#6d1220', stroke: '#e6c27a', 'stroke-width': .9 }, s);
  svg('text', { y: 5.4, 'text-anchor': 'middle', 'font-size': 16, 'font-weight': 700, fill: '#e6c27a', class: 'chip-num' }, s).textContent = '0';
  return s;
}

export function card(c, flip = false) {
  const el = document.createElement('div');
  el.className = 'card' + (c ? ' up' : '') + (flip ? ' flip' : '');
  const inner = document.createElement('div');
  inner.append(back());
  if (c) inner.append(face(c));
  el.append(inner);
  return el;
}
