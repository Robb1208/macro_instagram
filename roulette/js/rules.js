// Règles pures de la roulette européenne : aucune dépendance au navigateur.
export const WHEEL = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
export const REDS = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export const DENOMS = [5, 25, 100, 500, 1000];
export const START_BALANCE = 2000;
export const MAX_SPOT = 5000;

export const colorOf = n => n === 0 ? 'zero' : REDS.has(n) ? 'red' : 'black';

export function describe(n) {
  if (n === 0) return 'Zéro';
  return `${n}, ${REDS.has(n) ? 'rouge' : 'noir'}, ${n % 2 ? 'impair' : 'pair'} et ${n < 19 ? 'manque' : 'passe'}`;
}

// Chaque mise : numéros couverts, position (u, v) sur le tapis, et rectangle si c'est une case.
// u : 0-1 zéro, 1-13 numéros, 13-14 colonnes. v : 0-3 numéros, 3-4 douzaines, 4-5 chances simples.
export const SPOTS = {};
const add = (key, nums, u, v, label, rect = null) => {
  // 36 / couverture - 1 donne le rapport exact de toutes les mises (35, 17, 11, 8, 5, 2, 1).
  SPOTS[key] = { key, nums, u, v, label, rect, pays: 36 / nums.length - 1 };
};
const all = Array.from({ length: 36 }, (_, i) => i + 1);
const at = (c, r) => 3 * c + 3 - r;

add('n0', [0], .5, 1.5, 'Zéro', [0, 0, 1, 3]);
for (let c = 0; c < 12; c++) {
  const u = c + 1.5, first = at(c, 2);
  for (let r = 0; r < 3; r++) {
    const n = at(c, r);
    add(`n${n}`, [n], u, r + .5, `Plein ${n}`, [c + 1, r, c + 2, r + 1]);
    if (c < 11) add(`h${n}`, [n, n + 3], u + .5, r + .5, `Cheval ${n}-${n + 3}`);
    if (r < 2) add(`v${n}`, [n - 1, n], u, r + 1, `Cheval ${n - 1}-${n}`);
    if (r < 2 && c < 11) add(`q${n}`, [n - 1, n, n + 2, n + 3], u + .5, r + 1, `Carré ${n - 1}-${n + 3}`);
  }
  add(`t${first}`, [first, first + 1, first + 2], u, 3, `Transversale ${first}-${first + 2}`);
  if (c < 11) add(`x${first}`, [0, 1, 2, 3, 4, 5].map(i => first + i), u + .5, 3, `Sixain ${first}-${first + 5}`);
}
for (let r = 0; r < 3; r++) add(`z${3 - r}`, [0, 3 - r], 1, r + .5, `Cheval 0-${3 - r}`);
add('z23', [0, 2, 3], 1, 1, 'Transversale 0-2-3');
add('z12', [0, 1, 2], 1, 2, 'Transversale 0-1-2');
add('z123', [0, 1, 2, 3], 1, 3, 'Carré 0-1-2-3');
for (let r = 0; r < 3; r++) add(`c${3 - r}`, all.filter(n => n % 3 === (3 - r) % 3), 13.5, r + .5, `Colonne ${3 - r}`, [13, r, 14, r + 1]);
for (let d = 0; d < 3; d++) add(`d${d + 1}`, all.slice(d * 12, d * 12 + 12), 3 + 4 * d, 3.5, `${['Première', 'Deuxième', 'Troisième'][d]} douzaine`, [1 + 4 * d, 3, 5 + 4 * d, 4]);
[
  ['low', 'Manque', n => n < 19], ['even', 'Pair', n => n % 2 === 0], ['red', 'Rouge', n => REDS.has(n)],
  ['black', 'Noir', n => !REDS.has(n)], ['odd', 'Impair', n => n % 2 === 1], ['high', 'Passe', n => n > 18],
].forEach(([k, label, f], i) => add(k, all.filter(f), 2 + 2 * i, 4.5, label, [1 + 2 * i, 4, 3 + 2 * i, 5]));

const spotList = Object.values(SPOTS);
const inside = spotList.filter(s => s.v <= 3 && s.u < 13.2);

// Mise visée par un pointeur en coordonnées tapis : les traits donnent chevaux, carrés, etc.
export function spotAt(u, v) {
  if (u < 0 || u > 14 || v < 0 || v > 5) return null;
  if (v <= 3.16 && u < 13) {
    if (u < .8) return v <= 3 ? SPOTS.n0 : null;
    let best = null, bd = Infinity;
    for (const s of inside) {
      if (s.key === 'n0') continue;
      const d = Math.hypot(s.u - u, s.v - v) - (s.nums.length === 1 ? .12 : 0);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  return spotList.find(s => s.rect && u >= s.rect[0] && u <= s.rect[2] && v >= s.rect[1] && v <= s.rect[3]) || null;
}

export const sumLog = log => {
  const bets = {};
  for (const group of log) for (const [k, a] of group) bets[k] = (bets[k] || 0) + a;
  return bets;
};
export const total = bets => Object.values(bets).reduce((a, b) => a + b, 0);
export const payout = (bets, n) => Object.entries(bets)
  .reduce((sum, [k, a]) => sum + (SPOTS[k].nums.includes(n) ? a * (SPOTS[k].pays + 1) : 0), 0);

export function breakdown(amount) {
  const out = [];
  for (const d of [...DENOMS].reverse()) while (amount >= d) { out.push(d); amount -= d; }
  return out; // du plus gros au plus petit
}
