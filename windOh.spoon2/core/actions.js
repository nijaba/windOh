// core/actions.js: what each action does to a window frame, the action tree (folders), and
// chain stepping. No Hammerspoon calls.
//
// An action is an object with a "type":
//   grid     {cols, rows, x, y, w, h}            cells on a grid over the usable area
//   move     {dx, dy, unit: "pt"|"%"}            move by a distance (% of the display)
//   edge     {edge, centerOnEdge}                to an edge or corner, keeping the size;
//                                                 edge: left|right|top|bottom|topLeft|topRight|bottomLeft|bottomRight
//   center   {mode: "macos"|"actual"}            macOS centre (a bit above the middle) or the actual centre
//   resize   {anchor, w, h, unit, centerMode}    resize keeping the anchor fixed; 0 keeps that size;
//                                                 anchor: topLeft|top|topRight|left|center|right|bottomLeft|bottom|bottomRight;
//                                                 centerMode (anchor center): "around" | "macos"
//   grow     {edge, amount, unit}                grow toward an edge (or "all": amount is the total
//                                                 change, half on each side), staying on screen
//   shrink   {edge, amount, unit}                shrink from an edge (or "all")
//   display  {direction, proportional, loop}     to another display; direction: next|previous|east|west|north|south
//   desktop  {to, follow}                      to another desktop (Space) of the same display;
//                                                 to: next|previous|desktop number; needs a helper (README)
//   fullscreen {}                                toggle full screen
//   revert   {}                                  back to the frame from before windOh first moved it
//   layout   {layout}                            apply a saved layout
//   autozoom {width, gap, widths: [{app, width}]}  on or off: tile every window, grow the active one
//            {go: "next"|"previous"}            while it is on: make the next or previous tile active
//   sort     {layout}                            move windows to the desktops set in a layout; needs the helper
//   chain    {mode: "together"|"step"|"stepPerWindow", steps: [action | {ref: name}]}
//                                                 (older names "all", "loop" and "loopPerWindow" still work)
//   folder   {actions: [...], chain?: mode}      groups actions; with "chain" it runs as a chain
// Every action has a "name"; names starting with "." are hidden from menus and the palette.
// Optional "hotkey": [mods, key] and "paletteKey": a single key.
'use strict';

const G = require('./geometry.js');
const { cleanName } = require('./match.js');

const ANCHORS = {
  topLeft: [0, 0], top: [0.5, 0], topRight: [1, 0],
  left: [0, 0.5], center: [0.5, 0.5], right: [1, 0.5],
  bottomLeft: [0, 1], bottom: [0.5, 1], bottomRight: [1, 1],
};

// Size from a value in points or percent of the area; 0 or missing keeps the current size.
function dim(value, unit, areaSize, current) {
  if (!value) return current;
  return unit === '%' ? areaSize * value / 100 : value;
}

// macOS puts a centred window a little above the middle: a third of the free space above it.
function macosCenter(w, h, area) {
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 3 };
}

function gridFrame(a, area) {
  const cw = area.w / a.cols, ch = area.h / a.rows;
  return { x: area.x + a.x * cw, y: area.y + a.y * ch, w: (a.w || 1) * cw, h: (a.h || 1) * ch };
}

function edgeFrame(a, f, area) {
  const e = a.edge;
  let x = f.x, y = f.y;
  if (/left/i.test(e)) x = area.x;
  if (/right/i.test(e)) x = area.x + area.w - f.w;
  if (/^top/.test(e)) y = area.y;
  if (/^bottom/.test(e)) y = area.y + area.h - f.h;
  if (a.centerOnEdge) {
    if (e === 'left' || e === 'right') y = area.y + (area.h - f.h) / 2;
    if (e === 'top' || e === 'bottom') x = area.x + (area.w - f.w) / 2;
  }
  return { x, y, w: f.w, h: f.h };
}

function resizeFrame(a, f, area) {
  const w = dim(a.w, a.unit, area.w, f.w), h = dim(a.h, a.unit, area.h, f.h);
  const anchor = a.anchor || 'topLeft';
  if (anchor === 'center' && a.centerMode === 'macos') { const p = macosCenter(w, h, area); return { x: p.x, y: p.y, w, h }; }
  const [ax, ay] = ANCHORS[anchor] || ANCHORS.topLeft;
  const px = f.x + ax * f.w, py = f.y + ay * f.h;     // the fixed point
  return { x: px - ax * w, y: py - ay * h, w, h };
}

