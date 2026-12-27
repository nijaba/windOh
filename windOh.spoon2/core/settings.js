// core/settings.js: what the settings window needs, without Hammerspoon calls.
//
// The window edits the same JSON file as everything else. It sends whole sections back
// ("options", "actions", "rules"...), and applyEdits merges them into the file as it is on disk
// right now, so hand edits to other sections are kept. Nothing is written when the file on disk
// has an error, when the edited section was changed by hand meanwhile, or when the result would
// not pass the same checks as a hand-edited file.
//
// kit() holds helpers the page itself also runs: it is copied into the page as source text, so
// it must stay self-contained (no require, no outside names).
'use strict';

const C = require('./config.js');
const X = require('./extras.js');

const HYPER = ['ctrl', 'alt', 'cmd'];
const DEFAULT_HOTKEYS = {
  picker:  [HYPER, 'l'],
  palette: [HYPER, 'p'],
  keyboard:[HYPER, 'space'],
  undo:    [HYPER, 'z'],
  save:    [HYPER, 's'],
  restore: [HYPER, 'r'],
  stop:    [HYPER, 'escape'],   // emergency stop: can be moved, not removed
  settings: null,
};
const HOTKEY_LABELS = {
  picker: 'Find action or layout',
  palette: 'Show palette',
  keyboard: 'Keyboard mode',
  undo: 'Undo',
  save: 'Save layout',
  restore: 'Restore last arrangement',
  stop: 'Stop windOh (emergency)',
  settings: 'Open settings',
};

const SECTIONS = ['options', 'actions', 'layouts', 'auto', 'keyboard', 'hover', 'rules', 'extras'];

