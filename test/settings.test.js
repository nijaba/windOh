'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../windOh.spoon2/core/settings.js');
const C = require('../windOh.spoon2/core/config.js');

const K = S.kit();
const HYPER = ['ctrl', 'alt', 'cmd'];
const clone = v => JSON.parse(JSON.stringify(v));

// A config with actions, a chain, a folder, rules, keyboard keys and layouts.
function sample() {
  return {
    layouts: [{ name: 'Desk', windows: [] }, { name: 'Laptop', windows: [] }],
    auto: { sets: { 'A,B': 'Desk' }, counts: { '1': 'Laptop', '2': 'Desk' } },
    actions: [
      { name: 'Left', type: 'grid', cols: 2, rows: 1, x: 0, y: 0, w: 1, h: 1, hotkey: [HYPER, 'left'] },
      { name: 'Right', type: 'grid', cols: 2, rows: 1, x: 1, y: 0, w: 1, h: 1 },
      { name: 'Thirds', type: 'chain', mode: 'together', steps: [{ ref: 'Left' }, { ref: 'Right' }] },
      { name: 'Work', type: 'layout', layout: 'Desk' },
      { name: 'More', type: 'folder', actions: [
        { name: 'Inner', type: 'fullscreen', hotkey: [HYPER, 'i'] },
        { name: 'InnerChain', type: 'chain', mode: 'together', steps: [{ ref: 'Left' }] },
        { name: 'InnerLayout', type: 'layout', layout: 'Laptop' },
      ] },
    ],
    rules: [{ app: 'Terminal', action: 'Left' }],
    keyboard: { keys: { tab: 'Left' } },
  };
}
const sampleText = () => C.stringify(sample());
const parsed = () => C.parseConfig(sampleText()).config;

// ---- kit: keyFromCode ----
test('keyFromCode: letters, digits, numpad', () => {
  assert.equal(K.keyFromCode('KeyA'), 'a');
  assert.equal(K.keyFromCode('KeyZ'), 'z');
  assert.equal(K.keyFromCode('Digit0'), '0');
  assert.equal(K.keyFromCode('Digit9'), '9');
  assert.equal(K.keyFromCode('Numpad5'), 'pad5');
  assert.equal(K.keyFromCode('NumpadEnter'), 'padenter');
});

test('keyFromCode: F1 to F20 accepted, F21 and F0 rejected', () => {
  assert.equal(K.keyFromCode('F1'), 'f1');
  assert.equal(K.keyFromCode('F12'), 'f12');
  assert.equal(K.keyFromCode('F20'), 'f20');
  assert.equal(K.keyFromCode('F21'), null);
  assert.equal(K.keyFromCode('F0'), null);
});

