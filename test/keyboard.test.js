'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../windOh.spoon2/core/keyboard.js');
const A = require('../windOh.spoon2/core/actions.js');
const C = require('../windOh.spoon2/core/config.js');

const S0 = { x: 0, y: 30, w: 3840, h: 2130 };
const S1 = { x: 3840, y: 39, w: 1800, h: 1130 };
const S2 = { x: -1920, y: 30, w: 1920, h: 1050 };
const screens = [{ frame: S0 }, { frame: S1 }, { frame: S2 }];
const W = { x: 1000, y: 500, w: 800, h: 600 };
const actions = A.defaultActions();
const ctx = (frame, screen) => ({ frame, screens, screen: screen || 0 });
const af = (op, dir, frame, o) => K.arrowFrame(Object.assign({ op, dir, fine: false }, o), ctx(frame || W, o && o.screen), o && o.kb);
const rk = (key, flags, kb) => K.resolveKey(key, flags, kb, actions);

// ---- resolveKey ----
test('resolveKey: plain arrows and vim keys use the configured op', () => {
  assert.deepEqual(rk('left', []), { kind: 'arrow', op: 'move', dir: 'left', fine: false });
  assert.deepEqual(rk('down', []), { kind: 'arrow', op: 'move', dir: 'down', fine: false });
  assert.deepEqual(rk('h', []), { kind: 'arrow', op: 'move', dir: 'left', fine: false });
  assert.deepEqual(rk('j', []), { kind: 'arrow', op: 'move', dir: 'down', fine: false });
  assert.deepEqual(rk('k', []), { kind: 'arrow', op: 'move', dir: 'up', fine: false });
  assert.deepEqual(rk('l', []), { kind: 'arrow', op: 'move', dir: 'right', fine: false });
  assert.equal(rk('right', [], { arrows: 'halves' }).op, 'halves');
  assert.equal(rk('right', undefined).op, 'move');
});

test('resolveKey: each modifier combo gives its documented op', () => {
  for (const key of ['right', 'l']) {
    assert.deepEqual(rk(key, ['shift']), { kind: 'arrow', op: 'move', dir: 'right', fine: true });
    assert.deepEqual(rk(key, ['cmd']), { kind: 'arrow', op: 'halves', dir: 'right' });
    assert.deepEqual(rk(key, ['alt']), { kind: 'arrow', op: 'grow', dir: 'right' });
    assert.deepEqual(rk(key, ['alt', 'shift']), { kind: 'arrow', op: 'shrink', dir: 'right' });
    assert.deepEqual(rk(key, ['ctrl']), { kind: 'arrow', op: 'display', dir: 'right' });
    assert.deepEqual(rk(key, ['alt', 'cmd']), { kind: 'arrow', op: 'edge', dir: 'right' });
  }
  assert.deepEqual(rk('up', ['cmd', 'alt']), { kind: 'arrow', op: 'edge', dir: 'up' });
});

test('resolveKey: shift keeps moveFree free', () => {
  assert.deepEqual(rk('left', ['shift'], { arrows: 'moveFree' }), { kind: 'arrow', op: 'moveFree', dir: 'left', fine: true });
  assert.equal(rk('left', ['shift'], { arrows: 'halves' }).op, 'move');
});

test('resolveKey: vim:false turns h j k l off', () => {
  for (const c of ['h', 'j', 'k', 'l']) assert.equal(rk(c, [], { vim: false }), null);
  assert.equal(rk('left', [], { vim: false }).dir, 'left');
});

test('resolveKey: unsupported modifier combos give null', () => {
  assert.equal(rk('left', ['ctrl', 'shift']), null);
  assert.equal(rk('left', ['cmd', 'shift']), null);
  assert.equal(rk('left', ['ctrl', 'cmd']), null);
  assert.equal(rk('left', ['alt', 'cmd', 'shift']), null);
  assert.equal(rk('h', ['ctrl', 'alt']), null);
});

test('resolveKey: flag aliases', () => {
  assert.equal(rk('left', ['command']).op, 'halves');
  assert.equal(rk('left', ['option']).op, 'grow');
  assert.equal(rk('left', ['opt', 'shift']).op, 'shrink');
  assert.equal(rk('left', ['control']).op, 'display');
  assert.equal(rk('left', ['Option', 'Command']).op, 'edge');
});