function kit() {
  const MODS = ['ctrl', 'alt', 'shift', 'cmd'];
  const MOD_SYMBOL = { ctrl: '⌃', alt: '⌥', shift: '⇧', cmd: '⌘' };
  const KEY_TEXT = {
    escape: 'Esc', space: 'Space', return: '↩', tab: '⇥', delete: '⌫', forwarddelete: '⌦',
    left: '←', right: '→', up: '↑', down: '↓', home: '↖', end: '↘', pageup: '⇞', pagedown: '⇟',
  };
  // KeyboardEvent.code → Hammerspoon key name. Letters and digits use the US layout position,
  // like Hammerspoon's own key names.
  const CODE_KEYS = {
    Space: 'space', Enter: 'return', NumpadEnter: 'padenter', Tab: 'tab', Escape: 'escape',
    Backspace: 'delete', Delete: 'forwarddelete', ArrowLeft: 'left', ArrowRight: 'right',
    ArrowUp: 'up', ArrowDown: 'down', Home: 'home', End: 'end', PageUp: 'pageup', PageDown: 'pagedown',
    Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';',
    Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`',
  };

  function keyFromCode(code) {
    if (typeof code !== 'string') return null;
    let m = /^Key([A-Z])$/.exec(code);
    if (m) return m[1].toLowerCase();
    m = /^Digit([0-9])$/.exec(code);
    if (m) return m[1];
    m = /^Numpad([0-9])$/.exec(code);
    if (m) return 'pad' + m[1];
    m = /^F([0-9]{1,2})$/.exec(code);
    if (m && +m[1] >= 1 && +m[1] <= 20) return 'f' + m[1];
    return CODE_KEYS[code] || null;
  }

  function modsFromEvent(e) {
    const r = [];
    if (e.ctrlKey) r.push('ctrl');
    if (e.altKey) r.push('alt');
    if (e.shiftKey) r.push('shift');
    if (e.metaKey) r.push('cmd');
    return r;
  }

  function normMods(mods) { return MODS.filter(m => (mods || []).includes(m)); }

  function keyText(key) {
    if (key == null) return '';
    const k = String(key);
    return KEY_TEXT[k] || (/^f[0-9]+$/.test(k) ? k.toUpperCase() : /^pad/.test(k) ? 'Keypad ' + k.slice(3) : k.toUpperCase());
  }

  // [["ctrl","alt","cmd"], "k"] → "⌃⌥⌘K"
  function comboText(spec) {
    if (!Array.isArray(spec) || !Array.isArray(spec[0])) return '';
    return normMods(spec[0]).map(m => MOD_SYMBOL[m]).join('') + keyText(spec[1]);
  }

  function sameCombo(a, b) {
    return Array.isArray(a) && Array.isArray(b) && String(a[1]).toLowerCase() === String(b[1]).toLowerCase() &&
      normMods(a[0]).join('+') === normMods(b[0]).join('+');
  }

  // Why a recorded shortcut can't be used, or null. Function keys may go alone; anything else
  // needs ctrl, alt or cmd, or it would fire while typing.
  function comboProblem(spec) {
    if (!Array.isArray(spec) || !Array.isArray(spec[0]) || typeof spec[1] !== 'string' || !spec[1]) return 'not a shortcut';
    const mods = normMods(spec[0]);
    if (/^f[0-9]+$/.test(spec[1])) return null;
    if (!mods.some(m => m !== 'shift')) return 'add ⌃, ⌥ or ⌘ (without them it would fire while you type)';
    return null;
  }

  function flatten(actions, path) {
    const out = [];
    for (const a of actions || []) {
      if (!a || typeof a !== 'object') continue;
      out.push({ action: a, path: path || [] });
      if (a.type === 'folder' && Array.isArray(a.actions)) out.push(...flatten(a.actions, (path || []).concat(a.name)));
    }
    return out;
  }

  // The shortcuts of an extra that is on: its own, those in its list, with their row number as "row", and those
  // that are options, with the option's key as "row".
  function extraHotkeys(config, x) {
    const e = (config.extras && config.extras[x.name]) || {};
    if (e.enabled !== true) return [];
    const out = [];
    const own = x.hotkey && (e.hotkey !== undefined ? e.hotkey : x.hotkey.def);
    if (own) out.push({ name: x.name, label: x.hotkey.label, spec: own });
    for (const o of x.options || []) {
      if (o.kind === 'hotkey') {
        const spec = e[o.key] !== undefined ? e[o.key] : o.def;
        if (spec) out.push({ name: x.name, label: o.label, spec, row: o.key });
        continue;
      }
      const f = o.kind === 'list' && o.fields.find(k => k.kind === 'hotkey');
      if (f) (e[o.key] || []).forEach((r, row) => { if (r[f.key]) out.push({ name: x.name, label: r[o.fields[0].key] + (r.account ? ', ' + r.account : ''), spec: r[f.key], row }); });
    }
    return out;
  }

  // Who already uses a shortcut: [{kind: "hotkey"|"action"|"extra", name, label, row}].
  // catalog: core/extras.js CATALOG; only extras that are on count.
  function comboUsers(config, spec, defaults, labels, catalog) {
    const users = [];
    const custom = (config.keyboard && config.keyboard.hotkeys) || {};
    for (const name of Object.keys(defaults)) {
      const s = Object.prototype.hasOwnProperty.call(custom, name) ? custom[name] : defaults[name];
      if (sameCombo(s, spec)) users.push({ kind: 'hotkey', name, label: labels[name] || name });
    }
    for (const { action } of flatten(config.actions)) {
      if (sameCombo(action.hotkey, spec)) users.push({ kind: 'action', name: action.name, label: action.name });
    }
    for (const x of catalog || []) {
      for (const u of extraHotkeys(config, x)) {
        if (sameCombo(u.spec, spec)) users.push(Object.assign({ kind: 'extra', name: u.name, label: u.label }, u.row === undefined ? null : { row: u.row }));
      }
    }
    return users;
  }

  // Find an action by name: {list, index, action} where list is the array that holds it.
  function locate(actions, name) {
    for (let i = 0; i < (actions || []).length; i++) {
      const a = actions[i];
      if (a && a.name === name) return { list: actions, index: i, action: a };
      if (a && a.type === 'folder' && Array.isArray(a.actions)) {
        const r = locate(a.actions, name);
        if (r) return r;
      }
    }
    return null;
  }

  // Renaming an action also renames what points to it: chain steps, rules, keyboard-mode keys.
  // Changes config in place; returns an error message or null.
  // defaultKeys: keyboard-mode keys that apply when the file doesn't set them; one that pointed
  // to the old name is written into the file with the new name.
  function renameAction(config, from, to, defaultKeys) {
    to = String(to || '').trim();
    if (!to) return 'a name can\'t be empty';
    if (from === to) return null;
    if (locate(config.actions, to)) return 'an action called "' + to + '" already exists';
    const hit = locate(config.actions, from);
    if (!hit) return 'no action called "' + from + '"';
    hit.action.name = to;
    for (const { action } of flatten(config.actions)) {
      if (action.type === 'chain') for (const s of action.steps || []) if (s && s.ref === from) s.ref = to;
    }
    for (const r of config.rules || []) if (r && r.action === from) r.action = to;
    const keys = config.keyboard && config.keyboard.keys;
    if (keys) for (const k of Object.keys(keys)) if (keys[k] === from) keys[k] = to;
    for (const [k, v] of Object.entries(defaultKeys || {})) {
      if (v !== from || (keys && Object.prototype.hasOwnProperty.call(keys, k))) continue;
      config.keyboard = config.keyboard || {};
      config.keyboard.keys = Object.assign({}, config.keyboard.keys, { [k]: to });
    }
    return null;
  }

  // What still points to an action: ["rule #1 (Terminal)", "chain \"Thirds\"", ...].
  function actionUsers(config, name, defaultKeys) {
    const users = [];
    for (const { action } of flatten(config.actions)) {
      if (action.type === 'chain' && (action.steps || []).some(s => s && s.ref === name)) users.push('chain "' + action.name + '"');
    }
    (config.rules || []).forEach((r, i) => { if (r && r.action === name) users.push('rule #' + (i + 1) + ' (' + r.app + ')'); });
    const keys = Object.assign({}, defaultKeys || {}, (config.keyboard && config.keyboard.keys) || {});
    for (const k of Object.keys(keys)) if (keys[k] === name) users.push('the ' + k + ' key in keyboard mode');
    return users;
  }

  // Layout renames and deletes keep the automatic choices in step.
  function renameLayout(config, from, to) {
    to = String(to || '').trim();
    if (!to) return 'a name can\'t be empty';
    if (from === to) return null;
    if (config.layouts.some(l => l.name === to)) return 'a layout called "' + to + '" already exists';
    const l = config.layouts.find(x => x.name === from);
    if (!l) return 'no layout called "' + from + '"';
    l.name = to;
    for (const map of [config.auto.sets, config.auto.counts]) for (const k of Object.keys(map)) if (map[k] === from) map[k] = to;
    for (const { action } of flatten(config.actions)) if ((action.type === 'layout' || action.type === 'sort') && action.layout === from) action.layout = to;
    return null;
  }

  function deleteLayout(config, name) {
    config.layouts = config.layouts.filter(l => l.name !== name);
    for (const map of [config.auto.sets, config.auto.counts]) for (const k of Object.keys(map)) if (map[k] === name) delete map[k];
  }

  // A name not used yet: "New Action", "New Action 2", ...
  function freeName(taken, base) {
    if (!taken.includes(base)) return base;
    for (let i = 2; ; i++) if (!taken.includes(base + ' ' + i)) return base + ' ' + i;
  }

  // Fields each action type uses, with their defaults for a new action of that type.
  const TYPE_DEFAULTS = {
    grid: { cols: 2, rows: 1, x: 0, y: 0, w: 1, h: 1 },
    move: { dx: 0, dy: 0, unit: 'pt' },
    edge: { edge: 'left', centerOnEdge: false },
    center: { mode: 'macos' },
    resize: { anchor: 'center', w: 50, h: 50, unit: '%', centerMode: 'around' },
    grow: { edge: 'all', amount: 10, unit: '%' },
    shrink: { edge: 'all', amount: 10, unit: '%' },
    display: { direction: 'next', proportional: true, loop: true },
    desktop: { to: 'next', follow: true },
    fullscreen: {},
    revert: {},
    layout: { layout: '' },
    sort: { layout: '' },
    autozoom: { width: 1200, gap: 8 },
    chain: { mode: 'together', steps: [] },
    folder: { actions: [] },
  };
  const COMMON = ['name', 'type', 'hotkey', 'paletteKey'];

  // Chain mode names from up to v0.5.2, as in core/actions.js (the page can't load that file).
  const OLD_CHAIN_MODES = new Map([['all', 'together'], ['loop', 'step'], ['loopPerWindow', 'stepPerWindow']]);
  function chainModeName(mode) { return OLD_CHAIN_MODES.get(mode) || mode; }

  // Chrome accounts in the links extra: every place that names one, as [object, key].
  function accountUses(links) {
    const rows = [].concat(links.rules || [], links.apps || []).map(r => [r, 'profile']);
    return rows.concat([[links, 'fallbackProfile']]).filter(([o, k]) => o[k]);
  }
  function renameAccount(links, from, to) {
    for (const [o, k] of accountUses(links)) if (o[k].toLowerCase() === from.toLowerCase()) o[k] = to;
  }
  // Whether `name` is an account, or a folder. Without a list every name is a folder.
  function isAccount(links, name) {
    const list = links.profiles || [], want = name.toLowerCase();
    return !list.length || /^(default|profile \d+)$/.test(want) || list.some(p => p.name.toLowerCase() === want || p.folder.toLowerCase() === want);
  }
  function lostAccounts(links) { return accountUses(links).map(([o, k]) => o[k]).filter(n => !isAccount(links, n)); }

  // Switch an action to another type: keep the common keys, the fields the new type shares, and
  // keys windOh doesn't know (hand additions); fill the rest with defaults.
  function retype(a, type) {
    const known = new Set(COMMON);
    for (const t of Object.keys(TYPE_DEFAULTS)) for (const k of Object.keys(TYPE_DEFAULTS[t])) known.add(k);
    for (const k of ['chain', 'widths', 'go']) known.add(k);
    const r = {};
    for (const [k, v] of Object.entries(a)) if (COMMON.includes(k) || !known.has(k)) r[k] = v;
    r.type = type;
    const d = TYPE_DEFAULTS[type] || {};
    for (const k of Object.keys(d)) r[k] = a.type !== 'folder' && a[k] !== undefined && typeof a[k] === typeof d[k] ? a[k] : JSON.parse(JSON.stringify(d[k]));
    return r;
  }

  return { MODS, MOD_SYMBOL, keyFromCode, modsFromEvent, normMods, keyText, comboText, sameCombo, comboProblem, extraHotkeys, comboUsers,
    flatten, locate, renameAction, actionUsers, renameLayout, deleteLayout, freeName, TYPE_DEFAULTS, retype, chainModeName, renameAccount, isAccount, lostAccounts };
}

const K = kit();

// ---- checks the window and the file share ------------------------------------------------

function isObject(v) { return v != null && typeof v === 'object' && !Array.isArray(v); }

// "keyboard.hotkeys": {name: [mods, key] | null}.
function hotkeysProblem(hk) {
  if (hk === undefined) return null;
  if (!isObject(hk)) return '"keyboard.hotkeys" must be an object';
  for (const [name, spec] of Object.entries(hk)) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_HOTKEYS, name)) return '"keyboard.hotkeys" has an unknown name "' + name + '" (known: ' + Object.keys(DEFAULT_HOTKEYS).join(', ') + ')';
    if (spec === null) continue;
    if (!Array.isArray(spec) || spec.length !== 2 || !Array.isArray(spec[0]) || typeof spec[1] !== 'string' || !spec[1]) {
      return '"keyboard.hotkeys.' + name + '" must look like [["ctrl","alt","cmd"], "k"] or null';
    }
    const bad = spec[0].find(m => !K.MODS.includes(m));
    if (bad !== undefined) return '"keyboard.hotkeys.' + name + '": unknown key "' + bad + '" (use ctrl, alt, shift, cmd)';
  }
  return null;
}

const OPTION_KINDS = {
  autoApply: 'bool', applyOnWake: 'bool', notifyOnAutoApply: 'bool', menuBar: 'bool', defaultActionsAdded: 'bool',
  settleSeconds: 'num', quietAfterChangeSeconds: 'num', snapshotEverySeconds: 'num', secondSetDelay: 'num',
  launchTimeoutSeconds: 'num', undoDepth: 'int',
};

// Known options must have the right kind of value; unknown keys are left alone.
function optionsProblem(o) {
  if (o === undefined) return null;
  if (!isObject(o)) return '"options" must be an object';
  for (const [k, kind] of Object.entries(OPTION_KINDS)) {
    const v = o[k];
    if (v === undefined) continue;
    if (kind === 'bool' && typeof v !== 'boolean') return '"options.' + k + '" must be true or false';
    if (kind !== 'bool' && !(typeof v === 'number' && isFinite(v) && v >= 0)) return '"options.' + k + '" must be a number from 0';
    if (kind === 'int' && !(Number.isInteger(v) && v >= 1)) return '"options.' + k + '" must be a whole number from 1';
  }
  if (o.desktopHelper !== undefined && typeof o.desktopHelper !== 'string') return '"options.desktopHelper" must be a path';
  if (o.palettePosition !== undefined && !['window', 'center'].includes(o.palettePosition)) return '"options.palettePosition" must be "window" or "center"';
  return null;
}

function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// Merge edited sections into the file as it is on disk now.
//   diskText: the file's text now; base: the config the window last showed;
//   edits: {section: newValue, ...}.
// Returns {ok: true, config, text, changed} or {ok: false, error, reason} where reason is
//   "file" (the file on disk has an error), "conflict" (an edited section was changed by hand
//   meanwhile) or "invalid" (the result would not pass the checks).
function applyEdits(diskText, base, edits) {
  const disk = C.parseConfig(diskText);
  if (!disk.ok) return { ok: false, reason: 'file', error: 'the settings file has an error, so nothing is saved until it is fixed: ' + disk.error };
  if (!isObject(edits) || !Object.keys(edits).length) return { ok: false, reason: 'invalid', error: 'nothing to save' };
  const cur = disk.config;
  delete cur.upgraded;
  for (const k of Object.keys(edits)) {
    if (!SECTIONS.includes(k)) return { ok: false, reason: 'invalid', error: 'unknown section "' + k + '"' };
    if (base && !same(cur[k], base[k]) && !same(cur[k], edits[k])) {
      return { ok: false, reason: 'conflict', error: 'the settings file was changed outside this window, so this change was not saved. The window now shows the file as it is.' };
    }
  }
  const next = Object.assign({}, cur);
  for (const [k, v] of Object.entries(edits)) next[k] = JSON.parse(JSON.stringify(v));
  const text = C.stringify(next);
  const check = C.parseConfig(text);
  if (!check.ok) return { ok: false, reason: 'invalid', error: check.error };
  delete check.config.upgraded;
  const changed = Object.keys(edits).filter(k => !same(cur[k], next[k]));
  return { ok: true, config: check.config, text: C.stringify(check.config), changed };
}

// What the page gets: the config, the defaults to show, and facts about now.
// extra: {path, error, screens: [{name, uuid}], setKey, apps: [names], installed: [names], chromeAccounts: [names], browsers: [[id, name]], linksHere, version, extras: {name: status}}.
function pageData(config, extra) {
  const x = extra || {};
  const H = require('./hover.js');
  const KB = require('./keyboard.js');
  return {
    config: JSON.parse(JSON.stringify(config)),
    defaults: {
      options: C.DEFAULT_OPTIONS, hotkeys: DEFAULT_HOTKEYS, hotkeyLabels: HOTKEY_LABELS,
      keyboard: KB.KEYBOARD_DEFAULTS, arrowOps: KB.ARROW_OPS, hover: H.HOVER_DEFAULTS, extras: X.CATALOG, extraGroups: X.GROUPS,
    },
    path: x.path || '', error: x.error || null, screens: x.screens || [], setKey: x.setKey || '',
    apps: x.apps || [], installed: x.installed || [], chromeAccounts: x.chromeAccounts || [], browsers: x.browsers || [], linksHere: !!x.linksHere, version: x.version || '', extras: x.extras || {},
  };
}

module.exports = { DEFAULT_HOTKEYS, HOTKEY_LABELS, SECTIONS, kit, hotkeysProblem, optionsProblem, applyEdits, pageData };
