// hs/extras.js: installs, sets up, starts and stops the optional Spoons in core/extras.js.
// A Spoon the user's own init.js already loaded is theirs: windOh never touches it.
'use strict';

const X = require('../core/extras.js');
const S = require('../core/settings.js');
const sys = require('./system.js');
const chrome = require('./chrome.js');

const K = S.kit();
const SEAL_PLUGINS = __dirname + '/../seal';
const CHECK_LIMIT = 30;     // seconds a status check may take
const INSTALL_QUIET = 30;   // seconds after an install in which its files don't cause a reload

// These outlive windOh being stopped and started again, as hs.spoons and downloads do.
const ours = new Set();       // Spoons windOh loaded
const bundled = {};          // name -> windOh's own, from bundled/
const spoonOf = name => bundled[name] || hs.spoons[name];
// While Hammerspoon is the default browser, a link it gets while nothing takes links would be lost. This opens it in the fallback browser. It stays after the emergency stop.
let linksFor = null;          // the Extras whose settings say where
const catchLink = (scheme, host, params, url) => linksFor.openLink(url);
const installs = new Map();   // name -> {at: when windOh last installed it, work: the download, while it runs}

// A check as a function: given the command itself, Statuslets never reads what it prints, so one that
// prints a lot would hang for good. It ends before the next one starts.
function statuslet(c) {
  const limit = { timeout: Math.min(CHECK_LIMIT, c.interval) };
  return { name: c.name, interval: c.interval, check: () => hs.task.runAsync(c.command, c.args, limit).then(() => true, () => false) };
}

class Extras {
  constructor(spoon) {
    this.spoon = spoon;
    this.stopped = true;
    this.status = {};           // name -> {state: off|installing|on|yours|error, error, clash, rows: {row number or option key: clash}}
    this.running = new Set();
    this.hidden = new Set();    // hidden with the shortcut, until pressed again
    this.paused = new Set();    // hidden by windOh for a moment (keyboard mode)
    this.applied = {};          // name -> the settings it last got, as JSON
    this.hotkeys = [];
    this.timer = null;
    for (const x of X.CATALOG) this.status[x.name] = { state: 'off' };
  }

  get config() { return this.spoon.store.config; }

  // After init.js has run to its end, so Spoons it loads after windOh are seen as the user's.
  start() {
    this.stopped = false;
    this.timer = hs.timer.doAfter(0, () => { this.timer = null; this.sync(); this.tell(); });
  }

  stop() {
    this.stopped = true;
    chrome.stop();
    if (this.timer) { try { this.timer.stop(); } catch (e) {} this.timer = null; }
    this.unbindHotkeys();
    for (const name of [...this.running]) this.setRunning(name, false);
  }

  // Make what runs match the settings. Safe to call at any time.
  sync() {
    if (this.stopped) return;
    for (const x of X.CATALOG) {
      try { this.syncOne(x); } catch (e) { this.fail(x, e); }
    }
    this.catchLinks();
    this.bindHotkeys();
  }

  syncOne(x) {
    const st = this.status[x.name];
    if (!X.isEnabled(this.config, x.name)) {
      this.setRunning(x.name, false);
      this.hidden.delete(x.name);
      if (st.state !== 'installing') this.status[x.name] = { state: 'off' };
      return;
    }
    if (st.state === 'installing' || st.state === 'error') return;   // an error waits for off and on, or Try Again
    if (!ours.has(x.name)) {
      if (hs.spoons[x.name]) { this.status[x.name] = { state: 'yours' }; return; }
      if (x.bundled) bundled[x.name] = require('../bundled/' + x.name + '.js');
      else try { hs.spoons.load(x.name); } catch (e) {
        if (e.code !== 'ENOTINSTALLED') throw e;
        this.install(x);
        return;
      }
      ours.add(x.name);
    }
    const sp = spoonOf(x.name);
    const settings = X.spoonConfig(x.name, X.values(this.config, x));
    Object.assign(sp, settings);
    if (x.name === 'Seal') this.setUpSeal(sp);
    if (x.name === 'URLDispatcher') this.setUpLinks(sp);
    if (x.name === 'Statuslets') sp.statuslets = settings.statuslets.map(statuslet);
    const json = JSON.stringify(settings);
    if (x.restart && this.running.has(x.name) && this.applied[x.name] !== json) this.setRunning(x.name, false);
    this.applied[x.name] = json;
    if (x.name === 'ConfigReloader') sp.onReload = paths => !X.onlyOurInstalls(paths, this.recentInstalls());
    if (this.running.has(x.name)) { if (typeof sp.refresh === 'function') sp.refresh(); }
    else this.setRunning(x.name, !this.hidden.has(x.name) && !this.paused.has(x.name));
    this.status[x.name] = { state: 'on' };
    if (typeof sp.isRunning === 'function' && !sp.isRunning()) throw new Error('it did not start; the Hammerspoon Console says why');
  }