test('keyFromCode: special keys and punctuation', () => {
  const cases = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'space',
    Enter: 'return', Backspace: 'delete', Delete: 'forwarddelete', Escape: 'escape', Tab: 'tab',
    Home: 'home', End: 'end', PageUp: 'pageup', PageDown: 'pagedown',
    Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';',
    Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`' };
  for (const [code, key] of Object.entries(cases)) assert.equal(K.keyFromCode(code), key, code);
});

test('keyFromCode: unknown or non-string gives null', () => {
  for (const c of ['ShiftLeft', 'Foo', '', 'Keya', 'KeyAB', null, undefined, 5, {}]) assert.equal(K.keyFromCode(c), null, String(c));
});

test('modsFromEvent and normMods', () => {
  assert.deepEqual(K.modsFromEvent({ metaKey: true, ctrlKey: true, shiftKey: true }), ['ctrl', 'shift', 'cmd']);
  assert.deepEqual(K.modsFromEvent({}), []);
  assert.deepEqual(K.normMods(['cmd', 'ctrl', 'alt', 'bogus']), ['ctrl', 'alt', 'cmd']);
  assert.deepEqual(K.normMods(null), []);
});

// ---- kit: comboText ----
test('comboText: modifier order is ctrl, alt, shift, cmd', () => {
  assert.equal(K.comboText([['cmd', 'shift', 'alt', 'ctrl'], 'k']), '⌃⌥⇧⌘K');
  assert.equal(K.comboText([HYPER, 'l']), '⌃⌥⌘L');
});

test('comboText: special key names and F keys', () => {
  assert.equal(K.comboText([HYPER, 'escape']), '⌃⌥⌘Esc');
  assert.equal(K.comboText([HYPER, 'space']), '⌃⌥⌘Space');
  assert.equal(K.comboText([HYPER, 'left']), '⌃⌥⌘←');
  assert.equal(K.comboText([HYPER, 'delete']), '⌃⌥⌘⌫');
  assert.equal(K.comboText([[], 'f5']), 'F5');
  assert.equal(K.comboText([['cmd'], 'pad3']), '⌘Keypad 3');
});

test('comboText: junk gives empty string', () => {
  assert.equal(K.comboText(null), '');
  assert.equal(K.comboText('x'), '');
  assert.equal(K.comboText(['ctrl', 'k']), '');
});

// ---- kit: sameCombo / comboProblem ----
test('sameCombo: modifier order and key case do not matter', () => {
  assert.equal(K.sameCombo([['cmd', 'ctrl'], 'K'], [['ctrl', 'cmd'], 'k']), true);
  assert.equal(K.sameCombo([['cmd'], 'k'], [['ctrl'], 'k']), false);
  assert.equal(K.sameCombo([['cmd'], 'k'], [['cmd'], 'j']), false);
  assert.equal(K.sameCombo(null, [['cmd'], 'k']), false);
  assert.equal(K.sameCombo([['cmd'], 'k'], undefined), false);
});

test('comboProblem: shift-only and plain keys are rejected, F keys alone are fine', () => {
  assert.equal(typeof K.comboProblem([['shift'], 'k']), 'string');
  assert.equal(typeof K.comboProblem([[], 'k']), 'string');
  assert.equal(K.comboProblem([[], 'f5']), null);
  assert.equal(K.comboProblem([['shift'], 'f5']), null);
  assert.equal(K.comboProblem([['cmd'], 'k']), null);
  assert.equal(K.comboProblem([['alt', 'shift'], 'k']), null);
  assert.equal(typeof K.comboProblem(null), 'string');
  assert.equal(typeof K.comboProblem([['cmd'], '']), 'string');
});

// ---- kit: comboUsers ----
test('comboUsers: finds default hotkeys', () => {
  const users = K.comboUsers({ actions: [] }, [HYPER, 'l'], S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS);
  assert.deepEqual(users, [{ kind: 'hotkey', name: 'picker', label: S.HOTKEY_LABELS.picker }]);
});

test('comboUsers: a custom override replaces the default', () => {
  const cfg = { actions: [], keyboard: { hotkeys: { picker: [['alt'], 'q'] } } };
  assert.deepEqual(K.comboUsers(cfg, [HYPER, 'l'], S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS), []);
  const u = K.comboUsers(cfg, [['alt'], 'Q'], S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS);
  assert.equal(u.length, 1);
  assert.equal(u[0].name, 'picker');
});

test('comboUsers: a hotkey set to null is not a user', () => {
  const cfg = { actions: [], keyboard: { hotkeys: { picker: null } } };
  assert.deepEqual(K.comboUsers(cfg, [HYPER, 'l'], S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS), []);
});

test('comboUsers: finds action hotkeys, also inside folders', () => {
  const cfg = sample();
  assert.deepEqual(K.comboUsers(cfg, [HYPER, 'left'], S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS), [{ kind: 'action', name: 'Left', label: 'Left' }]);
  assert.deepEqual(K.comboUsers(cfg, [HYPER, 'i'], S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS), [{ kind: 'action', name: 'Inner', label: 'Inner' }]);
  assert.deepEqual(K.comboUsers(cfg, [HYPER, 'nothing'], S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS), []);
});

test('comboUsers: falls back to the name when there is no label', () => {
  const u = K.comboUsers({ actions: [] }, [HYPER, 'l'], S.DEFAULT_HOTKEYS, {});
  assert.equal(u[0].label, 'picker');
});

// ---- kit: locate ----
test('locate: finds top-level and nested actions, else null', () => {
  const cfg = sample();
  const top = K.locate(cfg.actions, 'Right');
  assert.equal(top.list, cfg.actions);
  assert.equal(top.index, 1);
  const inner = K.locate(cfg.actions, 'Inner');
  assert.equal(inner.list, cfg.actions[4].actions);
  assert.equal(inner.index, 0);
  assert.equal(inner.action.name, 'Inner');
  assert.equal(K.locate(cfg.actions, 'Nope'), null);
  assert.equal(K.locate(undefined, 'x'), null);
});

// ---- kit: renameAction ----
test('renameAction: updates chain steps, rules and keyboard keys', () => {
  const cfg = sample();
  assert.equal(K.renameAction(cfg, 'Left', '  West  '), null);
  assert.equal(cfg.actions[0].name, 'West');
  assert.equal(cfg.actions[2].steps[0].ref, 'West');
  assert.equal(cfg.actions[2].steps[1].ref, 'Right');
  assert.equal(cfg.actions[4].actions[1].steps[0].ref, 'West', 'chain inside a folder');
  assert.equal(cfg.rules[0].action, 'West');
  assert.equal(cfg.keyboard.keys.tab, 'West');
});

test('renameAction: renames nested actions', () => {
  const cfg = sample();
  assert.equal(K.renameAction(cfg, 'Inner', 'Deep'), null);
  assert.equal(K.locate(cfg.actions, 'Deep').action.type, 'fullscreen');
});

test('renameAction: rejects empty and taken names, same name is a no-op', () => {
  const cfg = sample();
  const before = clone(cfg);
  assert.equal(typeof K.renameAction(cfg, 'Left', ''), 'string');
  assert.equal(typeof K.renameAction(cfg, 'Left', '   '), 'string');
  assert.equal(typeof K.renameAction(cfg, 'Left', null), 'string');
  assert.match(K.renameAction(cfg, 'Left', 'Right'), /already exists/);
  assert.match(K.renameAction(cfg, 'Left', 'Inner'), /already exists/, 'taken by a nested action');
  assert.equal(K.renameAction(cfg, 'Left', 'Left'), null);
  assert.deepEqual(cfg, before);
});

test('renameAction: unknown source name is an error', () => {
  assert.match(K.renameAction(sample(), 'Ghost', 'New'), /no action called/);
});

test('renameAction: result still passes parseConfig', () => {
  const cfg = sample();
  K.renameAction(cfg, 'Left', 'West');
  assert.equal(C.parseConfig(JSON.stringify(cfg)).ok, true);
});

const DEFAULT_KEYS = { return: 'Fill Screen', tab: 'Center', space: 'Revert', escape: 'exit' };

test('renameAction: a default key that pointed to the action is written into the config', () => {
  const cfg = { actions: [{ name: 'Center', type: 'center' }], keyboard: {} };
  assert.equal(K.renameAction(cfg, 'Center', 'Middle', DEFAULT_KEYS), null);
  assert.deepEqual(cfg.keyboard.keys, { tab: 'Middle' });
});

test('renameAction: default keys work when the config has no keyboard section', () => {
  const cfg = { actions: [{ name: 'Center', type: 'center' }] };
  assert.equal(K.renameAction(cfg, 'Center', 'Middle', DEFAULT_KEYS), null);
  assert.deepEqual(cfg.keyboard, { keys: { tab: 'Middle' } });
});

test('renameAction: a default key the file already sets is not overridden', () => {
  const cfg = { actions: [{ name: 'Center', type: 'center' }, { name: 'Other', type: 'fullscreen' }], keyboard: { keys: { tab: 'Other' } } };
  K.renameAction(cfg, 'Center', 'Middle', DEFAULT_KEYS);
  assert.deepEqual(cfg.keyboard.keys, { tab: 'Other' });
});

test('renameAction: existing keys are kept next to the new default entry', () => {
  const cfg = { actions: [{ name: 'Center', type: 'center' }, { name: 'Left', type: 'fullscreen' }], keyboard: { keys: { space: 'Left' } } };
  K.renameAction(cfg, 'Center', 'Middle', DEFAULT_KEYS);
  assert.deepEqual(cfg.keyboard.keys, { space: 'Left', tab: 'Middle' });
});

test('renameAction: default keys that point elsewhere are ignored; errors change nothing', () => {
  const cfg = { actions: [{ name: 'Left', type: 'fullscreen' }] };
  K.renameAction(cfg, 'Left', 'West', DEFAULT_KEYS);
  assert.equal('keyboard' in cfg, false);
  const cfg2 = { actions: [{ name: 'Center', type: 'center' }, { name: 'Taken', type: 'fullscreen' }] };
  assert.match(K.renameAction(cfg2, 'Center', 'Taken', DEFAULT_KEYS), /already exists/);
  assert.equal('keyboard' in cfg2, false);
});

// ---- kit: actionUsers ----
test('actionUsers: lists chains, rules and keyboard keys', () => {
  const u = K.actionUsers(sample(), 'Left');
  assert.deepEqual(u, ['chain "Thirds"', 'chain "InnerChain"', 'rule #1 (Terminal)', 'the tab key in keyboard mode']);
  assert.deepEqual(K.actionUsers(sample(), 'Work'), []);
  assert.deepEqual(K.actionUsers({ actions: [] }, 'x'), []);
});

test('actionUsers: lists default keys that the file does not override', () => {
  const cfg = { actions: [{ name: 'Center', type: 'center' }] };
  assert.deepEqual(K.actionUsers(cfg, 'Center', DEFAULT_KEYS), ['the tab key in keyboard mode']);
  assert.deepEqual(K.actionUsers(cfg, 'Center'), []);
});

test('actionUsers: an overridden default key is not a user, and a key is listed once', () => {
  const over = { actions: [], keyboard: { keys: { tab: 'Other' } } };
  assert.deepEqual(K.actionUsers(over, 'Center', DEFAULT_KEYS), []);
  const same = { actions: [], keyboard: { keys: { tab: 'Center' } } };
  assert.deepEqual(K.actionUsers(same, 'Center', DEFAULT_KEYS), ['the tab key in keyboard mode']);
});

// ---- kit: renameLayout / deleteLayout ----
test('renameLayout: updates auto.sets, auto.counts and layout actions', () => {
  const cfg = parsed();
  assert.equal(K.renameLayout(cfg, 'Desk', 'Office'), null);
  assert.equal(cfg.layouts[0].name, 'Office');
  assert.equal(cfg.auto.sets['A,B'], 'Office');
  assert.equal(cfg.auto.counts['2'], 'Office');
  assert.equal(cfg.auto.counts['1'], 'Laptop');
  assert.equal(K.locate(cfg.actions, 'Work').action.layout, 'Office');
  assert.equal(K.locate(cfg.actions, 'InnerLayout').action.layout, 'Laptop');
});

test('renameLayout: updates layout actions inside folders', () => {
  const cfg = parsed();
  K.renameLayout(cfg, 'Laptop', 'Mobile');
  assert.equal(K.locate(cfg.actions, 'InnerLayout').action.layout, 'Mobile');
});

test('renameLayout: rejects taken, empty and unknown names; same name is a no-op', () => {
  const cfg = parsed();
  const before = clone(cfg);
  assert.match(K.renameLayout(cfg, 'Desk', 'Laptop'), /already exists/);
  assert.equal(typeof K.renameLayout(cfg, 'Desk', ''), 'string');
  assert.match(K.renameLayout(cfg, 'Ghost', 'X'), /no layout called/);
  assert.equal(K.renameLayout(cfg, 'Desk', 'Desk'), null);
  assert.deepEqual(cfg, before);
});

test('deleteLayout: removes the layout and clears auto entries pointing at it', () => {
  const cfg = parsed();
  K.deleteLayout(cfg, 'Desk');
  assert.deepEqual(cfg.layouts.map(l => l.name), ['Laptop']);
  assert.deepEqual(cfg.auto.sets, {});
  assert.deepEqual(cfg.auto.counts, { '1': 'Laptop' });
});

test('deleteLayout: unknown name changes nothing', () => {
  const cfg = parsed();
  const before = clone(cfg);
  K.deleteLayout(cfg, 'Ghost');
  assert.deepEqual(cfg, before);
});

// ---- kit: freeName ----
test('freeName: base if free, else numbered from 2', () => {
  assert.equal(K.freeName([], 'New Action'), 'New Action');
  assert.equal(K.freeName(['New Action'], 'New Action'), 'New Action 2');
  assert.equal(K.freeName(['New Action', 'New Action 2'], 'New Action'), 'New Action 3');
  assert.equal(K.freeName(['New Action', 'New Action 3'], 'New Action'), 'New Action 2');
});

// ---- kit: retype ----
test('retype: keeps name, hotkey, paletteKey and unknown hand-added keys', () => {
  const a = { name: 'X', type: 'grid', cols: 3, rows: 3, x: 1, y: 1, w: 1, h: 1, hotkey: [HYPER, 'x'], paletteKey: 'x', mySecret: { a: 1 } };
  const r = K.retype(a, 'fullscreen');
  assert.equal(r.name, 'X');
  assert.equal(r.type, 'fullscreen');
  assert.deepEqual(r.hotkey, [HYPER, 'x']);
  assert.equal(r.paletteKey, 'x');
  assert.deepEqual(r.mySecret, { a: 1 });
});

test('retype: drops the old type\'s fields and fills the new defaults', () => {
  const a = { name: 'X', type: 'grid', cols: 3, rows: 3, x: 1, y: 1, w: 1, h: 1 };
  const r = K.retype(a, 'edge');
  for (const k of ['cols', 'rows', 'x', 'y', 'w', 'h']) assert.equal(k in r, false, k);
  assert.equal(r.edge, 'left');
  assert.equal(r.centerOnEdge, false);
});

test('retype: keeps shared fields of matching kind', () => {
  const a = { name: 'X', type: 'grow', edge: 'left', amount: 25, unit: '%' };
  const r = K.retype(a, 'shrink');
  assert.equal(r.edge, 'left');
  assert.equal(r.amount, 25);
});

test('retype: a shared field with a different kind of value gets the default', () => {
  const a = { name: 'X', type: 'grow', edge: 'left', amount: 'lots', unit: '%' };
  assert.equal(K.retype(a, 'shrink').amount, 10);
});

test('retype: result of every type passes the action checks', () => {
  for (const t of Object.keys(K.TYPE_DEFAULTS)) {
    const cfg = { layouts: [{ name: 'Desk', windows: [] }], actions: [{ name: 'X', type: 'fullscreen' }], options: { defaultActionsAdded: true } };
    const r = K.retype(cfg.actions[0], t);
    if (t === 'layout') r.layout = 'Desk';
    cfg.actions[0] = r;
    const p = C.parseConfig(JSON.stringify(cfg));
    assert.equal(p.ok, true, t + ': ' + p.error);
  }
});

test('retype: does not share object references with TYPE_DEFAULTS', () => {
  const r = K.retype({ name: 'X', type: 'fullscreen' }, 'chain');
  r.steps.push({ ref: 'a' });
  assert.deepEqual(K.TYPE_DEFAULTS.chain.steps, []);
  const f = K.retype({ name: 'Y', type: 'fullscreen' }, 'folder');
  f.actions.push({});
  assert.deepEqual(K.TYPE_DEFAULTS.folder.actions, []);
  const g = K.retype({ name: 'Z', type: 'fullscreen' }, 'chain');
  assert.notEqual(g.steps, r.steps);
});

test('retype: leaving a folder does not carry its actions over', () => {
  const r = K.retype({ name: 'F', type: 'folder', actions: [{ name: 'a', type: 'fullscreen' }] }, 'chain');
  assert.equal('actions' in r, false);
  assert.deepEqual(r.steps, []);
});

// ---- kit: self-contained ----
test('kit is self-contained: it runs from its own source text', () => {
  const K2 = new Function('return (' + S.kit.toString() + ')()')();
  for (const c of ['KeyA', 'Digit3', 'F20', 'F21', 'ArrowUp', 'Backspace', 'Numpad7', 'Slash', 'Nope']) {
    assert.equal(K2.keyFromCode(c), K.keyFromCode(c), c);
  }
  assert.equal(K2.comboText([HYPER, 'k']), K.comboText([HYPER, 'k']));
  assert.deepEqual(Object.keys(K2), Object.keys(K));
});

// ---- hotkeysProblem ----
test('hotkeysProblem: valid values, null, and undefined pass', () => {
  assert.equal(S.hotkeysProblem(undefined), null);
  assert.equal(S.hotkeysProblem({}), null);
  assert.equal(S.hotkeysProblem({ picker: [HYPER, 'k'], settings: null }), null);
  assert.equal(S.hotkeysProblem({ stop: [[], 'f12'] }), null);
});

test('hotkeysProblem: invalid values name the key', () => {
  assert.match(S.hotkeysProblem([]), /must be an object/);
  assert.match(S.hotkeysProblem(null), /must be an object/);
  assert.match(S.hotkeysProblem({ bogus: null }), /unknown name "bogus"/);
  assert.match(S.hotkeysProblem({ picker: 'cmd+k' }), /keyboard\.hotkeys\.picker/);
  assert.match(S.hotkeysProblem({ undo: [HYPER] }), /keyboard\.hotkeys\.undo/);
  assert.match(S.hotkeysProblem({ undo: [HYPER, ''] }), /keyboard\.hotkeys\.undo/);
  assert.match(S.hotkeysProblem({ undo: ['cmd', 'k'] }), /keyboard\.hotkeys\.undo/);
  assert.match(S.hotkeysProblem({ undo: [HYPER, 5] }), /keyboard\.hotkeys\.undo/);
  assert.match(S.hotkeysProblem({ save: [['ctrl', 'hyper'], 'k'] }), /keyboard\.hotkeys\.save.*hyper/);
});

// ---- optionsProblem ----
test('optionsProblem: valid values pass', () => {
  assert.equal(S.optionsProblem(undefined), null);
  assert.equal(S.optionsProblem({}), null);
  assert.equal(S.optionsProblem(C.DEFAULT_OPTIONS), null);
  assert.equal(S.optionsProblem({ autoApply: false, settleSeconds: 0, undoDepth: 5, palettePosition: 'center' }), null);
  assert.equal(S.optionsProblem({ settleSeconds: 1.5 }), null);
});

test('optionsProblem: wrong kinds name the option', () => {
  assert.match(S.optionsProblem([]), /"options" must be an object/);
  assert.match(S.optionsProblem({ autoApply: 'yes' }), /options\.autoApply/);
  assert.match(S.optionsProblem({ menuBar: 1 }), /options\.menuBar/);
  assert.match(S.optionsProblem({ settleSeconds: '3' }), /options\.settleSeconds/);
  assert.match(S.optionsProblem({ settleSeconds: -1 }), /options\.settleSeconds/);
  assert.match(S.optionsProblem({ settleSeconds: NaN }), /options\.settleSeconds/);
  assert.match(S.optionsProblem({ settleSeconds: Infinity }), /options\.settleSeconds/);
  assert.match(S.optionsProblem({ undoDepth: 0 }), /options\.undoDepth/);
  assert.match(S.optionsProblem({ undoDepth: 2.5 }), /options\.undoDepth/);
  assert.match(S.optionsProblem({ palettePosition: 'left' }), /options\.palettePosition/);
});

test('optionsProblem: unknown option keys are left alone', () => {
  assert.equal(S.optionsProblem({ somethingNew: 'x', other: [1] }), null);
});

// ---- parseConfig integration ----
test('parseConfig rejects bad options', () => {
  const r = C.parseConfig('{"options": {"undoDepth": 0}}');
  assert.equal(r.ok, false);
  assert.match(r.error, /undoDepth/);
});

test('parseConfig rejects bad keyboard.hotkeys', () => {
  let r = C.parseConfig('{"keyboard": {"hotkeys": {"picker": "x"}}}');
  assert.equal(r.ok, false);
  assert.match(r.error, /picker/);
  r = C.parseConfig('{"keyboard": {"hotkeys": {"nope": null}}}');
  assert.equal(r.ok, false);
  assert.match(r.error, /nope/);
});

test('parseConfig accepts good options and hotkeys', () => {
  const r = C.parseConfig('{"options": {"undoDepth": 3}, "keyboard": {"hotkeys": {"picker": [["cmd"], "k"], "settings": null}}}');
  assert.equal(r.ok, true, r.error);
});

// ---- applyEdits ----
test('applyEdits: merges an edited section and keeps a section hand-edited on disk', () => {
  const base = parsed();
  const disk = sample();
  disk.rules = [{ app: 'Terminal', action: 'Left' }, { app: 'Mail', action: 'Right' }]; // hand edit
  const r = S.applyEdits(C.stringify(disk), base, { options: Object.assign({}, base.options, { undoDepth: 7 }) });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.config.options.undoDepth, 7);
  assert.equal(r.config.rules.length, 2, 'disk rules kept');
  assert.deepEqual(r.changed, ['options']);
});

test('applyEdits: reason "file" when the disk text is not valid JSON', () => {
  const r = S.applyEdits('{ nope', parsed(), { options: { undoDepth: 2 } });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'file');
  assert.equal(r.text, undefined);
  assert.equal(r.config, undefined);
});

test('applyEdits: reason "file" when the disk text fails the checks', () => {
  const r = S.applyEdits('{"options": {"undoDepth": 0}}', parsed(), { options: { undoDepth: 2 } });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'file');
  assert.equal(r.text, undefined);
});

test('applyEdits: reason "conflict" when the edited section changed on disk', () => {
  const base = parsed();
  const disk = sample();
  disk.rules = [];
  const r = S.applyEdits(C.stringify(disk), base, { rules: [{ app: 'Mail', action: 'Right' }] });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'conflict');
});

test('applyEdits: no conflict when disk already equals the edit', () => {
  const base = parsed();
  const disk = sample();
  disk.rules = [{ app: 'Mail', action: 'Right' }];
  const r = S.applyEdits(C.stringify(disk), base, { rules: clone(disk.rules) });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changed, []);
});

test('applyEdits: without a base there is no conflict check', () => {
  const disk = sample();
  disk.rules = [];
  const r = S.applyEdits(C.stringify(disk), null, { rules: [{ app: 'Mail', action: 'Right' }] });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changed, ['rules']);
});

test('applyEdits: reason "invalid" when the result fails the checks', () => {
  const base = parsed();
  const r = S.applyEdits(sampleText(), base, { rules: [{ app: 'Mail', action: 'Missing' }] });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'invalid');
  assert.equal(typeof r.error, 'string');
});

test('applyEdits: invalid hover (same keys for move and resize)', () => {
  const base = parsed();
  const r = S.applyEdits(sampleText(), base, { hover: { move: ['ctrl', 'alt'], resize: ['ctrl', 'alt'] } });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'invalid');
});

test('applyEdits: invalid options and hotkeys edits are rejected', () => {
  const base = parsed();
  assert.equal(S.applyEdits(sampleText(), base, { options: { undoDepth: -1 } }).reason, 'invalid');
  assert.equal(S.applyEdits(sampleText(), base, { keyboard: Object.assign({}, base.keyboard, { hotkeys: { picker: 'bad' } }) }).reason, 'invalid');
});

test('applyEdits: unknown section names and empty edits are invalid', () => {
  const base = parsed();
  const u = S.applyEdits(sampleText(), base, { futureThing: 1 });
  assert.equal(u.ok, false);
  assert.equal(u.reason, 'invalid');
  assert.match(u.error, /futureThing/);
  for (const e of [{}, null, undefined, [], 'x']) {
    const r = S.applyEdits(sampleText(), base, e);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'invalid');
  }
});

test('applyEdits: changed lists only sections whose value really changed', () => {
  const base = parsed();
  const r = S.applyEdits(sampleText(), base, {
    options: Object.assign({}, base.options, { undoDepth: 9 }),
    layouts: clone(base.layouts),
  });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changed, ['options']);
});

test('applyEdits: text parses and equals stringify(config)', () => {
  const base = parsed();
  const r = S.applyEdits(sampleText(), base, { options: Object.assign({}, base.options, { undoDepth: 4 }) });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.text, C.stringify(r.config));
  const p = C.parseConfig(r.text);
  assert.equal(p.ok, true);
  assert.equal(p.config.options.undoDepth, 4);
});

test('applyEdits: unknown top-level keys from a hand-edited file survive', () => {
  const base = parsed();
  const disk = sample();
  disk.futureThing = { a: [1, 2] };
  const r = S.applyEdits(C.stringify(disk), base, { options: Object.assign({}, base.options, { undoDepth: 4 }) });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.config.futureThing, { a: [1, 2] });
  assert.deepEqual(JSON.parse(r.text).futureThing, { a: [1, 2] });
});

test('applyEdits: the edits object is not aliased into the result', () => {
  const base = parsed();
  const edits = { options: Object.assign({}, base.options, { undoDepth: 4 }) };
  const r = S.applyEdits(sampleText(), base, edits);
  assert.equal(r.ok, true, r.error);
  edits.options.undoDepth = 99;
  assert.equal(r.config.options.undoDepth, 4);
});

test('applyEdits: the result does not carry the "upgraded" marker', () => {
  const r = S.applyEdits('{}', null, { options: { undoDepth: 3 } });
  assert.equal(r.ok, true, r.error);
  assert.equal('upgraded' in r.config, false);
  assert.equal('upgraded' in JSON.parse(r.text), false);
});

test('applyEdits: empty disk text (missing file) works with defaults', () => {
  for (const t of ['', '  \n', null, undefined]) {
    const r = S.applyEdits(t, C.defaultConfig(), { options: Object.assign({}, C.DEFAULT_OPTIONS, { undoDepth: 6 }) });
    assert.equal(r.ok, true, r.error);
    assert.equal(r.config.options.undoDepth, 6);
    assert.deepEqual(r.changed, ['options']);
  }
});

test('applyEdits: editing actions, rules and keyboard together (a rename)', () => {
  const base = parsed();
  const next = clone(base);
  K.renameAction(next, 'Left', 'West');
  const r = S.applyEdits(sampleText(), base, { actions: next.actions, rules: next.rules, keyboard: next.keyboard });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changed.sort(), ['actions', 'keyboard', 'rules']);
  assert.equal(r.config.rules[0].action, 'West');
});

// ---- pageData ----
test('pageData: includes the defaults the page shows', () => {
  const d = S.pageData(parsed());
  assert.deepEqual(d.defaults.options, C.DEFAULT_OPTIONS);
  assert.deepEqual(d.defaults.hotkeys, S.DEFAULT_HOTKEYS);
  assert.deepEqual(d.defaults.hotkeyLabels, S.HOTKEY_LABELS);
  assert.equal(typeof d.defaults.keyboard, 'object');
  assert.ok(d.defaults.arrowOps);
  assert.deepEqual(d.defaults.hover, require('../windOh.spoon2/core/hover.js').HOVER_DEFAULTS);
  assert.deepEqual(Object.keys(S.DEFAULT_HOTKEYS), Object.keys(S.HOTKEY_LABELS));
});

test('pageData: copies the config instead of sharing it', () => {
  const cfg = parsed();
  const d = S.pageData(cfg);
  assert.notEqual(d.config, cfg);
  assert.deepEqual(d.config, cfg);
  d.config.options.undoDepth = 123;
  assert.notEqual(cfg.options.undoDepth, 123);
});

test('pageData: passes extra fields and has safe fallbacks', () => {
  const extra = { path: '/p/x.json', error: 'oops', screens: [{ name: 'A', uuid: '1' }], setKey: 'A,B', apps: ['Mail'], version: 'v0.5' };
  const d = S.pageData(parsed(), extra);
  assert.equal(d.path, '/p/x.json');
  assert.equal(d.error, 'oops');
  assert.deepEqual(d.screens, extra.screens);
  assert.equal(d.setKey, 'A,B');
  assert.deepEqual(d.apps, ['Mail']);
  assert.equal(d.version, 'v0.5');
  const e = S.pageData(parsed());
  assert.equal(e.path, '');
  assert.equal(e.error, null);
  assert.deepEqual(e.screens, []);
  assert.deepEqual(e.apps, []);
});

test('SECTIONS lists the editable sections', () => {
  assert.deepEqual(S.SECTIONS, ['options', 'actions', 'layouts', 'auto', 'keyboard', 'hover', 'rules', 'extras']);
});

test('Chrome accounts: a rename reaches every use, and a missing one is noticed', () => {
  const { renameAccount, lostAccounts } = S.kit();
  const e = { profiles: [{ name: 'Work', folder: 'Profile 1' }, { name: 'Guest', folder: 'Guest Profile' }], fallbackProfile: 'work', rules: [{ site: 'a.com', profile: 'Work' }, { site: 'b.com' }, { site: 'c.com', profile: 'Guest Profile' }], apps: [{ app: 'Mail', profile: 'Profile 7' }] };
  assert.deepEqual(lostAccounts(e), []);
  renameAccount(e, 'Work', 'Job'); e.profiles[0].name = 'Job';
  assert.deepEqual([e.fallbackProfile, e.rules[0].profile, e.rules[1].profile, e.apps[0].profile], ['Job', 'Job', undefined, 'Profile 7']);
  assert.deepEqual(lostAccounts(e), []);
  e.profiles.shift();
  assert.deepEqual(lostAccounts(e), ['Job', 'Job']);
  assert.deepEqual(lostAccounts({ fallbackProfile: 'Other Folder' }), [], 'without a list it is a folder');
});
