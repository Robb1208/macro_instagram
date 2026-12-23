import test from 'node:test';
import assert from 'node:assert/strict';
import { SPOTS, WHEEL, spotAt, payout, breakdown } from '../js/rules.js';
import { Table, TIMES, MAX_PLAYERS } from '../js/engine.js';

function setup(numbers = []) {
  const clock = { t: 1000 };
  const t = new Table({ now: () => clock.t, rng: max => numbers.length ? numbers.shift() : 0 });
  return { t, clock, pass: ms => { clock.t += ms; t.tick(); } };
}

test('roue complète et 157 mises distinctes', () => {
  assert.equal(new Set(WHEEL).size, 37);
  const sets = Object.values(SPOTS).map(s => [...s.nums].sort((a, b) => a - b).join());
  assert.equal(new Set(sets).size, sets.length);
  // 37 pleins, 60 chevaux, 14 transversales, 23 carrés, 11 sixains, 3 col., 3 douz., 6 simples
  assert.equal(sets.length, 157);
});

test('avantage de la maison identique (1/37) sur chaque mise', () => {
  for (const k of Object.keys(SPOTS)) {
    let sum = 0;
    for (let n = 0; n < 37; n++) sum += payout({ [k]: 1 }, n);
    assert.equal(sum, 36, k);
  }
});

test('chaque emplacement est atteignable au pointeur', () => {
  for (const s of Object.values(SPOTS)) assert.equal(spotAt(s.u, s.v)?.key, s.key);
});

test('manche complète : mise, tirage, gain', () => {
  const { t, pass } = setup([17, 0]);
  t.join('a', 'Ana');
  assert.equal(t.act('a', { t: 'bet', key: 'n17', amt: 100 }), null);
  assert.equal(t.player('a').balance, 1900);
  pass(TIMES.bets); assert.equal(t.s.phase, 'spin');
  assert.ok(t.act('a', { t: 'bet', key: 'n17', amt: 100 }));
  pass(TIMES.spin); assert.equal(t.s.phase, 'result');
  assert.equal(t.player('a').balance, 1900 + 3600);
  pass(TIMES.win); assert.equal(t.s.phase, 'bets');
  assert.equal(t.act('a', { t: 'rebet' }), null);
  assert.equal(t.player('a').balance, 5400);
});

test('quitte ou double : gagné puis perdu', () => {
  // numéro 1 (rouge), graine, puis cœur, rang, puis pique, rang
  const { t, pass } = setup([1, 0, 1, 5, 0, 5]);
  t.join('a', 'Ana');
  t.act('a', { t: 'bet', key: 'red', amt: 100 });
  t.act('a', { t: 'ready' });
  pass(TIMES.spin);
  t.act('a', { t: 'gamble', color: 'red' });
  assert.equal(t.player('a').balance, 2200);
  t.act('a', { t: 'gamble', color: 'red' });
  assert.equal(t.player('a').balance, 2000);
  assert.ok(t.act('a', { t: 'gamble', color: 'red' }));
});

test('actions invalides refusées, annulation exacte', () => {
  const { t } = setup();
  t.join('a', 'Ana');
  for (const m of [{ key: 'constructor', amt: 5 }, { key: 'red', amt: -5 }, { key: 'red', amt: 7 }, { key: 'red', amt: '5' }])
    assert.ok(t.act('a', { t: 'bet', ...m }));
  t.act('a', { t: 'bet', key: 'red', amt: 1000 });
  t.act('a', { t: 'double' });
  assert.ok(t.act('a', { t: 'bet', key: 'red', amt: 5 }));
  t.act('a', { t: 'undo' }); t.act('a', { t: 'undo' });
  assert.equal(t.player('a').balance, 2000);
  assert.equal(t.s.deadline, null);
});

test('table pleine, départ et reprise depuis un instantané', () => {
  const { t, clock } = setup();
  for (let i = 0; i < MAX_PLAYERS; i++) assert.equal(t.join('p' + i, 'x'), null);
  assert.ok(t.join('z', 'x'));
  t.act('p1', { t: 'bet', key: 'n5', amt: 25 });
  const t2 = new Table({ now: () => clock.t, restore: t.snapshot() });
  t2.join('p1', 'x');
  assert.equal(t2.player('p1').balance, 1975);
  assert.equal(t2.player('p0').on, false);
});

test('décomposition en jetons', () => assert.deepEqual(breakdown(1630), [1000, 500, 100, 25, 5]));
