'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../windOh.spoon2/core/hover.js');
const C = require('../windOh.spoon2/core/config.js');

const F = { x: 100, y: 100, w: 400, h: 300 };

// ---- modKey ----
test('modKey: aliases and symbols map to canonical names', () => {
  assert.equal(H.modKey(['control', 'option']), 'ctrl+alt');
  assert.equal(H.modKey(['command']), 'cmd');
  assert.equal(H.modKey(['opt', 'Shift']), 'alt+shift');
  assert.equal(H.modKey(['⌃', '⌥', '⌘', '⇧']), 'ctrl+alt+shift+cmd');
});

test('modKey: order does not matter and duplicates collapse', () => {
  assert.equal(H.modKey(['alt', 'ctrl']), H.modKey(['ctrl', 'alt']));
  assert.equal(H.modKey(['cmd', 'shift', 'alt', 'ctrl']), 'ctrl+alt+shift+cmd');
  assert.equal(H.modKey(['ctrl', 'control', '⌃']), 'ctrl');
});

test('modKey: fn and capsLock are ignored', () => {
  assert.equal(H.modKey(['ctrl', 'fn', 'capsLock', 'alt']), 'ctrl+alt');
  assert.equal(H.modKey(['fn']), '');
});

test('modKey: empty list gives empty string, non-array gives null', () => {
  assert.equal(H.modKey([]), '');
  assert.equal(H.modKey(null), null);
  assert.equal(H.modKey(undefined), null);
  assert.equal(H.modKey('ctrl'), null);
  assert.equal(H.modKey({}), null);
});

// ---- settings ----
test('settings: defaults when nothing is given', () => {
  assert.deepEqual(H.settings(), H.HOVER_DEFAULTS);
  assert.deepEqual(H.settings(null), H.HOVER_DEFAULTS);
  assert.deepEqual(H.settings({}), H.HOVER_DEFAULTS);
});

test('settings: given values override, null move/resize become []', () => {
  const s = H.settings({ move: null, resize: null, style: 'outline' });
  assert.deepEqual(s.move, []);
  assert.deepEqual(s.resize, []);
  assert.equal(s.style, 'outline');
  assert.equal(s.corner, 'nearest');
  assert.equal(H.HOVER_DEFAULTS.move.length, 2); // defaults object not mutated
});

// ---- modeFor ----
test('modeFor: exact match gives move or resize', () => {
  assert.equal(H.modeFor(['ctrl', 'alt']), 'move');
  assert.equal(H.modeFor(['alt', 'ctrl']), 'move');
  assert.equal(H.modeFor(['ctrl', 'alt', 'shift']), 'resize');
});

test('modeFor: extra or missing keys do not match', () => {
  assert.equal(H.modeFor(['ctrl', 'alt', 'cmd']), null);
  assert.equal(H.modeFor(['ctrl']), null);
  assert.equal(H.modeFor([]), null);
  assert.equal(H.modeFor(null), null);
  assert.equal(H.modeFor(['ctrl', 'alt', 'shift', 'cmd']), null);
});

test('modeFor: enabled false gives null', () => {
  assert.equal(H.modeFor(['ctrl', 'alt'], { enabled: false }), null);
  assert.equal(H.modeFor(['ctrl', 'alt', 'shift'], { enabled: false }), null);
});

test('modeFor: a disabled mode (null) never matches, the other still does', () => {
  assert.equal(H.modeFor(['ctrl', 'alt'], { move: null }), null);
  assert.equal(H.modeFor(['ctrl', 'alt', 'shift'], { move: null }), 'resize');
  assert.equal(H.modeFor(['ctrl', 'alt', 'shift'], { resize: null }), null);
  assert.equal(H.modeFor(['ctrl', 'alt'], { resize: [] }), 'move');
});

test('modeFor: fn or capsLock held alongside still matches', () => {
  assert.equal(H.modeFor(['ctrl', 'alt', 'fn']), 'move');
  assert.equal(H.modeFor(['capsLock', 'ctrl', 'alt', 'shift']), 'resize');
});

