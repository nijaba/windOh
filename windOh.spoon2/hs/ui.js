// hs/ui.js: menu bar menu, layout picker, prompts, alerts and notifications.
'use strict';

const C = require('../core/config.js');
const { displaySetKey } = require('../core/screens.js');
const sys = require('./system.js');

const MODS = { ctrl: '⌃', alt: '⌥', shift: '⇧', cmd: '⌘' };
const KEYS = { escape: 'Esc', space: 'Space', return: '↩', tab: '⇥' };

function hotkeyText(spec) {
  if (!spec) return '';
  const [mods, key] = spec;
  return ['ctrl', 'alt', 'shift', 'cmd'].filter(m => mods.includes(m)).map(m => MODS[m]).join('') + (KEYS[key] || String(key).toUpperCase());
}

// A menu item shortcut, spelled out as hs.menubar expects: {mods, key}.
function shortcut(spec) {
  return spec ? { mods: spec[0], key: spec[1] } : undefined;
}

class UI {
  constructor(spoon) {
    this.spoon = spoon;
    this.menu = null;
    this.chooser = null;
    this.notifications = [];
  }

  get engine() { return this.spoon.engine; }
  get store() { return this.spoon.store; }

  alert(text) {
    try { hs.ui.alert(text).duration(2).show(); } catch (e) { console.log('[windOh] ' + text); }
  }

  // After an automatic arrangement: a notification with an Undo button.
  notify(label, count, undoId) {
    try {
      const n = hs.notify.create({
        title: 'Windows arranged',
        body: label + ': ' + count + (count === 1 ? ' window moved' : ' windows moved'),
        sound: false,
        threadIdentifier: 'windOh',
        actions: [{ identifier: 'undo', title: 'Undo' }],
        userInfo: { undoId },
        callback: r => { if (r && r.actionIdentifier === 'undo') this.engine.undoLast(undoId); },
      });
      if (n) { n.send(); this.notifications.push(n); if (this.notifications.length > 10) this.notifications.shift(); }
    } catch (e) { this.alert(label + ': windows arranged'); }
  }

  configError(message) {
    this.alert('windOh settings file has an error, nothing is saved until it is fixed: ' + message);
  }

  // ---- prompts ----------------------------------------------------------------------------

  promptSave() {
    const n = this.store.config.layouts.length + 1;
    hs.ui.textPrompt('Save Layout')
      .informativeText('Saves where your windows are now. Name it after what you do with it.')
      .defaultText('Layout ' + n)
      .buttons(['Save', 'Cancel'])
      .onButton((i, text) => {
        const name = (text || '').trim();
        if (i !== 0 || !name) return;
        if (C.findLayout(this.store.config, name)) return this.promptUpdate(name);
        if (this.engine.saveLayout(name)) this.alert('Saved layout "' + name + '"');
      })
      .show();
  }

  promptUpdate(name) {
    hs.ui.dialog('Update "' + name + '"?')
      .informativeText('Replace: the layout becomes your current windows.\nMerge: current windows are added to it, and replace saved windows of the same app and title.')
      .buttons(['Replace', 'Merge', 'Cancel'])
      .onButton(i => {
        if (i === 2) return;
        if (this.engine.updateLayout(name, i === 0 ? 'replace' : 'merge')) this.alert('Updated layout "' + name + '"');
      })
      .show();
  }

  promptRename(name) {
    hs.ui.textPrompt('Rename Layout').defaultText(name).buttons(['Rename', 'Cancel'])
      .onButton((i, text) => {
        const to = (text || '').trim();
        if (i !== 0 || !to || to === name) return;
        try { this.engine.renameLayout(name, to); } catch (e) { this.alert(e.message); }
      }).show();
  }

  confirmDelete(name) {
    hs.ui.dialog('Delete "' + name + '"?').informativeText('Automatic use of this layout stops too.').style('warning')
      .buttons(['Delete', 'Cancel']).onButton(i => { if (i === 0) this.engine.deleteLayout(name); }).show();
  }

  // ---- picker -----------------------------------------------------------------------------

  choices() {
    const out = this.store.config.layouts.map(l => ({ text: l.name, subText: 'Apply layout · ' + l.windows.length + ' windows', kind: 'apply', name: l.name }));
    out.push({ text: 'Restore last arrangement', subText: 'Put windows back where they were on these displays', kind: 'restore' });
    out.push({ text: 'Undo', subText: this.engine.undo.peek() ? 'Undo ' + this.engine.undo.peek().label : 'Nothing to undo', kind: 'undo' });
    out.push({ text: 'Save layout…', subText: 'Save where your windows are now', kind: 'save' });
    return out;
  }

  showPicker() {
    if (!this.chooser) {
      this.chooser = hs.chooser.create();
      this.chooser.placeholder = 'Layouts and actions';
      this.chooser.onSelect = c => { if (c) this.spoon.perform(c); };
    }
    this.chooser.setChoices(this.choices());
    this.chooser.query = '';
    this.chooser.show();
  }

  // ---- menu bar ---------------------------------------------------------------------------

