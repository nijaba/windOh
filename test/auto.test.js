'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chooseAuto, UndoHistory, makeSettler } = require('../windOh.spoon2/core/auto.js');
const { parseConfig } = require('../windOh.spoon2/core/config.js');
const { displaySetKey } = require('../windOh.spoon2/core/screens.js');

const config = () => parseConfig(JSON.stringify({
  layouts: [{ name: 'Desk', windows: [] }, { name: 'Pair', windows: [] }, { name: 'Solo', windows: [] }],
  auto: { sets: { 'L,M,R': 'Desk' }, counts: { '2': 'Pair', '1': 'Solo' } },
})).config;

const last = { name: 'last', windows: [{ app: 'Mail' }] };

test('exact display set wins over count and last arrangement', () => {
  const r = chooseAuto(config(), { 'L,M,R': last }, 'L,M,R', 3);
  assert.equal(r.kind, 'set');
  assert.equal(r.layout.name, 'Desk');
});

test('display count is used when no set matches', () => {
  const r = chooseAuto(config(), { 'M,R': last }, 'M,R', 2);
  assert.equal(r.kind, 'count');
  assert.equal(r.layout.name, 'Pair');
});

test('last arrangement is used when no set or count matches', () => {
  const r = chooseAuto(config(), { 'A,B,C,D': last }, 'A,B,C,D', 4);
  assert.equal(r.kind, 'last');
  assert.equal(r.layout, last);
});

test('nothing to apply returns null', () => {
  assert.equal(chooseAuto(config(), {}, 'A,B,C,D', 4), null);
  assert.equal(chooseAuto(config(), { 'A,B,C,D': { windows: [] } }, 'A,B,C,D', 4), null);
  assert.equal(chooseAuto(config(), undefined, 'A,B,C,D', 4), null);
});

test('a set default pointing at a missing layout is ignored in favour of the count', () => {
  const c = config();
  c.auto.sets['M,R'] = 'Ghost';
  assert.equal(chooseAuto(c, {}, 'M,R', 2).kind, 'count');
});

test('a count default pointing at a missing layout is ignored in favour of the last arrangement', () => {
  const c = config();
  c.auto.counts['2'] = 'Ghost';
  assert.equal(chooseAuto(c, { 'M,R': last }, 'M,R', 2).kind, 'last');
});

test('works with displaySetKey regardless of screen order', () => {
  const screens = [{ uuid: 'R' }, { uuid: 'L' }, { uuid: 'M' }];
  assert.equal(chooseAuto(config(), {}, displaySetKey(screens), screens.length).kind, 'set');
});

// UndoHistory
test('UndoHistory pops the newest entry first', () => {
  const h = new UndoHistory();
  h.push('one', [{ id: 1 }]);
  h.push('two', [{ id: 2 }]);
  assert.equal(h.pop().label, 'two');
  assert.equal(h.pop().label, 'one');
  assert.equal(h.pop(), null);
});

test('UndoHistory keeps only the last 10 by default', () => {
  const h = new UndoHistory();
  for (let i = 0; i < 15; i++) h.push('e' + i, [{ id: i }]);
  assert.equal(h.size, 10);
  assert.equal(h.pop().label, 'e14');
  assert.equal(h.entries[0].label, 'e5');
});

test('UndoHistory honours a custom limit', () => {
  const h = new UndoHistory(3);
  for (let i = 0; i < 5; i++) h.push('e' + i, [{ id: i }]);
  assert.deepEqual(h.entries.map(e => e.label), ['e2', 'e3', 'e4']);
});

test('UndoHistory ignores empty frame lists', () => {
  const h = new UndoHistory();
  h.push('nothing', []);
  h.push('nothing', null);
  assert.equal(h.size, 0);
});

test('UndoHistory peek does not remove', () => {
  const h = new UndoHistory();
  h.push('a', [{ id: 1 }]);
  assert.equal(h.peek().label, 'a');
  assert.equal(h.size, 1);
});

// makeSettler
function fakeTimers() {
  let now = 0, next = 1;
  const pending = new Map();
  return {
    after(sec, fn) { const h = next++; pending.set(h, { at: now + sec, fn }); return h; },
    cancel(h) { pending.delete(h); },
    advance(sec) {
      now += sec;
      for (const [h, t] of [...pending]) if (t.at <= now) { pending.delete(h); t.fn(); }
    },
    get count() { return pending.size; },
  };
}

test('settler fires once, after events stop', () => {
  const t = fakeTimers();
  let fired = 0;
  const poke = makeSettler(t, 2.5, () => fired++);
  poke(); t.advance(1);
  poke(); t.advance(1);
  poke(); t.advance(2);
  assert.equal(fired, 0);
  t.advance(0.5);
  assert.equal(fired, 1);
  t.advance(10);
  assert.equal(fired, 1);
});

test('settler leaves only one timer pending however often it is poked', () => {
  const t = fakeTimers();
  const poke = makeSettler(t, 2.5, () => {});
  for (let i = 0; i < 20; i++) poke();
  assert.equal(t.count, 1);
});

test('settler can fire again after a quiet period', () => {
  const t = fakeTimers();
  let fired = 0;
  const poke = makeSettler(t, 1, () => fired++);
  poke(); t.advance(1);
  poke(); t.advance(1);
  assert.equal(fired, 2);
});