  // The launcher also lists windOh's actions and layouts, through the plugin in seal/.
  setUpSeal(sp) {
    if (!sp.pluginSearchPaths.includes(SEAL_PLUGINS)) sp.pluginSearchPaths = sp.pluginSearchPaths.concat(SEAL_PLUGINS);
    sp.windoh_rows = (text, all) => (this.stopped ? [] : X.matchRows(this.spoon.ui.choices(), text, all));
    sp.windoh_run = row => { if (!this.stopped) this.spoon.perform(row); };
  }

  setUpLinks(sp) {
    const cb = hs.urlevent.httpCallback;
    if (!this.running.has('URLDispatcher') && cb != null && cb !== catchLink) throw new Error('something else in your Hammerspoon setup already takes links (hs.urlevent.httpCallback)');
    const v = X.values(this.config, X.find('URLDispatcher'));
    const to = (id, profile) => url => this.openLink(url, id, profile);
    sp.configure({
      urlPatterns: v.rules.map(r => ({ regex: X.siteRegex(r.site), handler: to(r.browser, r.profile) }))
        // The rest. Its own rules for apps don't work yet, and its fallback can't use a profile or notice a missing browser.
        .concat({ regex: /^/, handler: url => { const r = X.rowForApp(v.apps, this.noteFront()); this.openLink(url, r && r.browser, r && r.profile); } }),
    });
    this.watchFront(v.apps.length > 0);
  }

  // Hammerspoon doesn't say which app a link comes from, so this goes by the app in front. Getting a link can bring
  // Hammerspoon itself to the front: then it is the app from before.
  noteFront() {
    try {
      const a = hs.application.frontmost();
      if (a && a.bundleID !== X.HAMMERSPOON) this.front = { app: a.name, bundleID: a.bundleID, path: a.bundlePath };
    } catch (e) {}
    return this.front;
  }

  watchFront(on) {
    if (on === !!this.onFront) return;
    if (on) { this.noteFront(); this.onFront = () => this.noteFront(); hs.application.on('didActivate', this.onFront); return; }
    try { hs.application.off('didActivate', this.onFront); } catch (e) {}
    this.onFront = null; this.front = null;
  }

  // Without a browser, or with one that is gone: the fallback, and Safari if that is gone too.
  openLink(url, id, profile) {
    const v = X.values(this.config, X.find('URLDispatcher'));
    const there = b => b && hs.application.pathForBundleID(b);
    if (!there(id)) { id = v.fallback; profile = v.fallbackProfile; }
    if (!there(id)) { id = 'com.apple.Safari'; profile = ''; }
    const how = X.openWith(url, id, X.profileFolder(v.profiles, profile));
    if (!how) return;
    const plain = () => hs.urlevent.openURLWithBundle(url, id);
    if (how.args) hs.task.runAsync('/usr/bin/open', how.args).catch(plain); else plain();
  }

  catchLinks() {
    if (this.status.URLDispatcher.state === 'yours') return;
    // Not only when the settings name it: a settings file with an error must not lose links.
    if (!linksFor && !(this.config.extras || {}).URLDispatcher && !sys.linksHere()) return;
    linksFor = this;
    if (hs.urlevent.httpCallback == null) hs.urlevent.httpCallback = catchLink;
  }

  install(x) {
    this.status[x.name] = { state: 'installing' };
    let i = installs.get(x.name);
    if (!i || !i.work) {
      i = { at: Date.now(), work: null };
      installs.set(x.name, i);
      const now = i;
      now.work = hs.spoons.install(x.name, { source: x.source, ref: x.ref }).then(() => { now.at = Date.now(); now.work = null; }, e => { now.work = null; throw e; });
    }
    const next = () => { if (!this.stopped) { this.sync(); this.tell(); } };
    // Once installed, sync takes it from here, if it is still wanted.
    i.work.then(() => { this.status[x.name] = { state: 'off' }; next(); }, e => { this.fail(x, e); next(); });
  }

  retry(name) {
    const st = this.status[name];
    if (!st || st.state !== 'error') return;
    this.status[name] = { state: 'off' };
    this.sync();
  }

  recentInstalls() {
    return [...installs].filter(([, i]) => i.work || Date.now() - i.at < INSTALL_QUIET * 1000).map(([n]) => n);
  }

  fail(x, e) {
    const msg = (e && e.message) || String(e);
    console.log('[windOh] ' + x.name + ': ' + msg);
    // Stop it even if it never got going: a start() that threw may have left something behind.
    if (ours.has(x.name)) this.running.add(x.name);
    this.setRunning(x.name, false);
    this.status[x.name] = { state: 'error', error: msg };
  }

