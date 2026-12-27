// hs/settings.js: the settings window. A web view shows the page from hs/settings-page.js; every
// change goes through core/settings.js applyEdits, which merges it into the file as it is on disk
// and refuses when the file has an error or was changed by hand meanwhile.
'use strict';

const S = require('../core/settings.js');
const X = require('../core/extras.js');
const { BorderPreview } = require('./border-preview.js');
const { html } = require('./settings-page.js');
const { displaySetKey } = require('../core/screens.js');
const sys = require('./system.js');
const chrome = require('./chrome.js');

const TITLE = 'windOh Settings';
const SIZE = { w: 840, h: 640 };

class SettingsWindow {
  constructor(spoon) {
    this.spoon = spoon;
    this.win = null;
    this.wv = null;
    this.base = null;        // the config the page shows now
    this.recording = false;  // hotkeys are off while a shortcut is being typed
    this.pendingRebind = false;
    this.recTimer = null;    // ends a recording the page never ended
    this.rev = 0;            // which data the page holds; an edit made on older data is refused
    this.stale = false;      // the file changed while recording: send it once recording ends
    this.tab = null;
    this.installed = [];     // apps in the Applications folders, read when the window opens
    this.chromeAccounts = [];   // the names in Chrome's Profiles menu, read then too
    this.browsers = [];      // [bundle ID, name], likewise
    this.preview = null;     // FocusBorder's border around this window
  }

  get store() { return this.spoon.store; }
  isOpen() { return !!this.win; }

  open(tab) {
    if (this.win) {
      if (tab && this.wv) { try { this.wv.execJS('window.windOhShowTab(' + JSON.stringify(tab) + ')'); } catch (e) {} }
      this.win.show();
      this.focus();
      return;
    }
    this.tab = tab || null;
    try { this.installed = sys.installedApps(); } catch (e) {}
    try { this.chromeAccounts = chrome.accounts(); } catch (e) {}
    try { this.browsers = sys.browsers(); } catch (e) {}
    const m = hs.screen.main();
    const f = m ? m.frame : { x: 0, y: 0, w: 1440, h: 900 };
    const rect = { x: Math.round(f.x + (f.w - SIZE.w) / 2), y: Math.round(f.y + Math.max(0, (f.h - SIZE.h) / 3)), w: SIZE.w, h: SIZE.h };
    this.wv = hs.ui.webview()
      .backForwardGestures(false)
      .magnificationGestures(false)
      .linkPreviews(false)
      .onNavigationDecision(url => url == null || url === 'about:blank' || /^about:/.test(url))
      .onMessage('windoh', body => this.onMessage(body))
      .loadHTML(html(S.kit.toString()));
    this.win = hs.ui.window(rect)
      .windowTitle(TITLE).titled(true).closable(true).miniaturizable(true).allowResize(true).allowKeyboardFocus(true)
      .onHide(() => this.close())
      .onDestroy(() => this.closed())
      .webview(this.wv)
      .show();
    this.preview = new BorderPreview(this.spoon, TITLE);
    this.focus();
  }

  // Bring the window and Hammerspoon to the front so typing goes to it.
  focus() {
    hs.timer.doAfter(0.15, () => {
      try {
        const w = hs.window.orderedWindows().find(x => x.title === TITLE && x.application && /Hammerspoon/.test(x.application.name));
        if (w) w.focus();
      } catch (e) {}
    });
  }

  close() {
    const w = this.win;
    if (!w) return;
    this.closed();
    try { w.destroy(); } catch (e) {}
  }

  closed() {
    if (!this.win) return;
    this.win = null;
    this.wv = null;
    if (this.preview) { this.preview.stop(); this.preview = null; }
    this.setRecording(false);
  }

