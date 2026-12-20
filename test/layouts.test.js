'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeLayout, planLayout, updateLayout, layoutApps } = require('../windOh.spoon2/core/layouts.js');

const MAIN = { uuid: 'M', name: 'Main', frame: { x: 0, y: 30, w: 3840, h: 2130 } };
const RIGHT = { uuid: 'R', name: 'Right', frame: { x: 3840, y: 39, w: 1800, h: 1130 } };
const LEFT = { uuid: 'L', name: 'Left', frame: { x: -1920, y: 30, w: 1920, h: 1050 } };
const NOW = '2026-12-20T10:00:00Z';

const win = (id, app, title, frame, bundleID) => ({ id, app, title, frame, bundleID: bundleID || 'com.' + app });
const cur = (id, app, title) => ({ id, app, title, bundleID: 'com.' + app });

test('makeLayout stores fractions, offsets, display index and default options', () => {
  const l = makeLayout('Work', [win(1, 'Mail', 'Inbox', { x: 1920, y: 1095, w: 1920, h: 1065 })], [MAIN, RIGHT], { now: NOW });
  assert.equal(l.name, 'Work');
  assert.equal(l.match, 'app');
  assert.equal(l.scale, true);
  assert.equal(l.windows[0].display, 0);
  assert.deepEqual(l.windows[0].frac, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  assert.deepEqual(l.windows[0].offset, { dx: 1920, dy: 1065, w: 1920, h: 1065 });
  assert.equal(l.windows[0].id, undefined);
  assert.equal(l.savedAt, NOW);
});

test('makeLayout assigns a window to the right screen and strips invisible chars from app', () => {
  const l = makeLayout('X', [win(1, '\u200EWhatsApp', 'c', { x: 3900, y: 100, w: 800, h: 600 })], [MAIN, RIGHT], { now: NOW });
  assert.equal(l.windows[0].display, 1);
  assert.equal(l.windows[0].app, 'WhatsApp');
});

test('makeLayout keepIds stores window ids', () => {
  const l = makeLayout('last', [win(7, 'Mail', 'a', { x: 0, y: 30, w: 100, h: 100 })], [MAIN], { keepIds: true, now: NOW });
  assert.equal(l.windows[0].id, 7);
});

test('planLayout on the same display uses fractions', () => {
  const l = makeLayout('W', [win(1, 'Mail', 'a', { x: 1920, y: 1095, w: 1920, h: 1065 })], [MAIN], { now: NOW });
  const plan = planLayout(l, [cur(50, 'Mail', 'a')], [MAIN], 'M');
  assert.deepEqual(plan.moves, [{ id: 50, frame: { x: 1920, y: 1095, w: 1920, h: 1065 }, saved: 0 }]);
});

test('planLayout survives a resolution change of the same display', () => {
  const l = makeLayout('W', [win(1, 'Mail', 'a', { x: 1920, y: 1095, w: 1920, h: 1065 })], [MAIN], { now: NOW });
  const smaller = { uuid: 'M', name: 'Main', frame: { x: 0, y: 30, w: 1920, h: 1050 } };
  const plan = planLayout(l, [cur(50, 'Mail', 'a')], [smaller], 'M');
  assert.deepEqual(plan.moves[0].frame, { x: 960, y: 555, w: 960, h: 525 });
});

test('planLayout with scale:false on another display keeps pixel size at the same offset', () => {
  const l = makeLayout('W', [win(1, 'Mail', 'a', { x: 100, y: 130, w: 800, h: 600 })], [MAIN], { now: NOW, scale: false });
  const other = { uuid: 'X', name: 'Other', frame: { x: -1920, y: 30, w: 1920, h: 1050 } };
  const plan = planLayout(l, [cur(50, 'Mail', 'a')], [other], 'X');
  assert.deepEqual(plan.moves[0].frame, { x: -1820, y: 130, w: 800, h: 600 });
});

test('planLayout with scale:true on another display scales by fraction', () => {
  const l = makeLayout('W', [win(1, 'Mail', 'a', { x: 0, y: 30, w: 1920, h: 1065 })], [MAIN], { now: NOW, scale: true });
  const other = { uuid: 'X', name: 'Other', frame: { x: -1920, y: 30, w: 1920, h: 1050 } };
  const plan = planLayout(l, [cur(50, 'Mail', 'a')], [other], 'X');
  assert.deepEqual(plan.moves[0].frame, { x: -1920, y: 30, w: 960, h: 525 });
});

test('planLayout with scale:false still clamps a window that would hang off a smaller screen', () => {
  const l = makeLayout('W', [win(1, 'Mail', 'a', { x: 3000, y: 1500, w: 800, h: 600 })], [MAIN], { now: NOW, scale: false });
  const other = { uuid: 'X', name: 'Other', frame: { x: 0, y: 30, w: 1920, h: 1050 } };
  const f = planLayout(l, [cur(50, 'Mail', 'a')], [other], 'X').moves[0].frame;
  assert.deepEqual(f, { x: 1120, y: 480, w: 800, h: 600 });
});

test('3 to 2 to 1 displays: windows from removed screens end up on screens that exist', () => {
  const wins = [
    win(1, 'Mail', 'a', { x: -1800, y: 100, w: 800, h: 600 }),
    win(2, 'Code', 'b', { x: 200, y: 200, w: 1000, h: 800 }),
    win(3, 'Chat', 'c', { x: 3900, y: 100, w: 800, h: 600 }),
  ];
  const l = makeLayout('W', wins, [LEFT, MAIN, RIGHT], { now: NOW });
  const current = [cur(11, 'Mail', 'a'), cur(12, 'Code', 'b'), cur(13, 'Chat', 'c')];
  const inside = (f, a) => f.x >= a.x && f.y >= a.y && f.x + f.w <= a.x + a.w && f.y + f.h <= a.y + a.h;

  const two = planLayout(l, current, [MAIN, RIGHT], 'M');
  assert.equal(two.moves.length, 3);
  assert.ok(inside(two.moves.find(m => m.id === 11).frame, MAIN.frame), 'Mail goes to main');
  assert.ok(inside(two.moves.find(m => m.id === 13).frame, RIGHT.frame), 'Chat stays on right');

  const one = planLayout(l, current, [MAIN], 'M');
  assert.equal(one.moves.length, 3);
  for (const m of one.moves) assert.ok(inside(m.frame, MAIN.frame));
});

test('planLayout reports unmatched saved indexes', () => {
  const l = makeLayout('W', [win(1, 'Mail', 'a', { x: 0, y: 30, w: 100, h: 100 }), win(2, 'Code', 'b', { x: 0, y: 30, w: 100, h: 100 })], [MAIN], { now: NOW });
  const plan = planLayout(l, [cur(50, 'Mail', 'a')], [MAIN], 'M');
  assert.deepEqual(plan.unmatched, [1]);
});

test('missingApps lists apps of unmatched windows that have no window at all', () => {
  const l = makeLayout('W', [
    win(1, 'Mail', 'a', { x: 0, y: 30, w: 100, h: 100 }),
    win(2, 'Code', 'b', { x: 0, y: 30, w: 100, h: 100 }),
  ], [MAIN], { now: NOW });
  const plan = planLayout(l, [cur(50, 'Mail', 'a')], [MAIN], 'M');
  assert.deepEqual(plan.missingApps, [{ bundleID: 'com.Code', app: 'Code' }]);
});

test('missingApps does not list an app that is running but has too few windows', () => {
  const l = makeLayout('W', [
    win(1, 'Mail', 'a', { x: 0, y: 30, w: 100, h: 100 }),
    win(2, 'Mail', 'b', { x: 0, y: 30, w: 100, h: 100 }),
  ], [MAIN], { now: NOW });
  const plan = planLayout(l, [cur(50, 'Mail', 'a')], [MAIN], 'M');
  assert.deepEqual(plan.unmatched, [1]);
  assert.deepEqual(plan.missingApps, []);
});

test('missingApps lists each missing app once', () => {
  const l = makeLayout('W', [
    win(1, 'Code', 'a', { x: 0, y: 30, w: 100, h: 100 }),
    win(2, 'Code', 'b', { x: 0, y: 30, w: 100, h: 100 }),
  ], [MAIN], { now: NOW });
  assert.equal(planLayout(l, [], [MAIN], 'M').missingApps.length, 1);
});

test('layoutApps returns the set of app keys', () => {
  const l = makeLayout('W', [win(1, 'Mail', 'a', { x: 0, y: 30, w: 100, h: 100 }), win(2, 'Mail', 'b', { x: 0, y: 30, w: 100, h: 100 })], [MAIN], { now: NOW });
  assert.equal(layoutApps(l).size, 1);
});

// updateLayout
const base = () => makeLayout('Work', [
  win(1, 'Mail', 'Inbox (12)', { x: 0, y: 30, w: 1000, h: 1000 }),
  win(2, 'Code', 'proj', { x: 1000, y: 30, w: 1000, h: 1000 }),
], [MAIN], { now: NOW, match: 'any', scale: false, launchApps: true, hideOthers: true });

test('updateLayout replace swaps windows and displays but keeps name and options', () => {
  const snap = makeLayout('snapshot', [win(9, 'Notes', 'n', { x: 3900, y: 100, w: 500, h: 500 })], [RIGHT], { now: '2026-12-21T00:00:00Z' });
  const u = updateLayout(base(), snap, 'replace');
  assert.equal(u.name, 'Work');
  assert.equal(u.match, 'any');
  assert.equal(u.scale, false);
  assert.equal(u.launchApps, true);
  assert.equal(u.hideOthers, true);
  assert.deepEqual(u.windows, snap.windows);
  assert.deepEqual(u.displays, snap.displays);
});

test('updateLayout merge replaces a same app+title window (exact)', () => {
  const snap = makeLayout('s', [win(9, 'Code', 'proj', { x: 0, y: 30, w: 500, h: 500 })], [MAIN], { now: NOW });
  const u = updateLayout(base(), snap, 'merge');
  assert.equal(u.windows.length, 2);
  assert.equal(u.windows[1].frac.w, 500 / 3840);
});

test('updateLayout merge replaces a same app window with a loosely equal title', () => {
  const snap = makeLayout('s', [win(9, 'Mail', 'inbox (3)', { x: 0, y: 30, w: 500, h: 500 })], [MAIN], { now: NOW });
  const u = updateLayout(base(), snap, 'merge');
  assert.equal(u.windows.length, 2);
  assert.equal(u.windows[0].title, 'inbox (3)');
});

test('updateLayout merge appends a new window and keeps the others', () => {
  const snap = makeLayout('s', [win(9, 'Notes', 'n', { x: 0, y: 30, w: 500, h: 500 })], [MAIN], { now: NOW });
  const u = updateLayout(base(), snap, 'merge');
  assert.deepEqual(u.windows.map(w => w.app), ['Mail', 'Code', 'Notes']);
});

test('updateLayout merge re-indexes displays by uuid and adds new displays', () => {
  const snap = makeLayout('s', [
    win(9, 'Notes', 'n', { x: 3900, y: 100, w: 500, h: 500 }),
    win(8, 'Mail', 'Inbox (12)', { x: 100, y: 100, w: 500, h: 500 }),
  ], [RIGHT, MAIN], { now: NOW });
  // in the snapshot RIGHT is index 0 and MAIN is index 1
  const u = updateLayout(base(), snap, 'merge');
  assert.deepEqual(u.displays.map(d => d.uuid), ['M', 'R']);
  assert.equal(u.windows.find(w => w.app === 'Notes').display, 1);
  assert.equal(u.windows.find(w => w.app === 'Mail').display, 0);
});

test('updateLayout merge strips window ids and keeps options', () => {
  const snap = makeLayout('s', [win(9, 'Notes', 'n', { x: 0, y: 30, w: 500, h: 500 })], [MAIN], { now: NOW, keepIds: true });
  const u = updateLayout(base(), snap, 'merge');
  assert.ok(u.windows.every(w => w.id === undefined));
  assert.equal(u.name, 'Work');
  assert.equal(u.match, 'any');
});

test('updateLayout merge does not replace the same saved window twice', () => {
  const snap = makeLayout('s', [
    win(9, 'Code', 'proj', { x: 0, y: 30, w: 500, h: 500 }),
    win(10, 'Code', 'proj', { x: 500, y: 30, w: 500, h: 500 }),
  ], [MAIN], { now: NOW });
  const u = updateLayout(base(), snap, 'merge');
  assert.equal(u.windows.filter(w => w.app === 'Code').length, 2);
});

test('updateLayout does not mutate the original layout in merge mode', () => {
  const b = base();
  const copy = JSON.parse(JSON.stringify(b));
  updateLayout(b, makeLayout('s', [win(9, 'Notes', 'n', { x: 0, y: 30, w: 5, h: 5 })], [RIGHT], { now: NOW }), 'merge');
  assert.deepEqual(b, copy);
});