test('modeFor: custom keys', () => {
  const hv = { move: ['cmd', 'shift'], resize: ['cmd', 'alt'] };
  assert.equal(H.modeFor(['shift', 'cmd'], hv), 'move');
  assert.equal(H.modeFor(['command', 'option'], hv), 'resize');
  assert.equal(H.modeFor(['ctrl', 'alt'], hv), null);
});

// ---- cornerFor ----
test('cornerFor: four quadrants', () => {
  assert.deepEqual(H.cornerFor(F, { x: 120, y: 120 }), { h: 'left', v: 'top' });
  assert.deepEqual(H.cornerFor(F, { x: 480, y: 120 }), { h: 'right', v: 'top' });
  assert.deepEqual(H.cornerFor(F, { x: 120, y: 380 }), { h: 'left', v: 'bottom' });
  assert.deepEqual(H.cornerFor(F, { x: 480, y: 380 }), { h: 'right', v: 'bottom' });
});

test('cornerFor: the exact centre counts as right/bottom', () => {
  assert.deepEqual(H.cornerFor(F, { x: 300, y: 250 }), { h: 'right', v: 'bottom' });
});

test('cornerFor: bottomRight ignores the pointer', () => {
  assert.deepEqual(H.cornerFor(F, { x: 101, y: 101 }, 'bottomRight'), { h: 'right', v: 'bottom' });
  assert.deepEqual(H.cornerFor(F, { x: 101, y: 101 }, 'nearest'), { h: 'left', v: 'top' });
});

// ---- moveFrame ----
test('moveFrame: shifts position and keeps size', () => {
  assert.deepEqual(H.moveFrame(F, { x: 30, y: -20 }), { x: 130, y: 80, w: 400, h: 300 });
  assert.deepEqual(F, { x: 100, y: 100, w: 400, h: 300 });
});

// ---- resizeFrame ----
test('resizeFrame: bottom-right keeps the top-left fixed', () => {
  assert.deepEqual(H.resizeFrame(F, { h: 'right', v: 'bottom' }, { x: 50, y: 40 }), { x: 100, y: 100, w: 450, h: 340 });
});

test('resizeFrame: top-left keeps the bottom-right fixed', () => {
  const r = H.resizeFrame(F, { h: 'left', v: 'top' }, { x: 40, y: 20 });
  assert.deepEqual(r, { x: 140, y: 120, w: 360, h: 280 });
  assert.equal(r.x + r.w, F.x + F.w);
  assert.equal(r.y + r.h, F.y + F.h);
});

test('resizeFrame: top-right keeps the bottom-left fixed', () => {
  const r = H.resizeFrame(F, { h: 'right', v: 'top' }, { x: 30, y: -50 });
  assert.deepEqual(r, { x: 100, y: 50, w: 430, h: 350 });
  assert.equal(r.x, F.x);
  assert.equal(r.y + r.h, F.y + F.h);
});

test('resizeFrame: bottom-left keeps the top-right fixed', () => {
  const r = H.resizeFrame(F, { h: 'left', v: 'bottom' }, { x: -60, y: 25 });
  assert.deepEqual(r, { x: 40, y: 100, w: 460, h: 325 });
  assert.equal(r.x + r.w, F.x + F.w);
  assert.equal(r.y, F.y);
});

test('resizeFrame: clamps to MIN_SIZE and the opposite corner stays fixed', () => {
  const br = H.resizeFrame(F, { h: 'right', v: 'bottom' }, { x: -1000, y: -1000 });
  assert.deepEqual(br, { x: 100, y: 100, w: H.MIN_SIZE.w, h: H.MIN_SIZE.h });
  const tl = H.resizeFrame(F, { h: 'left', v: 'top' }, { x: 1000, y: 1000 });
  assert.equal(tl.w, H.MIN_SIZE.w);
  assert.equal(tl.h, H.MIN_SIZE.h);
  assert.equal(tl.x + tl.w, 500);
  assert.equal(tl.y + tl.h, 400);
});

test('resizeFrame: a custom minimum is honoured', () => {
  const r = H.resizeFrame(F, { h: 'right', v: 'bottom' }, { x: -1000, y: -1000 }, { w: 200, h: 150 });
  assert.deepEqual(r, { x: 100, y: 100, w: 200, h: 150 });
});

