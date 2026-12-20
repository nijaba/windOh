'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../windOh.spoon2/core/geometry.js');

const big = { x: 0, y: 30, w: 3840, h: 2130 };
const small = { x: 3840, y: 39, w: 1800, h: 1130 };

test('toFraction stores position and size relative to the usable area', () => {
  const f = G.toFraction({ x: 1920, y: 1095, w: 1920, h: 1065 }, big);
  assert.deepEqual(f, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
});

test('toFraction on a screen with a non-zero origin subtracts the origin', () => {
  const f = G.toFraction({ x: 3840 + 900, y: 39, w: 900, h: 565 }, small);
  assert.deepEqual(f, { x: 0.5, y: 0, w: 0.5, h: 0.5 });
});

test('fromFraction after toFraction returns the same frame on the same screen', () => {
  const frame = { x: 100, y: 200, w: 1234, h: 987 };
  assert.deepEqual(G.fromFraction(G.toFraction(frame, big), big), frame);
});

test('fractions survive a resolution change (same layout, new size)', () => {
  const frac = { x: 0.5, y: 0, w: 0.5, h: 1 };
  const after = { x: 0, y: 30, w: 1920, h: 1050 };
  assert.deepEqual(G.fromFraction(frac, after), { x: 960, y: 30, w: 960, h: 1050 });
});

test('fromFraction rounds to whole pixels', () => {
  const r = G.fromFraction({ x: 1 / 3, y: 0, w: 1 / 3, h: 1 }, { x: 0, y: 30, w: 1000, h: 1000 });
  assert.deepEqual(r, { x: 333, y: 30, w: 333, h: 1000 });
});

test('offset keeps pixel size and distance from the top-left corner', () => {
  const off = G.toOffset({ x: 3940, y: 139, w: 800, h: 600 }, small);
  assert.deepEqual(off, { dx: 100, dy: 100, w: 800, h: 600 });
  assert.deepEqual(G.fromOffset(off, { x: -1920, y: 30, w: 1920, h: 1050 }), { x: -1820, y: 130, w: 800, h: 600 });
});

test('clamp leaves a window that is fully inside alone', () => {
  const f = { x: 100, y: 100, w: 500, h: 400 };
  assert.deepEqual(G.clamp(f, big), f);
});

test('clamp pulls a window hanging off the right and bottom edges back in', () => {
  const r = G.clamp({ x: 3500, y: 2000, w: 800, h: 600 }, big);
  assert.deepEqual(r, { x: 3040, y: 1560, w: 800, h: 600 });
});

test('clamp pulls a window hanging off the left and top edges back in', () => {
  const r = G.clamp({ x: -2100, y: -50, w: 800, h: 600 }, { x: -1920, y: 30, w: 1920, h: 1050 });
  assert.deepEqual(r, { x: -1920, y: 30, w: 800, h: 600 });
});

test('clamp shrinks a window bigger than the screen, then moves it inside', () => {
  const area = { x: -1920, y: 30, w: 1920, h: 1050 };
  const r = G.clamp({ x: -2500, y: 0, w: 3000, h: 2000 }, area);
  assert.deepEqual(r, area);
});

test('screenForFrame picks the screen holding the window centre', () => {
  const screens = [{ uuid: 'A', frame: big }, { uuid: 'B', frame: small }];
  assert.equal(G.screenForFrame({ x: 3700, y: 100, w: 600, h: 400 }, screens).uuid, 'B');
});

test('screenForFrame falls back to the largest overlap when the centre is off every screen', () => {
  const screens = [{ uuid: 'A', frame: big }, { uuid: 'B', frame: small }];
  const s = G.screenForFrame({ x: 3000, y: -500, w: 1000, h: 700 }, screens);
  assert.equal(s.uuid, 'A');
});

test('screenForFrame returns null when the window touches no screen', () => {
  assert.equal(G.screenForFrame({ x: 9000, y: 9000, w: 10, h: 10 }, [{ uuid: 'A', frame: big }]), null);
});

test('nearlyEqual allows a 2 px difference by default, not 3', () => {
  const a = { x: 0, y: 0, w: 100, h: 100 };
  assert.equal(G.nearlyEqual(a, { x: 2, y: -2, w: 102, h: 98 }), true);
  assert.equal(G.nearlyEqual(a, { x: 3, y: 0, w: 100, h: 100 }), false);
});
