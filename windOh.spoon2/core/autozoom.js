// core/autozoom.js: Autozoom's frames, and what a focus change means for it. No Hammerspoon calls.
'use strict';

const G = require('./geometry.js');
const { isApp } = require('./actions.js');

const DEFAULTS = { width: 1200, gap: 8 };

// n equal tiles over an area, row by row, as close to square as they get.
function tiles(n, area, gap) {
  if (n < 1) return [];
  let best = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const w = (area.w - gap * (cols - 1)) / cols, h = (area.h - gap * (rows - 1)) / rows;
    // How far from square, plus a little for every tile left empty.
    const cost = Math.abs(Math.log(w / h)) + (cols * rows - n) / n;
    if (!best || cost < best.cost) best = { cost, cols, w, h };
  }
  return Array.from({ length: n }, (_, i) => G.round({
    x: area.x + (i % best.cols) * (best.w + gap), y: area.y + Math.floor(i / best.cols) * (best.h + gap), w: best.w, h: best.h }));
}

// Full height and `width` wide, over the middle of its tile as far as the display allows.
function zoomed(tile, area, width) {
  const w = Math.min(width, area.w);
  return G.clamp({ x: tile.x + tile.w / 2 - w / 2, y: area.y, w, h: area.h }, area);
}

// How wide a window {app, bundleID} gets: its app's own width, or the one for all.
function widthFor(win, widths, width) {
  const own = (widths || []).find(r => isApp(r.app, win || {}));
  return own ? own.width : width;
}

// The tile after (or before) one in the list, round and round. With none active: the first (or last).
function neighbor(ids, id, direction) {
  const i = ids.indexOf(id), n = ids.length;
  if (!n) return null;
  return direction === 'previous' ? ids[i < 0 ? n - 1 : (i - 1 + n) % n] : ids[(i + 1) % n];
}

// The same app is always in the same place: by name, then in the order the windows were opened.
function order(windows) {
  return windows.slice().sort((a, b) => (a.app || '').localeCompare(b.app || '') || a.id - b.id);
}

// What to do now: 'keep', 'overview' or {zoom: id}.
//   focus: {id, standard, finder} of the active window (id null: none; finder: Finder is in front)
//   ids: the windows in Autozoom; parked: the active window when the overview was asked for
function decide(focus, ids, parked) {
  if (focus.id == null) return focus.finder ? 'overview' : 'keep';
  if (ids.includes(focus.id)) return focus.id === parked ? 'keep' : { zoom: focus.id };
  if (focus.finder && !focus.standard) return 'overview';      // the desktop itself
  // Dialogs, panels and Spotlight belong to what you are doing: leave everything as it is.
  return focus.standard ? 'overview' : 'keep';
}

module.exports = { DEFAULTS, tiles, zoomed, widthFor, neighbor, order, decide };