test('resizeFrame: a window smaller than the minimum never grows from clamping', () => {
  const small = { x: 10, y: 10, w: 100, h: 50 };
  const br = H.resizeFrame(small, { h: 'right', v: 'bottom' }, { x: -80, y: -40 });
  assert.equal(br.w, 100);
  assert.equal(br.h, 50);
  const tl = H.resizeFrame(small, { h: 'left', v: 'top' }, { x: 80, y: 40 });
  assert.deepEqual(tl, small);
  // it can still be made bigger on purpose
  assert.equal(H.resizeFrame(small, { h: 'right', v: 'bottom' }, { x: 100, y: 0 }).w, 200);
});

// ---- Session ----
test('Session: moves inside the dead zone return null', () => {
  const s = new H.Session('move', F, { x: 200, y: 200 });
  assert.equal(s.at({ x: 200, y: 200 }), null);
  assert.equal(s.at({ x: 202, y: 198 }), null);
  assert.equal(s.result, null);
});

test('Session: past the dead zone it returns frames, and later small moves apply', () => {
  const s = new H.Session('move', F, { x: 200, y: 200 });
  assert.deepEqual(s.at({ x: 200 + H.DEAD_ZONE, y: 200 }), { x: 103, y: 100, w: 400, h: 300 });
  assert.deepEqual(s.at({ x: 201, y: 200 }), { x: 101, y: 100, w: 400, h: 300 });
  assert.deepEqual(s.at({ x: 200, y: 200 }), { x: 100, y: 100, w: 400, h: 300 });
});

test('Session: either axis past the dead zone is enough', () => {
  const s = new H.Session('move', F, { x: 200, y: 200 });
  assert.deepEqual(s.at({ x: 200, y: 190 }), { x: 100, y: 90, w: 400, h: 300 });
});

test('Session: frames are rounded to whole points', () => {
  const s = new H.Session('move', F, { x: 200, y: 200 });
  const f = s.at({ x: 210.6, y: 205.4 });
  assert.deepEqual(f, { x: 111, y: 105, w: 400, h: 300 });
  const r = new H.Session('resize', F, { x: 480, y: 380 });
  assert.deepEqual(r.at({ x: 490.5, y: 380 }), { x: 100, y: 100, w: 411, h: 300 });
});

test('Session: result is the last frame, null when never moved or back at start', () => {
  const s = new H.Session('move', F, { x: 200, y: 200 });
  assert.equal(s.result, null);
  s.at({ x: 250, y: 220 });
  assert.deepEqual(s.result, { x: 150, y: 120, w: 400, h: 300 });
  s.at({ x: 200, y: 200 });
  assert.equal(s.result, null);
});

test('Session: does not mutate the frame passed in', () => {
  const frame = { x: 1, y: 2, w: 300, h: 200 };
  const s = new H.Session('move', frame, { x: 0, y: 0 });
  s.at({ x: 50, y: 50 });
  assert.deepEqual(frame, { x: 1, y: 2, w: 300, h: 200 });
});

test('Session: resize uses the corner nearest the pointer at the start', () => {
  const s = new H.Session('resize', F, { x: 110, y: 110 });
  assert.deepEqual(s.corner, { h: 'left', v: 'top' });
  assert.deepEqual(s.at({ x: 150, y: 130 }), { x: 140, y: 120, w: 360, h: 280 });
  const b = new H.Session('resize', F, { x: 490, y: 390 });
  assert.deepEqual(b.at({ x: 500, y: 410 }), { x: 100, y: 100, w: 410, h: 320 });
});

test('Session: resize respects the bottomRight setting and move has no corner', () => {
  const s = new H.Session('resize', F, { x: 110, y: 110 }, { corner: 'bottomRight' });
  assert.deepEqual(s.corner, { h: 'right', v: 'bottom' });
  assert.deepEqual(s.at({ x: 120, y: 120 }), { x: 100, y: 100, w: 410, h: 310 });
  assert.equal(new H.Session('move', F, { x: 0, y: 0 }).corner, null);
});

