'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { BorderPreview } = require('../windOh.spoon2/hs/border-preview.js');

function world() {
  const log = [];
  const w = { log, on: true, win: null, tick: null };
  const canvas = { appendElements(e) { log.push('draw ' + e[0].strokeColor + ' ' + e[0].strokeWidth); }, replaceElements(e) { log.push('redraw ' + e[0].strokeColor + ' ' + e[0].strokeWidth); }, setFrame() {}, level() {}, behaviorList() {}, ignoreMouseEvents() {}, show() {}, destroy() { log.push('gone'); } };
  global.hs = {
    appinfo: { pid: 1 },
    timer: { doEvery: (s, fn) => { w.tick = fn; return { stop() {} }; }, doAfter: (s, fn) => { w.later = fn; } },
    window: { focusedWindow: () => w.win },
    canvas: { create: () => canvas },
    spoons: { FocusBorder: { color: '#00D933', width: 4, radius: 16, refresh() { log.push('refresh'); } } },
  };
  w.settings = { pid: 1, title: 'windOh Settings', frame: { x: 10, y: 10, w: 800, h: 600 } };
  w.other = { pid: 2, title: 'Notes', frame: { x: 0, y: 0, w: 100, h: 100 } };
  w.spoon = { extras: { running: { has: () => w.on } } };
  w.take = () => log.splice(0);
  return w;
}

test('border preview: shows as soon as the border is turned on, and follows its look', () => {
  const w = world();
  w.on = false; w.win = w.settings;
  const p = new BorderPreview(w.spoon, 'windOh Settings');
  assert.deepEqual(w.take(), []);
  w.on = true; w.tick();
  assert.deepEqual(w.take(), ['draw #00D933 4']);
  w.tick();
  assert.deepEqual(w.take(), []);
  hs.spoons.FocusBorder.width = 8; w.tick();
  assert.deepEqual(w.take(), ['redraw #00D933 8']);
  w.on = false; w.tick();
  assert.deepEqual(w.take(), ['gone']);
  p.stop();
});

test('border preview: only while the settings window is in front, then hands over', () => {
  const w = world();
  w.win = w.settings;
  const p = new BorderPreview(w.spoon, 'windOh Settings');
  w.take();
  w.win = w.other; w.tick();
  assert.deepEqual(w.take(), ['refresh', 'gone']);
  w.tick();
  assert.deepEqual(w.take(), []);
  w.win = Object.assign({}, w.other, { title: 'windOh Settings' }); w.tick();
  assert.deepEqual(w.take(), [], 'another app\'s window with that title');
  w.win = w.settings; w.tick(); w.take();
  p.stop();
  assert.deepEqual(w.take(), ['gone']);
  w.later();
  assert.deepEqual(w.take(), ['refresh'], 'once the window is gone');
});

test('border preview: hidden while the window is dragged, back when it rests', () => {
  const w = world();
  w.win = w.settings;
  const p = new BorderPreview(w.spoon, 'windOh Settings');
  w.take();
  w.settings.frame = { x: 50, y: 10, w: 800, h: 600 }; w.tick();
  assert.deepEqual(w.take(), ['gone']);
  w.settings.frame = { x: 90, y: 10, w: 800, h: 600 }; w.tick();
  assert.deepEqual(w.take(), []);
  w.tick();
  assert.deepEqual(w.take(), ['draw #00D933 4']);
  p.stop();
});
