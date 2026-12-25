'use strict';
// Sorting a layout's windows into desktops: which desktop, the plan, and the runs of the helper.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../windOh.spoon2/core/sort.js');
const C = require('../windOh.spoon2/core/config.js');
const L = require('../windOh.spoon2/core/layouts.js');
const K = require('../windOh.spoon2/core/settings.js').kit();

const frac = { x: 0, y: 0, w: 1, h: 1 };
const win = (app, title, desktop) => Object.assign({ bundleID: app, app, title, display: 0, frac }, desktop ? { desktop } : {});
const TRAVEL = { name: 'Travel', displays: [], windows: [
  win('chrome', 'Mail - Google Chrome - Work', 1), win('chrome', 'News - Google Chrome - Side', 2), win('chrome', 'Shop - Google Chrome - Me', 3),
  win('chat', 'Chat', 3), win('term', 'zsh') ] };
const DESKS = [1, 2, 3].map(n => ({ number: n, display: 'a', current: n === 1 })).concat([4, 5].map(n => ({ number: n, display: 'b', current: n === 4 })));
const now = (id, app, title, desktop, display) => ({ id, bundleID: app, app, title, desktop, display: display || 'a' });

test('a browser window goes by its profile, whatever page it shows', () => {
  const to = title => S.desktopFor(TRAVEL, { bundleID: 'chrome', title });
  assert.equal(to('Other page - Google Chrome - Side'), 2);
  assert.equal(to('Another - Google Chrome - Me'), 3);
  assert.equal(to('Mail - Google Chrome - Work'), 1);
});

test('a window whose desktop is not clear stays put', () => {
  assert.equal(S.desktopFor(TRAVEL, { bundleID: 'chrome', title: 'Page - Google Chrome - Guest' }), null);
  assert.equal(S.desktopFor(TRAVEL, { bundleID: 'chrome', title: '' }), null);
  assert.equal(S.desktopFor(TRAVEL, { bundleID: 'term', title: 'zsh' }), null);
  assert.equal(S.desktopFor(TRAVEL, { bundleID: 'other', title: 'x' }), null);
  const twice = { windows: [win('e', 'Doc', 1), win('e', 'Doc', 2)] };
  assert.equal(S.desktopFor(twice, { bundleID: 'e', title: 'Doc' }), null);
});

test('every window of an app goes along when the app has one desktop', () => {
  assert.equal(S.desktopFor(TRAVEL, { bundleID: 'chat', title: 'a new one' }), 3);
});

test('the plan: only what must move, the showing desktop last, other displays left out', () => {
  const p = S.planSort(TRAVEL, [now(1, 'chrome', 'x - Google Chrome - Work', 3), now(2, 'chat', 'Chat', 1), now(3, 'chrome', 'y - Google Chrome - Side', 1),
    now(4, 'chat', 'Two', 3), now(5, 'chat', 'On the iPad', 4, 'b'), now(6, 'term', 'zsh', 1)], DESKS);
  assert.deepEqual(p.moves.map(m => [m.id, m.to]), [[3, 2], [2, 3], [1, 1]]);
  assert.deepEqual(p.elsewhere, [{ app: 'chat', to: 3 }]);
  assert.equal(p.sorted, 1);
});

test('what it says', () => {
  const none = { moves: [], elsewhere: [], sorted: 2 };
  assert.equal(S.sortReport(none, 0, []), 'Every window is already on its desktop');
  assert.equal(S.sortReport({ moves: [], elsewhere: [], sorted: 0 }, 0, []), 'No window to sort');
  assert.equal(S.sortReport(none, 1, []), '1 window moved');
  assert.equal(S.sortReport({ moves: [], elsewhere: [{ app: 'Chat', to: 3 }], sorted: 0 }, 2, [{ app: 'Mail', reason: 'it stuck' }]), '2 windows moved. Not moved: Mail, it stuck (and 1 more)');
});

test('the settings file: desktop numbers are checked, and an action can sort', () => {
  const file = (desktop, action) => C.parseConfig(JSON.stringify({ layouts: [{ name: 'T', windows: [Object.assign(win('a', 'x'), { desktop })] }], actions: [action || { name: 'TravelSort', type: 'sort', layout: 'T' }] }));
  assert.equal(file(2).ok, true);
  for (const bad of [0, 1.5, '2', null]) assert.match(file(bad).error, /desktop number/);
});

test('renaming a layout follows into actions, from the menu and from Settings', () => {
  for (const M of [C, K]) {
    const c = { layouts: [{ name: 'T', windows: [] }], auto: { sets: {}, counts: {} }, actions: [{ name: 'S', type: 'sort', layout: 'T' }, { name: 'A', type: 'layout', layout: 'T' }] };
    M.renameLayout(c, 'T', 'Trip');
    assert.deepEqual(c.actions.map(a => a.layout), ['Trip', 'Trip']);
  }
});