test('resolveKey: return/tab/space/escape defaults', () => {
  assert.deepEqual(rk('return', []), { kind: 'action', name: 'Fill Screen' });
  assert.deepEqual(rk('tab', []), { kind: 'action', name: 'Center' });
  assert.deepEqual(rk('space', []), { kind: 'action', name: 'Revert' });
  assert.deepEqual(rk('escape', []), { kind: 'exit' });
});

test('resolveKey: special key overrides', () => {
  const kb = { keys: { return: 'exit', tab: null, space: 'Grow' } };
  assert.deepEqual(rk('return', [], kb), { kind: 'exit' });
  assert.equal(rk('tab', [], kb), null);
  assert.deepEqual(rk('space', [], kb), { kind: 'action', name: 'Grow' });
  assert.deepEqual(rk('escape', [], kb), { kind: 'exit' });   // the rest keep defaults
  assert.deepEqual(rk('escape', [], { keys: { escape: null } }), null);
});

test('resolveKey: ? and shift+/ show help', () => {
  assert.deepEqual(rk('?', []), { kind: 'help' });
  assert.deepEqual(rk('?', ['shift']), { kind: 'help' });
  assert.deepEqual(rk('/', ['shift']), { kind: 'help' });
  assert.equal(rk('/', []), null);
});

test('resolveKey: paletteKey letters run their action', () => {
  assert.deepEqual(rk('f', []), { kind: 'action', name: 'Fill Screen' });
  assert.deepEqual(rk('F', []), { kind: 'action', name: 'Fill Screen' });
  assert.deepEqual(rk('t', []), { kind: 'action', name: 'Thirds' });
  assert.deepEqual(rk('n', []), { kind: 'action', name: 'Next Display' });
  assert.deepEqual(rk('=', []), { kind: 'action', name: 'Grow' });
});

test('resolveKey: unknown letter, or a letter with a modifier, gives null', () => {
  assert.equal(rk('q', []), null);
  assert.equal(rk('f', ['cmd']), null);
  assert.equal(rk('f', ['shift']), null);
  assert.equal(rk('return', ['cmd']), null);
  assert.equal(rk('', []), null);
  assert.equal(rk(undefined, []), null);
});

// ---- arrowFrame ----
test('arrowFrame: move by step and fine step', () => {
  assert.deepEqual(af('move', 'right'), { x: 1050, y: 500, w: 800, h: 600 });
  assert.deepEqual(af('move', 'left'), { x: 950, y: 500, w: 800, h: 600 });
  assert.deepEqual(af('move', 'down'), { x: 1000, y: 550, w: 800, h: 600 });
  assert.deepEqual(af('move', 'up'), { x: 1000, y: 450, w: 800, h: 600 });
  assert.deepEqual(af('move', 'right', W, { fine: true }), { x: 1001, y: 500, w: 800, h: 600 });
  assert.deepEqual(af('move', 'right', W, { kb: { step: 20, fineStep: 5 } }), { x: 1020, y: 500, w: 800, h: 600 });
  assert.deepEqual(af('move', 'right', W, { fine: true, kb: { step: 20, fineStep: 5 } }), { x: 1005, y: 500, w: 800, h: 600 });
});

test('arrowFrame: move stops at the display edges', () => {
  assert.deepEqual(af('move', 'right', { x: 3000, y: 500, w: 800, h: 600 }), { x: 3040, y: 500, w: 800, h: 600 });
  assert.equal(af('move', 'right', { x: 3040, y: 500, w: 800, h: 600 }), null);
  assert.deepEqual(af('move', 'left', { x: 20, y: 500, w: 800, h: 600 }), { x: 0, y: 500, w: 800, h: 600 });
  assert.equal(af('move', 'left', { x: 0, y: 500, w: 800, h: 600 }), null);
  assert.equal(af('move', 'up', { x: 1000, y: 30, w: 800, h: 600 }), null);
  assert.deepEqual(af('move', 'down', { x: 1000, y: 1540, w: 800, h: 600 }), { x: 1000, y: 1560, w: 800, h: 600 });
});

test('arrowFrame: a window larger than the display does not move further', () => {
  const big = { x: 0, y: 30, w: 4000, h: 2300 };
  assert.equal(af('move', 'right', big), null);
  assert.equal(af('move', 'down', big), null);
  assert.equal(af('move', 'left', big), null);
});

test('arrowFrame: moveFree can leave the display', () => {
  assert.deepEqual(af('moveFree', 'right', { x: 3800, y: 500, w: 800, h: 600 }), { x: 3850, y: 500, w: 800, h: 600 });
  assert.deepEqual(af('moveFree', 'left', { x: 0, y: 500, w: 800, h: 600 }), { x: -50, y: 500, w: 800, h: 600 });
});

