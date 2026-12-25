'use strict';
// Autozoom: tiles, the active window's frame, what a focus change means, and the emergency stop's keys.
const test = require('node:test');
const assert = require('node:assert/strict');
const Z = require('../windOh.spoon2/core/autozoom.js');
const A = require('../windOh.spoon2/core/actions.js');

const area = { x: 0, y: 30, w: 1800, h: 1130 };

test('tiles are equal, close to square, inside the display and never overlap', () => {
  for (let n = 1; n <= 24; n++) {
    const t = Z.tiles(n, area, 8);
    assert.equal(t.length, n);
    for (const [i, a] of t.entries()) {
      assert.ok(a.x >= 0 && a.y >= 30 && a.x + a.w <= 1801 && a.y + a.h <= 1161, n + ': ' + JSON.stringify(a));
      for (const b of t.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'overlap at ' + n);
    }
    if (n > 3) assert.ok(t[0].w / t[0].h < 2 && t[0].h / t[0].w < 2, n + ': ' + t[0].w + 'x' + t[0].h);
  }
  assert.deepEqual([...new Set(Z.tiles(12, area, 8).map(t => t.x))].length, 4);
});

test('the active window: full height, over its tile, on the display', () => {
  const t = Z.tiles(12, area, 8);
  assert.deepEqual(Z.zoomed(t[0], area, 1200), { x: 0, y: 30, w: 1200, h: 1130 });
  assert.deepEqual(Z.zoomed(t[11], area, 1200), { x: 600, y: 30, w: 1200, h: 1130 });
  assert.equal(Z.zoomed(t[0], { x: 0, y: 0, w: 1000, h: 700 }, 1200).w, 1000);
});

test('an app keeps its place, whatever is in front', () => {
  const w = [{ id: 9, app: 'Slack' }, { id: 5, app: 'Chrome' }, { id: 2, app: 'Chrome' }];
  assert.deepEqual(Z.order(w).map(x => x.id), [2, 5, 9]);
});

test('what a focus change means', () => {
  const d = (id, o, parked) => Z.decide(Object.assign({ id, standard: true, finder: false }, o), [1, 2], parked == null ? null : parked);
  assert.deepEqual(d(1), { zoom: 1 });
  assert.equal(d(1, { finder: true }, 1), 'keep');              // the overview left it active
  assert.equal(d(null, { finder: true, standard: false }), 'overview');
  assert.equal(d(8, { finder: true, standard: false }), 'overview');
  assert.equal(d(null, { standard: false }), 'keep');           // a menu
  assert.equal(d(7, { standard: false }), 'keep');              // a dialog, Spotlight
  assert.equal(d(7), 'overview');                               // a window on another display
});

test('width and gap are checked', () => {
  const p = o => A.actionsProblem([Object.assign({ name: 'Autozoom', type: 'autozoom' }, o)]);
  assert.equal(p({}), null);
  assert.equal(p({ width: 1200, gap: 0 }), null);
  assert.match(p({ width: 50 }), /200 or more/);
  assert.match(p({ width: '1200' }), /must be a number/);
  assert.match(p({ gap: -1 }), /negative/);
  assert.equal(p({ go: 'next' }), null);
  assert.match(p({ go: 'up' }), /"next" or "previous"/);
  assert.equal(p({ widths: [{ app: 'Notes', width: 800 }] }), null);
  for (const widths of [{}, [null], [{ app: '', width: 800 }], [{ app: 'Notes' }], [{ app: 'Notes', width: 100 }]]) assert.match(p({ widths }), /"widths" must be/);
});

test('an app can have its own width, by name or bundle ID', () => {
  const w = [{ app: 'notes', width: 800 }, { app: 'com.x.Chat', width: 900 }];
  assert.deepEqual([{ app: 'Notes' }, { app: 'Chat', bundleID: 'com.x.chat' }, { app: 'Mail' }, undefined].map(x => Z.widthFor(x, w, 1200)), [800, 900, 1200, 1200]);
  assert.equal(Z.widthFor({ app: 'Notes' }, undefined, 1200), 1200);
});

test('next and previous go round, from either end when none is active', () => {
  const n = (id, d) => Z.neighbor([5, 6, 7], id, d);
  assert.deepEqual([n(5, 'next'), n(7, 'next'), n(5, 'previous'), n(null, 'next'), n(null, 'previous')], [6, 5, 7, 5, 7]);
  assert.equal(Z.neighbor([], null, 'next'), null);
});

