// hs/hover.js: hover move and resize. Hold the move keys (⌃⌥) and the window under the pointer
// follows it; hold the resize keys (⌃⌥⇧) and it resizes from the nearest corner. Let go to stop.
// Each hover makes one undo step. The frame math is in core/hover.js.
//
// Cost: one always-on, listen-only tap for modifier changes. The pointer tap runs only while the
// keys are held, and the window under the pointer is looked up once per hover, not per event.
// Tap callbacks only record what happened: window lookups and moves run on a timer right after,
// so a slow app can't make macOS switch the taps off.
'use strict';

const H = require('../core/hover.js');
const G = require('../core/geometry.js');
const sys = require('./system.js');

const UPDATE_EVERY_MS = 16;        // at most ~60 window or outline updates a second
const OUTLINE = {
  stroke: { red: 0.25, green: 0.55, blue: 1, alpha: 0.95 },
  fill: { red: 0.25, green: 0.55, blue: 1, alpha: 0.12 },
};

function modCount(flags) { return (H.modKey(flags || []) || '').split('+').filter(Boolean).length; }

class Hover {
  constructor(spoon) {
    this.spoon = spoon;
    this.flagsTap = null;
    this.moveTap = null;
    this.watch = null;
    this.mode = null;        // 'move' or 'resize' while the keys are held, with or without a window
    this.session = null;     // core Session once a window is following the pointer
    this.win = null;         // its hs window
    this.pointer = null;     // newest pointer position, from the tap
    this.timer = null;       // the next update, if one is due
    this.lastUpdate = 0;
    this.lastLookup = 0;
    this.prevCount = 0;      // modifier keys held at the previous flags event
    this.outline = null;
    this.outlineFrame = null;
    this.updates = 0;
  }

  get hv() { return H.settings(this.spoon.store.config.hover); }

  start() {
    this.stop();
    this.addFlagsTap();
    // Now and then: turn taps macOS switched off back on, retry a tap that couldn't start
    // (permission granted later), and end a hover whose key release was missed.
    this.watch = hs.timer.doEvery(2, () => this.check());
  }

  addFlagsTap() {
    const T = hs.eventtap.eventTypes;
    this.flagsTap = hs.eventtap.addWatcher([T.flagsChanged], ev => { this.onFlags(ev.flags || []); return true; }, true);
    if (this.flagsTap) this.flagsTap.start();
  }

  stop() {
    this.end(false);
    if (this.flagsTap) { try { this.flagsTap.stop(); hs.eventtap.removeWatcher(this.flagsTap); } catch (e) {} this.flagsTap = null; }
    if (this.watch) { try { this.watch.stop(); } catch (e) {} this.watch = null; }
  }

  check() {
    if (!this.flagsTap) { try { this.addFlagsTap(); } catch (e) {} }
    for (const t of [this.flagsTap, this.moveTap]) if (t && !t.isEnabled()) { try { t.start(); } catch (e) {} }
    if (this.mode && H.modeFor(hs.eventtap.currentModifiers(), this.spoon.store.config.hover) !== this.mode) this.end(true);
  }

  // Something else of windOh's has the keyboard or the screen: no hover then.
  blocked() {
    const sp = this.spoon;
    return sp.actions.stopped || sp.engine.busy() || !!(sp.engine.moving && sp.engine.moving()) || (sp.keyboardMode && sp.keyboardMode.active) || (sp.palette && sp.palette.isOpen);
  }

  onFlags(flags) {
    const count = modCount(flags);
    const added = count > this.prevCount;
    this.prevCount = count;
    const mode = H.modeFor(flags, this.spoon.store.config.hover);
    if (mode === this.mode) return;
    const wasHovering = this.mode != null;
    this.end(true);                               // switching move ↔ resize ends one undo step
    if (!mode || this.blocked()) return;
    // Only keys going down start a hover (or switch one): letting go of ⌘ after ⌃⌥⌘+key
    // leaves ⌃⌥ held, and that must not grab the window under the pointer.
    if (!added && !wasHovering) return;
    // A button held: the user is dragging something (a selection, a file); leave it alone.
    try { const b = hs.eventtap.checkMouseButtons(); if (b && Object.values(b).some(Boolean)) return; } catch (e) {}
    this.mode = mode;
    const T = hs.eventtap.eventTypes;
    this.moveTap = hs.eventtap.addWatcher([T.mouseMoved, T.leftMouseDown, T.rightMouseDown, T.otherMouseDown], ev => {
      if (ev.code === T.mouseMoved) { const l = ev.location; if (l && l.x != null) this.pointer = { x: l.x, y: l.y }; this.schedule(0); }
      else hs.timer.doAfter(0, () => this.end(true));   // a click ends the hover; the click goes through
      return true;
    }, true);
    if (this.moveTap) this.moveTap.start();
    this.pointer = hs.mouse.absolutePosition();
    this.lastLookup = 0;
    this.schedule(0);                             // look up the window off the tap callback
  }

