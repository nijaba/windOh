'use strict';
// Tests for fixes from the milestone 2 review.
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../windOh.spoon2/core/actions.js');

test('a chain that refers to itself is refused', () => {
  const acts = [{ name: 'Loop', type: 'chain', mode: 'together', steps: [{ ref: 'Loop' }] }];
  assert.match(A.actionsProblem(acts), /contains itself/);
});

test('a chain cycle through another chain is refused', () => {
  const acts = [
    { name: 'One', type: 'chain', mode: 'together', steps: [{ ref: 'Two' }] },
    { name: 'Two', type: 'chain', mode: 'step', steps: [{ ref: 'One' }] },
  ];
  assert.match(A.actionsProblem(acts), /contains itself/);
});

test('two chains sharing a step are fine', () => {
  const acts = [
    { name: 'Half', type: 'grid', cols: 2, rows: 1, x: 0, y: 0 },
    { name: 'A', type: 'chain', steps: [{ ref: 'Half' }] },
    { name: 'B', type: 'chain', steps: [{ ref: 'Half' }, { ref: 'A' }] },
  ];
  assert.equal(A.actionsProblem(acts), null);
});

test('non-numeric fields are refused, inline steps included', () => {
  assert.match(A.actionsProblem([{ name: 'G', type: 'grow', amount: 'lots' }]), /amount/);
  assert.match(A.actionsProblem([{ name: 'C', type: 'chain', steps: [{ type: 'move', dx: 'x' }] }]), /dx/);
  assert.match(A.actionsProblem([{ name: 'G', type: 'grid', cols: 2, rows: 1, x: 2, y: 0 }]), /inside the grid/);
});

test('frameFor returns null instead of an impossible frame', () => {
  const screens = [{ uuid: 'a', frame: { x: 0, y: 0, w: 1000, h: 800 } }];
  assert.equal(A.frameFor({ type: 'resize', anchor: 'topLeft', w: -50, h: 100 }, { frame: { x: 10, y: 10, w: 100, h: 100 }, screens, screen: 0 }), null);
});

test('a plain folder is refused as a rule action', () => {
  const acts = [{ name: 'F', type: 'folder', actions: [] }];
  assert.match(A.rulesProblem([{ app: 'x', action: 'F' }], acts), /folder/);
});

test('shrink never makes a small window bigger', () => {
  const screens = [{ uuid: 'a', frame: { x: 0, y: 0, w: 1000, h: 800 } }];
  const r = A.frameFor({ type: 'shrink', edge: 'all', amount: 80 }, { frame: { x: 100, y: 100, w: 80, h: 40 }, screens, screen: 0 });
  assert.ok(r.w <= 80 && r.h <= 40, JSON.stringify(r));
});

test('north goes to the display really above, not one off to the side that sits higher', () => {
  // Left display is taller and starts higher; the one above the middle display is the target.
  const screens = [
    { uuid: 'left', frame: { x: -1920, y: -600, w: 1920, h: 1680 } },
    { uuid: 'mid', frame: { x: 0, y: 0, w: 2000, h: 1100 } },
    { uuid: 'top', frame: { x: 200, y: -1000, w: 1600, h: 1000 } },
  ];
  assert.equal(A.targetScreen({ direction: 'north' }, screens, 1), 2);
  assert.equal(A.targetScreen({ direction: 'west' }, screens, 1), 0);
});
