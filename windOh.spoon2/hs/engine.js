// hs/engine.js: layouts at work. Save, update, apply, undo, remember the last arrangement per
// display set, and auto-apply after display changes and on wake/unlock.
'use strict';

const C = require('../core/config.js');
const L = require('../core/layouts.js');
const { displaySetKey } = require('../core/screens.js');
const { appKey } = require('../core/match.js');
const { chooseAuto, UndoHistory, makeSettler } = require('../core/auto.js');
const sys = require('./system.js');

const LAST_NAME = 'Last arrangement';

class Engine {
  constructor(store, ui) {
    this.store = store;
    this.ui = ui;                 // {notify(title, body, undoId), alert(text)}
    this.undo = new UndoHistory(this.opt('undoDepth'));
    this.undoSeq = 0;
    this.quietUntil = 0;          // no last-arrangement snapshot before this time (ms)
    this.handledKey = null;       // display set last handled
    this.knownKey = null;         // display set before sleep/lock
    this.asleep = false;
    this.timers = [];
    this.listeners = [];
    this.snapshotTimer = null;
    this.stopped = false;
    this.applySeq = 0;            // a new apply cancels the launch polling of an older one
    this.moving = () => null;     // set by Actions: a promise while a window is on its way to another desktop
    this.held = false;            // Autozoom is on: its tiles are no arrangement to remember or restore
    this.release = () => {};      // set by windOh: ends Autozoom; called before a layout is applied
    this.refit = () => {};        // set by windOh: puts Autozoom's tiles back in place
    this.busyUntil = 0;           // app rules wait while a layout places windows
  }

  opt(name) { return this.store.config.options[name]; }
  now() { return Date.now(); }
  currentKey() { return displaySetKey(sys.screens()); }

  // ---- layouts --------------------------------------------------------------------------

  snapshot(name, opts) {
    return L.makeLayout(name, sys.windows(), sys.screens(), opts);
  }

  // Save the current windows as a new layout (or replace one of the same name).
  saveLayout(name, opts) {
    if (this.stopped) return null;
    const existing = C.findLayout(this.store.config, name);
    const snap = this.snapshot(name, opts);
    const layout = existing ? L.updateLayout(existing, snap, 'replace') : snap;
    if (!this.store.edit(c => C.putLayout(c, layout))) return null;
    return layout;
  }

  updateLayout(name, mode) {
    if (this.stopped) return null;
    const existing = C.findLayout(this.store.config, name);
    if (!existing) return null;
    const layout = L.updateLayout(existing, this.snapshot(name), mode);
    if (!this.store.edit(c => C.putLayout(c, layout))) return null;
    return layout;
  }

  renameLayout(from, to) { return !this.stopped && this.store.edit(c => C.renameLayout(c, from, to)); }
  deleteLayout(name) { return !this.stopped && this.store.edit(c => C.deleteLayout(c, name)); }

  // Apply a layout (object or name). opts: {label, notify, onlyMoved, raise, focus (see sys.applyMoves)}
  // Returns {moved, undoId} or null.
  apply(layoutOrName, opts) {
    if (this.stopped || this.inTransit()) return null;
    const o = opts || {};
    const layout = typeof layoutOrName === 'string' ? C.findLayout(this.store.config, layoutOrName) : layoutOrName;
    if (!layout) { this.ui.alert('No layout called "' + layoutOrName + '"'); return null; }
    const label = o.label || layout.name;
    if (this.held) this.release();

    const seq = ++this.applySeq;
    this.busyUntil = Math.max(this.busyUntil, this.now() + 1500);
    // An empty layout must not hide every app.
    const hidden = layout.hideOthers && layout.windows.length ? sys.hideOthers(L.layoutApps(layout), appKey) : [];
    const plan = L.planLayout(layout, sys.windows(), sys.screens(), sys.mainUuid());
    const before = sys.applyMoves(plan.moves, this.moveOpts({ raise: o.raise, focus: o.focus }));
    const undoId = this.pushUndo(label, before, hidden);

    if (layout.launchApps && plan.missingApps.length) this.launchAndFinish(layout, plan.missingApps, label, undoId, seq);
    if (o.notify && before.length) this.ui.notify(label, before.length, undoId);
    return { moved: before.length, undoId };
  }

