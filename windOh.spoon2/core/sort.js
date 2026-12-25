// core/sort.js: which desktop (Space) each window of a layout belongs on. No Hammerspoon calls.
//
// A saved window can carry "desktop", a Mission Control number from 1. Sorting never guesses: a
// window whose desktop isn't clear stays where it is.
'use strict';

const { appKey, cleanName, looseTitle, titleTail } = require('./match.js');

// The desktop for a window {bundleID, app, title}, or null. One desktop for all the app's saved
// windows: that one. Otherwise by title, then loose title, then the title's last part (a browser's
// profile), skipping a pass whose hits disagree.
function desktopFor(layout, win) {
  const saved = layout.windows.filter(w => appKey(w) === appKey(win));
  const only = list => { const d = new Set(list.map(w => w.desktop || null)); return d.size === 1 ? [...d][0] : undefined; };
  const all = only(saved);
  if (all !== undefined) return all;
  for (const key of [w => cleanName(w.title), w => looseTitle(w.title), w => titleTail(w.title)]) {
    const k = key(win);
    const d = k ? only(saved.filter(w => key(w) === k)) : undefined;
    if (d !== undefined) return d;
  }
  return null;
}

function hasDesktops(layout) { return layout.windows.some(w => w.desktop); }

// windows: [{id, bundleID, app, title, desktop, display}]; desktops: [{number, display, current}],
// in Mission Control's order. A window stays on its display, so a desktop elsewhere is no target.
// Returns {moves: [{id, app, to}], elsewhere: [{app, to}], sorted: how many are in place already}.
// Moves to the desktop showing now come last, so the sort ends there when it can.
function planSort(layout, windows, desktops) {
  const moves = [], elsewhere = [];
  let sorted = 0;
  for (const w of windows) {
    const to = desktopFor(layout, w);
    if (!to) continue;
    if (w.desktop === to) { sorted++; continue; }
    const app = cleanName(w.app);
    if (desktops.some(d => d.number === to && d.display === w.display)) moves.push({ id: w.id, app, to });
    else elsewhere.push({ app, to });
  }
  const showing = to => (desktops.some(d => d.number === to && d.current) ? 1 : 0);
  moves.sort((a, b) => showing(a.to) - showing(b.to) || a.to - b.to);
  return { moves, elsewhere, sorted };
}

// What to say afterwards. moved: how many arrived; problems: [{app, reason}].
function sortReport(plan, moved, problems) {
  const bad = problems.concat(plan.elsewhere.map(e => ({ app: e.app, reason: 'no desktop ' + e.to + ' on its display' })));
  const n = moved + (moved === 1 ? ' window' : ' windows') + ' moved';
  if (!bad.length) return moved ? n : plan.sorted ? 'Every window is already on its desktop' : 'No window to sort';
  const more = bad.length > 1 ? ' (and ' + (bad.length - 1) + ' more)' : '';
  return n + '. Not moved: ' + bad[0].app + ', ' + bad[0].reason + more;
}

module.exports = { desktopFor, hasDesktops, planSort, sortReport };
