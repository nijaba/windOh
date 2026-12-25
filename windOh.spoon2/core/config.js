// core/config.js: the one JSON config file (options, actions, layouts, rules, keyboard, hover, extras).
// No Hammerspoon calls. A file that can't be parsed is never overwritten: parseConfig reports the
// error and the caller keeps the file read-only until it parses again.
'use strict';

const A = require('./actions.js');
const X = require('./extras.js');

const DEFAULT_OPTIONS = {
  autoApply: true,              // apply layouts when the display set changes
  applyOnWake: true,            // ...and on wake/unlock when the display set changed meanwhile
  notifyOnAutoApply: true,      // notification with Undo after an automatic arrangement
  settleSeconds: 2.5,           // wait after the last display event
  quietAfterChangeSeconds: 15,  // no "last arrangement" snapshot this long after a display change
  snapshotEverySeconds: 20,     // how often the last arrangement is remembered
  undoDepth: 10,
  secondSetDelay: 0.4,          // set frames again after this, for apps that resize in steps
  launchTimeoutSeconds: 10,     // wait this long for launched apps' windows
  menuBar: true,
  defaultActionsAdded: true,    // set once the starter actions were added (deleting them all is kept)
  palettePosition: 'window',    // 'window': next to the active window; 'center': middle of its screen
};

function defaultConfig() {
  return {
    version: 1,
    options: Object.assign({}, DEFAULT_OPTIONS),
    layouts: [],
    auto: { sets: {}, counts: {} },
    actions: A.defaultActions(),
    rules: [],
    keyboard: {},
    hover: {},
    extras: {},
  };
}

function isObject(v) { return v != null && typeof v === 'object' && !Array.isArray(v); }

function isNum(v) { return typeof v === 'number' && isFinite(v); }

// Why a saved window entry can't be used, or null when it is fine.
function windowProblem(w) {
  if (!isObject(w)) return 'must be an object';
  if (!w.bundleID && !w.app) return 'needs "bundleID" or "app"';
  if (!isObject(w.frac) || !['x', 'y', 'w', 'h'].every(k => isNum(w.frac[k]))) return 'needs "frac" with numbers x, y, w, h';
  if (w.display !== undefined && !(Number.isInteger(w.display) && w.display >= 0)) return '"display" must be a whole number from 0';
  if (w.desktop !== undefined && !(Number.isInteger(w.desktop) && w.desktop >= 1)) return '"desktop" must be a desktop number from 1';
  return null;
}

