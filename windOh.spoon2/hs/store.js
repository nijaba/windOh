// hs/store.js: the JSON config file (hand-editable, watched) and a small state file.
// A config file that can't be parsed is never overwritten: windOh warns and saves nothing until
// the file parses again.
'use strict';

const C = require('../core/config.js');

const HOME = hs.fs.homeDirectory();
const DEFAULT_CONFIG_PATH = HOME + '/.config/hammerspoon2/windOh.json';
const STATE_DIR = HOME + '/Library/Application Support/windOh';

class Store {
  constructor(opts) {
    const o = opts || {};
    this.path = o.configPath || DEFAULT_CONFIG_PATH;
    this.statePath = o.statePath || STATE_DIR + '/state.json';
    this.config = C.defaultConfig();
    this.error = null;        // set while the file on disk can't be parsed
    this.warnings = [];
    this.onChange = null;     // called after the file changed on disk and was re-read
    this.onError = null;      // called with a message when the file can't be parsed
    this.watcher = null;
    this.lastWritten = null;  // text we wrote last, to ignore our own change events
    this.seen = null;         // the file's text when we last read or wrote it
    this.state = { last: {} };
  }

  // fromWatcher: the file changed on disk. A file that is briefly missing (editors that save by
  // replacing) is ignored then; only the first start writes a default file.
  load(fromWatcher) {
    const exists = hs.fs.exists(this.path);
    if (!exists && fromWatcher) return false;
    const text = exists ? hs.fs.read(this.path) : null;
    if (exists && text == null) {
      this.error = 'could not read the file';
      if (this.onError) this.onError(this.error);
      return false;
    }
    this.seen = exists ? text : null;
    const r = C.parseConfig(text);
    if (!r.ok) {
      this.error = r.error;
      if (this.onError) this.onError(r.error);
      return false;
    }
    this.error = null;
    const upgraded = r.config.upgraded;
    delete r.config.upgraded;
    this.config = r.config;
    this.warnings = r.warnings;
    if (!exists || upgraded) this.save();
    return true;
  }

  // Returns false (and changes nothing on disk) while the file has an error.
  save() {
    if (this.error) {
      if (this.onError) this.onError('not saved: fix the settings file first (' + this.error + ')');
      return false;
    }
    // The file changed on disk since we read it (a hand edit the watcher hasn't reported yet):
    // take it first, so it is neither lost nor, if it has an error, overwritten.
    const now = hs.fs.exists(this.path) ? hs.fs.read(this.path) : null;
    if (now != null && this.seen != null && now !== this.seen) {
      const hadError = this.error;
      this.reloaded = this.load(true);
      if (this.reloaded && this.onChange) this.onChange(hadError);
      return false;
    }
    const text = C.stringify(this.config);
    if (!hs.fs.write(this.path, text)) {          // atomic by default: the old file stays if this fails
      if (this.onError) this.onError('could not write ' + this.path);
      return false;
    }
    this.lastWritten = text;
    this.seen = text;
    return true;
  }

  // Change the config with fn(config) and save; nothing happens while the file has an error.
  // If the file had just been changed by hand, the change is made again on top of it.
  edit(fn) {
    if (this.error) { this.save(); return false; }
    this.reloaded = false;
    fn(this.config);
    if (this.save()) return true;
    if (this.error || !this.reloaded) return false;
    this.reloaded = false;
    fn(this.config);
    return this.save();
  }

  watch() {
    const dir = this.path.replace(/\/[^/]*$/, '');
    const name = this.path.slice(dir.length + 1);
    this.watcher = hs.fs.createPathWatcher(dir);
    this.watcher.setCallback(paths => {
      if (!paths.some(p => p.endsWith('/' + name))) return;
      const text = hs.fs.exists(this.path) ? hs.fs.read(this.path) : null;
      if (text != null && text === this.lastWritten) return;   // our own write
      const hadError = this.error;
      if (this.load(true) && this.onChange) this.onChange(hadError);
    });
    this.watcher.start();
  }

  unwatch() {
    if (this.watcher) { try { this.watcher.stop(); this.watcher.destroy(); } catch (e) {} this.watcher = null; }
  }

  loadState() {
    try {
      const t = hs.fs.exists(this.statePath) ? hs.fs.read(this.statePath) : null;
      const s = t ? JSON.parse(t) : null;
      if (s && typeof s === 'object') this.state = Object.assign({ last: {} }, s);
    } catch (e) { this.state = { last: {} }; }
  }

  saveState() {
    if (!hs.fs.exists(STATE_DIR) && this.statePath.startsWith(STATE_DIR)) hs.fs.mkdir(STATE_DIR);
    hs.fs.write(this.statePath, JSON.stringify(this.state));
  }
}

module.exports = { Store, DEFAULT_CONFIG_PATH };
