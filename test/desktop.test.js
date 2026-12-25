'use strict';
// Moving windows to another desktop: checks, the helper's arguments, and chains that wait for it.
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../windOh.spoon2/core/actions.js');
const S = require('../windOh.spoon2/core/settings.js');

// A stand-in for Hammerspoon: one window, and helper runs that end when the test says so.
const runs = [];
const frames = new Map();
const alerts = [];
let helperThere = true;
globalThis.hs = {
  fs: { homeDirectory: () => '/Users/me', exists: () => helperThere },
  window: { forID: id => (frames.has(id) ? { id } : null) },
  task: { create(path, args, onEnd, env, onOutput) {
    const t = { path, args, started: false, terminated: false, start() { this.started = true; return this; }, terminate() { this.terminated = true; }, end: onEnd, out: onOutput };
    runs.push(t); return t;
  } },
};
const sys = require('../windOh.spoon2/hs/system.js');
sys.frameOf = id => frames.get(id) || null;
sys.focusedId = () => 7;
sys.screens = () => [{ uuid: 'a', frame: { x: 0, y: 0, w: 1000, h: 800 } }];
sys.applyMoves = moves => { for (const m of moves) frames.set(m.id, m.frame); return []; };
const { Actions } = require('../windOh.spoon2/hs/actions.js');

const LEFT = { name: 'Left', type: 'grid', cols: 2, rows: 1, x: 0, y: 0, w: 1, h: 1 };
function setup(actions, options) {
  runs.length = 0; alerts.length = 0; helperThere = true;
  frames.clear(); frames.set(7, { x: 100, y: 100, w: 300, h: 300 });
  const spoon = { store: { config: { actions, options: options || {} } }, ui: { alert: t => alerts.push(t) },
    engine: { moveOpts: () => ({}), pushUndo() {}, busy: () => false } };
  return new Actions(spoon);
}
const tick = () => new Promise(r => setImmediate(r));

test('desktop: "to" is next, previous or a number from 1', () => {
  assert.equal(A.desktopTarget({}), 'right');
  assert.equal(A.desktopTarget({ to: 'previous' }), 'left');
  assert.equal(A.desktopTarget({ to: 3 }), '3');
  const p = to => A.actionsProblem([{ name: 'D', type: 'desktop', to }]);
  assert.equal(p('next'), null);
  for (const bad of [0, -1, 1.5, '3', 'left', null]) assert.match(p(bad), /desktop number/, String(bad));
  assert.match(A.actionsProblem([{ name: 'D', type: 'desktop', follow: 'no' }]), /follow/);
  assert.match(A.actionsProblem([{ name: 'C', type: 'chain', steps: [{ type: 'desktop', to: 0 }] }]), /desktop number/);
});

test('options.desktopHelper must be a path', () => {
  assert.equal(S.optionsProblem({ desktopHelper: '/x/space-mover' }), null);
  assert.match(S.optionsProblem({ desktopHelper: 3 }), /desktopHelper/);
});

test('the helper gets the window, the target and --stay', async () => {
  const acts = setup([{ name: 'Next', type: 'desktop' }, { name: 'Send', type: 'desktop', to: 3, follow: false }]);
  assert.equal(acts.run('Next'), true);
  assert.equal(runs[0].path, '/Users/me/.local/bin/space-mover');
  assert.deepEqual(runs[0].args, ['move', '7', 'right']);
  assert.ok(runs[0].started);
  runs[0].end(0); await tick();
  acts.spoon.store.config.options.desktopHelper = '/opt/space-mover';
  acts.run('Send');
  assert.equal(runs[1].path, '/opt/space-mover');
  assert.deepEqual(runs[1].args, ['move', '7', '3', '--stay']);
});

test('a second press while the window is on its way does nothing', async () => {
  const acts = setup([{ name: 'Next', type: 'desktop' }, LEFT]);
  acts.run('Next');
  assert.equal(acts.run('Next'), false);
  assert.equal(acts.run('Left'), false);
  assert.equal(runs.length, 1);
  runs[0].end(0); await tick();
  assert.equal(acts.run('Left'), true);
});

test('chain steps after the move wait for it, nested chains included', async () => {
  const acts = setup([LEFT, { name: 'Go', type: 'chain', mode: 'together', steps: [{ type: 'desktop', to: 2 }] },
    { name: 'Both', type: 'chain', mode: 'together', steps: [{ ref: 'Go' }, { ref: 'Left' }] }]);
  assert.equal(acts.run('Both'), true);
  assert.equal(frames.get(7).x, 100);
  runs[0].end(0); await tick();
  assert.deepEqual(frames.get(7), { x: 0, y: 0, w: 500, h: 800 });
});

