// core/match.js: pair saved windows with current windows. No Hammerspoon calls.
//
// A saved window is {bundleID, app, title, ...}; saved windows are given front to back.
// A current window is {id, bundleID, app, title}; current windows are given front to back.
// Each current window is used at most once.
'use strict';

// Invisible format characters (e.g. U+200E in "‎WhatsApp") and surrounding spaces don't count.
const FORMAT_CHARS = /[\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/g;

function cleanName(s) { return (s || '').replace(FORMAT_CHARS, '').trim(); }

// The app a window belongs to: bundle ID, else app name.
function appKey(w) {
  if (w.bundleID) return 'id:' + w.bundleID;
  return 'name:' + cleanName(w.app).toLowerCase();
}

// Title ignoring case and numbers: "Inbox (12)" and "inbox (3)" are the same.
function looseTitle(t) {
  return cleanName(t).toLowerCase().replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
}

// The last part of a title, after its final " - " or " — " separator, loosely compared.
// Browsers end their titles with the profile ("Page - Google Chrome - Work"), many other apps
// with the document or folder name, so this tells windows apart when the page in front changed.
// Empty when the title has no separator, or when the last part has no letter or digit.
function titleTail(t) {
  const s = cleanName(t);
  const m = s.match(/^.*\s[-\u2013\u2014]\s(.+)$/);
  return m && /[\p{L}\p{N}]/u.test(m[1]) ? looseTitle(m[1]) : '';
}

// Pairs saved windows (by index) with current windows (by id) within one app:
// exact title first, then loose title, then the title's last part (see titleTail),
// then whatever is left in front-to-back order.
function matchWithinApp(savedIdx, saved, currents, used, pairs) {
  const take = (i, c) => { pairs.push({ saved: i, id: c.id }); used.add(c.id); };
  let left = savedIdx.slice();
  // Snapshots of the last arrangement carry window IDs: within the same app those are exact.
  left = left.filter(i => {
    const id = saved[i].id;
    const c = id != null && currents.find(c => !used.has(c.id) && c.id === id);
    if (c) { take(i, c); return false; }
    return true;
  });
  const tail = w => titleTail(w.title);
  for (const pass of [w => w.title || '', w => looseTitle(w.title), tail]) {
    left = left.filter(i => {
      const key = pass(saved[i]);
      if (!key && pass === tail) return true;   // no last part: leave it to the order pass
      const c = currents.find(c => !used.has(c.id) && pass(c) === key);
      if (c) { take(i, c); return false; }
      return true;
    });
  }
  for (const i of left) {
    const c = currents.find(c => !used.has(c.id));
    if (!c) break;
    take(i, c);
  }
  return left.filter(i => !pairs.some(p => p.saved === i));
}

// mode: "app"   - only windows of the same app;
//       "order" - ignore apps: the n-th saved window goes to the n-th current window;
//       "any"   - same app first, then remaining saved slots take remaining windows of any app.
// Returns [{saved: index, id: currentId}], sorted by saved index.
function matchWindows(saved, current, mode) {
  const used = new Set();
  const pairs = [];
  const m = mode || 'app';

  if (m === 'order') {
    saved.forEach((s, i) => { if (i < current.length) pairs.push({ saved: i, id: current[i].id }); });
    return pairs;
  }

  const groups = new Map();
  saved.forEach((s, i) => {
    const k = appKey(s);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  });
  const unmatched = [];
  for (const [k, idx] of groups) {
    const currents = current.filter(c => appKey(c) === k);
    unmatched.push(...matchWithinApp(idx, saved, currents, used, pairs));
  }
  if (m === 'any') {
    unmatched.sort((a, b) => a - b);
    for (const i of unmatched) {
      const c = current.find(c => !used.has(c.id));
      if (!c) break;
      pairs.push({ saved: i, id: c.id }); used.add(c.id);
    }
  }
  return pairs.sort((a, b) => a.saved - b.saved);
}

module.exports = { cleanName, appKey, looseTitle, titleTail, matchWindows };