test('arrowFrame: grow and shrink per edge', () => {
  assert.deepEqual(af('grow', 'left'), { x: 950, y: 500, w: 850, h: 600 });
  assert.deepEqual(af('grow', 'right'), { x: 1000, y: 500, w: 850, h: 600 });
  assert.deepEqual(af('grow', 'up'), { x: 1000, y: 450, w: 800, h: 650 });
  assert.deepEqual(af('grow', 'down'), { x: 1000, y: 500, w: 800, h: 650 });
  assert.deepEqual(af('shrink', 'left'), { x: 1050, y: 500, w: 750, h: 600 });
  assert.deepEqual(af('shrink', 'right'), { x: 1000, y: 500, w: 750, h: 600 });
  assert.deepEqual(af('shrink', 'up'), { x: 1000, y: 550, w: 800, h: 550 });
  assert.deepEqual(af('shrink', 'down'), { x: 1000, y: 500, w: 800, h: 550 });
  assert.deepEqual(af('grow', 'right', W, { kb: { step: 100 } }), { x: 1000, y: 500, w: 900, h: 600 });
});

test('arrowFrame: edge', () => {
  assert.deepEqual(af('edge', 'left'), { x: 0, y: 500, w: 800, h: 600 });
  assert.deepEqual(af('edge', 'right'), { x: 3040, y: 500, w: 800, h: 600 });
  assert.deepEqual(af('edge', 'up'), { x: 1000, y: 30, w: 800, h: 600 });
  assert.deepEqual(af('edge', 'down'), { x: 1000, y: 1560, w: 800, h: 600 });
  assert.equal(af('edge', 'left', { x: 0, y: 500, w: 800, h: 600 }), null);
});

test('arrowFrame: display moves to the display that way, or null', () => {
  const east = af('display', 'right');
  assert.ok(east.x >= S1.x && east.x + east.w <= S1.x + S1.w, 'inside the east display');
  assert.ok(east.y >= S1.y && east.y + east.h <= S1.y + S1.h);
  const west = af('display', 'left');
  assert.ok(west.x >= S2.x && west.x + west.w <= S2.x + S2.w, 'inside the west display');
  assert.equal(af('display', 'down'), null);
  assert.equal(af('display', 'right', { x: 4000, y: 100, w: 500, h: 400 }, { screen: 1 }), null);
  assert.equal(K.arrowFrame({ op: 'display', dir: 'right' }, { frame: W, screens: [screens[0]], screen: 0 }), null);
});

test('arrowFrame: unknown op gives null', () => {
  assert.equal(af('nope', 'left'), null);
});

// ---- halves ----
const LEFT = { x: 0, y: 30, w: 1920, h: 2130 };
test('halves: left half', () => {
  assert.deepEqual(af('halves', 'left'), LEFT);
  assert.deepEqual(af('halves', 'right'), { x: 1920, y: 30, w: 1920, h: 2130 });
  assert.deepEqual(af('halves', 'up'), { x: 0, y: 30, w: 3840, h: 1065 });
  assert.deepEqual(af('halves', 'down'), { x: 0, y: 1095, w: 3840, h: 1065 });
});

test('halves: from a half on the other axis gives the quarter', () => {
  assert.deepEqual(af('halves', 'up', LEFT), { x: 0, y: 30, w: 1920, h: 1065 });
  assert.deepEqual(af('halves', 'down', LEFT), { x: 0, y: 1095, w: 1920, h: 1065 });
  assert.deepEqual(af('halves', 'right', { x: 0, y: 30, w: 3840, h: 1065 }), { x: 1920, y: 30, w: 1920, h: 1065 });
  assert.deepEqual(af('halves', 'left', { x: 0, y: 1095, w: 3840, h: 1065 }), { x: 0, y: 1095, w: 1920, h: 1065 });
});

test('halves: at the half, the next display gets its opposite half', () => {
  assert.deepEqual(af('halves', 'left', LEFT), { x: -960, y: 30, w: 960, h: 1050 });
  assert.deepEqual(af('halves', 'right', { x: 1920, y: 30, w: 1920, h: 2130 }), { x: 3840, y: 39, w: 900, h: 1130 });
});

test('halves: at a half with no display that way gives null', () => {
  // (up from S0 is not tested: targetScreen falls back to a display that only sits higher, like S1)
  assert.equal(af('halves', 'down', { x: 0, y: 1095, w: 3840, h: 1065 }), null);
  assert.equal(af('halves', 'right', { x: 4740, y: 39, w: 900, h: 1130 }, { screen: 1 }), null);
});