  // The page's data. Also remembers it as the base for the next edit.
  data() {
    const cfg = this.store.config;
    this.base = JSON.parse(JSON.stringify(cfg));
    let screens = [];
    try { screens = sys.screens(); } catch (e) {}
    let apps = [];
    try {
      apps = [...new Set(hs.application.runningApplications().map(a => a.name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    } catch (e) {}
    let linksHere = false;
    try { linksHere = sys.linksHere(); } catch (e) {}
    let version = '';
    try { version = require('../spoon.json').version; } catch (e) {}
    this.rev++;
    const d = S.pageData(cfg, {
      path: this.store.path, error: this.store.error, screens: screens.map(s => ({ name: s.name, uuid: s.uuid })),
      setKey: screens.length ? displaySetKey(screens) : '', apps, installed: this.installed, chromeAccounts: this.chromeAccounts, browsers: this.browsers, linksHere, version, extras: this.spoon.extras ? this.spoon.extras.status : {},
    });
    d.rev = this.rev;
    if (this.tab) { d.tab = this.tab; this.tab = null; }
    return d;
  }

  // The file changed on disk (by hand, or by windOh elsewhere): show it as it is now.
  refresh() {
    if (!this.wv) return;
    if (this.recording) { this.stale = true; return; }
    this.stale = false;
    try { this.wv.execJS('window.windOhUpdate && window.windOhUpdate(' + JSON.stringify(this.data()) + ')'); } catch (e) {}
  }

  // Only what the extras are doing changed, not a setting: what is being edited stays as it is.
  refreshExtras() {
    if (!this.wv) return;
    try { this.wv.execJS('window.windOhExtras && window.windOhExtras(' + JSON.stringify(this.spoon.extras.status) + ')'); } catch (e) {}
  }

  onMessage(body) {
    try {
      if (!body || typeof body !== 'object') return { ok: false, error: 'bad message' };
      switch (body.type) {
        case 'ready': this.setRecording(false); return this.data();
        case 'edit': return this.edit(body.edits, body.rev);
        case 'recording': this.setRecording(!!body.on); return { ok: true };
        case 'run': return this.run(body);
        default: return { ok: false, error: 'unknown message "' + body.type + '"' };
      }
    } catch (e) {
      console.log('[windOh] settings: ' + e.message);
      return { ok: false, error: e.message, data: this.data() };
    }
  }

  readDisk() {
    const p = this.store.path;
    return hs.fs.exists(p) ? hs.fs.read(p) : null;
  }

  edit(edits, rev) {
    if (rev !== undefined && rev !== this.rev) {
      return { ok: false, reason: 'conflict', error: 'the settings changed while you were editing, so this change was not saved. The window now shows them as they are.', data: this.data() };
    }
    const text = this.readDisk();
    const r = S.applyEdits(text, this.base, edits);
    if (!r.ok) {
      // The file is newer than the page: take it as it is (an error there makes the page read-only).
      if (r.reason !== 'invalid') this.store.load(true);
      return { ok: false, error: r.error, reason: r.reason, data: this.data() };
    }
    if (!r.changed.length) return { ok: true, data: this.data() };
    const before = this.store.config;
    // The text was just read and checked: it is what the store has seen, without an error.
    this.store.error = null;
    this.store.seen = text;
    this.store.config = r.config;
    if (!this.store.save()) {
      this.store.config = before;
      return { ok: false, error: 'could not write the settings file', data: this.data() };
    }
    // Sections that differ from before, including hand edits merged in from the disk.
    this.applied(S.SECTIONS.filter(k => JSON.stringify(before[k]) !== JSON.stringify(r.config[k])));
    return { ok: true, data: this.data() };
  }

  // Changes that need more than the config being read again.
  applied(changed) {
    const sp = this.spoon;
    if (changed.includes('keyboard') || changed.includes('actions')) {
      if (this.recording) this.pendingRebind = true; else this.rebind();
    }
    if (changed.includes('extras')) { try { sp.extras.sync(); } catch (e) {} }
    if (changed.includes('options')) {
      const o = this.store.config.options;
      try { if (o.menuBar === false) sp.ui.stopMenu(); else sp.ui.startMenu(); } catch (e) {}
      try { if (sp.engine && sp.engine.undo) sp.engine.undo.limit = o.undoDepth || 10; } catch (e) {}
    }
  }

  rebind() {
    this.pendingRebind = false;
    try { this.spoon.bindHotkeysFromConfig(); } catch (e) {}
    try { this.spoon.actions.bindHotkeys(); } catch (e) {}
    try { this.spoon.extras.bindHotkeys(); } catch (e) {}
  }

  // While a shortcut is typed, windOh's hotkeys are off so the keys reach the page, except the
  // emergency stop. They come back when the page says so, on close, on reload, or after 20 s.
  setRecording(on) {
    if (on === this.recording) return;
    this.recording = on;
    if (this.recTimer) { try { this.recTimer.stop(); } catch (e) {} this.recTimer = null; }
    if (on) {
      try { this.spoon.unbindHotkeys(); } catch (e) {}
      try { this.spoon.actions.unbindHotkeys(); } catch (e) {}
      try { this.spoon.extras.unbindHotkeys(); } catch (e) {}
      try {
        const stop = this.spoon.hotkeySpecs().stop;
        const hk = hs.hotkey.bind(stop[0], stop[1], () => this.spoon.stop());
        if (hk) this.spoon.hotkeys.push(hk);
      } catch (e) {}
      this.recTimer = hs.timer.doAfter(20, () => { this.recTimer = null; this.setRecording(false); this.refresh(); });
    } else {
      if (this.spoon.running) this.rebind();
      this.pendingRebind = false;
      if (this.stale) hs.timer.doAfter(0, () => this.refresh());
    }
  }

  run(b) {
    const sp = this.spoon;
    const done = ok => ({ ok: !!ok, error: ok ? null : (this.store.error ? 'the settings file has an error' : 'it didn\'t work'), data: this.data() });
    switch (b.what) {
      case 'openFile': hs.urlevent.openURL(hs.fs.urlFromPath(this.store.path)); return { ok: true };
      case 'revealFile': hs.urlevent.openURL(hs.fs.urlFromPath(this.store.path.replace(/\/[^/]*$/, ''))); return { ok: true };
      case 'close': hs.timer.doAfter(0, () => this.close()); return { ok: true };
      case 'applyLayout': return done(sp.engine.apply(String(b.name), { focus: false }));
      case 'updateLayout': return done(sp.engine.updateLayout(String(b.name), b.mode === 'merge' ? 'merge' : 'replace'));
      case 'saveLayout': {
        const name = String(b.name || '').trim();
        if (!name) return { ok: false, error: 'the layout needs a name', data: this.data() };
        if (this.store.config.layouts.some(l => l.name === name)) return { ok: false, error: 'a layout called "' + name + '" exists', data: this.data() };
        return done(sp.engine.saveLayout(name));
      }
      case 'extraSource': {
        const x = X.find(String(b.name));
        if (x) hs.urlevent.openURL(X.sourceURL(x));
        return { ok: !!x };
      }
      case 'extraRetry': sp.extras.retry(String(b.name)); return { ok: true, data: this.data() };
      default: return { ok: false, error: 'unknown request "' + b.what + '"' };
    }
  }
}

module.exports = { SettingsWindow, TITLE };
