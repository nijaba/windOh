// core/hover.js: hover move and resize, the pure part. Hold the move keys (⌃⌥ by default) and the
// window under the pointer follows it; hold the resize keys (⌃⌥⇧) and it resizes from the corner
// nearest the pointer, the opposite corner staying put. No mouse button is needed.
// No Hammerspoon calls here: the hs side feeds in modifier flags, pointer points and frames.
'use strict';

const HOVER_DEFAULTS = {
  enabled: true,
  move: ['ctrl', 'alt'],           // null or [] turns hover move off
  resize: ['ctrl', 'alt', 'shift'], // null or [] turns hover resize off
  corner: 'nearest',               // 'nearest' or 'bottomRight'
  style: 'live',                   // 'live': the window follows; 'outline': a frame follows, the window moves on release
  raise: true,                     // bring the window to the front when it starts moving
};
const CORNERS = ['nearest', 'bottomRight'];
const STYLES = ['live', 'outline'];
const MIN_SIZE = { w: 120, h: 80 };
const DEAD_ZONE = 3;               // points the pointer must travel before the window moves

const MOD_NAMES = {
  ctrl: 'ctrl', control: 'ctrl', '⌃': 'ctrl',
  alt: 'alt', option: 'alt', opt: 'alt', '⌥': 'alt',
  cmd: 'cmd', command: 'cmd', '⌘': 'cmd',
  shift: 'shift', '⇧': 'shift',
};
const ORDER = ['ctrl', 'alt', 'shift', 'cmd'];

// A modifier list as one canonical string ("ctrl+alt"); keys other than the four (fn, caps lock)
// are left out. Unknown names give null.
function modKey(list) {
  if (!Array.isArray(list)) return null;
  const set = new Set();
  for (const m of list) {
    const n = MOD_NAMES[String(m).toLowerCase()];
    if (n) set.add(n);
  }
  return ORDER.filter(m => set.has(m)).join('+');
}

function settings(hv) {
  const s = Object.assign({}, HOVER_DEFAULTS, hv || {});
  if (s.move == null) s.move = [];
  if (s.resize == null) s.resize = [];
  return s;
}

// 'move', 'resize' or null for the modifiers held now (exactly those keys, nothing more).
function modeFor(flags, hv) {
  const s = settings(hv);
  if (!s.enabled) return null;
  const held = modKey(flags || []);
  if (!held) return null;
  if (s.move.length && held === modKey(s.move)) return 'move';
  if (s.resize.length && held === modKey(s.resize)) return 'resize';
  return null;
}

// The corner that follows the pointer: the one nearest the pointer, or always bottom-right.
function cornerFor(frame, p, corner) {
  if (corner === 'bottomRight') return { h: 'right', v: 'bottom' };
  return {
    h: p.x < frame.x + frame.w / 2 ? 'left' : 'right',
    v: p.y < frame.y + frame.h / 2 ? 'top' : 'bottom',
  };
}

function moveFrame(start, d) {
  return { x: start.x + d.x, y: start.y + d.y, w: start.w, h: start.h };
}

// Resize by moving one corner by d; the opposite corner stays where it was. Never smaller than
// `min` (or than the window already is, if it started smaller and min is the default).
function resizeFrame(start, corner, d, min) {
  const m = min || MIN_SIZE;
  // The default floor never grows a window that started smaller; a limit learned from the app always holds.
  const minW = m.w > MIN_SIZE.w ? m.w : Math.min(m.w, start.w);
  const minH = m.h > MIN_SIZE.h ? m.h : Math.min(m.h, start.h);
  const out = { x: start.x, y: start.y, w: start.w, h: start.h };
  if (corner.h === 'right') out.w = Math.max(minW, start.w + d.x);
  else { out.w = Math.max(minW, start.w - d.x); out.x = start.x + start.w - out.w; }
  if (corner.v === 'bottom') out.h = Math.max(minH, start.h + d.y);
  else { out.h = Math.max(minH, start.h - d.y); out.y = start.y + start.h - out.h; }
  return out;
}