// Returns {ok: true, config, warnings} or {ok: false, error}.
// Unknown keys are kept as they are, so hand edits for later versions survive a save.
function parseConfig(text) {
  if (text == null || String(text).trim() === '') return { ok: true, config: defaultConfig(), warnings: ['empty file: using defaults'] };
  let raw;
  try { raw = JSON.parse(text); } catch (e) { return { ok: false, error: 'not valid JSON: ' + e.message }; }
  if (!isObject(raw)) return { ok: false, error: 'the top level must be an object { ... }' };
  const warnings = [];
  const d = defaultConfig();
  const c = Object.assign({}, d, raw);
  for (const k of ['options', 'auto', 'keyboard', 'hover']) {
    if (raw[k] !== undefined && !isObject(raw[k])) return { ok: false, error: '"' + k + '" must be an object' };
  }
  for (const k of ['layouts', 'actions', 'rules']) {
    if (raw[k] !== undefined && !Array.isArray(raw[k])) return { ok: false, error: '"' + k + '" must be a list [ ... ]' };
  }
  c.options = Object.assign({}, DEFAULT_OPTIONS, raw.options);
  c.auto = Object.assign({ sets: {}, counts: {} }, raw.auto);
  if (!isObject(c.auto.sets) || !isObject(c.auto.counts)) return { ok: false, error: '"auto.sets" and "auto.counts" must be objects' };
  const names = new Set();
  for (let i = 0; i < c.layouts.length; i++) {
    const l = c.layouts[i];
    if (!isObject(l) || typeof l.name !== 'string' || !l.name.trim()) return { ok: false, error: 'layout #' + (i + 1) + ' needs a "name"' };
    if (names.has(l.name)) return { ok: false, error: 'two layouts are called "' + l.name + '"' };
    names.add(l.name);
    if (!Array.isArray(l.windows)) return { ok: false, error: 'layout "' + l.name + '" needs a "windows" list' };
    if (l.displays !== undefined && !Array.isArray(l.displays)) return { ok: false, error: 'layout "' + l.name + '": "displays" must be a list' };
    for (let j = 0; j < l.windows.length; j++) {
      const bad = windowProblem(l.windows[j]);
      if (bad) return { ok: false, error: 'layout "' + l.name + '", window #' + (j + 1) + ': ' + bad };
    }
  }
  const ap = A.actionsProblem(c.actions);
  if (ap) return { ok: false, error: ap };
  const kp = require('./keyboard.js').keyboardProblem(c.keyboard, c.actions);
  if (kp) return { ok: false, error: kp };
  const S = require('./settings.js');
  const op = S.optionsProblem(raw.options);
  if (op) return { ok: false, error: op };
  const hkp = S.hotkeysProblem(c.keyboard && c.keyboard.hotkeys);
  if (hkp) return { ok: false, error: hkp };
  const hp = require('./hover.js').hoverProblem(c.hover);
  if (hp) return { ok: false, error: hp };
  const xp = X.extrasProblem(raw.extras);
  if (xp) return { ok: false, error: xp };
  const rp = A.rulesProblem(c.rules, c.actions);
  if (rp) return { ok: false, error: rp };
  // Files from before actions existed get the starter actions once.
  if (!(raw.options && raw.options.defaultActionsAdded) && !(Array.isArray(raw.actions) && raw.actions.length)) {
    c.actions = A.defaultActions();
    c.options.defaultActionsAdded = true;
    c.upgraded = true;
  }
  for (const [where, map] of [['auto.sets', c.auto.sets], ['auto.counts', c.auto.counts]]) {
    for (const [k, v] of Object.entries(map)) if (!names.has(v)) warnings.push(where + ' "' + k + '" points to a missing layout "' + v + '"');
  }
  return { ok: true, config: c, warnings };
}

function stringify(config) { return JSON.stringify(config, null, 2) + '\n'; }

function findLayout(config, name) { return config.layouts.find(l => l.name === name) || null; }

// Add or replace a layout by name.
function putLayout(config, layout) {
  const i = config.layouts.findIndex(l => l.name === layout.name);
  if (i >= 0) config.layouts[i] = layout; else config.layouts.push(layout);
  return config;
}

function eachDefault(config, fn) {
  for (const map of [config.auto.sets, config.auto.counts]) for (const k of Object.keys(map)) fn(map, k);
}

// Renaming a layout updates any default and action that points to it. Throws if the new name is taken.
function renameLayout(config, from, to) {
  const l = findLayout(config, from);
  if (!l) throw new Error('no layout called "' + from + '"');
  if (from === to) return config;
  if (findLayout(config, to)) throw new Error('a layout called "' + to + '" already exists');
  l.name = to;
  eachDefault(config, (map, k) => { if (map[k] === from) map[k] = to; });
  for (const { action } of A.flatten(config.actions || [])) if ((action.type === 'layout' || action.type === 'sort') && action.layout === from) action.layout = to;
  return config;
}

// Deleting a layout removes any default that points to it.
function deleteLayout(config, name) {
  config.layouts = config.layouts.filter(l => l.name !== name);
  eachDefault(config, (map, k) => { if (map[k] === name) delete map[k]; });
  return config;
}

// Make a layout the default for an exact display set (key) or a display count; null clears it.
function setAutoForSet(config, setKey, name) {
  if (name == null) delete config.auto.sets[setKey]; else config.auto.sets[setKey] = name;
  return config;
}

function setAutoForCount(config, count, name) {
  const k = String(count);
  if (name == null) delete config.auto.counts[k]; else config.auto.counts[k] = name;
  return config;
}

module.exports = { windowProblem, DEFAULT_OPTIONS, defaultConfig, parseConfig, stringify, findLayout, putLayout, renameLayout, deleteLayout, setAutoForSet, setAutoForCount };
