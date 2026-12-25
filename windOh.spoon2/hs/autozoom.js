// hs/autozoom.js: Autozoom. Every window of one display becomes a tile; the active one grows, and goes back to its
// tile when another becomes active. Turning it off puts the windows back where they were.
'use strict';

const Z = require('../core/autozoom.js');
const G = require('../core/geometry.js');
const sys = require('./system.js');

const EVENTS = ['windowFocused', 'windowUnfocused', 'windowCreated', 'windowDestroyed', 'windowOnScreen', 'windowNotOnScreen'];
const TWICE_MS = 2000;       // a second press of the emergency stop within this time stops windOh

class Autozoom {
  constructor(spoon) {
    this.spoon = spoon;
    this.on = false;
    this.lastPress = 0;
    this.timers = new Set();
  }

  toggle(action) {
    if (this.on) { this.stop(); this.spoon.ui.alert('Autozoom is off'); return true; }
    return this.start(action);
  }

  start(action) {
    const o = Object.assign({}, Z.DEFAULTS, action);
    this.width = o.width; this.widths = o.widths; this.gap = o.gap; this.name = o.name;
    // The display of the active window, or the main one.
    const id = sys.focusedId(), f = id != null && sys.frameOf(id), all = sys.screens();
    const scr = (f && G.screenForFrame(f, all)) || all.find(s => s.uuid === sys.mainUuid()) || all[0];
    this.screen = scr.uuid;
    this.space = this.currentSpace();
    this.homes = new Map();      // window -> its frame from before
    this.tile = new Map();       // window -> its tile
    this.apps = new Map();       // window -> {app, bundleID}
    this.heading = null;         // the window the next and previous keys are going to
    this.zoomedId = null;
    this.parked = null;
    if (!this.windows().length) { this.spoon.ui.alert('No window to tile'); return false; }
    this.spoon.engine.rememberLast(true);
    this.on = true;
    this.spoon.engine.held = true;
    this.watch();
    this.retile();
    this.overview();
    return true;
  }

  // Also before a layout is applied, which may not place every window.
  stop() {
    if (!this.on) return;
    this.on = false;
    this.spoon.engine.held = false;
    for (const t of this.timers) { try { t.stop(); } catch (e) {} }
    this.timers.clear();
    this.due = null; this.settling = false; this.parked = null; this.heading = null;
    if (this.filter) { for (const e of EVENTS) { try { this.filter.off(e, this.onEvent); } catch (x) {} } try { this.filter.pause(); } catch (e) {} this.filter = null; }
    try { hs.application.off('didActivate', this.onEvent); } catch (e) {}
    if (this.tap) { try { this.tap.stop(); hs.eventtap.removeWatcher(this.tap); } catch (e) {} this.tap = null; }
    const all = sys.screens();
    for (const [id, home] of this.homes) {
      const s = G.screenForFrame(home, all) || all[0];
      if (s) sys.setFrame(id, s.uuid === this.screen || G.contains(s.frame, G.center(home)) ? home : G.clamp(home, s.frame));
    }
  }

  // The emergency stop's keys while Autozoom is on: all tiles again, and twice in a row stops windOh.
  // Returns false when windOh should stop.
  escape() {
    if (!this.on) return false;
    const now = Date.now(), twice = now - this.lastPress < TWICE_MS;
    this.lastPress = now;
    if (twice) return false;
    this.overview();
    return true;
  }

  // Every window at its tile, and the Finder's desktop active. macOS can leave the focus where it was, or give it to
  // a window of the Finder. That window is then "parked": it stays a tile until it is clicked.
  overview() {
    const was = sys.focusedId(), turn = this.turn = (this.turn || 0) + 1;
    this.heading = null;
    this.place(null);
    this.settling = true;
    sys.focusDesktop();
    const done = () => {
      if (turn !== this.turn) return;           // a key chose a window meanwhile
      this.settling = false;
      const f = sys.focusInfo();
      this.parked = f.finder || f.id === was ? f.id : null;      // else: another window was chosen meanwhile
      this.check();
    };
    this.after(0.35, () => {
      if (turn !== this.turn) return;
      if (was == null || sys.focusedId() !== was) { done(); return; }
      sys.focusDesktop();                       // once more
      this.after(0.35, done);
    });
  }

  // The next and previous keys. Pressed quickly they pass over tiles, so what macOS says is active only counts again
  // once they have stopped.
  go(direction) {
    if (!this.on) { this.spoon.ui.alert('Autozoom is off'); return false; }
    if (this.spoon.engine.moving() || this.currentSpace() !== this.space) return false;
    this.retile();
    const id = Z.neighbor([...this.tile.keys()], this.zoomedId, direction);
    if (id == null) return false;
    const turn = this.turn = (this.turn || 0) + 1;
    this.settling = false;
    this.heading = id;
    this.place(id);
    sys.focusIfShowing(id);
    this.after(0.5, () => { if (turn === this.turn) { this.heading = null; this.check(); } });
    return true;
  }