test('Session: resize clamps to the minimum size', () => {
  const s = new H.Session('resize', F, { x: 490, y: 390 });
  const f = s.at({ x: -500, y: -500 });
  assert.deepEqual(f, { x: 100, y: 100, w: H.MIN_SIZE.w, h: H.MIN_SIZE.h });
});

// ---- windowAt ----
test('windowAt: the front-most window wins', () => {
  const list = [
    { id: 1, frame: { x: 0, y: 0, w: 100, h: 100 } },
    { id: 2, frame: { x: 0, y: 0, w: 200, h: 200 } },
  ];
  assert.equal(H.windowAt(list, { x: 50, y: 50 }).id, 1);
  assert.equal(H.windowAt(list, { x: 150, y: 150 }).id, 2);
});

test('windowAt: left/top edges are inside, right/bottom edges are outside', () => {
  const list = [{ id: 1, frame: { x: 10, y: 20, w: 100, h: 50 } }];
  assert.equal(H.windowAt(list, { x: 10, y: 20 }).id, 1);
  assert.equal(H.windowAt(list, { x: 109, y: 69 }).id, 1);
  assert.equal(H.windowAt(list, { x: 110, y: 30 }), null);
  assert.equal(H.windowAt(list, { x: 50, y: 70 }), null);
  assert.equal(H.windowAt(list, { x: 9, y: 30 }), null);
});

test('windowAt: no match, empty or missing list gives null; frameless entries are skipped', () => {
  assert.equal(H.windowAt([{ id: 1, frame: { x: 0, y: 0, w: 10, h: 10 } }], { x: 500, y: 500 }), null);
  assert.equal(H.windowAt([], { x: 1, y: 1 }), null);
  assert.equal(H.windowAt(null, { x: 1, y: 1 }), null);
  assert.equal(H.windowAt([{ id: 1 }, { id: 2, frame: { x: 0, y: 0, w: 10, h: 10 } }], { x: 1, y: 1 }).id, 2);
});

// ---- hoverProblem ----
test('hoverProblem: valid configs give null', () => {
  assert.equal(H.hoverProblem(null), null);
  assert.equal(H.hoverProblem(undefined), null);
  assert.equal(H.hoverProblem({}), null);
  assert.equal(H.hoverProblem(H.HOVER_DEFAULTS), null);
  assert.equal(H.hoverProblem({ move: null, resize: null }), null);
  assert.equal(H.hoverProblem({ move: ['cmd', 'shift'], corner: 'bottomRight', style: 'outline', enabled: false, raise: false }), null);
  assert.equal(H.hoverProblem({ move: [], resize: [] }), null);
});

test('hoverProblem: hover must be an object', () => {
  assert.equal(H.hoverProblem('yes'), '"hover" must be an object');
  assert.equal(H.hoverProblem([]), '"hover" must be an object');
  assert.equal(H.hoverProblem(5), '"hover" must be an object');
});

test('hoverProblem: enabled and raise must be booleans', () => {
  assert.equal(H.hoverProblem({ enabled: 'yes' }), '"hover.enabled" must be true or false');
  assert.equal(H.hoverProblem({ raise: 1 }), '"hover.raise" must be true or false');
  assert.equal(H.hoverProblem({ enabled: null }), '"hover.enabled" must be true or false');
});

test('hoverProblem: move and resize must be lists of known modifiers or null', () => {
  assert.match(H.hoverProblem({ move: 'ctrl' }), /"hover\.move" must be a list of keys/);
  assert.match(H.hoverProblem({ resize: {} }), /"hover\.resize" must be a list of keys/);
  assert.equal(H.hoverProblem({ move: ['ctrl', 'hyper'] }), '"hover.move": "hyper" is not a modifier key (use ctrl, alt, shift, cmd)');
  assert.match(H.hoverProblem({ resize: ['fn'] }), /"hover\.resize": "fn" is not a modifier key/);
});

test('hoverProblem: move and resize may not use the same keys, in any order or spelling', () => {
  const msg = '"hover.move" and "hover.resize" use the same keys';
  assert.equal(H.hoverProblem({ move: ['ctrl', 'alt'], resize: ['alt', 'ctrl'] }), msg);
  assert.equal(H.hoverProblem({ move: ['control'], resize: ['⌃'] }), msg);
  assert.equal(H.hoverProblem({ move: ['ctrl', 'alt'], resize: ['ctrl', 'alt'] }), msg);
  // same keys are fine when one side is off
  assert.equal(H.hoverProblem({ move: ['ctrl', 'alt'], resize: null }), null);
});

