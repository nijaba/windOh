// core/screens.js: display sets and finding saved screens again. No Hammerspoon calls.
// A screen is {uuid, name, frame: {x, y, w, h}} where frame is the usable area.
'use strict';

// A display set is identified by its sorted screen UUIDs.
function displaySetKey(screens) {
  return screens.map(s => s.uuid).sort().join(',');
}

// For each saved display, the current screen it maps to (by uuid):
// UUID first, then name, then left-to-right position among the rest; anything left over goes to
// the main display. Returns an array parallel to `saved`.
function resolveScreens(saved, current, mainUuid) {
  const result = new Array(saved.length).fill(null);
  const used = new Set();

  saved.forEach((s, i) => {
    const c = current.find(c => c.uuid === s.uuid && !used.has(c.uuid));
    if (c) { result[i] = c.uuid; used.add(c.uuid); }
  });
  saved.forEach((s, i) => {
    if (result[i] || !s.name) return;
    const c = current.find(c => c.name === s.name && !used.has(c.uuid));
    if (c) { result[i] = c.uuid; used.add(c.uuid); }
  });
  const leftSaved = saved.map((s, i) => i).filter(i => !result[i])
    .sort((a, b) => savedX(saved[a]) - savedX(saved[b]));
  const leftCurrent = current.filter(c => !used.has(c.uuid)).sort((a, b) => a.frame.x - b.frame.x);
  leftSaved.forEach((i, k) => {
    if (k < leftCurrent.length) { result[i] = leftCurrent[k].uuid; used.add(leftCurrent[k].uuid); }
  });
  const main = mainUuid || (current[0] && current[0].uuid);
  return result.map(u => u || main);
}

function savedX(s) { return s.frame ? s.frame.x : (s.x || 0); }

module.exports = { displaySetKey, resolveScreens };
