// Tapis : SVG horizontal sur grand écran, vertical sur mobile.
import { SPOTS, spotAt, REDS } from './rules.js';
import { svg, stack } from './chips.js';

const V = { h: { cu: 64, cv: 70, co: 50 }, v: { cu: 46, cv: 72, co: 52 } };

export class Board {
  constructor(el, { onBet, onRemove, onHover }) {
    Object.assign(this, { el, onBet, onRemove, onHover });
    this.mq = matchMedia('(max-width: 860px)');
    this.mq.addEventListener('change', () => { this.draw(); if (this.args) this.render(...this.args); });
    this.draw();
  }

  y(v) { const m = this.m; return v <= 3 ? v * m.cv : 3 * m.cv + (v - 3) * m.co; }
  xy(u, v) { const x = u * this.m.cu, y = this.y(v); return this.vertical ? [this.H - y, x] : [x, y]; }

  // Sur les cases larges, le jeton se pose à côté du libellé.
  chipXY(s) {
    const w = s.rect ? s.rect[2] - s.rect[0] : 1;
    return this.xy(s.u + (w === 4 ? 1.45 : w === 2 ? .68 : 0), s.v);
  }

  draw() {
    this.vertical = this.mq.matches;
    this.m = V[this.vertical ? 'v' : 'h'];
    this.H = this.y(5);
    const L = 14 * this.m.cu, W = this.vertical ? this.H : L, H = this.vertical ? L : this.H;
    const root = this.svg = svg('svg', { viewBox: `-4 -4 ${W + 8} ${H + 8}`, class: 'board', role: 'group', 'aria-label': 'Tapis de mises' });
    this.cells = {};
    for (const s of Object.values(SPOTS)) if (s.rect) this.cell(s);
    this.win = svg('g', {}, root);
    this.chips = svg('g', { 'pointer-events': 'none' }, root);
    this.marker = svg('circle', { r: 5, class: 'aim', visibility: 'hidden', 'pointer-events': 'none' }, root);

    const spot = e => {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM().inverse());
      const [x, y] = this.vertical ? [p.y, this.H - p.x] : [p.x, p.y];
      const v = y <= 3 * this.m.cv ? y / this.m.cv : 3 + (y - 3 * this.m.cv) / this.m.co;
      return spotAt(x / this.m.cu, v);
    };
    root.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.hover(spot(e)); });
    root.addEventListener('pointerleave', () => this.hover(null));
    root.addEventListener('click', e => {
      if (e.detail === 0) return; // clavier : géré par la case
      const s = spot(e);
      if (s) { this.onBet(s.key); if (e.pointerType !== 'mouse') { this.hover(s); clearTimeout(this.ht); this.ht = setTimeout(() => this.hover(null), 700); } }
    });
    root.addEventListener('contextmenu', e => { e.preventDefault(); this.onRemove(); });
    this.el.replaceChildren(root);
  }

  cell(s) {
    const [u0, v0, u1, v1] = s.rect, [ax, ay] = this.xy(u0, v0), [bx, by] = this.xy(u1, v1);
    const x = Math.min(ax, bx), y = Math.min(ay, by), w = Math.abs(ax - bx), h = Math.abs(ay - by), cx = x + w / 2, cy = y + h / 2;
    const g = svg('g', { class: 'cell', tabindex: 0, role: 'button', 'aria-label': `${s.label}, paie ${s.pays} pour 1` }, this.svg);
    this.cells[s.key] = g;
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.onBet(s.key); } });
    if (s.key === 'n0') { // extrémité arrondie, comme sur un vrai tapis
      const r = 34;
      svg('path', { class: 'line', d: this.vertical
        ? `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`
        : `M${x + w} ${y}H${x + r}Q${x} ${y} ${x} ${y + r}V${y + h - r}Q${x} ${y + h} ${x + r} ${y + h}H${x + w}Z` }, g);
    } else svg('rect', { class: 'line', x, y, width: w, height: h }, g);
    const text = (str, cls, dy = 0, rot = 0) => { const t = svg('text', { x: cx, y: cy + dy, class: cls, ...(rot ? { transform: `rotate(${rot} ${cx} ${cy})` } : {}) }, g); t.textContent = str; };
    const n = s.nums.length === 1 ? s.nums[0] : null;
    if (n !== null) {
      if (n) svg('ellipse', { cx, cy, rx: this.vertical ? 25 : 24, ry: this.vertical ? 18 : 27, class: REDS.has(n) ? 'red' : 'black' }, g);
      text(n, 'num');
    } else if (s.key === 'red' || s.key === 'black') {
      const a = this.vertical ? 15 : 34, b = this.vertical ? 28 : 15;
      svg('path', { d: `M${cx - a} ${cy}L${cx} ${cy - b}L${cx + a} ${cy}L${cx} ${cy + b}Z`, class: `${s.key} gem` }, g);
    } else {
      const label = s.key[0] === 'c' ? '2 à 1' : s.key[0] === 'd' ? ['1ʳᵉ', '2ᵉ', '3ᵉ'][s.key[1] - 1] + ' douzaine'
        : (this.vertical ? { low: '1–18', high: '19–36' } : { low: 'Manque', high: 'Passe' })[s.key] || s.label;
      text(label, 'out', 0, this.vertical && s.key[0] !== 'c' ? 90 : 0);
    }
  }

  hover(s) {
    if (s === this.hot) return;
    this.hot = s;
    for (const [k, g] of Object.entries(this.cells)) g.classList.toggle('lit', !!s && (k === s.key || (SPOTS[k].nums.length === 1 && s.nums.includes(SPOTS[k].nums[0]))));
    if (s && !s.rect) { const [x, y] = this.xy(s.u, s.v); this.marker.setAttribute('cx', x); this.marker.setAttribute('cy', y); }
    this.marker.setAttribute('visibility', s && !s.rect ? 'visible' : 'hidden');
    this.onHover(s);
  }

  // players : [{ bets, color, mine }] ; number : tirage à marquer, ou null.
  render(players, number, open) {
    this.args = [players, number, open];
    this.el.classList.toggle('closed', !open);
    const seen = new Map(this.chips.__keys || []), keys = new Map(), byspot = {};
    this.chips.replaceChildren();
    for (const p of [...players].sort((a, b) => a.mine - b.mine)) for (const [k, a] of Object.entries(p.bets)) (byspot[k] ||= []).push([p, a]);
    const spots = Object.keys(byspot).sort((a, b) => this.xy(SPOTS[a].u, SPOTS[a].v)[1] - this.xy(SPOTS[b].u, SPOTS[b].v)[1]);
    for (const k of spots) {
      const s = SPOTS[k], [x, y] = this.chipXY(s), many = byspot[k].length > 1;
      byspot[k].forEach(([p, amount], i) => {
        const a = i / byspot[k].length * 6.283 + 2.2, d = many ? 11 : 0, id = p.id + k;
        const g = stack(this.chips, amount, x + Math.cos(a) * d, y + Math.sin(a) * d * .8, many ? 28 : 34, p.color, p.mine);
        keys.set(id, amount);
        if (seen.get(id) !== amount) g.classList.add('new');
        if (number != null) g.classList.add(s.nums.includes(number) ? 'won' : 'lost');
      });
    }
    this.chips.__keys = [...keys];
    for (const [k, g] of Object.entries(this.cells)) g.classList.toggle('hit', number != null && SPOTS[k].nums.includes(number));
    this.win.replaceChildren();
    if (number != null) {
      const [u0, v0, u1, v1] = SPOTS['n' + number].rect, [ax, ay] = this.xy(u0, v0), [bx, by] = this.xy(u1, v1);
      svg('rect', { x: Math.min(ax, bx) + 3, y: Math.min(ay, by) + 3, width: Math.abs(ax - bx) - 6, height: Math.abs(ay - by) - 6, rx: 5, class: 'winbox' }, this.win);
    }
  }
}
