// windOh: window layouts that follow your displays (Hammerspoon 2 Spoon).
//
//   const windOh = hs.spoons.load('windOh');   // or hs.spoons.use('windOh', {source: 'nijaba/windOh'})
//   windOh.start();                             // optional: windOh.start({configPath: '...'})
//
// Settings live in one JSON file (default ~/.config/hammerspoon2/windOh.json), editable by hand.
'use strict';

const { Store } = require('./hs/store.js');
const { Engine } = require('./hs/engine.js');
const { UI } = require('./hs/ui.js');
const { Actions } = require('./hs/actions.js');
const { Palette } = require('./hs/palette.js');
const { KeyboardMode } = require('./hs/keyboard.js');
const { Hover } = require('./hs/hover.js');
const { Autozoom } = require('./hs/autozoom.js');
const { Extras } = require('./hs/extras.js');
const { SettingsWindow } = require('./hs/settings.js');
const { DEFAULT_HOTKEYS } = require('./core/settings.js');

const windOh = {
  running: false,
  store: null,
  engine: null,
  ui: null,
  actions: null,
  palette: null,
  hotkeys: [],
  options: {},

  start(options) {
    if (this.running) this.stop();
    this.options = options || this.options || {};
    this.store = new Store(this.options);
    this.ui = new UI(this);
    this.settings = new SettingsWindow(this);
    this.store.onError = msg => { this.ui.configError(msg); if (this.settings) this.settings.refresh(); };
    this.store.load();
    this.engine = new Engine(this.store, this.ui);
    this.actions = new Actions(this);
    this.palette = new Palette(this);
    this.keyboardMode = new KeyboardMode(this);
    this.hover = new Hover(this);
    this.extras = new Extras(this);
    this.autozoom = new Autozoom(this);
    this.engine.release = () => this.autozoom.stop();
    this.engine.refit = () => this.autozoom.refit();
    this.store.onChange = () => {
      if (!this.settings.recording) { this.bindHotkeysFromConfig(); this.actions.bindHotkeys(); }
      this.extras.sync();
      this.settings.refresh();
    };
    this.store.watch();
    this.engine.start();
    this.actions.start();
    this.hover.start();
    this.extras.start();
    if (this.store.config.options.menuBar !== false) this.ui.startMenu();
    this.bindHotkeysFromConfig();
    hs.urlevent.bind('windoh', (name, params) => this.handleURL(params || {}));
    try { hs.permissions.requestNotifications(); } catch (e) {}
    this.running = true;
    return this;
  },

  // Stops everything at once: hotkeys, watchers, timers, menu, URL handler.
  stop() {
    const wasRunning = this.running;
    this.running = false;          // first: nothing re-binds hotkeys while we stop
    this.unbindHotkeys();
    try { hs.urlevent.bind('windoh', null); } catch (e) {}
    if (this.autozoom) { try { this.autozoom.stop(); } catch (e) {} }
    if (this.settings) { try { this.settings.close(); } catch (e) {} }
    if (this.extras) { try { this.extras.stop(); } catch (e) {} }
    if (this.palette) { try { this.palette.close(); } catch (e) {} }
    if (this.keyboardMode) { try { this.keyboardMode.exit(); } catch (e) {} }
    if (this.hover) { try { this.hover.stop(); } catch (e) {} }
    if (this.actions) { try { this.actions.stop(); } catch (e) {} }
    if (this.engine) { try { this.engine.stop(); } catch (e) {} }
    if (this.store) { try { this.store.unwatch(); } catch (e) {} }
    if (this.ui) { try { this.ui.stopMenu(); } catch (e) {} }
    if (wasRunning) try { hs.ui.alert('windOh stopped').duration(1.5).show(); } catch (e) {}
    return this;
  },

  shutdown() { this.stop(); },

  // Hotkeys: defaults, overridden by "keyboard.hotkeys" in the settings file,
  // e.g. "hotkeys": {"undo": [["ctrl","alt","cmd"], "u"], "palette": null}
  hotkeySpecs() {
    const custom = (this.store && this.store.config.keyboard && this.store.config.keyboard.hotkeys) || {};
    const specs = Object.assign({}, DEFAULT_HOTKEYS, custom);
    if (!specs.stop) specs.stop = DEFAULT_HOTKEYS.stop;   // the emergency stop can be moved, not removed
    return specs;
  },

  bindHotkeysFromConfig() {
    this.unbindHotkeys();
    const actions = {
      picker: () => this.ui.showPicker(),
      palette: () => this.palette.toggle(),
      keyboard: () => { this.palette.close(); this.keyboardMode.toggle(); },
      undo: () => this.engine.undoLast(),
      save: () => this.ui.promptSave(),
      restore: () => this.engine.restoreLast(),
      stop: () => { if (!this.autozoom.escape()) this.stop(); },
      settings: () => this.settings.open(),
    };
    const specs = this.hotkeySpecs();
    for (const [name, fn] of Object.entries(actions)) {
      const spec = specs[name];
      if (!spec) continue;
      try {
        const hk = hs.hotkey.bind(spec[0], spec[1], fn);
        if (hk) this.hotkeys.push(hk);
      } catch (e) { console.log('[windOh] could not bind ' + name + ': ' + e.message); }
    }
  },

  unbindHotkeys() {
    for (const hk of this.hotkeys) { try { hk.destroy(); } catch (e) {} }
    this.hotkeys = [];
  },

  // From the picker.
  perform(choice) {
    if (choice.kind === 'apply') this.engine.apply(choice.name);
    else if (choice.kind === 'action') this.actions.run(choice.name, choice.winId);
    else if (choice.kind === 'restore') this.engine.restoreLast();
    else if (choice.kind === 'undo') this.engine.undoLast();
    else if (choice.kind === 'save') this.ui.promptSave();
  },

  // hammerspoon2://windoh?action=apply&layout=Work
  //                      ?action=save&layout=Work   (an existing layout needs &mode=replace|merge)
  //                      ?action=run&name=Left%20Half
  //                      ?action=undo   ?action=restore   ?action=palette   ?action=keyboard
  //                      ?action=settings[&tab=general|actions|layouts|keyboard|hover|rules|extras]
  handleURL(p) {
    const a = (p.action || '').toLowerCase();
    if (a === 'run' && p.name) return this.actions.run(p.name);
    if (a === 'palette') return this.palette.open();
    if (a === 'settings') return this.settings.open(p.tab);
    if (a === 'keyboard') return this.keyboardMode.enter();
    if (a === 'apply' && p.layout) return this.engine.apply(p.layout);
    if (a === 'save' && p.layout) {
      const exists = this.store.config.layouts.some(l => l.name === p.layout);
      if (!exists) return this.engine.saveLayout(p.layout);
      // Links can come from any app: changing an existing layout needs an explicit mode.
      if (p.mode === 'merge' || p.mode === 'replace') return this.engine.updateLayout(p.layout, p.mode);
      return this.ui.alert('windOh: "' + p.layout + '" exists; add &mode=replace or &mode=merge to the link');
    }
    if (a === 'undo') return this.engine.undoLast();
    if (a === 'restore') return this.engine.restoreLast();
    this.ui.alert('windOh: unknown link action "' + a + '"');
  },
};

module.exports = windOh;