function growFrame(a, f, area, sign) {
  const e = a.edge || 'all';
  const dx = sign * dim(a.amount, a.unit, area.w, 0), dy = sign * dim(a.amount, a.unit, area.h, 0);
  let { x, y, w, h } = f;
  if (e === 'all') { x -= dx / 2; y -= dy / 2; w += dx; h += dy; }
  if (/left/i.test(e)) { x -= dx; w += dx; }
  if (/right/i.test(e)) { w += dx; }
  if (/^top/.test(e)) { y -= dy; h += dy; }
  if (/^bottom/.test(e)) { h += dy; }
  // Growing stops at the screen's edges; shrinking never goes below 100 x 60.
  if (sign > 0) {
    const r = Math.min(x + w, area.x + area.w), b = Math.min(y + h, area.y + area.h);
    x = Math.max(x, area.x); y = Math.max(y, area.y); w = r - x; h = b - y;
  } else {
    const minW = Math.min(100, f.w), minH = Math.min(60, f.h);   // never enlarges a small window
    if (w < minW) { if (/left/i.test(e)) x -= minW - w; else if (e === 'all') x -= (minW - w) / 2; w = minW; }
    if (h < minH) { if (/^top/.test(e)) y -= minH - h; else if (e === 'all') y -= (minH - h) / 2; h = minH; }
  }
  return { x, y, w, h };
}

// The display to move to. screens: [{uuid, frame}] (usable areas); from: index of the current one.
function targetScreen(a, screens, from) {
  const n = screens.length;
  if (n < 2) return null;
  const loop = a.loop !== false;
  const dir = a.direction || 'next';
  if (dir === 'next' || dir === 'previous') {
    // Left-to-right (then top-to-bottom) order.
    const order = screens.map((s, i) => i).sort((p, q) => screens[p].frame.x - screens[q].frame.x || screens[p].frame.y - screens[q].frame.y);
    const k = order.indexOf(from) + (dir === 'next' ? 1 : -1);
    if (k < 0 || k >= n) return loop ? order[(k + n) % n] : null;
    return order[k];
  }
  const c = G.center(screens[from].frame);
  const axis = (dir === 'east' || dir === 'west') ? 'x' : 'y';
  const sgn = (dir === 'east' || dir === 'south') ? 1 : -1;
  // Prefer displays that overlap this one on the other axis (really beside it).
  const src = screens[from].frame;
  const overlaps = s => axis === 'x'
    ? Math.min(src.y + src.h, s.frame.y + s.frame.h) > Math.max(src.y, s.frame.y)
    : Math.min(src.x + src.w, s.frame.x + s.frame.w) > Math.max(src.x, s.frame.x);
  const all = screens.map((s, i) => ({ i, d: sgn * (G.center(s.frame)[axis] - c[axis]), o: overlaps(s) })).filter(o => o.i !== from && o.d > 0);
  // adjacentOnly: only a display really beside this one (keyboard mode); else the nearest that way.
  const near = all.filter(o => o.o).length || a.adjacentOnly ? all.filter(o => o.o) : all;
  const ahead = near.sort((p, q) => p.d - q.d);
  if (ahead.length) return ahead[0].i;
  if (!loop) return null;
  // Wrap around: the farthest display the other way.
  const behind = screens.map((s, i) => ({ i, d: sgn * (G.center(s.frame)[axis] - c[axis]) })).filter(o => o.i !== from && o.d < 0).sort((p, q) => p.d - q.d);
  return behind.length ? behind[0].i : null;
}

function displayFrame(a, f, screens, from) {
  const to = targetScreen(a, screens, from);
  if (to == null) return null;
  const src = screens[from].frame, dst = screens[to].frame;
  if (a.proportional !== false) return G.fromFraction(G.toFraction(f, src), dst);
  const off = G.toOffset(f, src);
  return G.fromOffset(off, dst);
}

// The new frame for a geometric action, clamped to the screen it ends on, or null when the
// action doesn't move the window (or can't, e.g. only one display).
// ctx: {frame, screens: [{uuid, frame, full}], screen: index of the window's screen}
function frameFor(a, ctx) {
  const scr = ctx.screens[ctx.screen];
  const area = scr.frame, f = ctx.frame;
  let r = null, onto = area;
  switch (a.type) {
    case 'grid': r = gridFrame(a, area); break;
    case 'move': r = { x: f.x + dim(a.dx, a.unit, area.w, 0), y: f.y + dim(a.dy, a.unit, area.h, 0), w: f.w, h: f.h }; break;
    case 'edge': r = edgeFrame(a, f, area); break;
    case 'center':
      if (a.mode === 'macos') { const p = macosCenter(f.w, f.h, area); r = { x: p.x, y: p.y, w: f.w, h: f.h }; }
      else r = { x: area.x + (area.w - f.w) / 2, y: area.y + (area.h - f.h) / 2, w: f.w, h: f.h };
      break;
    case 'resize': r = resizeFrame(a, f, area); break;
    case 'grow': r = growFrame(a, f, area, 1); break;
    case 'shrink': r = growFrame(a, f, area, -1); break;
    case 'display': {
      const to = targetScreen(a, ctx.screens, ctx.screen);
      if (to == null) return null;
      r = displayFrame(a, f, ctx.screens, ctx.screen);
      onto = ctx.screens[to].frame;
      break;
    }
    default: return null;
  }
  if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite) || r.w <= 0 || r.h <= 0) return null;
  return G.clamp(G.round(r), onto);
}

