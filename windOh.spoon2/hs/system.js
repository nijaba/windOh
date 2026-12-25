// hs/system.js: everything that reads or moves real windows and screens.
'use strict';

const G = require('../core/geometry.js');
const X = require('../core/extras.js');

let moveSeq = 0;
const latest = new Map();   // window id -> token of its newest move
const originals = new Map(); // window id -> frame before windOh first moved it (for Revert)

function plainRect(r) { return r ? { x: r.x, y: r.y, w: r.w, h: r.h } : null; }

function screens() {
  return hs.screen.all().map(s => ({ uuid: s.uuid, name: s.name, frame: plainRect(s.frame), full: plainRect(s.fullFrame) }));
}

function mainUuid() {
  const m = hs.screen.main();
  return m ? m.uuid : null;
}

function describe(w) {
  const app = w.application;
  return { id: w.id, bundleID: app ? app.bundleID : null, app: app ? app.name : null, title: w.title || '', frame: plainRect(w.frame) };
}

// Standard, visible, not minimized windows, front to back.
function windows() {
  const out = [];
  for (const w of hs.window.orderedWindows()) {
    try {
      if (!w.isStandard || w.isMinimized || w.isFullscreen) continue;
      const d = describe(w);
      if (d.title === 'windOh Settings' && /Hammerspoon/.test(d.app || '')) continue;   // our own window
      if (d.frame) out.push(d);
    } catch (e) { /* window closed while we looked */ }
  }
  return out;
}

// Windows on every desktop, as {id, bundleID, app, title, desktop, display}. Hammerspoon can't see a
// window that was on another desktop when it started, until that desktop has been shown.
function windowsOnDesktops() {
  const out = [];
  for (const w of hs.window.allWindows()) {
    try {
      if (!w.isStandard || w.isMinimized || w.isFullscreen) continue;
      const spaces = w.spaces;
      if (spaces.length !== 1 || spaces[0].type !== 'desktop') continue;   // on all desktops, or hidden
      const d = describe(w);
      if (d.title === 'windOh Settings' && /Hammerspoon/.test(d.app || '')) continue;
      out.push({ id: d.id, bundleID: d.bundleID, app: d.app, title: d.title, desktop: Number(spaces[0].desktopNumber), display: screenOf(spaces[0]) });
    } catch (e) { /* window closed while we looked */ }
  }
  return out;
}

function screenOf(space) { const s = space.screen; return s ? s.uuid : null; }

// Every desktop, as {number, display, current, space}.
function desktops() {
  return hs.screen.allSpaces().filter(s => s.type === 'desktop')
    .map(s => ({ number: Number(s.desktopNumber), display: screenOf(s), current: s.isCurrent, space: s }));
}

// Focuses a window again, unless it is on a desktop that isn't showing: macOS would switch to it.
function focusIfShowing(id) {
  try {
    const w = id != null && hs.window.forID(id);
    if (w && w.spaces.some(s => s.isCurrent)) w.focus();
  } catch (e) { /* closed meanwhile */ }
}

// The front-most standard window under point p, as {id, frame}: checks frames first, so only
// windows under the pointer cost the more expensive questions.
function windowAt(p) {
  for (const w of hs.window.orderedWindows()) {
    try {
      const f = plainRect(w.frame);
      if (!f || p.x < f.x || p.x >= f.x + f.w || p.y < f.y || p.y >= f.y + f.h) continue;
      if (!w.isStandard || w.isMinimized || w.isFullscreen) continue;
      return { id: w.id, frame: f };
    } catch (e) { /* closed while we looked */ }
  }
  return null;
}

function setFrame(id, frame) {
  const w = hs.window.forID(id);
  if (!w) return false;
  try { w.moveAndResize(new HSRect(frame.x, frame.y, frame.w, frame.h), 0); return true; } catch (e) { return false; }
}

function frameOf(id) {
  const w = hs.window.forID(id);
  return w ? plainRect(w.frame) : null;
}