test('if the move fails, the reason is shown and later steps are dropped', async () => {
  const acts = setup([LEFT, { name: 'Both', type: 'chain', mode: 'together', steps: [{ type: 'desktop' }, { ref: 'Left' }] }]);
  acts.run('Both');
  runs[0].out('stderr', 'No desktop on that side.\n');
  runs[0].end(1); await tick();
  assert.deepEqual(alerts, ['No desktop on that side.']);
  assert.equal(frames.get(7).x, 100);
});

test('without the helper: a message, and nothing runs', () => {
  const acts = setup([{ name: 'Next', type: 'desktop' }]);
  helperThere = false;
  acts.run('Next');
  assert.equal(runs.length, 0);
  assert.match(alerts[0], /space-mover/);
  assert.equal(acts.desktops.pending, null);
});

test('stop ends the helper gently and drops later steps, without a message', async () => {
  const acts = setup([LEFT, { name: 'Both', type: 'chain', mode: 'together', steps: [{ type: 'desktop' }, { ref: 'Left' }] }]);
  acts.run('Both');
  acts.stop();
  assert.ok(runs[0].terminated);
  runs[0].end(130); await tick();
  assert.equal(alerts.length, 0);
  assert.equal(frames.get(7).x, 100);
});

test('an app rule waits for a move already under way', async () => {
  const acts = setup([{ name: 'Next', type: 'desktop' }, LEFT]);
  acts.run('Next');
  acts.runWhenFree('Left', 7);
  assert.equal(frames.get(7).x, 100);
  runs[0].end(0); await tick();
  assert.equal(frames.get(7).x, 0);
});

test('without the helper, later steps are dropped too', () => {
  const acts = setup([LEFT, { name: 'Both', type: 'chain', mode: 'together', steps: [{ type: 'desktop' }, { ref: 'Left' }] }]);
  helperThere = false;
  assert.equal(acts.run('Both'), false);
  assert.equal(frames.get(7).x, 100);
});

test('it ends keyboard mode, which would take the helper\'s ⌃←/⌃→', () => {
  const acts = setup([{ name: 'Next', type: 'desktop' }]);
  let exits = 0;
  acts.spoon.keyboardMode = { active: true, exit() { exits++; this.active = false; } };
  acts.run('Next');
  assert.equal(exits, 1);
  assert.ok(runs[0].started);
});

test('keyboard mode does not start while a window is on its way', () => {
  const { KeyboardMode } = require('../windOh.spoon2/hs/keyboard.js');
  const acts = setup([{ name: 'Next', type: 'desktop' }]);
  acts.spoon.actions = acts;
  const km = new KeyboardMode(acts.spoon);
  acts.run('Next');
  assert.equal(km.enter(), false);
  assert.equal(km.active, false);
});

test('layouts and undo wait until the window has arrived', async () => {
  const { Engine } = require('../windOh.spoon2/hs/engine.js');
  const said = [];
  const engine = new Engine({ config: { options: { undoDepth: 10 }, layouts: [] }, state: { last: {} } }, { alert: t => said.push(t) });
  const acts = setup([{ name: 'Next', type: 'desktop' }, { name: 'Work', type: 'layout', layout: 'Work' }]);
  const spoon = Object.assign(acts.spoon, { engine });
  const real = new Actions(spoon);
  real.run('Next');
  assert.equal(real.run('Work'), false);
  assert.equal(engine.apply({ name: 'Work', windows: [] }), null);
  assert.equal(engine.undoLast(), false);
  assert.deepEqual(said, ['A window is still moving to another desktop', 'A window is still moving to another desktop']);
  runs[0].end(0); await tick();
  engine.undoLast();
  assert.equal(said.pop(), 'Nothing to undo');
});

test('a helper that cannot start says why', async () => {
  const acts = setup([{ name: 'Next', type: 'desktop' }]);
  acts.run('Next');
  runs[0].end(-1, 'launchFailed', 'permission denied'); await tick();
  assert.match(alerts[0], /could not start: permission denied/);
});

test('steps of a chain written inside a chain are checked', () => {
  const p = steps => A.actionsProblem([{ name: 'C', type: 'chain', steps: [{ type: 'chain', steps }] }]);
  assert.match(p([{ type: 'desktop', to: 0 }]), /desktop number/);
  assert.match(p(undefined), /"steps" list/);
  assert.equal(p([{ type: 'desktop', to: 2 }]), null);
});