  // ---- windows ------------------------------------------------------------------------------

  currentSpace() { const d = sys.desktops().find(d => d.display === this.screen && d.current); return d ? d.space.id : null; }
  area() { const s = sys.screens().find(s => s.uuid === this.screen); return s ? s.frame : null; }

  windows() {
    const all = sys.screens();
    return Z.order(sys.windows().filter(w => { const s = G.screenForFrame(w.frame, all); return s && s.uuid === this.screen; }));
  }

  // Gives every window a tile, when windows came or went.
  retile() {
    const now = this.windows(), area = this.area();
    if (!area || (now.length === this.tile.size && now.every(w => this.tile.has(w.id)))) return;
    for (const w of now) {
      if (!this.homes.has(w.id)) this.homes.set(w.id, w.frame);
      this.apps.set(w.id, { app: w.app, bundleID: w.bundleID });
    }
    this.lay(now.map(w => w.id), area);
  }

  lay(ids, area) {
    const t = Z.tiles(ids.length, area, this.gap);
    this.tile = new Map(ids.map((id, i) => [id, t[i]]));
    if (!this.tile.has(this.zoomedId)) this.zoomedId = null;
    this.place(this.zoomedId);
  }

  // After wake, or when the display's size or the Dock changed: macOS may have moved the tiles, even to
  // another display, so this goes by the windows it had.
  refit() {
    const area = this.area();
    if (this.on && area) this.lay([...this.tile.keys()].filter(id => sys.frameOf(id)), area);
  }

  place(zoomId) {
    const area = this.area();
    if (!area) return;
    this.zoomedId = zoomId;
    if (zoomId != null) this.parked = null;
    const moves = [...this.tile].map(([id, tile]) => ({ id, frame: id === zoomId ? Z.zoomed(tile, area, Z.widthFor(this.apps.get(id), this.widths, this.width)) : tile }));
    sys.applyMoves(moves, { raise: false, delay: 0.3, after: (s, fn) => this.after(s, fn) });
    // Only for the newest placing: a window still shrinking must not pass for one that refuses its tile.
    const seq = this.placing = (this.placing || 0) + 1;
    this.after(0.6, () => { if (seq === this.placing) this.keepOnScreen(area); });
  }

  // Some apps refuse a tile's size: move those so that all of the window shows.
  keepOnScreen(area) {
    for (const [id, tile] of this.tile) {
      if (id === this.zoomedId) continue;
      const f = sys.frameOf(id);
      if (!f || (f.w <= tile.w + 2 && f.h <= tile.h + 2)) continue;
      const fit = G.clamp(f, area);
      if (!G.nearlyEqual(f, fit)) sys.setFrame(id, fit);
      this.tile.set(id, fit);
    }
  }

  // ---- focus ---------------------------------------------------------------------------------

  watch() {
    this.onEvent = () => this.soon();
    try {
      this.filter = hs.windowfilter.create({ default: { visible: true } });
      for (const e of EVENTS) this.filter.on(e, this.onEvent);
    } catch (e) { console.log('[windOh] Autozoom: ' + e.message); }
    try { hs.application.on('didActivate', this.onEvent); } catch (e) {}      // the desktop has no window
    const T = hs.eventtap.eventTypes;
    this.tap = hs.eventtap.addWatcher([T.leftMouseDown], () => { if (this.parked != null) this.after(0.1, () => this.clicked()); return true; }, true);
    if (this.tap) this.tap.start();
  }

  // Focus passes through other windows on its way: look once it has settled.
  soon() {
    if (!this.on || this.due) return;
    this.due = this.after(0.08, () => { this.due = null; this.check(); });
  }

  check() {
    if (!this.on || this.settling || this.heading != null) return;
    if (this.spoon.engine.moving()) { this.after(0.5, () => this.soon()); return; }
    if (this.currentSpace() !== this.space) return;       // another desktop, or full screen: wait
    this.retile();
    const f = sys.focusInfo();
    if (f.id !== this.parked) this.parked = null;
    const what = Z.decide(f, [...this.tile.keys()], this.parked);
    if (what === 'overview') { if (this.zoomedId != null) this.place(null); }
    else if (what !== 'keep' && what.zoom !== this.zoomedId) this.place(what.zoom);
  }

  clicked() {
    if (!this.on || this.parked == null) return;
    const p = sys.pointer(), hit = p && sys.windowAt(p);
    if (hit && hit.id === this.parked) this.place(this.parked);
  }

  after(seconds, fn) {
    const t = hs.timer.doAfter(seconds, () => { this.timers.delete(t); if (this.on) fn(); });
    this.timers.add(t);
    return t;
  }
}

module.exports = { Autozoom };