test('halves: a window already in place gives null', () => {
  assert.equal(K.halvesFrame('left', LEFT, [screens[0]], 0), null);
});

// ---- cheatSheet ----
test('cheatSheet: arrow line, special keys, action keys, help line', () => {
  const lines = K.cheatSheet({}, actions);
  assert.deepEqual(lines[0], ['← → ↑ ↓ / H J K L', 'Move 50 pt']);
  assert.deepEqual(lines[1], ['⇧ + arrow', 'Move 1 pt']);
  assert.ok(lines.some(l => l[0] === '⌥⌘ + arrow'));
  assert.deepEqual(lines.filter(l => ['↩', '⇥', 'Space', 'Esc'].includes(l[0])),
    [['↩', 'Fill Screen'], ['⇥', 'Center'], ['Space', 'Revert'], ['Esc', 'Done']]);
  for (const l of [['F', 'Fill Screen'], ['T', 'Thirds'], ['C', 'Center'], ['=', 'Grow'], ['-', 'Shrink'], ['N', 'Next Display'], ['R', 'Revert']]) {
    assert.ok(lines.some(x => x[0] === l[0] && x[1] === l[1]), 'has ' + l[0]);
  }
  assert.deepEqual(lines[lines.length - 1], ['?', 'Show or hide this list']);
});

test('cheatSheet: skips action keys that collide with reserved keys', () => {
  const lines = K.cheatSheet({}, actions);
  for (const bad of ['LEFT', 'RIGHT', 'UP', 'DOWN', 'left', 'right', 'up', 'down']) assert.ok(!lines.some(l => l[0] === bad), bad);
  assert.ok(!lines.some(l => l[1] === 'Left Half'));
  const acts = [{ name: 'Weird', type: 'grid', cols: 1, rows: 1, x: 0, y: 0, paletteKey: 'h' }];
  assert.ok(!K.cheatSheet({}, acts).some(l => l[1] === 'Weird'));
  assert.ok(K.cheatSheet({ vim: false }, acts).some(l => l[0] === 'H' && l[1] === 'Weird'));
});

test('cheatSheet: vim:false drops H J K L; arrows and step show in the text', () => {
  assert.equal(K.cheatSheet({ vim: false }, actions)[0][0], '← → ↑ ↓');
  assert.deepEqual(K.cheatSheet({ arrows: 'halves' }, actions)[0], ['← → ↑ ↓ / H J K L', 'Halves']);
  assert.deepEqual(K.cheatSheet({ step: 10, fineStep: 2, arrows: 'moveFree' }, actions).slice(0, 2),
    [['← → ↑ ↓ / H J K L', 'Move (can leave the display) 10 pt'], ['⇧ + arrow', 'Move 2 pt']]);
});

test('cheatSheet: a null special key is left out', () => {
  const lines = K.cheatSheet({ keys: { tab: null } }, actions);
  assert.ok(!lines.some(l => l[0] === '⇥'));
});

// ---- keyboardProblem ----
test('keyboardProblem: nothing to complain about', () => {
  assert.equal(K.keyboardProblem(undefined, actions), null);
  assert.equal(K.keyboardProblem(null, actions), null);
  assert.equal(K.keyboardProblem({}, actions), null);
  assert.equal(K.keyboardProblem({ step: 10, fineStep: 2, timeoutSeconds: 0, arrows: 'halves', keys: { return: null, tab: 'exit', space: 'Grow' } }, actions), null);
});

test('keyboardProblem: bad numbers', () => {
  for (const kb of [{ step: 0 }, { step: -5 }, { step: '10' }, { step: NaN }, { step: Infinity }]) assert.match(K.keyboardProblem(kb, actions), /keyboard\.step/);
  for (const kb of [{ fineStep: 0 }, { fineStep: 'a' }]) assert.match(K.keyboardProblem(kb, actions), /keyboard\.fineStep/);
  for (const kb of [{ timeoutSeconds: -1 }, { timeoutSeconds: 'x' }]) assert.match(K.keyboardProblem(kb, actions), /keyboard\.timeoutSeconds/);
});

test('keyboardProblem: bad arrows', () => {
  assert.match(K.keyboardProblem({ arrows: 'fly' }, actions), /keyboard\.arrows/);
  for (const a of K.ARROW_OPS) assert.equal(K.keyboardProblem({ arrows: a }, actions), null);
});

