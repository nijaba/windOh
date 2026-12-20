// core/keyboard.js: keyboard mode, worked out without Hammerspoon. Which key does what, the
// frame each arrow command gives, and the cheat sheet.
//
// Settings live in config.keyboard (all optional):
//   step          points an arrow moves, grows or shrinks the window (50)
//   fineStep      points with Shift held (1)
//   timeoutSeconds  keyboard mode ends after this long without a key (5; 0 = never)
//   cheatSheet    show the list of keys under the overlay (true)
//   arrows        what plain arrows do: "move" (stay on the display), "moveFree", "halves",
//                 "edge", "display" or "grow" ("move")
//   vim           h j k l work as ← ↓ ↑ → (true)
//   keys          { return, tab, space, escape }: an action name, "exit", or null for nothing
//                 (defaults: Fill Screen, Center, Revert, exit)
//
// With modifiers, arrows (and vim keys) always do:
//   ⇧  move by fineStep      ⌘  halves (then quarters, then the next display)
//   ⌥  grow toward that edge ⌥⇧ shrink from that edge
//   ⌃  move to the display that way      ⌥⌘ move to that edge
// Other keys: an action's single-key "paletteKey" runs it; "?" shows or hides the cheat sheet.
// Any other key ends keyboard mode (and reaches the app as usual).
'use strict';

const A = require('./actions.js');
const G = require('./geometry.js');

const KEYBOARD_DEFAULTS = {
  step: 50, fineStep: 1, timeoutSeconds: 5, cheatSheet: true, arrows: 'move', vim: true,
  keys: { return: 'Fill Screen', tab: 'Center', space: 'Revert', escape: 'exit' },
};
const ARROW_OPS = ['move', 'moveFree', 'halves', 'edge', 'display', 'grow'];
const DIRS = { left: 'left', right: 'right', up: 'up', down: 'down' };
const VIM = { h: 'left', j: 'down', k: 'up', l: 'right' };
const VIM_CODES = { 4: 'left', 38: 'down', 40: 'up', 37: 'right' };   // H J K L on a US keyboard
const SPECIAL = ['return', 'tab', 'space', 'escape'];

function settings(kb) {
  const k = Object.assign({}, KEYBOARD_DEFAULTS, kb || {});
  k.keys = Object.assign({}, KEYBOARD_DEFAULTS.keys, (kb && kb.keys) || {});
  return k;
}

function modSet(flags) {
  const s = new Set();
  for (const f of flags || []) {
    const n = String(f).toLowerCase();
    if (n === 'cmd' || n === 'command') s.add('cmd');
    else if (n === 'alt' || n === 'option' || n === 'opt') s.add('alt');
    else if (n === 'ctrl' || n === 'control') s.add('ctrl');
    else if (n === 'shift') s.add('shift');
  }
  return s;
}

const same = (set, list) => set.size === list.length && list.every(m => set.has(m));

// What a key press means. key: a key name ("left", "a", "return"...); flags: modifier names;
// chars: the characters typed (for "?"). Returns
//   {kind: "arrow", op, dir, fine}  |  {kind: "action", name}  |  {kind: "exit"}  |  {kind: "help"}
// or null: not a keyboard-mode key (the caller ends keyboard mode and lets the key through).
function resolveKey(key, flags, kb, actions, chars, code) {
  const k = settings(kb);
  const m = modSet(flags);
  key = String(key || '').toLowerCase();
  const ch = String(chars || '').toLowerCase();
  if (ch === '?' || key === '?' || (key === '/' && same(m, ['shift']))) return { kind: 'help' };
  // Vim keys by name, by the character typed, or (on layouts without these letters) by position.
  const latin = /^[a-z]$/.test(key);
  const vimDir = k.vim ? (VIM[key] || (!latin && (VIM[ch] || VIM_CODES[code])) || null) : null;
  const dir = DIRS[key] || vimDir || null;
  if (dir) {
    if (m.size === 0) return { kind: 'arrow', op: k.arrows, dir, fine: false };
    if (same(m, ['shift'])) return { kind: 'arrow', op: k.arrows === 'moveFree' ? 'moveFree' : 'move', dir, fine: true };
    if (same(m, ['cmd'])) return { kind: 'arrow', op: 'halves', dir };
    if (same(m, ['alt'])) return { kind: 'arrow', op: 'grow', dir };
    if (same(m, ['alt', 'shift'])) return { kind: 'arrow', op: 'shrink', dir };
    if (same(m, ['ctrl'])) return { kind: 'arrow', op: 'display', dir };
    if (same(m, ['alt', 'cmd'])) return { kind: 'arrow', op: 'edge', dir };
    return null;
  }
  if (m.size) return null;
  if (SPECIAL.includes(key)) {
    const v = k.keys[key];
    if (v === 'exit') return { kind: 'exit' };
    return v ? { kind: 'action', name: v } : null;
  }
  const a = actionForKey(key, actions) || (ch && ch !== key ? actionForKey(ch, actions) : null);
  return a ? { kind: 'action', name: a.name } : null;
}

