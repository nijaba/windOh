// core/layouts.js: make a layout from a snapshot, plan how to apply it, update it. No Hammerspoon calls.
//
// Snapshot input:
//   windows: [{id, bundleID, app, title, frame}] front to back (standard, visible, not minimized)
//   screens: [{uuid, name, frame}] where frame is the usable area
'use strict';

const G = require('./geometry.js');
const { resolveScreens } = require('./screens.js');
const { matchWindows, appKey, looseTitle, cleanName } = require('./match.js');

const { desktopFor } = require('./sort.js');

const LAYOUT_DEFAULTS = { match: 'app', scale: true, launchApps: false, hideOthers: false };

// opts.keepIds: also store window IDs (used for "last arrangement" snapshots, not saved layouts).
function makeLayout(name, windows, screens, opts) {
  const o = opts || {};
  const displays = screens.map(s => ({ uuid: s.uuid, name: s.name, frame: G.round(s.frame) }));
  const saved = [];
  for (const w of windows) {
    if (!w.frame) continue;
    const scr = G.screenForFrame(w.frame, screens);
    if (!scr) continue;
    const entry = {
      bundleID: w.bundleID || null,
      app: cleanName(w.app),
      title: w.title || '',
      display: screens.indexOf(scr),
      frac: G.toFraction(w.frame, scr.frame),
      offset: G.toOffset(w.frame, scr.frame),
    };
    if (o.keepIds) entry.id = w.id;
    saved.push(entry);
  }
  return Object.assign({ name }, LAYOUT_DEFAULTS, pick(o, Object.keys(LAYOUT_DEFAULTS)), {
    displays, windows: saved, savedAt: o.now || new Date().toISOString(),
  });
}

function pick(o, keys) {
  const r = {};
  for (const k of keys) if (o[k] !== undefined) r[k] = o[k];
  return r;
}

// Decide where each window goes. Returns:
//   moves:      [{id, frame, saved}] in saved (front-to-back) order
//   unmatched:  saved window indexes with no current window
//   missingApps:[{bundleID, app}] apps of unmatched windows that have no window at all now
function planLayout(layout, currentWindows, currentScreens, mainUuid) {
  const L = Object.assign({}, LAYOUT_DEFAULTS, layout);
  const screenMap = resolveScreens(L.displays || [], currentScreens, mainUuid);
  const byUuid = new Map(currentScreens.map(s => [s.uuid, s]));
  const pairs = matchWindows(L.windows, currentWindows, L.match);
  const moves = [];
  for (const p of pairs) {
    const s = L.windows[p.saved];
    if (!s || !s.frac) continue;          // a damaged entry is skipped, not fatal
    const target = byUuid.get(screenMap[s.display]) || byUuid.get(mainUuid) || currentScreens[0];
    if (!target) continue;
    const savedDisplay = (L.displays || [])[s.display];
    const sameDisplay = savedDisplay && savedDisplay.uuid === target.uuid;
    const useFraction = sameDisplay || L.scale !== false || !s.offset;
    const frame = useFraction ? G.fromFraction(s.frac, target.frame) : G.fromOffset(s.offset, target.frame);
    moves.push({ id: p.id, frame: G.clamp(frame, target.frame), saved: p.saved });
  }
  const matched = new Set(pairs.map(p => p.saved));
  const unmatched = L.windows.map((w, i) => i).filter(i => !matched.has(i));
  const present = new Set(currentWindows.map(appKey));
  const missing = new Map();
  for (const i of unmatched) {
    const w = L.windows[i];
    const k = appKey(w);
    if (!present.has(k) && !missing.has(k)) missing.set(k, { bundleID: w.bundleID, app: w.app });
  }
  return { moves, unmatched, missingApps: [...missing.values()] };
}

// Apps a layout uses (bundle IDs, else names), for "hide other apps".
function layoutApps(layout) {
  return new Set(layout.windows.map(appKey));
}

// Update a layout from a fresh snapshot (made with makeLayout).
// Desktop numbers aren't in a snapshot: windows keep the one the layout has for them,
// unless their title changed and it can't be told which was theirs.
//   "replace": the snapshot's windows and displays replace the layout's; options are kept.
//   "merge":   windows in the snapshot replace saved windows of the same app and title
//              (exact, then ignoring case and numbers); other snapshot windows are added;
//              saved windows not in the snapshot stay.
function updateLayout(layout, snapshot, mode) {
  // Windows with the same title on several desktops keep theirs in order.
  const old = new Map(matchWindows(snapshot.windows, layout.windows.map((w, id) => Object.assign({}, w, { id })), 'app').map(p => [p.saved, layout.windows[p.id]]));
  const withDesktop = (w, i) => {
    const was = old.get(i);
    const d = desktopFor(layout, w) || (was && cleanName(was.title) === cleanName(w.title) && was.desktop);
    return d ? Object.assign({}, w, { desktop: d }) : w;
  };
  snapshot = Object.assign({}, snapshot, { windows: snapshot.windows.map(withDesktop) });
  const keep = pick(layout, ['name'].concat(Object.keys(LAYOUT_DEFAULTS)));
  if (mode !== 'merge') {
    return Object.assign({}, layout, { displays: snapshot.displays, windows: snapshot.windows, savedAt: snapshot.savedAt }, keep);
  }
  const displays = (layout.displays || []).map(d => Object.assign({}, d));
  const displayIndex = d => {
    let i = displays.findIndex(x => x.uuid === d.uuid);
    if (i < 0) { displays.push(Object.assign({}, d)); i = displays.length - 1; }
    return i;
  };
  const windows = layout.windows.map(w => Object.assign({}, w));
  const replaced = new Set();
  for (const nw of snapshot.windows) {
    const entry = Object.assign({}, nw, { display: displayIndex(snapshot.displays[nw.display]) });
    delete entry.id;
    const same = (w, i) => !replaced.has(i) && appKey(w) === appKey(nw);
    let i = windows.findIndex((w, i) => same(w, i) && w.title === nw.title);
    if (i < 0) i = windows.findIndex((w, i) => same(w, i) && looseTitle(w.title) === looseTitle(nw.title));
    if (i >= 0) { windows[i] = entry; replaced.add(i); }
    else { windows.push(entry); replaced.add(windows.length - 1); }
  }
  return Object.assign({}, layout, { displays, windows, savedAt: snapshot.savedAt }, keep);
}

module.exports = { LAYOUT_DEFAULTS, makeLayout, planLayout, layoutApps, updateLayout };