// ---- with a stand-in for Hammerspoon --------------------------------------------------------
const timers = [];
globalThis.hs = {
  timer: { doAfter: (s, fn) => { const t = { s, fn, stop() { this.fn = null; } }; timers.push(t); return t; } },
  windowfilter: { create: () => ({ on() {}, off() {}, pause() {} }) },
  application: { on() {}, off() {} },
  eventtap: { eventTypes: { leftMouseDown: 1 }, addWatcher: () => ({ start() {}, stop() {} }), removeWatcher() {} },
};
const sys = require('../windOh.spoon2/hs/system.js');
const { Autozoom } = require('../windOh.spoon2/hs/autozoom.js');
const frames = new Map(); let focus, space;
sys.screens = () => [{ uuid: 'a', frame: area }];
sys.mainUuid = () => 'a';
sys.desktops = () => [{ display: 'a', current: true, space: { id: space } }];
sys.windows = () => [...frames].map(([id, f]) => ({ id, app: 'App' + id, frame: f }));
sys.focusedId = () => focus.id;
sys.focusInfo = () => focus;
sys.focusDesktop = () => { focus = { id: null, standard: false, finder: true }; };
sys.frameOf = id => frames.get(id) || null;
sys.setFrame = (id, f) => { frames.set(id, f); return true; };
sys.applyMoves = moves => { for (const m of moves) if (frames.has(m.id)) frames.set(m.id, m.frame); return []; };
const flush = () => { for (let i = 0; i < 20 && timers.length; i++) for (const t of timers.splice(0)) if (t.fn) t.fn(); };
function setup() {
  timers.length = 0; frames.clear(); space = 1;
  for (const id of [1, 2, 3, 4]) frames.set(id, { x: 10 * id, y: 40, w: 900, h: 700 });
  focus = { id: 1, standard: true, finder: false };
  const z = new Autozoom({ engine: { rememberLast() {}, moving: () => null }, ui: { alert() {} } });
  return z;
}
const go = (z, id) => { focus = { id, standard: true, finder: false }; z.soon(); flush(); };

test('tiles first, then the active window grows and shrinks back, and off restores all', () => {
  const z = setup(), before = new Map(frames);
  z.toggle({ width: 1200 }); flush();
  const tiles = new Map(frames);
  assert.equal(z.zoomedId, null);
  assert.equal(z.spoon.engine.held, true);
  go(z, 2); assert.equal(frames.get(2).w, 1200); assert.equal(frames.get(2).h, 1130);
  go(z, 3); assert.deepEqual(frames.get(2), tiles.get(2)); assert.equal(frames.get(3).w, 1200);
  z.toggle(); assert.deepEqual([...frames], [...before]);
  assert.equal(z.spoon.engine.held, false);
});

test('the keys: all tiles, then stop on a quick second press only', () => {
  const z = setup();
  assert.equal(z.escape(), false);                     // off: the emergency stop as ever
  z.toggle({}); flush(); go(z, 2);
  assert.equal(z.escape(), true); flush();
  assert.equal(z.zoomedId, null);
  z.lastPress -= 5000;
  assert.equal(z.escape(), true); flush();
  assert.equal(z.escape(), false);
});

test('a new window gets a tile and grows; a closed one leaves no hole; another desktop changes nothing', () => {
  const z = setup();
  z.toggle({}); flush();
  frames.set(5, { x: 0, y: 40, w: 500, h: 500 }); go(z, 5);
  assert.equal(z.tile.size, 5); assert.equal(z.zoomedId, 5);
  frames.delete(5); go(z, 1);
  assert.equal(z.tile.size, 4); assert.equal(z.zoomedId, 1);
  space = 2; go(z, 2);
  assert.equal(z.zoomedId, 1);
});

test('a window that keeps the focus stays a tile until it is clicked', () => {
  const z = setup(), real = sys.focusDesktop;
  sys.focusDesktop = () => {};
  z.toggle({}); flush(); z.soon(); flush();
  assert.equal(z.zoomedId, null);
  sys.pointer = () => ({ x: 1, y: 1 }); sys.windowAt = () => ({ id: 1 });
  z.clicked(); flush();
  assert.equal(z.zoomedId, 1);
  z.escape(); flush();
  go(z, 2); go(z, 1);
  assert.equal(z.zoomedId, 1);
  sys.focusDesktop = real;
});

