'use strict';
// Tests for fixes from the milestone 1 review.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../windOh.spoon2/core/config.js');
const L = require('../windOh.spoon2/core/layouts.js');

const goodWindow = { bundleID: 'com.apple.TextEdit', app: 'TextEdit', title: 'a', display: 0, frac: { x: 0, y: 0, w: 0.5, h: 0.5 } };
const layoutWith = w => JSON.stringify({ layouts: [{ name: 'L', windows: [w] }] });

test('a window entry without frac makes the file an error, not a crash later', () => {
  const r = C.parseConfig(layoutWith({ bundleID: 'x', title: 'a' }));
  assert.equal(r.ok, false);
  assert.match(r.error, /frac/);
});

test('a window entry with a non-numeric frac is an error', () => {
  const r = C.parseConfig(layoutWith(Object.assign({}, goodWindow, { frac: { x: 'a', y: 0, w: 1, h: 1 } })));
  assert.equal(r.ok, false);
});

test('a window entry with neither bundleID nor app is an error', () => {
  const r = C.parseConfig(layoutWith({ title: 'a', frac: goodWindow.frac }));
  assert.equal(r.ok, false);
});

test('a negative display index is an error', () => {
  const r = C.parseConfig(layoutWith(Object.assign({}, goodWindow, { display: -1 })));
  assert.equal(r.ok, false);
});

test('a good window entry parses', () => {
  assert.equal(C.parseConfig(layoutWith(goodWindow)).ok, true);
});

test('planLayout skips a damaged entry instead of throwing', () => {
  const screen = { uuid: 'S', name: 'S', frame: { x: 0, y: 0, w: 1000, h: 800 } };
  const layout = { name: 'L', displays: [screen], windows: [{ bundleID: 'b', title: 'x', display: 0 }, Object.assign({}, goodWindow, { bundleID: 'b', title: 'y' })] };
  const plan = L.planLayout(layout, [{ id: 1, bundleID: 'b', title: 'x' }, { id: 2, bundleID: 'b', title: 'y' }], [screen], 'S');
  assert.deepEqual(plan.moves.map(m => m.id), [2]);
});