// ---- the action tree -------------------------------------------------------------------------

// Every action with its folder path, depth first: [{action, path: ["Folder", ...]}].
function flatten(actions, path) {
  const out = [];
  for (const a of actions || []) {
    if (!a || typeof a !== 'object') continue;
    out.push({ action: a, path: path || [] });
    if (a.type === 'folder') out.push(...flatten(a.actions, (path || []).concat(a.name)));
  }
  return out;
}

function findAction(actions, name) {
  const hit = flatten(actions).find(e => e.action.name === name);
  return hit ? hit.action : null;
}

function isHidden(a) { return typeof a.name === 'string' && a.name.startsWith('.'); }

// The steps a chain (or chained folder) runs, with {ref} resolved and nested folders flattened.
// A nested "together" chain stays one step; other nested chains are flattened.
function chainSteps(chain, actions, seen) {
  const visited = seen || new Set();
  if (visited.has(chain)) return [];          // a chain that contains itself
  visited.add(chain);
  const raw = chain.type === 'folder' ? (chain.actions || []) : (chain.steps || []);
  const out = [];
  for (const s of raw) {
    const a = s && s.ref ? findAction(actions, s.ref) : s;
    if (!a) continue;
    if (a.type === 'folder' && !a.chain) out.push(...chainSteps(a, actions, visited));
    else if ((a.type === 'chain' || a.type === 'folder') && chainMode(a) !== 'together') out.push(...chainSteps(a, actions, visited));
    else out.push(a);
  }
  return out;
}

// Chain modes had other names up to v0.5.2; settings files may still use them.
// core/settings.js has the same list for the settings page.
const OLD_CHAIN_MODES = new Map([['all', 'together'], ['loop', 'step'], ['loopPerWindow', 'stepPerWindow']]);
function chainModeName(mode) { return OLD_CHAIN_MODES.get(mode) || mode; }

function chainMode(a) { return chainModeName(a.type === 'folder' ? a.chain : (a.mode || 'together')); }

// Remembers the next step: per chain, or per chain and window.
class ChainCursor {
  constructor() { this.pos = new Map(); }
  key(chainName, windowId, mode) { return chainModeName(mode) === 'stepPerWindow' ? chainName + '#' + windowId : chainName; }
  // The step to run now, and advance.
  next(chainName, windowId, mode, count) {
    if (!count) return -1;
    const k = this.key(chainName, windowId, mode);
    const i = (this.pos.get(k) || 0) % count;
    this.pos.set(k, (i + 1) % count);
    return i;
  }
  // Make `index` the step that runs next (chosen from the palette).
  set(chainName, windowId, mode, index) { this.pos.set(this.key(chainName, windowId, mode), index); }
  forgetWindow(windowId) { for (const k of [...this.pos.keys()]) if (k.endsWith('#' + windowId)) this.pos.delete(k); }
}

// Keys for the palette: the action's own paletteKey, else 1-9, 0, then a-z in order.
function paletteKeys(entries) {
  const pool = '1234567890abcdefghijklmnopqrstuvwxyz'.split('');
  const taken = new Set(entries.map(e => e.action.paletteKey).filter(Boolean).map(k => String(k).toLowerCase()));
  const free = pool.filter(k => !taken.has(k));
  return entries.map(e => (e.action.paletteKey ? String(e.action.paletteKey).toLowerCase() : (free.shift() || null)));
}