// Actions reachable by a single key in keyboard mode: their paletteKey, unless arrows, vim keys
// or the special keys already use it.
function actionForKey(key, actions) {
  const hit = A.flatten(actions).find(({ action: a }) => a.paletteKey && String(a.paletteKey).toLowerCase() === key && a.type !== 'folder');
  return hit ? hit.action : null;
}

function reserved(kb) {
  const k = settings(kb);
  return new Set(Object.keys(DIRS).concat(k.vim ? Object.keys(VIM) : [], SPECIAL, ['?', '/']));
}

// ---- frames for arrow commands -----------------------------------------------------------

const HALF = {
  left: { cols: 2, rows: 1, x: 0, y: 0 }, right: { cols: 2, rows: 1, x: 1, y: 0 },
  up: { cols: 1, rows: 2, x: 0, y: 0 }, down: { cols: 1, rows: 2, x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };
const COMPASS = { left: 'west', right: 'east', up: 'north', down: 'south' };
const EDGE = { left: 'left', right: 'right', up: 'top', down: 'bottom' };

function gridRect(g, area) {
  return G.round({ x: area.x + g.x * area.w / g.cols, y: area.y + g.y * area.h / g.rows, w: area.w / g.cols, h: area.h / g.rows });
}
function halfOf(dir, area) { return gridRect(HALF[dir], area); }

// Which half of the area the frame is, if any.
// Edges must match within 3 pt; the inner edge may be further out for apps with a minimum size.
function whichHalf(f, area) {
  const n = (a, b) => Math.abs(a - b) <= 3;
  const right = f.x + f.w, bottom = f.y + f.h, ar = area.x + area.w, ab = area.y + area.h;
  const fullH = n(f.y, area.y) && n(bottom, ab), fullW = n(f.x, area.x) && n(right, ar);
  if (fullH && n(f.x, area.x) && !n(right, ar) && f.w >= area.w / 2 - 3) return 'left';
  if (fullH && n(right, ar) && !n(f.x, area.x) && f.w >= area.w / 2 - 3) return 'right';
  if (fullW && n(f.y, area.y) && !n(bottom, ab) && f.h >= area.h / 2 - 3) return 'up';
  if (fullW && n(bottom, ab) && !n(f.y, area.y) && f.h >= area.h / 2 - 3) return 'down';
  return null;
}

// ⌘+arrow: the half that way; from a half on the other axis, the quarter; already at that
// half, the opposite half of the next display that way (if there is one).
function halvesFrame(dir, f, screens, from) {
  const area = screens[from].frame;
  const cur = whichHalf(f, area);
  if (cur === dir) {
    const to = A.targetScreen({ direction: COMPASS[dir], loop: false, adjacentOnly: true }, screens, from);
    return to == null ? null : halfOf(OPPOSITE[dir], screens[to].frame);
  }
  const horiz = d => d === 'left' || d === 'right';
  if (cur && horiz(cur) !== horiz(dir)) {
    const h = horiz(cur) ? cur : dir, v = horiz(cur) ? dir : cur;
    return gridRect({ cols: 2, rows: 2, x: h === 'left' ? 0 : 1, y: v === 'up' ? 0 : 1 }, area);
  }
  return halfOf(dir, area);
}

const DELTA = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// The new frame for an arrow command, or null when nothing changes.
// cmd: {op, dir, fine}; ctx: {frame, screens: [{frame}], screen: index}; kb: settings.
function arrowFrame(cmd, ctx, kb) {
  const k = settings(kb);
  const f = ctx.frame, screens = ctx.screens, from = ctx.screen;
  const area = screens[from].frame;
  const step = cmd.fine ? k.fineStep : k.step;
  const [dx, dy] = DELTA[cmd.dir];
  let r;
  switch (cmd.op) {
    case 'move': {
      // Stays on the display: stops at its edges (a window bigger than it keeps its size).
      // Never against the key's direction: a window already past an edge just doesn't move that way.
      const along = (p, d, lo, hi) => d > 0 ? Math.max(p, Math.min(p + step, hi)) : d < 0 ? Math.min(p, Math.max(p - step, lo)) : p;
      r = { x: along(f.x, dx, area.x, area.x + area.w - f.w), y: along(f.y, dy, area.y, area.y + area.h - f.h), w: f.w, h: f.h };
      break;
    }
    case 'moveFree': r = { x: f.x + dx * step, y: f.y + dy * step, w: f.w, h: f.h }; break;
    case 'halves': r = halvesFrame(cmd.dir, f, screens, from); break;
    case 'grow': r = A.frameFor({ type: 'grow', edge: EDGE[cmd.dir], amount: step }, ctx); break;
    case 'shrink': r = A.frameFor({ type: 'shrink', edge: EDGE[cmd.dir], amount: step }, ctx); break;
    case 'edge': r = A.frameFor({ type: 'edge', edge: EDGE[cmd.dir] }, ctx); break;
    case 'display': r = A.frameFor({ type: 'display', direction: COMPASS[cmd.dir], proportional: true, loop: false, adjacentOnly: true }, ctx); break;
    default: return null;
  }
  if (!r) return null;
  r = G.round(r);
  return G.nearlyEqual(r, f, 0.5) ? null : r;
}

// ---- cheat sheet and checks --------------------------------------------------------------

const ARROW_TEXT = {
  move: 'Move', moveFree: 'Move (can leave the display)', halves: 'Halves', edge: 'Move to an edge',
  display: 'Move to the display that way', grow: 'Grow toward that edge',
};
const KEY_TEXT = { return: '↩', tab: '⇥', space: 'Space', escape: 'Esc' };

// [[keys, what they do]] for the cheat sheet.
function cheatSheet(kb, actions) {
  const k = settings(kb);
  const arrows = '← → ↑ ↓' + (k.vim ? ' / H J K L' : '');
  const lines = [
    [arrows, ARROW_TEXT[k.arrows] + (k.arrows === 'move' || k.arrows === 'moveFree' ? ' ' + k.step + ' pt' : '')],
    ['⇧ + arrow', 'Move ' + k.fineStep + ' pt'],
    ['⌘ + arrow', 'Half, quarter, next display'],
    ['⌥ + arrow', 'Grow that side'],
    ['⌥⇧ + arrow', 'Shrink that side'],
    ['⌃ + arrow', 'Display that way'],
    ['⌥⌘ + arrow', 'To that edge'],
  ];
  for (const s of SPECIAL) {
    const v = k.keys[s];
    if (v) lines.push([KEY_TEXT[s], v === 'exit' ? 'Done' : v]);
  }
  const res = reserved(kb);
  for (const { action: a } of A.flatten(actions)) {
    if (!a.paletteKey || a.type === 'folder' || A.isHidden(a)) continue;
    const key = String(a.paletteKey).toLowerCase();
    if (res.has(key)) continue;
    lines.push([key.length === 1 ? key.toUpperCase() : key, a.name]);
  }
  lines.push(['?', 'Show or hide this list']);
  return lines;
}

// Why config.keyboard can't be used, or null. (hotkeys are checked elsewhere.)
function keyboardProblem(kb, actions) {
  if (kb == null) return null;
  if (typeof kb !== 'object' || Array.isArray(kb)) return '"keyboard" must be an object';
  for (const b of ['vim', 'cheatSheet']) if (kb[b] !== undefined && typeof kb[b] !== 'boolean') return '"keyboard.' + b + '" must be true or false';
  const num = (n, min) => kb[n] === undefined || (typeof kb[n] === 'number' && Number.isFinite(kb[n]) && kb[n] >= min);
  if (!num('step', 1)) return '"keyboard.step" must be a number from 1';
  if (!num('fineStep', 1)) return '"keyboard.fineStep" must be a number from 1';
  if (!num('timeoutSeconds', 0)) return '"keyboard.timeoutSeconds" must be a number from 0';
  if (kb.arrows !== undefined && !ARROW_OPS.includes(kb.arrows)) return '"keyboard.arrows" must be one of ' + ARROW_OPS.join(', ');
  if (kb.keys !== undefined) {
    if (kb.keys === null || typeof kb.keys !== 'object' || Array.isArray(kb.keys)) return '"keyboard.keys" must be an object';
    for (const [key, v] of Object.entries(kb.keys)) {
      if (!SPECIAL.includes(key)) return '"keyboard.keys" can only set ' + SPECIAL.join(', ');
      if (v === null || v === 'exit') continue;
      const a = typeof v === 'string' && A.findAction(actions || [], v);
      if (!a) return '"keyboard.keys.' + key + '" uses a missing action "' + v + '"';
      if (a.type === 'folder' && !a.chain) return '"keyboard.keys.' + key + '": "' + v + '" is a folder; pick an action';
    }
  }
  return null;
}

module.exports = { KEYBOARD_DEFAULTS, ARROW_OPS, settings, resolveKey, arrowFrame, halvesFrame, cheatSheet, keyboardProblem, reserved };