  // Run update() soon, at most every UPDATE_EVERY_MS.
  schedule() {
    if (this.timer || !this.mode) return;
    const wait = Math.max(0, UPDATE_EVERY_MS - (Date.now() - this.lastUpdate));
    this.timer = hs.timer.doAfter(wait / 1000, () => { this.timer = null; this.update(); });
  }

  update() {
    if (!this.mode || !this.pointer) return;
    this.lastUpdate = Date.now();
    const p = this.pointer;
    if (!this.session) {
      // The window under the pointer, once. Over the desktop, try again at most every 0.25 s.
      if (Date.now() - this.lastLookup < 250) return;
      this.lastLookup = Date.now();
      const target = sys.windowAt(p);
      const w = target && hs.window.forID(target.id);
      if (!w) return;
      this.win = w;
      this.session = new H.Session(this.mode, target.frame, p, this.spoon.store.config.hover);
      return;
    }
    const s = this.session;
    const first = !s.moved;
    const f = s.at(p);
    if (!f) return;
    const outline = this.hv.style === 'outline';
    if (first) {
      if (!sys.originals.has(this.win.id)) sys.originals.set(this.win.id, s.start);
      if (this.hv.raise && !outline) try { this.win.raise(); } catch (e) {}
    }
    if (outline) return this.drawOutline(f);
    try {
      if (s.mode === 'move') this.win.position = new HSPoint(f.x, f.y);   // apps follow a bare position fastest
      else {
        this.win.moveAndResize(new HSRect(f.x, f.y, f.w, f.h), 0);
        // Every few updates (and when it matters most, from a left or top corner), check the size
        // the app accepted, so its own limits don't drag the fixed corner along.
        if (++this.updates % 4 === 0 || s.corner.h === 'left' || s.corner.v === 'top') this.fixResize(f);
      }
    } catch (e) { this.end(false); }
  }

  fixResize(asked) {
    const actual = sys.plainRect(this.win.frame);
    const fixed = this.session.observe(asked, actual);
    if (fixed) this.win.position = new HSPoint(fixed.x, fixed.y);
  }

  drawOutline(f) {
    this.outlineFrame = f;
    const r = new HSRect(f.x, f.y, f.w, f.h);
    if (this.outline) return this.outline.setFrame(r);
    this.outline = hs.canvas.create(r);
    this.outline.ignoreMouseEvents(true);
    try { this.outline.level('popUpMenu'); } catch (e) {}
    this.outline.replaceElements([
      { type: 'rectangle', action: 'strokeAndFill', fillColor: OUTLINE.fill, strokeColor: OUTLINE.stroke, strokeWidth: 3,
        roundedRectRadii: { xRadius: 8, yRadius: 8 }, frame: { x: '0%', y: '0%', w: '100%', h: '100%' } },
    ]);
    this.outline.show();
  }

  // The hover is over. commit: put the window in its final place (outline: move it now; live: set
  // the last frame once more, so applyMoves' second set catches apps that resize in steps).
  // Either way, a window that ended up somewhere else gets one undo step.
  end(commit) {
    if (this.moveTap) { try { this.moveTap.stop(); hs.eventtap.removeWatcher(this.moveTap); } catch (e) {} this.moveTap = null; }
    if (this.timer) { try { this.timer.stop(); } catch (e) {} this.timer = null; }
    if (this.outline) { try { this.outline.destroy(); } catch (e) {} this.outline = null; }
    const s = this.session, w = this.win;
    this.session = null; this.win = null; this.mode = null; this.pointer = null; this.updates = 0;
    if (!s || !w || !s.moved) return;
    const id = w.id;
    if (!hs.window.forID(id)) return;            // closed meanwhile: nothing to undo
    if (commit && s.result) {
      if (this.hv.raise && this.hv.style === 'outline') try { w.raise(); } catch (e) {}
      sys.applyMoves([{ id, frame: s.result }], this.spoon.engine.moveOpts({ raise: false }));
      if (s.mode === 'resize' && this.hv.style !== 'outline') {
        const actual = sys.frameOf(id);
        const fixed = s.observe(s.result, actual);
        if (fixed) sys.setFrame(id, fixed);
      }
    }
    const now = sys.frameOf(id);
    if (now && !G.nearlyEqual(now, s.start, 1)) this.spoon.engine.pushUndo(s.mode === 'move' ? 'Hover move' : 'Hover resize', [{ id, frame: s.start }]);
  }
}

module.exports = { Hover };
