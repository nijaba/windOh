'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../windOh.spoon2/core/actions.js');
const C = require('../windOh.spoon2/core/config.js');

const S0 = { x: 0, y: 30, w: 3840, h: 2130 };
const S1 = { x: 3840, y: 39, w: 1800, h: 1130 };
const S2 = { x: -1920, y: 30, w: 1920, h: 1050 };
const screens = [{ uuid: 'a', frame: S0 }, { uuid: 'b', frame: S1 }, { uuid: 'c', frame: S2 }];
const W = { x: 1000, y: 500, w: 800, h: 600 };
const ff = (a, o) => A.frameFor(a, Object.assign({ frame: W, screens, screen: 0 }, o));
const grid = (cols, rows, x, y, w, h) => ({ type: 'grid', cols, rows, x, y, w, h });

// ---- geometry ----
test('grid: halves, quarters, thirds, two-thirds', () => {
  assert.deepEqual(ff(grid(2, 1, 0, 0, 1, 1)), { x: 0, y: 30, w: 1920, h: 2130 });
  assert.deepEqual(ff(grid(2, 1, 1, 0, 1, 1)), { x: 1920, y: 30, w: 1920, h: 2130 });
  assert.deepEqual(ff(grid(2, 2, 1, 1, 1, 1)), { x: 1920, y: 1095, w: 1920, h: 1065 });
  assert.deepEqual(ff(grid(3, 1, 1, 0, 1, 1)), { x: 1280, y: 30, w: 1280, h: 2130 });
  assert.deepEqual(ff(grid(3, 1, 1, 0, 2, 1)), { x: 1280, y: 30, w: 2560, h: 2130 });
  assert.deepEqual(ff(grid(1, 1, 0, 0, 1, 1)), S0);
});

test('grid on a second screen uses that screen', () => {
  assert.deepEqual(ff(grid(2, 1, 1, 0, 1, 1), { screen: 1 }), { x: 4740, y: 39, w: 900, h: 1130 });
});

test('move: points, percent, clamped', () => {
  assert.deepEqual(ff({ type: 'move', dx: 100, dy: -50, unit: 'pt' }), { x: 1100, y: 450, w: 800, h: 600 });
  assert.deepEqual(ff({ type: 'move', dx: 10, dy: 10, unit: '%' }), { x: 1384, y: 713, w: 800, h: 600 });
  assert.deepEqual(ff({ type: 'move', dx: 99999, dy: 99999, unit: 'pt' }), { x: 3040, y: 1560, w: 800, h: 600 });
  assert.deepEqual(ff({ type: 'move', dx: -99999, dy: -99999, unit: 'pt' }), { x: 0, y: 30, w: 800, h: 600 });
});

test('edge: edges and corners keep the size', () => {
  const e = edge => ff({ type: 'edge', edge });
  assert.deepEqual(e('left'), { x: 0, y: 500, w: 800, h: 600 });
  assert.deepEqual(e('right'), { x: 3040, y: 500, w: 800, h: 600 });
  assert.deepEqual(e('top'), { x: 1000, y: 30, w: 800, h: 600 });
  assert.deepEqual(e('bottom'), { x: 1000, y: 1560, w: 800, h: 600 });
  assert.deepEqual(e('topLeft'), { x: 0, y: 30, w: 800, h: 600 });
  assert.deepEqual(e('topRight'), { x: 3040, y: 30, w: 800, h: 600 });
  assert.deepEqual(e('bottomLeft'), { x: 0, y: 1560, w: 800, h: 600 });
  assert.deepEqual(e('bottomRight'), { x: 3040, y: 1560, w: 800, h: 600 });
});

test('edge: centerOnEdge centres along the edge', () => {
  assert.deepEqual(ff({ type: 'edge', edge: 'left', centerOnEdge: true }), { x: 0, y: 795, w: 800, h: 600 });
  assert.deepEqual(ff({ type: 'edge', edge: 'top', centerOnEdge: true }), { x: 1520, y: 30, w: 800, h: 600 });
});

test('center: actual and macos', () => {
  assert.deepEqual(ff({ type: 'center', mode: 'actual' }), { x: 1520, y: 795, w: 800, h: 600 });
  // free vertical space 1530: a third (510) above
  assert.deepEqual(ff({ type: 'center', mode: 'macos' }), { x: 1520, y: 540, w: 800, h: 600 });
});