// Apply moves [{id, frame}] given front to back. opts: {delay, raise, focus, after(seconds, fn)}. Returns the frames from before, for undo.
// Frames are set twice (again after `delay` seconds) for apps that resize in steps or change
// screens. Windows already in place are left alone. Stacking: raised back to front, unless
// opts.raise === false; then the first window is focused, since macOS keeps the active app's
// windows above windows that were only raised. opts.focus: false never focuses, 'moved' only
// when a window actually moved.
function applyMoves(moves, opts) {
  const o = opts || {};
  const tol = o.exact ? 0.25 : 1;   // keyboard mode's 1 pt moves need exact
  const before = [];
  const todo = [];
  for (const m of moves) {
    latest.set(m.id, ++moveSeq);      // the newest move, even if the window is already there
    const cur = frameOf(m.id);
    if (!cur) continue;
    if (!originals.has(m.id)) originals.set(m.id, cur);
    if (G.nearlyEqual(cur, m.frame, tol)) continue;
    before.push({ id: m.id, frame: cur });
    todo.push(m);
  }
  for (const m of todo) setFrame(m.id, m.frame);
  if (o.raise !== false) {
    for (let i = moves.length - 1; i >= 0; i--) {
      const w = hs.window.forID(moves[i].id);
      if (w) try { w.raise(); } catch (e) {}
    }
    const focus = o.focus === undefined ? true : o.focus === 'moved' ? todo.length > 0 : !!o.focus;
    for (const m of focus ? moves : []) {
      const w = hs.window.forID(m.id);
      if (!w) continue;
      try { w.focus(); } catch (e) {}
      break;
    }
  }
  // Remember the newest target per window: a later move cancels this move's second set.
  const tokens = todo.map(m => latest.get(m.id));
  for (const map of [latest, originals]) while (map.size > 500) map.delete(map.keys().next().value);
  if (todo.length && o.delay !== 0) {
    const after = o.after || ((s, fn) => hs.timer.doAfter(s, fn));
    after(o.delay || 0.4, () => {
      todo.forEach((m, i) => {
        if (latest.get(m.id) !== tokens[i]) return;          // moved again since
        const cur = frameOf(m.id);
        if (cur && !G.nearlyEqual(cur, m.frame, tol)) setFrame(m.id, m.frame);
      });
    });
  }
  return before;
}

function bundleRunning(bundleID) {
  return !!hs.application.matchingBundleID(bundleID);
}

function launch(bundleID) {
  try { return hs.application.launchOrFocus(bundleID); } catch (e) { return Promise.resolve(false); }
}

// Names of the apps in the Applications folders, as Finder shows them, also one folder down.
function installedApps() {
  const names = new Set(['Finder']);
  const look = (dir, deeper) => {
    if (!hs.fs.isDirectory(dir)) return;
    for (const f of hs.fs.list(dir) || []) {
      if (/\.app$/.test(f)) names.add(f.slice(0, -4));
      else if (deeper && !f.startsWith('.')) look(dir + '/' + f, false);
    }
  };
  for (const dir of ['/Applications', '/System/Applications', hs.fs.homeDirectory() + '/Applications']) look(dir, true);
  return [...names].sort((a, b) => a.localeCompare(b));
}

// The apps that open web links, as [bundle ID, name], without Hammerspoon.
function browsers() {
  const ids = new Set(['com.apple.Safari', ...hs.urlevent.getAllHandlersForScheme('https').map(X.browserId)]);
  ids.delete(X.HAMMERSPOON);
  return [...ids].map(id => [id, hs.application.pathForBundleID(id)]).filter(b => b[1])
    .map(([id, path]) => [id, path.replace(/\/$/, '').replace(/^.*\//, '').replace(/\.app$/, '')]).sort((a, b) => a[1].localeCompare(b[1]));
}

// Whether macOS sends web links to Hammerspoon.
function linksHere() { return X.browserId(hs.urlevent.getDefaultHandler('https')) === X.HAMMERSPOON; }

// Hide every regular app whose key isn't in `keep` (a Set of match.appKey values).
// Returns the PIDs it hid, so undo can show them again.
function hideOthers(keep, appKeyOf) {
  const hidden = [];
  for (const app of hs.application.runningApplications()) {
    try {
      if (app.kind !== 'standard' || app.isHidden) continue;
      if (app.bundleID === 'net.tenshu.Hammerspoon-2') continue;
      if (keep.has(appKeyOf({ bundleID: app.bundleID, app: app.name }))) continue;
      app.hide(); hidden.push(app.pid);
    } catch (e) {}
  }
  return hidden;
}

function unhide(pids) {
  for (const pid of pids || []) {
    try { const app = hs.application.fromPID(pid); if (app) app.unhide(); } catch (e) {}
  }
}

function focusedId() {
  const w = hs.window.focusedWindow();
  return w ? w.id : null;
}

// The active window as {id, standard, finder}; id null: none. finder: the Finder is in front.
function focusInfo() {
  const app = hs.application.frontmost(), finder = !!app && app.bundleID === 'com.apple.finder';
  const w = hs.window.focusedWindow();
  try { return { id: w ? w.id : null, standard: !!w && w.isStandard, finder }; } catch (e) { return { id: null, standard: false, finder }; }
}

// Makes the desktop active, so that no app's window is.
function focusDesktop() {
  const f = hs.application.matchingBundleID('com.apple.finder');
  // Not activate(): for an app without windows that is a request macOS often ignores.
  try { if (f) f.setFrontmost(false); } catch (e) {}
}

function pointer() { const p = hs.mouse.absolutePosition; return p ? { x: p.x, y: p.y } : null; }

module.exports = { focusInfo, focusDesktop, pointer, windowsOnDesktops, desktops, focusIfShowing, originals, focusedId, plainRect, screens, mainUuid, windows, windowAt, setFrame, frameOf, applyMoves, bundleRunning, installedApps, browsers, linksHere, launch, hideOthers, unhide };