  moveOpts(extra) {
    return Object.assign({ delay: this.opt('secondSetDelay'), after: (sec, fn) => this.after(sec, fn) }, extra);
  }

  // Launch the layout's missing apps, then place their windows as they appear. Apps can open
  // several windows one after another, so this keeps looking until every saved window of those
  // apps is placed or the timeout passes. A newer apply stops it.
  launchAndFinish(layout, apps, label, undoId, seq) {
    const ids = apps.map(a => a.bundleID).filter(Boolean);
    if (!ids.length) return;
    for (const id of ids) sys.launch(id);
    this.busyUntil = this.now() + this.opt('launchTimeoutSeconds') * 1000 + 1500;
    const wanted = layout.windows.filter(w => ids.includes(w.bundleID)).length;
    const deadline = this.now() + this.opt('launchTimeoutSeconds') * 1000;
    const placed = new Set();
    const tick = () => {
      if (this.stopped || seq !== this.applySeq) return;
      if (this.moving()) { this.after(0.5, tick); return; }
      const wins = sys.windows();
      const plan = L.planLayout(layout, wins, sys.screens(), sys.mainUuid());
      const moves = plan.moves.filter(m => {
        const w = wins.find(w => w.id === m.id);
        return w && ids.includes(w.bundleID) && !placed.has(m.id);
      });
      if (moves.length) {
        moves.forEach(m => placed.add(m.id));
        this.extendUndo(undoId, label, sys.applyMoves(moves, this.moveOpts({ raise: false })));
      }
      if (placed.size < wanted && this.now() < deadline) this.after(0.5, tick);
    };
    this.after(1, tick);
  }

  // Arranging windows while the Dock carries one would interfere: say so instead.
  inTransit() {
    if (!this.moving()) return false;
    this.ui.alert('A window is still moving to another desktop');
    return true;
  }

  busy() { return this.now() < this.busyUntil; }

  // ---- undo -----------------------------------------------------------------------------

  pushUndo(label, frames, hidden) {
    if (!frames.length && !(hidden && hidden.length)) return null;
    const id = ++this.undoSeq;
    this.undo.push(label, frames.length ? frames : [{ id: -1, frame: null }]);
    const e = this.undo.peek();
    e.id = id;
    e.hidden = hidden || [];
    e.frames = e.frames.filter(f => f.frame);
    return id;
  }

  extendUndo(id, label, frames) {
    if (!frames.length) return;
    const e = this.undo.entries.find(e => e.id === id);
    if (e) e.frames.push(...frames.filter(f => !e.frames.some(x => x.id === f.id)));
    else this.pushUndo(label, frames);
  }

  // Undo the newest arrangement, or a given one (from a notification's Undo button).
  undoLast(id) {
    if (this.stopped || this.inTransit()) return false;
    let e;
    if (id != null) {
      const i = this.undo.entries.findIndex(x => x.id === id);
      if (i < 0) { this.ui.alert('That arrangement can no longer be undone'); return false; }
      e = this.undo.entries.splice(i, 1)[0];
    } else {
      e = this.undo.pop();
    }
    if (!e) { this.ui.alert('Nothing to undo'); return false; }
    sys.unhide(e.hidden);
    sys.applyMoves(e.frames.map(f => ({ id: f.id, frame: f.frame })), this.moveOpts({ raise: false }));
    this.ui.alert('Undid ' + e.label);
    return true;
  }

  // ---- last arrangement per display set ---------------------------------------------------

  rememberLast(force) {
    if (this.stopped || this.asleep || this.held) return;
    if (!force && this.now() < this.quietUntil) return;
    const key = this.currentKey();
    const snap = this.snapshot(LAST_NAME, { keepIds: true, match: 'app' });
    if (!snap.windows.length) return;
    this.store.state.last[key] = snap;
    this.store.saveState();
  }