test('resize: each anchor keeps its point fixed', () => {
  const nw = 400, nh = 300;
  const exp = {
    topLeft: [1000, 500], top: [1200, 500], topRight: [1400, 500],
    left: [1000, 650], center: [1200, 650], right: [1400, 650],
    bottomLeft: [1000, 800], bottom: [1200, 800], bottomRight: [1400, 800],
  };
  for (const [anchor, [x, y]] of Object.entries(exp)) {
    assert.deepEqual(ff({ type: 'resize', anchor, w: nw, h: nh, unit: 'pt' }), { x, y, w: nw, h: nh }, anchor);
  }
});

test('resize: percent, zero keeps dimension, macos centre', () => {
  assert.deepEqual(ff({ type: 'resize', anchor: 'topLeft', w: 50, h: 50, unit: '%' }), { x: 1000, y: 500, w: 1920, h: 1065 });
  assert.deepEqual(ff({ type: 'resize', anchor: 'topLeft', w: 500, h: 0, unit: 'pt' }), { x: 1000, y: 500, w: 500, h: 600 });
  assert.deepEqual(ff({ type: 'resize', anchor: 'topLeft', w: 0, h: 0, unit: 'pt' }), W);
  assert.deepEqual(ff({ type: 'resize', anchor: 'center', centerMode: 'macos', w: 1000, h: 600, unit: 'pt' }), { x: 1420, y: 540, w: 1000, h: 600 });
});

test('grow: points toward an edge and all', () => {
  assert.deepEqual(ff({ type: 'grow', edge: 'right', amount: 100, unit: 'pt' }), { x: 1000, y: 500, w: 900, h: 600 });
  assert.deepEqual(ff({ type: 'grow', edge: 'left', amount: 100, unit: 'pt' }), { x: 900, y: 500, w: 900, h: 600 });
  assert.deepEqual(ff({ type: 'grow', edge: 'top', amount: 100, unit: 'pt' }), { x: 1000, y: 400, w: 800, h: 700 });
  assert.deepEqual(ff({ type: 'grow', edge: 'bottom', amount: 100, unit: 'pt' }), { x: 1000, y: 500, w: 800, h: 700 });
  assert.deepEqual(ff({ type: 'grow', edge: 'all', amount: 100, unit: 'pt' }), { x: 950, y: 450, w: 900, h: 700 });
});

test('grow never leaves the screen', () => {
  const r = ff({ type: 'grow', edge: 'all', amount: 99999, unit: 'pt' });
  assert.deepEqual(r, S0);
  const r2 = ff({ type: 'grow', edge: 'right', amount: 99999, unit: 'pt' });
  assert.equal(r2.x + r2.w, 3840);
});

test('shrink: points, and never below 100x60', () => {
  assert.deepEqual(ff({ type: 'shrink', edge: 'right', amount: 100, unit: 'pt' }), { x: 1000, y: 500, w: 700, h: 600 });
  assert.deepEqual(ff({ type: 'shrink', edge: 'all', amount: 100, unit: 'pt' }), { x: 1050, y: 550, w: 700, h: 500 });
  const r = ff({ type: 'shrink', edge: 'all', amount: 99999, unit: 'pt' });
  assert.ok(r.w >= 100 && r.h >= 60, JSON.stringify(r));
  const r2 = ff({ type: 'shrink', edge: 'left', amount: 99999, unit: 'pt' });
  assert.ok(r2.w >= 100, JSON.stringify(r2));
});

test('display: next/previous order and wrap', () => {
  // left-to-right: screen 2, 0, 1
  const d = (direction, screen, loop) => A.targetScreen({ type: 'display', direction, loop }, screens, screen);
  assert.equal(d('next', 2, true), 0);
  assert.equal(d('next', 0, true), 1);
  assert.equal(d('next', 1, true), 2);
  assert.equal(d('previous', 0, true), 2);
  assert.equal(d('previous', 2, true), 1);
  assert.equal(d('next', 1, false), null);
  assert.equal(d('previous', 2, false), null);
  assert.equal(ff({ type: 'display', direction: 'next', loop: false }, { screen: 1 }), null);
});

test('display: east/west pick the nearest screen', () => {
  const d = (direction, screen) => A.targetScreen({ type: 'display', direction, loop: false }, screens, screen);
  assert.equal(d('east', 0), 1);
  assert.equal(d('west', 0), 2);
  assert.equal(d('east', 2), 0);
  assert.equal(d('west', 1), 0);
  assert.equal(d('east', 1), null);
});

