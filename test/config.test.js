'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../windOh.spoon2/core/config.js');

const cfg = () => C.parseConfig(JSON.stringify({
  layouts: [{ name: 'Desk', windows: [] }, { name: 'Laptop', windows: [] }],
  auto: { sets: { 'A,B': 'Desk' }, counts: { '1': 'Laptop', '2': 'Desk' } },
})).config;

test('empty text gives defaults', () => {
  for (const t of ['', '   \n', null, undefined]) {
    const r = C.parseConfig(t);
    assert.equal(r.ok, true);
    assert.deepEqual(r.config, C.defaultConfig());
  }
});

test('invalid JSON returns {ok:false, error} and does not throw', () => {
  const r = C.parseConfig('{ "layouts": [ ');
  assert.equal(r.ok, false);
  assert.equal(typeof r.error, 'string');
});

test('a top-level array is an error', () => {
  assert.equal(C.parseConfig('[]').ok, false);
});

test('wrong types for known keys are errors, not exceptions', () => {
  assert.equal(C.parseConfig('{"layouts": {}}').ok, false);
  assert.equal(C.parseConfig('{"options": []}').ok, false);
  assert.equal(C.parseConfig('{"auto": {"sets": []}}').ok, false);
});

test('unknown keys are preserved', () => {
  const r = C.parseConfig('{"futureThing": {"a": 1}, "layouts": []}');
  assert.deepEqual(r.config.futureThing, { a: 1 });
  assert.deepEqual(JSON.parse(C.stringify(r.config)).futureThing, { a: 1 });
});

test('partial options are filled with defaults', () => {
  const r = C.parseConfig('{"options": {"undoDepth": 3}}');
  assert.equal(r.config.options.undoDepth, 3);
  assert.equal(r.config.options.settleSeconds, C.DEFAULT_OPTIONS.settleSeconds);
});

test('duplicate layout names are an error', () => {
  const r = C.parseConfig(JSON.stringify({ layouts: [{ name: 'A', windows: [] }, { name: 'A', windows: [] }] }));
  assert.equal(r.ok, false);
  assert.match(r.error, /A/);
});

test('a layout without a name or windows list is an error', () => {
  assert.equal(C.parseConfig('{"layouts":[{"windows":[]}]}').ok, false);
  assert.equal(C.parseConfig('{"layouts":[{"name":"x"}]}').ok, false);
});

test('a default pointing at a missing layout gives a warning, not an error', () => {
  const r = C.parseConfig('{"auto":{"sets":{"A":"Ghost"}}}');
  assert.equal(r.ok, true);
  assert.equal(r.warnings.length, 1);
});

test('parseConfig then stringify then parseConfig round-trips', () => {
  const c = cfg();
  assert.deepEqual(C.parseConfig(C.stringify(c)).config, c);
});

test('putLayout adds a new layout and replaces one with the same name', () => {
  const c = cfg();
  C.putLayout(c, { name: 'New', windows: [] });
  assert.equal(c.layouts.length, 3);
  C.putLayout(c, { name: 'Desk', windows: [1] });
  assert.equal(c.layouts.length, 3);
  assert.deepEqual(C.findLayout(c, 'Desk').windows, [1]);
});

test('findLayout returns null for an unknown name', () => {
  assert.equal(C.findLayout(cfg(), 'nope'), null);
});

test('renameLayout updates defaults in sets and counts', () => {
  const c = C.renameLayout(cfg(), 'Desk', 'Office');
  assert.ok(C.findLayout(c, 'Office'));
  assert.equal(C.findLayout(c, 'Desk'), null);
  assert.equal(c.auto.sets['A,B'], 'Office');
  assert.equal(c.auto.counts['2'], 'Office');
  assert.equal(c.auto.counts['1'], 'Laptop');
});

test('renaming onto an existing name throws and changes nothing', () => {
  const c = cfg();
  assert.throws(() => C.renameLayout(c, 'Desk', 'Laptop'));
  assert.ok(C.findLayout(c, 'Desk'));
  assert.equal(c.auto.sets['A,B'], 'Desk');
});

test('renaming an unknown layout throws', () => {
  assert.throws(() => C.renameLayout(cfg(), 'Ghost', 'X'));
});

test('deleteLayout removes it and every default pointing to it', () => {
  const c = C.deleteLayout(cfg(), 'Desk');
  assert.equal(c.layouts.length, 1);
  assert.deepEqual(c.auto.sets, {});
  assert.deepEqual(c.auto.counts, { '1': 'Laptop' });
});

test('setAutoForSet and setAutoForCount set and clear defaults', () => {
  const c = cfg();
  C.setAutoForSet(c, 'X,Y', 'Laptop');
  C.setAutoForCount(c, 3, 'Desk');
  assert.equal(c.auto.sets['X,Y'], 'Laptop');
  assert.equal(c.auto.counts['3'], 'Desk');
  C.setAutoForSet(c, 'X,Y', null);
  C.setAutoForCount(c, 3, null);
  assert.equal('X,Y' in c.auto.sets, false);
  assert.equal('3' in c.auto.counts, false);
});
