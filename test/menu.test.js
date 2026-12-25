'use strict';
// The Layouts part of the menu: layouts, their sorts, and Autozoom.
const test = require('node:test');
const assert = require('node:assert/strict');
const sys = require('../windOh.spoon2/hs/system.js');
sys.screens = () => [{ uuid: 'a', name: 'A', frame: { x: 0, y: 0, w: 1000, h: 800 } }];
sys.focusedId = () => 7;
const { UI } = require('../windOh.spoon2/hs/ui.js');
const { defaultConfig } = require('../windOh.spoon2/core/config.js');

function menu(layouts, actions, zoom) {
  const ran = [];
  const config = Object.assign(defaultConfig(), { layouts: layouts.map(name => ({ name, windows: [] })), actions });
  const spoon = { store: { config }, hotkeySpecs: () => ({}), engine: { undo: { peek: () => null }, apply: n => ran.push(n) }, actions: { run: n => ran.push(n) }, autozoom: zoom || { on: false } };
  const items = new UI(spoon).buildMenu(), t = items.map(i => i.title);
  const at = t.indexOf('Layouts');
  return { items, ran, acts: t.slice(t.indexOf('Actions') + 1, t.indexOf('Show Palette')), layouts: t.slice(at + 1, t.indexOf('-', at)) };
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

test('the next and previous window keys are ordinary actions', () => {
  const m = menu([], ACTS.concat({ name: 'Next', type: 'autozoom', go: 'next' }));
  assert.deepEqual([m.acts, m.layouts], [['Left', 'Next'], ['Sort A', 'Lost', 'Zoom']]);
});