test('display: proportional keeps fractions of the usable area', () => {
  const f = { x: 960, y: 30 + 1065, w: 1920, h: 1065 }; // right-bottom-ish: x 1/4, y 1/2, w 1/2, h 1/2
  const r = ff({ type: 'display', direction: 'next', proportional: true }, { frame: f, screen: 0 });
  assert.deepEqual(r, { x: 3840 + 450, y: 39 + 565, w: 900, h: 565 });
});

test('display: non-proportional keeps pixel size, clamped', () => {
  const r = ff({ type: 'display', direction: 'next', proportional: false }, { frame: { x: 100, y: 130, w: 800, h: 600 }, screen: 0 });
  assert.deepEqual(r, { x: 3940, y: 139, w: 800, h: 600 });
  const big = ff({ type: 'display', direction: 'next', proportional: false }, { frame: { x: 0, y: 30, w: 3000, h: 2000 }, screen: 0 });
  assert.deepEqual(big, S1);
});

test('display with one screen returns null', () => {
  assert.equal(ff({ type: 'display', direction: 'next' }, { screens: [screens[0]], screen: 0 }), null);
});

test('non-geometric types return null', () => {
  for (const type of ['revert', 'layout', 'fullscreen', 'chain', 'folder']) assert.equal(ff({ type }), null, type);
});

// ---- tree and chains ----
const tree = () => [
  grid(1, 1, 0, 0, 1, 1),
  { name: 'F1', type: 'folder', actions: [
    { name: 'a', ...grid(2, 1, 0, 0, 1, 1) },
    { name: 'F2', type: 'folder', actions: [{ name: '.hidden', ...grid(2, 1, 1, 0, 1, 1) }] },
  ] },
].map((x, i) => (i === 0 ? { name: 'top', ...x } : x));

test('flatten gives folder paths', () => {
  const flat = A.flatten(tree());
  const by = n => flat.find(e => e.action.name === n);
  assert.deepEqual(by('top').path, []);
  assert.deepEqual(by('F1').path, []);
  assert.deepEqual(by('a').path, ['F1']);
  assert.deepEqual(by('F2').path, ['F1']);
  assert.deepEqual(by('.hidden').path, ['F1', 'F2']);
  assert.equal(flat.length, 5);
});

test('findAction finds nested; isHidden', () => {
  assert.equal(A.findAction(tree(), '.hidden').name, '.hidden');
  assert.equal(A.findAction(tree(), 'nope'), null);
  assert.equal(A.isHidden({ name: '.x' }), true);
  assert.equal(A.isHidden({ name: 'x' }), false);
});

test('chainSteps: refs, nested folders, non-together chains flattened', () => {
  const actions = [
    { name: 'g1', ...grid(2, 1, 0, 0, 1, 1) },
    { name: 'g2', ...grid(2, 1, 1, 0, 1, 1) },
    { name: 'g3', ...grid(3, 1, 0, 0, 1, 1) },
    { name: 'Fold', type: 'folder', actions: [{ name: 'g4', ...grid(4, 1, 0, 0, 1, 1) }, { name: 'g5', ...grid(4, 1, 1, 0, 1, 1) }] },
    { name: 'Loop', type: 'chain', mode: 'step', steps: [{ ref: 'g1' }, { ref: 'g2' }] },
    { name: 'All', type: 'chain', mode: 'together', steps: [{ ref: 'g1' }, { ref: 'g2' }] },
  ];
  const main = { name: 'Main', type: 'chain', mode: 'step', steps: [{ ref: 'g3' }, { ref: 'Fold' }, { ref: 'Loop' }, { ref: 'All' }, { ref: 'missing' }] };
  actions.push(main);
  const names = A.chainSteps(main, actions).map(s => s.name);
  assert.deepEqual(names, ['g3', 'g4', 'g5', 'g1', 'g2', 'All']);
  const folderChain = { name: 'FC', type: 'folder', chain: 'step', actions: [{ ref: 'g1' }, { ref: 'g2' }] };
  assert.deepEqual(A.chainSteps(folderChain, actions).map(s => s.name), ['g1', 'g2']);
});

test('chainSteps does not loop forever on a self-referencing chain', () => {
  const self = { name: 'Self', type: 'chain', mode: 'step', steps: [{ ref: 'Self' }, { ref: 'g1' }] };
  const actions = [{ name: 'g1', ...grid(2, 1, 0, 0, 1, 1) }, self];
  const names = A.chainSteps(self, actions).map(s => s.name);
  assert.deepEqual(names, ['g1']);
});