test('keyboardProblem: bad keys', () => {
  assert.match(K.keyboardProblem({ keys: 'x' }, actions), /must be an object/);
  assert.match(K.keyboardProblem({ keys: null }, actions), /must be an object/);
  assert.match(K.keyboardProblem({ keys: [] }, actions), /must be an object/);
  assert.match(K.keyboardProblem({ keys: { enter: 'Grow' } }, actions), /can only set/);
  assert.match(K.keyboardProblem({ keys: { return: 'No Such Action' } }, actions), /missing action "No Such Action"/);
  assert.match(K.keyboardProblem({ keys: { return: 5 } }, actions), /missing action/);
  assert.equal(K.keyboardProblem({ keys: { return: null, escape: 'exit' } }, actions), null);
});

// ---- config integration ----
test('config: parseConfig rejects a bad keyboard section and accepts a good one', () => {
  const bad = C.parseConfig(JSON.stringify({ keyboard: { step: 0 } }));
  assert.equal(bad.ok, false);
  assert.match(bad.error, /keyboard\.step/);
  assert.equal(C.parseConfig(JSON.stringify({ keyboard: { keys: { tab: 'Missing' } } })).ok, false);
  assert.equal(C.parseConfig(JSON.stringify({ keyboard: 'nope' })).ok, false);
  const good = C.parseConfig(JSON.stringify({ keyboard: { step: 25, arrows: 'halves', vim: false } }));
  assert.equal(good.ok, true);
  assert.equal(good.config.keyboard.step, 25);
  assert.equal(C.parseConfig(JSON.stringify({ keyboard: { keys: { tab: 'exit' } } })).ok, true);
});

test('keyboard mode only moves to a display that is really beside this one', () => {
  const K = require('../windOh.spoon2/core/keyboard.js');
  const screens = [{ frame: { x: 0, y: 30, w: 3840, h: 2130 } }, { frame: { x: 3840, y: 39, w: 1800, h: 1130 } }];
  // The built-in display is to the right (its centre is higher, but it is not above).
  assert.equal(K.arrowFrame({ op: 'display', dir: 'up' }, { frame: { x: 100, y: 100, w: 800, h: 600 }, screens, screen: 0 }), null);
  assert.equal(K.arrowFrame({ op: 'halves', dir: 'up' }, { frame: { x: 0, y: 30, w: 3840, h: 1065 }, screens, screen: 0 }), null);
  assert.ok(K.arrowFrame({ op: 'display', dir: 'right' }, { frame: { x: 100, y: 100, w: 800, h: 600 }, screens, screen: 0 }));
});

test('review fixes: direction-only moves, layouts, validation, min-size halves', () => {
  const K = require('../windOh.spoon2/core/keyboard.js');
  const A = require('../windOh.spoon2/core/actions.js');
  const screens = [{ frame: { x: 0, y: 0, w: 1000, h: 800 } }];
  // Overhanging the right edge: → doesn't pull it left; ← moves it left.
  const over = { x: 900, y: 100, w: 400, h: 300 };
  assert.equal(K.arrowFrame({ op: 'move', dir: 'right' }, { frame: over, screens, screen: 0 }), null);
  assert.equal(K.arrowFrame({ op: 'move', dir: 'left' }, { frame: over, screens, screen: 0 }).x, 850);
  // AZERTY "?" is shift+","; Russian layout vim by position.
  assert.deepEqual(K.resolveKey(',', ['shift'], {}, [], '?', 46), { kind: 'help' });
  assert.equal(K.resolveKey('р', [], {}, [], 'р', 4).dir, 'left');
  assert.equal(K.resolveKey('р', [], { vim: false }, [], 'р', 4), null);
  // Validation.
  assert.match(K.keyboardProblem('x', []), /object/);
  assert.match(K.keyboardProblem({ vim: 'yes' }, []), /true or false/);
  assert.match(K.keyboardProblem({ keys: { space: 'Halves' } }, A.defaultActions()), /folder/);
  // A left "half" that an app keeps wider than half still counts: ⌘← again goes to the next display.
  const two = [{ frame: { x: 0, y: 0, w: 1000, h: 800 } }, { frame: { x: -1000, y: 0, w: 1000, h: 800 } }];
  const r = K.arrowFrame({ op: 'halves', dir: 'left' }, { frame: { x: 0, y: 0, w: 560, h: 800 }, screens: two, screen: 0 });
  assert.deepEqual(r, { x: -500, y: 0, w: 500, h: 800 });
});
