'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { displaySetKey, resolveScreens } = require('../windOh.spoon2/core/screens.js');

const L = { uuid: 'L', name: 'Left', frame: { x: -1920, y: 30, w: 1920, h: 1050 } };
const M = { uuid: 'M', name: 'Main', frame: { x: 0, y: 30, w: 3840, h: 2130 } };
const R = { uuid: 'R', name: 'Right', frame: { x: 3840, y: 39, w: 1800, h: 1130 } };

test('displaySetKey joins sorted UUIDs', () => {
  assert.equal(displaySetKey([M, R, L]), 'L,M,R');
});

test('displaySetKey does not depend on input order', () => {
  assert.equal(displaySetKey([R, L, M]), displaySetKey([L, M, R]));
});

test('displaySetKey does not reorder the caller array', () => {
  const arr = [R, L];
  displaySetKey(arr);
  assert.deepEqual(arr.map(s => s.uuid), ['R', 'L']);
});

test('resolveScreens matches by UUID first', () => {
  assert.deepEqual(resolveScreens([L, M, R], [R, M, L], 'M'), ['L', 'M', 'R']);
});

test('resolveScreens keeps a screen when only its size changed (same UUID)', () => {
  const smaller = Object.assign({}, M, { frame: { x: 0, y: 30, w: 1920, h: 1050 } });
  assert.deepEqual(resolveScreens([M], [smaller], 'M'), ['M']);
});

test('resolveScreens falls back to name when the UUID is gone', () => {
  const renamedId = { uuid: 'NEW', name: 'Right', frame: R.frame };
  assert.deepEqual(resolveScreens([R], [M, renamedId], 'M'), ['NEW']);
});

test('resolveScreens then uses left-to-right position among the rest', () => {
  const a = { uuid: 'a', name: 'x1', frame: { x: 0, y: 0, w: 10, h: 10 } };
  const b = { uuid: 'b', name: 'x2', frame: { x: 100, y: 0, w: 10, h: 10 } };
  const saved = [{ uuid: 's2', name: 'n2', frame: { x: 100, y: 0, w: 10, h: 10 } }, { uuid: 's1', name: 'n1', frame: { x: 0, y: 0, w: 10, h: 10 } }];
  assert.deepEqual(resolveScreens(saved, [b, a], 'a'), ['b', 'a']);
});

test('3 to 2 displays: the removed screen goes to the main display', () => {
  assert.deepEqual(resolveScreens([L, M, R], [M, R], 'M'), ['M', 'M', 'R']);
});

test('3 to 1 display: everything goes to the only screen', () => {
  assert.deepEqual(resolveScreens([L, M, R], [M], 'M'), ['M', 'M', 'M']);
});

test('a current screen is never given to two saved screens when others are left over', () => {
  const res = resolveScreens([L, M], [M, R], 'M');
  assert.deepEqual(res, ['R', 'M']);
});

test('without a mainUuid, leftovers go to the first current screen', () => {
  assert.deepEqual(resolveScreens([L], [], undefined), [undefined]);
  assert.deepEqual(resolveScreens([L, M, R], [R], undefined), ['R', 'R', 'R']);
});