test('ChainCursor: step is shared across windows, wraps', () => {
  const c = new A.ChainCursor();
  assert.equal(c.next('C', 1, 'step', 3), 0);
  assert.equal(c.next('C', 2, 'step', 3), 1);
  assert.equal(c.next('C', 1, 'step', 3), 2);
  assert.equal(c.next('C', 3, 'step', 3), 0);
  assert.equal(c.next('C', 1, 'step', 0), -1);
});

test('ChainCursor: stepPerWindow is separate per window; set; forgetWindow', () => {
  const c = new A.ChainCursor();
  assert.equal(c.next('C', 1, 'stepPerWindow', 3), 0);
  assert.equal(c.next('C', 1, 'stepPerWindow', 3), 1);
  assert.equal(c.next('C', 2, 'stepPerWindow', 3), 0);
  c.set('C', 1, 'stepPerWindow', 2);
  assert.equal(c.next('C', 1, 'stepPerWindow', 3), 2);
  assert.equal(c.next('C', 1, 'stepPerWindow', 3), 0);
  c.set('C', 2, 'stepPerWindow', 2);
  c.forgetWindow(2);
  assert.equal(c.next('C', 2, 'stepPerWindow', 3), 0);
  assert.equal(c.next('C', 1, 'stepPerWindow', 3), 1);
  const s = new A.ChainCursor();
  s.set('S', 9, 'step', 2);
  assert.equal(s.next('S', 5, 'step', 3), 2);
});

test('paletteKeys: explicit wins, others in order skipping taken', () => {
  const e = [{ action: { paletteKey: '2' } }, { action: {} }, { action: {} }, { action: { paletteKey: 'A' } }, { action: {} }];
  assert.deepEqual(A.paletteKeys(e), ['2', '1', '3', 'a', '4']);
  const many = Array.from({ length: 12 }, () => ({ action: {} }));
  assert.deepEqual(A.paletteKeys(many).slice(8, 12), ['9', '0', 'a', 'b']);
});

test('defaultActions are valid with unique names', () => {
  const d = A.defaultActions();
  assert.equal(A.actionsProblem(d), null);
  const names = A.flatten(d).map(e => e.action.name);
  assert.equal(new Set(names).size, names.length);
});

// ---- validation ----
test('actionsProblem catches bad actions', () => {
  const g = (n, extra) => Object.assign({ name: n, ...grid(2, 1, 0, 0, 1, 1) }, extra);
  const bad = [
    [{ type: 'revert' }],
    [g('a'), { name: 'F', type: 'folder', actions: [g('a')] }],
    [{ name: 'x', type: 'bogus' }],
    [{ name: 'x', type: 'grid' }],
    [{ name: 'x', type: 'grid', cols: 2 }],
    [{ name: 'x', type: 'folder' }],
    [{ name: 'x', type: 'chain' }],
    [g('x', { hotkey: 'cmd+k' })],
    [g('x', { hotkey: ['ctrl', 'k'] })],
    [g('x'), { name: 'c', type: 'chain', steps: [{ ref: 'nope' }] }],
  ];
  for (const a of bad) assert.equal(typeof A.actionsProblem(a), 'string', JSON.stringify(a));
  assert.equal(A.actionsProblem([g('x', { hotkey: [['ctrl'], 'k'] })]), null);
  assert.equal(A.actionsProblem([g('x'), { name: 'c', type: 'chain', steps: [{ ref: 'x' }] }]), null);
});

test('ruleFor matches bundle ID or app name, title, enabled, first wins', () => {
  const rules = [
    { app: 'com.apple.Safari', title: 'Inbox', action: 'one' },
    { app: 'safari', enabled: false, action: 'off' },
    { app: 'Safari', action: 'two' },
    { app: 'Safari', action: 'three' },
  ];
  assert.equal(A.ruleFor(rules, { app: 'Safari', bundleID: 'com.apple.Safari', title: 'My Inbox here' }).action, 'one');
  assert.equal(A.ruleFor(rules, { app: 'Safari', bundleID: 'com.apple.Safari', title: 'Other' }).action, 'two');
  assert.equal(A.ruleFor(rules, { app: '\u200ESafari', title: '' }).action, 'two');
  assert.equal(A.ruleFor(rules, { app: 'SAFARI' }).action, 'two');
  assert.equal(A.ruleFor(rules, { app: 'Mail', bundleID: 'com.apple.mail' }), null);
  assert.equal(A.ruleFor([{ app: 'Safari', enabled: false, action: 'x' }], { app: 'Safari' }), null);
});