  startMenu() {
    if (this.menu) return;
    this.menu = hs.menubar.create();
    const icon = HSImage.fromSymbol('rectangle.split.2x2');
    if (icon) this.menu.setIcon(icon); else this.menu.title = 'wO';
    this.menu.setTooltip('windOh');
    this.menu.setMenu(() => this.buildMenu());
  }

  stopMenu() {
    if (this.menu) { try { this.menu.destroy(); } catch (e) {} this.menu = null; }
    if (this.chooser) { try { this.chooser.hide(); } catch (e) {} this.chooser = null; }
  }

  buildMenu() {
    const cfg = this.store.config;
    const keys = this.spoon.hotkeySpecs();
    const scr = sys.screens();
    const setKey = displaySetKey(scr);
    const n = scr.length;
    const items = [];
    if (this.store.error) items.push({ title: '⚠︎ Settings file has an error: nothing is saved', disabled: true, tooltip: this.store.error });

    const forSet = cfg.auto.sets[setKey];
    const forCount = cfg.auto.counts[String(n)];
    if (!cfg.layouts.length) items.push({ title: 'No layouts yet', disabled: true });
    for (const l of cfg.layouts) {
      items.push({ title: l.name, checked: l.name === forSet || (!forSet && l.name === forCount), fn: () => this.engine.apply(l.name) });
    }
    items.push({ title: '-' });
    items.push({ title: 'Save Layout…', shortcut: shortcut(keys.save), fn: () => this.promptSave() });
    if (cfg.layouts.length) {
      items.push({ title: 'Update Layout', menu: cfg.layouts.map(l => ({ title: l.name, menu: [
        { title: 'Replace with Current Windows', fn: () => this.engine.updateLayout(l.name, 'replace') && this.alert('Updated "' + l.name + '"') },
        { title: 'Merge Current Windows In', fn: () => this.engine.updateLayout(l.name, 'merge') && this.alert('Updated "' + l.name + '"') },
      ] })) });
      items.push({ title: 'Layout Options', menu: cfg.layouts.map(l => ({ title: l.name, menu: this.optionItems(l) })) });
      items.push({ title: 'Use Automatically', menu: [
        { title: 'With These ' + n + ' Displays', disabled: true },
        { title: 'None', checked: !forSet, fn: () => this.store.edit(c => C.setAutoForSet(c, setKey, null)) },
      ].concat(cfg.layouts.map(l => ({ title: l.name, checked: l.name === forSet, fn: () => this.store.edit(c => C.setAutoForSet(c, setKey, l.name)) })))
        .concat([{ title: '-' }, { title: 'With Any ' + n + ' Display' + (n > 1 ? 's' : ''), disabled: true },
          { title: 'None', checked: !forCount, fn: () => this.store.edit(c => C.setAutoForCount(c, n, null)) }])
        .concat(cfg.layouts.map(l => ({ title: l.name, checked: l.name === forCount, fn: () => this.store.edit(c => C.setAutoForCount(c, n, l.name)) }))) });
      items.push({ title: 'Rename Layout', menu: cfg.layouts.map(l => ({ title: l.name, fn: () => this.promptRename(l.name) })) });
      items.push({ title: 'Delete Layout', menu: cfg.layouts.map(l => ({ title: l.name, fn: () => this.confirmDelete(l.name) })) });
    }
    items.push({ title: '-' });
    const u = this.engine.undo.peek();
    items.push({ title: u ? 'Undo ' + u.label : 'Undo', disabled: !u, shortcut: shortcut(keys.undo), fn: () => this.engine.undoLast() });
    items.push({ title: 'Restore Last Arrangement', shortcut: shortcut(keys.restore), fn: () => this.engine.restoreLast() });
    items.push({ title: 'Find Layout…', shortcut: shortcut(keys.picker), fn: () => this.showPicker() });
    items.push({ title: '-' });
    items.push({ title: 'Arrange Automatically', checked: !!cfg.options.autoApply, fn: () => this.store.edit(c => { c.options.autoApply = !c.options.autoApply; }) });
    items.push({ title: 'Open Settings File', fn: () => hs.urlevent.openURL(hs.fs.urlFromPath(this.store.path)) });
    items.push({ title: 'Stop windOh', shortcut: shortcut(keys.stop), fn: () => this.spoon.stop() });
    return items;
  }

  optionItems(l) {
    const toggle = key => () => this.store.edit(c => { const x = C.findLayout(c, l.name); if (x) x[key] = !x[key]; });
    const setMatch = m => () => this.store.edit(c => { const x = C.findLayout(c, l.name); if (x) x.match = m; });
    const match = l.match || 'app';
    return [
      { title: 'Match Windows', disabled: true },
      { title: 'By App and Title', checked: match === 'app', fn: setMatch('app') },
      { title: 'By Front-to-Back Order', checked: match === 'order', fn: setMatch('order') },
      { title: 'Any Window', checked: match === 'any', fn: setMatch('any') },
      { title: '-' },
      { title: 'Scale to Other Displays', checked: l.scale !== false, fn: toggle('scale') },
      { title: 'Launch Missing Apps', checked: !!l.launchApps, fn: toggle('launchApps') },
      { title: 'Hide Other Apps', checked: !!l.hideOthers, fn: toggle('hideOthers') },
    ];
  }
}

module.exports = { UI, hotkeyText, shortcut };