// Actions shipped in a new settings file. Own names; edit freely.
function defaultActions() {
  const grid = (name, cols, rows, x, y, w, h, extra) => Object.assign({ name, type: 'grid', cols, rows, x, y, w, h }, extra || {});
  return [
    grid('Fill Screen', 1, 1, 0, 0, 1, 1, { paletteKey: 'f' }),
    { name: 'Halves', type: 'folder', actions: [
      grid('Left Half', 2, 1, 0, 0, 1, 1, { paletteKey: 'left' }),
      grid('Right Half', 2, 1, 1, 0, 1, 1, { paletteKey: 'right' }),
      grid('Top Half', 1, 2, 0, 0, 1, 1, { paletteKey: 'up' }),
      grid('Bottom Half', 1, 2, 0, 1, 1, 1, { paletteKey: 'down' }),
    ] },
    { name: 'Quarters', type: 'folder', actions: [
      grid('Top Left Quarter', 2, 2, 0, 0, 1, 1),
      grid('Top Right Quarter', 2, 2, 1, 0, 1, 1),
      grid('Bottom Left Quarter', 2, 2, 0, 1, 1, 1),
      grid('Bottom Right Quarter', 2, 2, 1, 1, 1, 1),
    ] },
    { name: 'Thirds', type: 'chain', mode: 'stepPerWindow', paletteKey: 't', steps: [
      grid('Left Third', 3, 1, 0, 0, 1, 1), grid('Middle Third', 3, 1, 1, 0, 1, 1), grid('Right Third', 3, 1, 2, 0, 1, 1),
      grid('Left Two Thirds', 3, 1, 0, 0, 2, 1), grid('Right Two Thirds', 3, 1, 1, 0, 2, 1),
    ] },
    { name: 'Center', type: 'center', mode: 'actual', paletteKey: 'c' },
    { name: 'Center (macOS)', type: 'center', mode: 'macos' },
    { name: 'Comfortable Size', type: 'resize', anchor: 'center', centerMode: 'macos', w: 60, h: 75, unit: '%' },
    { name: 'Grow', type: 'grow', edge: 'all', amount: 80, unit: 'pt', paletteKey: '=' },
    { name: 'Shrink', type: 'shrink', edge: 'all', amount: 80, unit: 'pt', paletteKey: '-' },
    { name: 'Next Display', type: 'display', direction: 'next', proportional: true, loop: true, paletteKey: 'n' },
    { name: 'Revert', type: 'revert', paletteKey: 'r' },
  ];
}

module.exports = { ANCHORS, frameFor, targetScreen, flatten, findAction, isHidden, chainSteps, chainMode, chainModeName, ChainCursor, paletteKeys, defaultActions, macosCenter };

// ---- checks for the settings file ----------------------------------------------------------

const TYPES = ['grid', 'move', 'edge', 'center', 'resize', 'grow', 'shrink', 'display', 'desktop', 'fullscreen', 'revert', 'layout', 'sort', 'autozoom', 'chain', 'folder'];

// Returns an error message or null. Names must be unique across all folders.
function actionsProblem(actions) {
  if (!Array.isArray(actions)) return '"actions" must be a list';
  const names = new Set();
  for (const { action: a, path } of flatten(actions)) {
    const where = (path.length ? path.join(' › ') + ' › ' : '') + (a.name || '(no name)');
    if (typeof a.name !== 'string' || !a.name.trim()) return 'an action in ' + (path.join(' › ') || 'the list') + ' needs a "name"';
    if (names.has(a.name)) return 'two actions are called "' + a.name + '"';
    names.add(a.name);
    if (!TYPES.includes(a.type)) return 'action "' + where + '": unknown type "' + a.type + '"';
    if (a.type === 'grid' && !(a.cols > 0 && a.rows > 0)) return 'action "' + where + '": a grid needs "cols" and "rows" above 0';
    if (a.type === 'folder' && !Array.isArray(a.actions)) return 'folder "' + where + '" needs an "actions" list';
    if (a.type === 'chain' && !Array.isArray(a.steps)) return 'chain "' + where + '" needs a "steps" list';
    if (a.hotkey != null && !(Array.isArray(a.hotkey) && Array.isArray(a.hotkey[0]) && a.hotkey.length === 2)) return 'action "' + where + '": "hotkey" must look like [["ctrl","alt","cmd"], "k"]';
    const np = numbersProblem(a);
    if (np) return 'action "' + where + '": ' + np;
    const sp = a.type === 'chain' && stepsProblem(a.steps, where, actions);
    if (sp) return sp;
  }
  const cycle = findCycle(actions);
  if (cycle) return 'chain "' + cycle + '" contains itself';
  return null;
}

// The steps of a chain, and of chains written inside it.
function stepsProblem(steps, where, actions) {
  for (const s of steps) {
    if (!s || typeof s !== 'object') return 'chain "' + where + '" has an empty step';
    if (s.ref) {
      if (!findAction(actions, s.ref)) return 'chain "' + where + '" uses a missing action "' + s.ref + '"';
      continue;
    }
    if (!TYPES.includes(s.type)) return 'chain "' + where + '": unknown step type "' + s.type + '"';
    const np = numbersProblem(s);
    if (np) return 'chain "' + where + '", step "' + (s.name || s.type) + '": ' + np;
    if (s.type === 'chain') {
      if (!Array.isArray(s.steps)) return 'chain "' + where + '": a chain inside it needs a "steps" list';
      const inner = stepsProblem(s.steps, where, actions);
      if (inner) return inner;
    }
  }
  return null;
}