test('rulesProblem', () => {
  const acts = [{ name: 'x', ...grid(1, 1, 0, 0, 1, 1) }];
  assert.equal(A.rulesProblem([{ app: 'A', action: 'x' }], acts), null);
  assert.equal(typeof A.rulesProblem([{ action: 'x' }], acts), 'string');
  assert.equal(typeof A.rulesProblem([{ app: 'A' }], acts), 'string');
  assert.equal(typeof A.rulesProblem([{ app: 'A', action: 'nope' }], acts), 'string');
});

// ---- config ----
test('parseConfig: actions upgrade and defaultActionsAdded', () => {
  const r = C.parseConfig('{"layouts":[]}');
  assert.equal(r.ok, true);
  assert.equal(r.config.upgraded, true);
  assert.ok(r.config.actions.length > 0);
  assert.equal(r.config.options.defaultActionsAdded, true);
  const e = C.parseConfig('{"options":{"defaultActionsAdded":true},"actions":[]}');
  assert.equal(e.ok, true);
  assert.deepEqual(e.config.actions, []);
  assert.ok(!e.config.upgraded);
});

test('parseConfig: an invalid action is an error', () => {
  const r = C.parseConfig('{"actions":[{"name":"x","type":"bogus"}]}');
  assert.equal(r.ok, false);
  assert.equal(typeof r.error, 'string');
  assert.equal(C.parseConfig('{"actions":[{"name":"x","type":"revert"}],"rules":[{"app":"A","action":"zz"}]}').ok, false);
});

// ---- chain mode names from up to v0.5.2 ----------------------------------------------------

const OLD_MODES = [['all', 'together'], ['loop', 'step'], ['loopPerWindow', 'stepPerWindow']];

test('old chain mode names mean the new ones, on chains and chained folders', () => {
  for (const [old, now] of OLD_MODES) {
    assert.equal(A.chainMode({ type: 'chain', mode: old, steps: [] }), now);
    assert.equal(A.chainMode({ type: 'chain', mode: now, steps: [] }), now);
    assert.equal(A.chainMode({ type: 'folder', chain: old, actions: [] }), now);
  }
  assert.equal(A.chainMode({ type: 'chain', steps: [] }), 'together');
});

test('the settings page knows the same old names', () => {
  const K = require('../windOh.spoon2/core/settings.js').kit();
  for (const [old, now] of OLD_MODES) {
    assert.equal(K.chainModeName(old), now);
    assert.equal(K.chainModeName(now), now);
  }
  assert.equal(K.chainModeName(''), '');
});

test('chainSteps: nested chains act the same under old and new names', () => {
  const steps = [{ name: 'a', type: 'revert' }, { name: 'b', type: 'revert' }];
  for (const pair of OLD_MODES) for (const mode of pair) {
    const main = { name: 'Main', type: 'chain', mode: 'step', steps: [{ name: 'In', type: 'chain', mode, steps }] };
    const folder = { name: 'Main', type: 'chain', mode: 'step', steps: [{ name: 'In', type: 'folder', chain: mode, actions: steps }] };
    const want = pair[1] === 'together' ? ['In'] : ['a', 'b'];
    assert.deepEqual(A.chainSteps(main, []).map(s => s.name), want, mode);
    assert.deepEqual(A.chainSteps(folder, []).map(s => s.name), want, mode);
  }
});

test('chainSteps: a nested chain without a mode runs together, as one step', () => {
  const main = { name: 'Main', type: 'chain', mode: 'step', steps: [{ name: 'In', type: 'chain', steps: [{ name: 'a', type: 'revert' }] }] };
  assert.deepEqual(A.chainSteps(main, []).map(s => s.name), ['In']);
});

test('ChainCursor: the old per-window name shares its place with the new one', () => {
  const c = new A.ChainCursor();
  assert.equal(c.next('C', 1, 'loopPerWindow', 3), 0);
  assert.equal(c.next('C', 1, 'stepPerWindow', 3), 1);
  assert.equal(c.next('C', 2, 'loopPerWindow', 3), 0);
});