test('an app that refuses its tile is kept on the display', () => {
  const z = setup(), real = sys.applyMoves;
  sys.applyMoves = moves => { for (const m of moves) frames.set(m.id, Object.assign({}, m.frame, m.id === 4 ? { w: Math.max(m.frame.w, 1000), h: Math.max(m.frame.h, 700) } : {})); return []; };
  z.toggle({}); flush();
  const f = frames.get(4);
  assert.ok(f.x + f.w <= area.x + area.w && f.y + f.h <= area.y + area.h, JSON.stringify(f));
  sys.applyMoves = real;
});

test('turned off right after a focus change, it still works the next time', () => {
  const z = setup();
  z.toggle({}); flush();
  z.soon(); z.toggle(); z.toggle({}); flush();
  go(z, 2);
  assert.equal(z.zoomedId, 2);
});

test('a window slow to shrink does not get a big tile', () => {
  const z = setup();
  z.toggle({}); flush(); go(z, 2);
  const tile = z.tile.get(2);
  z.place(3); timers.splice(0).filter(t => t.s === 0.6).forEach(old => { z.place(4); frames.set(2, { x: 0, y: 30, w: 1200, h: 1130 }); old.fn(); });
  assert.deepEqual(z.tile.get(2), tile);
});

test('the display changed size: the tiles follow, even those macOS moved away', () => {
  const z = setup(), screens = sys.screens, small = { x: 0, y: 30, w: 1200, h: 700 };
  z.toggle({}); flush();
  frames.set(3, { x: 5000, y: 0, w: 100, h: 100 });
  sys.screens = () => [{ uuid: 'a', frame: small }];
  z.refit(); flush();
  assert.equal(z.tile.size, 4);
  for (const f of frames.values()) assert.ok(f.x >= 0 && f.x + f.w <= 1201 && f.y + f.h <= 731, JSON.stringify(f));
  sys.screens = screens;
});

test('a layout ends it: windows go back first, so none stays a tile', () => {
  const { Engine } = require('../windOh.spoon2/hs/engine.js');
  const z = setup(), before = [...frames];
  const e = z.spoon.engine = new Engine({ config: { options: { undoDepth: 10 }, layouts: [] }, state: { last: {} } }, { alert() {} });
  e.rememberLast = () => {}; e.release = () => z.stop();
  z.toggle({}); flush();
  e.apply({ name: 'Empty', windows: [], displays: [] });
  assert.equal(z.on, false);
  assert.deepEqual([...frames], before);
});

test('its own width for an app', () => {
  const z = setup();
  z.toggle({ width: 1200, widths: [{ app: 'app2', width: 700 }] }); flush();
  go(z, 2); assert.equal(frames.get(2).w, 700);
  go(z, 3); assert.equal(frames.get(3).w, 1200);
});

test('next and previous: quick presses pass over tiles, and the last one wins', () => {
  const z = setup(), real = sys.focusIfShowing, asked = [];
  sys.focusIfShowing = id => asked.push(id);
  assert.equal(z.go('next'), false);                    // off
  z.toggle({}); flush();
  z.go('next'); assert.equal(z.zoomedId, 1);            // from all tiles
  focus = { id: 1, standard: true, finder: false };
  z.go('next'); z.go('next');
  z.check();                                            // the focus still lags behind
  assert.deepEqual([z.zoomedId, asked], [3, [1, 2, 3]]);
  focus = { id: 3, standard: true, finder: false }; flush();
  assert.deepEqual([z.zoomedId, z.heading], [3, null]);
  z.go('previous'); flush();                            // macOS refused: go by what is active
  assert.equal(z.zoomedId, 3);
  space = 2; assert.equal(z.go('next'), false); space = 1;
  z.go('next'); z.escape(); flush();
  assert.deepEqual([z.zoomedId, z.heading], [null, null]);
  z.escape(); z.go('next'); const id = z.zoomedId; focus = { id, standard: true, finder: false }; flush();
  assert.equal(z.zoomedId, id);                         // the overview was still settling
  sys.focusIfShowing = real;
});
