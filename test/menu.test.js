'use strict';
// The menu: layouts, their sorts and Autozoom first, window actions and layout upkeep in submenus.
const test = require('node:test');
const assert = require('node:assert/strict');
const sys = require('../windOh.spoon2/hs/system.js');
sys.screens = () => [{ uuid: 'a', name: 'A', frame: { x: 0, y: 0, w: 1000, h: 800 } }];
sys.focusedId = () => 7;
const { UI } = require('../windOh.spoon2/hs/ui.js');
const { defaultConfig } = require('../windOh.spoon2/core/config.js');

function menu(layouts, actions, zoom, more) {
  const ran = [];
  const config = Object.assign(defaultConfig(), { layouts: layouts.map(name => ({ name, windows: [] })), actions });
  const store = { config, error: null, edit: f => f(config) };
  Object.assign(store, more);
  const spoon = { store, hotkeySpecs: () => ({}), engine: { undo: { peek: () => null }, apply: n => ran.push(n) }, actions: { run: n => ran.push(n) }, autozoom: zoom || { on: false } };
  const items = new UI(spoon).buildMenu(), t = items.map(i => i.title);
  const sub = (...path) => path.reduce((list, name) => list.find(i => i.title === name).menu, items);
  const acts = sub('Window').map(i => i.title);
  return { items, t, sub, config, ran, acts: acts.slice(0, Math.max(0, acts.indexOf('-'))), layouts: t.slice(0, t.indexOf('-')) };
}
const ACTS = [{ name: 'Left', type: 'grid', cols: 2, rows: 1 }, { name: 'Zoom', type: 'autozoom' }, { name: 'Sort A', type: 'sort', layout: 'A' }, { name: 'Lost', type: 'sort', layout: 'Gone' }];

test('a sort follows its layout, Autozoom comes last, and neither is among the actions', () => {
  const m = menu(['A', 'B'], ACTS);
  assert.deepEqual(m.acts, ['Left']);
  assert.deepEqual(m.layouts, ['A', 'Sort A', 'B', 'Lost', 'Zoom']);
  m.items.find(i => i.title === 'Sort A').fn(); m.items.find(i => i.title === 'A').fn();
  assert.deepEqual(m.ran, ['Sort A', 'A']);
});

test('Autozoom is checked while it is on', () => {
  const on = z => menu([], ACTS, z).items.find(i => i.title === 'Zoom').checked;
  assert.equal(on({ on: true, name: 'Zoom' }), true);
  assert.equal(on({ on: false, name: 'Zoom' }), false);
});

test('in a folder they stay in the folder; without any layout it says so', () => {
  const m = menu([], [{ name: 'Mine', type: 'folder', actions: [ACTS[1]] }]);
  assert.deepEqual([m.acts, m.layouts], [['Mine'], ['No layouts yet']]);
});

test('next and previous window show only while Autozoom is on, in folders too', () => {
  const go = { name: 'Next', type: 'autozoom', go: 'next' };
  const acts = ACTS.concat(go, { name: 'Keys', type: 'folder', actions: [go] });
  assert.deepEqual(menu([], acts).acts, ['Left']);
  assert.deepEqual(menu([], acts, { on: true, name: 'Zoom' }).acts, ['Left', 'Next', 'Keys']);
});

test('the top level is short, however many actions there are', () => {
  const m = menu(['A'], Array.from({ length: 30 }, (_, i) => ({ name: 'Act ' + i, type: 'center' })));
  assert.deepEqual(m.t, ['A', '-', 'Window', 'Find Action or Layout…', '-', 'Undo', 'Restore Last Arrangement', '-', 'Save Layout…', 'Manage Layouts', 'Settings…', 'Stop windOh']);
  assert.equal(m.acts.length, 30);
  assert.deepEqual(m.sub('Window').slice(-3).map(i => i.title), ['-', 'Show Palette', 'Keyboard Mode']);
});

test('without actions or layouts there is no stray line or empty submenu', () => {
  const m = menu([], []);
  assert.deepEqual(m.sub('Window').map(i => i.title), ['Show Palette', 'Keyboard Mode']);
  assert.ok(!m.t.includes('Manage Layouts') && m.t.includes('Arrange Automatically'));
  assert.deepEqual(menu([], [{ name: '.Zoom', type: 'autozoom' }]).layouts, ['No layouts yet'], 'hidden ones do not count');
});

test('Manage Layouts: what can be done to each layout', () => {
  const m = menu(['A', 'B'], []);
  assert.deepEqual(m.sub('Manage Layouts').map(i => i.title), ['A', 'B', '-', 'Arrange Automatically']);
  assert.deepEqual(m.sub('Manage Layouts', 'B').map(i => i.title), ['Update', 'Use Automatically', 'Options', '-', 'Rename…', 'Delete…']);
  const auto = () => { const x = new UI({ store: { config: m.config, edit: f => f(m.config) } }).manageItems(m.config.layouts[1], 'k', 1); return x[1].menu; };
  assert.deepEqual(auto().map(i => [i.title, i.checked]), [['With This Display', false], ['With Any 1 Display', false]]);
  auto()[0].fn(); auto()[1].fn();
  assert.deepEqual([m.config.auto.sets.k, m.config.auto.counts['1']], ['B', 'B']);
  assert.deepEqual(auto().map(i => i.checked), [true, true]);
  auto()[0].fn(); auto()[1].fn();
  assert.deepEqual(auto().map(i => i.checked), [false, false], 'choosing it again turns it off');
});

test('an error in the settings file is the first line', () => {
  assert.match(menu(['A'], [], null, { error: 'bad' }).t[0], /has an error/);
});