// One hover session: started with the window's frame and the pointer where the keys went down.
// `at(p)` gives the frame for pointer p, or null while the pointer is still inside the dead zone
// (so pressing ⌃⌥ on the way to ⌃⌥⌘L doesn't nudge the window).
class Session {
  constructor(mode, frame, p, hv) {
    this.mode = mode;
    this.start = { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
    this.p0 = { x: p.x, y: p.y };
    this.corner = mode === 'resize' ? cornerFor(frame, p, settings(hv).corner) : null;
    this.min = { w: MIN_SIZE.w, h: MIN_SIZE.h };
    this.max = { w: Infinity, h: Infinity };
    this.moved = false;
    this.last = null;
    this.lastP = null;
  }

  at(p) {
    const d = { x: p.x - this.p0.x, y: p.y - this.p0.y };
    if (!this.moved) {
      if (Math.abs(d.x) < DEAD_ZONE && Math.abs(d.y) < DEAD_ZONE) return null;
      this.moved = true;
    }
    this.lastP = { x: p.x, y: p.y };
    const f = this.mode === 'move' ? moveFrame(this.start, d) : this.resized(d);
    for (const k of ['x', 'y', 'w', 'h']) f[k] = Math.round(f[k]);
    this.last = f;
    return f;
  }

  resized(d) {
    const f = resizeFrame(this.start, this.corner, d, this.min);
    // Sizes the app turned down (its own minimum or maximum): keep the fixed corner fixed.
    const s = this.start, c = this.corner;
    const w = Math.min(this.max.w, f.w), h = Math.min(this.max.h, f.h);
    return { x: c.h === 'left' ? s.x + s.w - w : s.x, y: c.v === 'top' ? s.y + s.h - h : s.y, w, h };
  }

  // The app set `actual` when asked for `asked`: learn its limits, and return the frame that keeps
  // the fixed corner in place with the size it accepted (null when nothing needs fixing).
  observe(asked, actual) {
    if (this.mode !== 'resize' || !asked || !actual) return null;
    if (actual.w > asked.w + 1) this.min.w = Math.max(this.min.w, actual.w);
    if (actual.h > asked.h + 1) this.min.h = Math.max(this.min.h, actual.h);
    if (actual.w < asked.w - 1) this.max.w = Math.min(this.max.w, actual.w);
    if (actual.h < asked.h - 1) this.max.h = Math.min(this.max.h, actual.h);
    if (Math.abs(actual.w - asked.w) <= 1 && Math.abs(actual.h - asked.h) <= 1) return null;
    const s = this.start, c = this.corner;
    const fixed = { x: c.h === 'left' ? s.x + s.w - actual.w : s.x, y: c.v === 'top' ? s.y + s.h - actual.h : s.y, w: actual.w, h: actual.h };
    for (const k of ['x', 'y', 'w', 'h']) fixed[k] = Math.round(fixed[k]);
    this.last = fixed;
    return (Math.abs(fixed.x - actual.x) > 1 || Math.abs(fixed.y - actual.y) > 1) ? fixed : null;
  }

  // The frame to end with, or null when the window never moved.
  get result() {
    if (!this.last) return null;
    const s = this.start, f = this.last;
    return (s.x === f.x && s.y === f.y && s.w === f.w && s.h === f.h) ? null : f;
  }
}

// The front-most window containing p, from a front-to-back list of {id, frame}.
function windowAt(list, p) {
  for (const w of list || []) {
    const f = w.frame;
    if (f && p.x >= f.x && p.x < f.x + f.w && p.y >= f.y && p.y < f.y + f.h) return w;
  }
  return null;
}

// Why config.hover can't be used, or null.
function hoverProblem(hv) {
  if (hv == null) return null;
  if (typeof hv !== 'object' || Array.isArray(hv)) return '"hover" must be an object';
  for (const b of ['enabled', 'raise']) if (hv[b] !== undefined && typeof hv[b] !== 'boolean') return '"hover.' + b + '" must be true or false';
  for (const k of ['move', 'resize']) {
    const v = hv[k];
    if (v === undefined || v === null) continue;
    if (!Array.isArray(v)) return '"hover.' + k + '" must be a list of keys, like ["ctrl", "alt"], or null';
    for (const m of v) if (!MOD_NAMES[String(m).toLowerCase()]) return '"hover.' + k + '": "' + m + '" is not a modifier key (use ctrl, alt, shift, cmd)';
  }
  const s = settings(hv);
  for (const k of ['move', 'resize']) {
    const key = modKey(s[k]);
    if (!s[k].length) continue;
    if (!/ctrl|alt|cmd/.test(key)) return '"hover.' + k + '" needs ctrl, alt or cmd (shift alone is held while typing)';
    if (key === 'ctrl+alt+cmd') return '"hover.' + k + '" can\'t be ctrl+alt+cmd: those are the windOh hotkey keys';
  }
  if (s.move.length && s.resize.length && modKey(s.move) === modKey(s.resize)) return '"hover.move" and "hover.resize" use the same keys';
  if (hv.corner !== undefined && !CORNERS.includes(hv.corner)) return '"hover.corner" must be one of ' + CORNERS.join(', ');
  if (hv.style !== undefined && !STYLES.includes(hv.style)) return '"hover.style" must be one of ' + STYLES.join(', ');
  return null;
}

module.exports = { HOVER_DEFAULTS, CORNERS, STYLES, MIN_SIZE, DEAD_ZONE, modKey, settings, modeFor, cornerFor, moveFrame, resizeFrame, Session, windowAt, hoverProblem };