  // MouseCircle has no start(): it only plays when asked.
  setRunning(name, on) {
    if (on === this.running.has(name)) return;
    const sp = spoonOf(name);
    if (on) {
      if (typeof sp.start === 'function') sp.start();
      this.running.add(name);
    } else {
      this.running.delete(name);
      try { if (sp && typeof sp.stop === 'function') sp.stop(); } catch (e) { console.log('[windOh] ' + name + ': ' + e.message); }
      if (name === 'URLDispatcher') { this.watchFront(false); this.catchLinks(); }
    }
  }

  // Hide one for a moment, and bring it back.
  pause(name) {
    this.paused.add(name);
    if (this.running.has(name)) this.setRunning(name, false);
  }

  resume(name) {
    if (!this.paused.delete(name) || this.stopped) return;
    this.wake(name);
  }

  wake(name) {
    const x = X.find(name);
    if (this.status[name].state !== 'on' || this.hidden.has(name) || this.paused.has(name)) return;
    try { this.setRunning(name, true); } catch (e) { this.fail(x, e); this.tell(); }
  }

  // does: the function of one of its other shortcuts.
  press(x, does = x.hotkey.does) {
    if (this.status[x.name].state !== 'on') return;
    const need = X.missing(this.config, x);
    // Without an address it can still end a session that is open.
    const sp = spoonOf(x.name);
    if (need && !(typeof sp.isConnected === 'function' && sp.isConnected())) return this.spoon.ui.alert(x.title + ': fill in "' + need + '" in windOh Settings, Extras');
    if (does !== 'hide') {
      chrome.stop();   // an account's window still on its way would take the front back
      if (x.name === 'Seal') {
        this.spoon.ui.pickerWin = sys.focusedId();   // act on the window that was in front
        // Both take plain keys, which now belong to the launcher.
        this.spoon.keyboardMode.exit();
        this.spoon.palette.close();
      }
      try { sp[does](); } catch (e) { this.fail(x, e); this.tell(); return; }
      // The cup can be out of sight, behind a MacBook's notch.
      if (x.name === 'Caffeine') this.spoon.ui.alert(hs.power.isSleepPrevented('display') ? 'The display stays awake' : 'The display can sleep');
      return;
    }
    if (this.hidden.delete(x.name)) this.wake(x.name);
    else { this.hidden.add(x.name); this.setRunning(x.name, false); }
  }

  // A shortcut in an extra's list.
  pressRow(x, row, i, does) {
    if (this.status[x.name].state !== 'on') return;
    if (X.isChromeRow(row)) return this.goToAccount(row.account);
    chrome.stop();
    try { if (does) spoonOf(x.name)[does](i); else spoonOf(x.name).toggle(row.app); } catch (e) { this.fail(x, e); this.tell(); }
  }

  goToAccount(name) {
    chrome.goTo(name).then(ok => { if (!ok) this.spoon.ui.alert('Chrome has no account "' + name + '" in its Profiles menu'); },
      e => { console.log('[windOh] AppHotkeys: ' + e.message); this.spoon.ui.alert('Chrome could not open the account "' + name + '"'); });
  }

  bindHotkeys() {
    this.unbindHotkeys();
    if (this.stopped || (this.spoon.settings && this.spoon.settings.recording)) return;
    const taken = [];   // two extras with one shortcut: the first in the list has it, if it is running
    for (const x of X.CATALOG) {
      const st = this.status[x.name];
      delete st.clash;
      delete st.rows;
      if (st.state !== 'on') continue;
      for (const h of K.extraHotkeys(this.config, x)) {
        const clash = by => { if (h.row === undefined) st.clash = by; else (st.rows = st.rows || {})[h.row] = by; };
        const user = K.comboUsers(this.config, h.spec, S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS)[0] || taken.find(t => K.sameCombo(t.spec, h.spec));
        if (user) { clash(user.label); continue; }
        taken.push(h);
        const own = x.options.find(o => o.kind === 'hotkey' && o.key === h.row);
        const list = x.options.find(o => o.kind === 'list');
        const row = h.row !== undefined && !own && X.values(this.config, x)[list.key][h.row];
        const does = row && list.fields.find(f => f.kind === 'hotkey').does;
        try {
          const hk = hs.hotkey.bind(h.spec[0], h.spec[1], () => (row ? this.pressRow(x, row, h.row, does) : this.press(x, own && own.does)));
          if (hk) this.hotkeys.push(hk); else clash('another app');
        } catch (e) { clash('another app'); console.log('[windOh] could not bind ' + h.label + ': ' + e.message); }
      }
    }
  }

  unbindHotkeys() {
    for (const hk of this.hotkeys) { try { hk.destroy(); } catch (e) {} }
    this.hotkeys = [];
  }

  // Show the settings window what changed.
  tell() { if (this.spoon.settings) this.spoon.settings.refreshExtras(); }
}

module.exports = { Extras };