  restoreLast(opts) {
    if (this.stopped) return null;
    const o = opts || {};
    const last = this.store.state.last[this.currentKey()];
    if (!last) { if (!o.quiet) this.ui.alert('No arrangement remembered for these displays yet'); return null; }
    return this.apply(last, { label: LAST_NAME, notify: o.notify, raise: false });
  }

  // ---- display changes, wake and unlock ---------------------------------------------------

  start() {
    this.store.loadState();
    this.handledKey = this.knownKey = this.currentKey();
    this.settle = makeSettler({ after: (s, fn) => this.after(s, fn), cancel: t => this.cancel(t) },
      this.opt('settleSeconds'), () => this.settled('display'));
    this.on(hs.screen, 'change', () => this.displaysChanged());
    for (const ev of ['screensDidLock', 'screensDidSleep', 'systemWillSleep']) this.on(hs.power, ev, () => this.goingAway());
    for (const ev of ['systemDidWake', 'screensDidWake', 'screensDidUnlock']) this.on(hs.power, ev, () => this.cameBack());
    this.snapshotTimer = hs.timer.doEvery(this.opt('snapshotEverySeconds'), () => this.rememberLast(false));
    this.after(2, () => this.rememberLast(false));
  }

  stop() {
    this.stopped = true;
    for (const [mod, ev, fn] of this.listeners) { try { mod.off(ev, fn); } catch (e) {} }
    this.listeners = [];
    for (const t of this.timers) { try { t.stop(); } catch (e) {} }
    this.timers = [];
    if (this.snapshotTimer) { try { this.snapshotTimer.stop(); } catch (e) {} this.snapshotTimer = null; }
  }

  on(mod, ev, fn) {
    try { mod.on(ev, fn); this.listeners.push([mod, ev, fn]); } catch (e) { /* event not supported */ }
  }

  cancel(t) {
    try { t.stop(); } catch (e) {}
    this.timers = this.timers.filter(x => x !== t);
  }

  after(seconds, fn) {
    const t = hs.timer.doAfter(seconds, () => { this.timers = this.timers.filter(x => x !== t); fn(); });
    this.timers.push(t);
    return t;
  }

  displaysChanged() {
    // Windows are where macOS dumped them: no snapshot until things have been quiet a while.
    this.quietUntil = this.now() + (this.opt('settleSeconds') + this.opt('quietAfterChangeSeconds')) * 1000;
    this.settle();
  }

  goingAway() {
    if (this.asleep) return;
    this.rememberLast(false);
    this.asleep = true;
    this.knownKey = this.currentKey();
  }

  cameBack() {
    if (!this.asleep) return;
    this.asleep = false;
    if (!this.opt('applyOnWake')) return;
    this.quietUntil = this.now() + (this.opt('settleSeconds') + this.opt('quietAfterChangeSeconds')) * 1000;
    this.wakePending = true;
    this.settle();
  }

  // Displays have stopped changing (or we woke up). New display set: auto-apply (exact set,
  // then count, then the last arrangement). Same set: put back windows macOS moved, from the
  // last arrangement remembered before the change.
  settled(why) {
    // Displays can come and go while the Mac sleeps or is locked: wait for wake/unlock.
    if (this.stopped || this.asleep) return;
    if (this.moving()) { this.after(1, () => this.settled(why)); return; }
    const key = this.currentKey();
    const wake = this.wakePending; this.wakePending = false;
    const changed = key !== this.handledKey || (wake && key !== this.knownKey);
    this.handledKey = key;
    this.knownKey = key;
    if (this.held && !changed) { this.refit(); return; }
    if (this.held) this.release();
    if (!this.opt('autoApply')) return;
    const notify = this.opt('notifyOnAutoApply');
    if (changed) {
      const n = sys.screens().length;
      const choice = chooseAuto(this.store.config, this.store.state.last, key, n);
      if (choice) this.apply(choice.layout, { label: choice.kind === 'last' ? LAST_NAME : choice.layout.name, notify, raise: choice.kind !== 'last', focus: 'moved' });
    } else {
      this.restoreLast({ quiet: true, notify });
    }
    this.quietUntil = this.now() + this.opt('quietAfterChangeSeconds') * 1000;
  }
}

module.exports = { Engine, LAST_NAME };