test('hoverProblem: bad corner or style', () => {
  assert.equal(H.hoverProblem({ corner: 'topLeft' }), '"hover.corner" must be one of nearest, bottomRight');
  assert.equal(H.hoverProblem({ style: 'ghost' }), '"hover.style" must be one of live, outline');
});

// ---- parseConfig integration ----
test('parseConfig: rejects a bad hover section', () => {
  const bad = C.parseConfig(JSON.stringify({ hover: { style: 'ghost' } }));
  assert.equal(bad.ok, false);
  assert.match(bad.error, /hover\.style/);
  const same = C.parseConfig(JSON.stringify({ hover: { move: ['alt'], resize: ['option'] } }));
  assert.equal(same.ok, false);
  assert.match(same.error, /same keys/);
  assert.equal(C.parseConfig(JSON.stringify({ hover: 'on' })).ok, false);
});

test('parseConfig: accepts a good hover section and keeps it', () => {
  const r = C.parseConfig(JSON.stringify({ hover: { move: ['cmd', 'shift'], corner: 'bottomRight', raise: false } }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.config.hover.move, ['cmd', 'shift']);
  assert.equal(r.config.hover.corner, 'bottomRight');
  assert.equal(C.parseConfig('{}').ok, true);
});

// ---- review fixes: app size limits, stricter keys ----
test('Session.observe: an app minimum keeps the fixed corner fixed (top-left resize)', () => {
  const s = new H.Session('resize', F, { x: 110, y: 110 }, {});   // top-left corner moves
  const asked = s.at({ x: 310, y: 110 });                          // shrink to w 200
  assert.deepEqual(asked, { x: 300, y: 100, w: 200, h: 300 });
  // The app kept it 250 wide at the asked position: the right edge moved. Re-anchor it.
  const fixed = s.observe(asked, { x: 300, y: 100, w: 250, h: 300 });
  assert.deepEqual(fixed, { x: 250, y: 100, w: 250, h: 300 });
  assert.equal(s.min.w, 250);
  // Later frames respect the learned minimum, so the right edge stays at 500.
  const next = s.at({ x: 400, y: 110 });
  assert.equal(next.w, 250); assert.equal(next.x + next.w, 500);
  assert.deepEqual(s.result, next);
});

test('Session.observe: an app maximum caps growth from the left', () => {
  const s = new H.Session('resize', F, { x: 110, y: 110 }, {});
  const asked = s.at({ x: 10, y: 110 });                           // grow to w 500
  const fixed = s.observe(asked, { x: 0, y: 100, w: 450, h: 300 });
  assert.deepEqual(fixed, { x: 50, y: 100, w: 450, h: 300 });
  const next = s.at({ x: -100, y: 110 });
  assert.equal(next.w, 450); assert.equal(next.x + next.w, 500);
});

test('Session.observe: nothing to fix when the app took the size, or in a move', () => {
  const s = new H.Session('resize', F, { x: 490, y: 390 }, {});
  const asked = s.at({ x: 520, y: 420 });
  assert.equal(s.observe(asked, Object.assign({}, asked)), null);
  const m = new H.Session('move', F, { x: 200, y: 200 }, {});
  assert.equal(m.observe(m.at({ x: 250, y: 250 }), { x: 0, y: 0, w: 1, h: 1 }), null);
});

test('hoverProblem: shift alone, cmd-less hyper and the hotkey keys', () => {
  assert.match(H.hoverProblem({ move: ['shift'] }), /needs ctrl, alt or cmd/);
  assert.match(H.hoverProblem({ resize: ['ctrl', 'alt', 'cmd'] }), /hotkey keys/);
  assert.equal(H.hoverProblem({ move: ['cmd'], resize: ['cmd', 'shift'] }), null);
  assert.equal(H.hoverProblem({ move: null, resize: ['ctrl', 'shift'] }), null);
});