const NUMBER_FIELDS = { grid: ['cols', 'rows', 'x', 'y', 'w', 'h'], move: ['dx', 'dy'], resize: ['w', 'h'], grow: ['amount'], shrink: ['amount'], autozoom: ['width', 'gap'] };

// Where a desktop action goes, as the helper wants it: "right", "left" or a number. null if it can't be.
function desktopTarget(a) {
  const to = a.to === undefined ? 'next' : a.to;
  if (to === 'next') return 'right';
  if (to === 'previous') return 'left';
  return Number.isInteger(to) && to >= 1 ? String(to) : null;
}

function numbersProblem(a) {
  for (const k of NUMBER_FIELDS[a.type] || []) {
    if (a[k] !== undefined && !(typeof a[k] === 'number' && Number.isFinite(a[k]))) return '"' + k + '" must be a number';
    if (a[k] !== undefined && a[k] < 0 && a.type !== 'move') return '"' + k + '" can\'t be negative';
  }
  if (a.type === 'autozoom') {
    if (a.width !== undefined && a.width < 200) return '"width" must be 200 or more';
    if (a.go !== undefined && a.go !== 'next' && a.go !== 'previous') return '"go" must be "next" or "previous"';
    if (a.widths !== undefined && !(Array.isArray(a.widths) && a.widths.every(r => r && typeof r.app === 'string' && r.app.trim() && Number.isFinite(r.width) && r.width >= 200))) {
      return '"widths" must be a list such as [{ "app": "Notes", "width": 800 }], each 200 or more';
    }
  }
  if (a.type === 'desktop' && desktopTarget(a) === null) return '"to" must be "next", "previous" or a desktop number from 1';
  if (a.type === 'desktop' && a.follow !== undefined && typeof a.follow !== 'boolean') return '"follow" must be true or false';
  if (a.type === 'grid' && (a.x >= a.cols || a.y >= a.rows)) return 'x and y must be inside the grid';
  return null;
}

// A chain (or chained folder) that reaches itself through steps or refs. Returns its name or null.
function findCycle(actions) {
  const children = a => {
    const raw = a.type === 'folder' ? (a.actions || []) : a.type === 'chain' ? (a.steps || []) : [];
    return raw.map(s => (s && s.ref ? findAction(actions, s.ref) : s)).filter(Boolean);
  };
  const state = new Map();     // 1 = on the path, 2 = done
  const visit = a => {
    if (state.get(a) === 1) return a.name || '(unnamed)';
    if (state.get(a) === 2) return null;
    state.set(a, 1);
    for (const c of children(a)) { const hit = visit(c); if (hit) return hit; }
    state.set(a, 2);
    return null;
  };
  for (const { action } of flatten(actions)) { const hit = visit(action); if (hit) return hit; }
  return null;
}

// Whether `name` (an app's name or bundle ID, in any case) is the app of a window or app {app, bundleID}.
function isApp(name, win) {
  const want = cleanName(String(name)).toLowerCase();
  return !!want && (want === (win.bundleID || '').toLowerCase() || want === cleanName(win.app || '').toLowerCase());
}

// App rules for new windows: [{app, title, action, delay}]. app matches the bundle ID or the
// app name (case-insensitive); title, if given, must appear in the window title.
function ruleFor(rules, win) {
  for (const r of rules || []) {
    if (!r || r.enabled === false || !r.app || !r.action) continue;
    if (!isApp(r.app, win)) continue;
    if (r.title && !(win.title || '').toLowerCase().includes(String(r.title).toLowerCase())) continue;
    return r;
  }
  return null;
}

function rulesProblem(rules, actions) {
  if (!Array.isArray(rules)) return '"rules" must be a list';
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (!r || typeof r !== 'object' || !r.app || !r.action) return 'rule #' + (i + 1) + ' needs "app" and "action"';
    const a = findAction(actions, r.action);
    if (!a) return 'rule #' + (i + 1) + ' uses a missing action "' + r.action + '"';
    if (a.type === 'folder' && !a.chain) return 'rule #' + (i + 1) + ': "' + r.action + '" is a folder; pick an action';
  }
  return null;
}

Object.assign(module.exports, { TYPES, isApp, desktopTarget, actionsProblem, ruleFor, rulesProblem });
