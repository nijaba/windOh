// core/auto.js: what to apply after a display change, and the undo history. No Hammerspoon calls.
'use strict';

const { findLayout } = require('./config.js');

// Exact display set first, then display count, then the last arrangement for that set.
// lastArrangements: {setKey: layout-like snapshot}. Returns {kind, layout} or null.
function chooseAuto(config, lastArrangements, setKey, count) {
  const bySet = config.auto.sets[setKey] && findLayout(config, config.auto.sets[setKey]);
  if (bySet) return { kind: 'set', layout: bySet };
  const byCount = config.auto.counts[String(count)] && findLayout(config, config.auto.counts[String(count)]);
  if (byCount) return { kind: 'count', layout: byCount };
  const last = lastArrangements && lastArrangements[setKey];
  if (last && last.windows && last.windows.length) return { kind: 'last', layout: last };
  return null;
}

// Keeps the frames from before each arrangement: [{label, frames: [{id, frame}]}], newest last.
class UndoHistory {
  constructor(limit) { this.limit = limit || 10; this.entries = []; }
  push(label, frames) {
    if (!frames || !frames.length) return;
    this.entries.push({ label, frames });
    while (this.entries.length > this.limit) this.entries.shift();
  }
  pop() { return this.entries.pop() || null; }
  peek() { return this.entries[this.entries.length - 1] || null; }
  get size() { return this.entries.length; }
}

// Debounce for display events: call `fire` once events stop for `seconds`.
// `timers` is {after(seconds, fn) -> handle, cancel(handle)} so tests can drive time.
function makeSettler(timers, seconds, fire) {
  let handle = null;
  return function poke() {
    if (handle) timers.cancel(handle);
    handle = timers.after(seconds, () => { handle = null; fire(); });
  };
}

module.exports = { chooseAuto, UndoHistory, makeSettler };
