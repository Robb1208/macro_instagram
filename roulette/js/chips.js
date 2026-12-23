import { breakdown } from './rules.js';
const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.append(e);
  return e;
};
export const CHIP = {
  5: ['#b3202c', '#7c1019'], 25: ['#1f7a4d', '#0e4a2c'], 100: ['#23222a', '#0b0a0e'],
  500: ['#5b3a95', '#372060'], 1000: ['#d08a1d', '#8d560a'],
};
export const fmt = n => n.toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');

// Symboles réutilisés par le tapis et le râtelier (rayon 20, centre 0,0).
export function defineChips() {
  const root = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }, document.body);
  const defs = svg('defs', {}, root);
  const shine = svg('radialGradient', { id: 'chip-shine', cx: '35%', cy: '25%', r: '85%' }, defs);
  for (const [o, c, a] of [[0, '#fff', .32], [.45, '#fff', 0], [1, '#000', .35]]) svg('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, shine);
  for (const [d, [c, dark]] of Object.entries(CHIP)) {
    const s = svg('symbol', { id: `chip-${d}`, viewBox: '-20 -20 40 40', overflow: 'visible' }, defs);
    svg('circle', { r: 20, fill: c }, s);
    // Inserts d'argile sur la tranche : 6 blocs ivoire, chacun barré de deux traits.
    for (let i = 0; i < 6; i++) {
      const g = svg('g', { transform: `rotate(${i * 60})` }, s);
      svg('path', { d: 'M-4.6-19.46A20 20 0 0 1 4.6-19.46L3.3-14.2A14.6 14.6 0 0 0-3.3-14.2Z', fill: '#f4ecdb' }, g);
      svg('path', { d: 'M-1.4-19.6-1.1-14.6M1.4-19.6 1.1-14.6', stroke: c, 'stroke-width': .9 }, g);
    }
    svg('circle', { r: 14.3, fill: dark }, s);
    svg('circle', { r: 13.2, fill: 'none', stroke: '#f4ecdb', 'stroke-width': 1, 'stroke-dasharray': '1.6 1.6', opacity: .75 }, s);
    svg('circle', { r: 11.6, fill: '#f7f0e1' }, s);
    svg('circle', { r: 10.6, fill: 'none', stroke: c, 'stroke-width': .5 }, s);
    const t = svg('text', { y: 3.9, 'text-anchor': 'middle', 'font-size': d > 99 ? (d > 999 ? 9 : 10) : 12, 'font-weight': 700, class: 'chip-num', fill: dark, 'letter-spacing': -.3 }, s);
    t.textContent = d;
    svg('circle', { r: 20, fill: 'url(#chip-shine)' }, s);
    svg('circle', { r: 19.6, fill: 'none', stroke: '#000', 'stroke-opacity': .35, 'stroke-width': .8 }, s);
  }
}

// Pile vue de haut, légèrement décalée ; au plus 6 jetons visibles.
export function stack(parent, amount, x, y, size, seatColor, mine) {
  const chips = breakdown(amount), shown = chips.length > 6 ? chips.slice(0, 6) : chips;
  const g = svg('g', { transform: `translate(${x} ${y})`, class: 'stack' }, parent);
  const inner = svg('g', { class: 'drop' }, g), r = size / 2;
  svg('ellipse', { cx: 2, cy: 3.5, rx: r + 1, ry: r, fill: '#000', opacity: .38 }, inner);
  shown.forEach((d, i) => {
    svg('circle', { cy: -i * 2.6 + 1.6, r, fill: CHIP[d][1] }, inner);
    svg('use', { href: `#chip-${d}`, x: -r, y: -r - i * 2.6, width: size, height: size }, inner);
  });
  const top = -(shown.length - 1) * 2.6;
  svg('circle', { cy: top, r: r + 1, fill: 'none', stroke: seatColor, 'stroke-width': mine ? 2.2 : 1.8 }, inner);
  if (chips.length > 1) {
    const s = String(amount), w = s.length * 5.6 + 8;
    svg('rect', { x: -w / 2, y: top + r - 5, width: w, height: 12, rx: 6, fill: '#100c0a', opacity: .9 }, inner);
    svg('text', { y: top + r + 4.2, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, fill: '#fff' }, inner).textContent = s;
  }
  return g;
}