test('updating a layout keeps the desktops', () => {
  const snap = { displays: [{ uuid: 'a' }], windows: [win('chrome', 'New - Google Chrome - Side'), win('chat', 'Chat'), win('new', 'n')], savedAt: 's' };
  assert.deepEqual(L.updateLayout(TRAVEL, snap, 'replace').windows.map(w => w.desktop), [2, 3, undefined]);
  const merged = L.updateLayout(TRAVEL, snap, 'merge').windows;
  assert.equal(merged.find(w => w.title === 'Chat').desktop, 3);
  assert.equal(merged.find(w => w.title.startsWith('New')).desktop, 2);
});

test('updating keeps the desktops of windows with the same title, in order', () => {
  const l = { name: 'T', displays: [], windows: [win('term', 'zsh', 1), win('term', 'zsh', 2)] };
  const snap = { displays: [{ uuid: 'a' }], windows: [win('term', 'zsh'), win('term', 'zsh')], savedAt: 's' };
  for (const mode of ['replace', 'merge']) assert.deepEqual(L.updateLayout(l, snap, mode).windows.map(w => w.desktop), [1, 2], mode);
  const guest = { displays: [{ uuid: 'a' }], windows: [win('chrome', 'P - Google Chrome - Guest')], savedAt: 's' };
  assert.equal(L.updateLayout(TRAVEL, guest, 'replace').windows[0].desktop, undefined);
});

// ---- with a stand-in for Hammerspoon --------------------------------------------------------
const runs = [], said = [], went = [], focused = [];
globalThis.hs = {
  fs: { homeDirectory: () => '/Users/me', exists: () => true },
  task: { create(path, args, onEnd, env, onOutput) { const t = { args, start() {}, terminate() { this.terminated = true; }, end: onEnd, out: onOutput }; runs.push(t); return t; } },
};
const sys = require('../windOh.spoon2/hs/system.js');
const { DesktopMover } = require('../windOh.spoon2/hs/desktop.js');
const { Actions } = require('../windOh.spoon2/hs/actions.js');
let windows, showing;
sys.windowsOnDesktops = () => windows;
sys.desktops = () => DESKS.map(d => Object.assign({}, d, { current: d.number === 4 || d.number === showing, space: { get isCurrent() { return d.number === 4 || d.number === showing; }, goto() { went.push(d.number); showing = d.number; return Promise.resolve(); } } }));
sys.focusedId = () => 9;
sys.focusIfShowing = id => focused.push(id);
function setup() {
  for (const a of [runs, said, went, focused]) a.length = 0;
  showing = 1;
  windows = [now(2, 'chat', 'Chat', 1), now(3, 'chrome', 'y - Google Chrome - Side', 1)];
  const spoon = { store: { config: { layouts: [TRAVEL, { name: 'Plain', windows: [win('a', 'x')] }], actions: [{ name: 'TravelSort', type: 'sort', layout: 'Travel' }], options: {} } }, ui: { alert: t => said.push(t) }, engine: {} };
  return new Actions(spoon);
}
const tick = () => new Promise(r => setImmediate(r));

test('one window at a time, then back to where you were', async () => {
  const acts = setup();
  assert.equal(acts.run('TravelSort'), true);
  assert.equal(acts.run('TravelSort'), false);         // still at it
  assert.deepEqual(runs.map(r => r.args), [['move', '3', '2']]);
  const p = acts.desktops.pending;
  showing = 2; runs[0].end(0); await tick();
  assert.equal(acts.desktops.pending, p);
  assert.deepEqual(runs[1].args, ['move', '2', '3']);
  showing = 3; runs[1].end(0);
  assert.equal(await p, true);
  assert.deepEqual([went, focused, said], [[1], [9], ['2 windows moved']]);
  assert.equal(acts.desktops.pending, null);
});

test('one that fails does not hold up the others, unless none could move', async () => {
  const acts = setup();
  acts.run('TravelSort'); let p = acts.desktops.pending;
  runs[0].out('stderr', 'The window is gone.\n'); runs[0].end(1); await tick();
  runs[1].end(0); assert.equal(await p, false);
  assert.deepEqual(said, ['1 window moved. Not moved: chrome, The window is gone.']);
  acts.run('TravelSort'); p = acts.desktops.pending;
  runs[2].out('stderr', 'Not allowed.\n'); runs[2].end(4); await p;
  assert.equal(runs.length, 3);
});

test('the emergency stop ends the sort: no more moves, no switch back', async () => {
  const acts = setup();
  acts.run('TravelSort'); const p = acts.desktops.pending;
  acts.stop();
  assert.ok(runs[0].terminated);
  showing = 2; runs[0].end(130);
  assert.equal(await p, false);
  assert.deepEqual([runs.length, went, said], [1, [], []]);
});

test('nothing to do says so', async () => {
  const acts = setup();
  windows = [now(2, 'chat', 'Chat', 3)];
  assert.equal(acts.run('TravelSort'), false);
  assert.equal(await acts.desktops.sort('Plain'), false);
  assert.equal(await acts.desktops.sort('Gone'), false);
  assert.match(said.join('|'), /already on its desktop\|"Plain" has no desktops yet.*\|No layout called "Gone"/);
  assert.equal(runs.length, 0);
});
