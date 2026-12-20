// hs/actions.js: runs actions on windows; hotkeys per action; app rules for new windows; revert.
'use strict';

const A = require('../core/actions.js');
const G = require('../core/geometry.js');
const sys = require('./system.js');

const GEOMETRIC = new Set(['grid', 'move', 'edge', 'center', 'resize', 'grow', 'shrink', 'display']);

class Actions {
  constructor(spoon) {
    this.spoon = spoon;
    this.cursor = new A.ChainCursor();
    this.originals = new Map();     // window id -> frame before windOh first moved it (for Revert)
    this.hotkeys = [];
    this.filter = null;
    this.stopped = false;
    this.handled = new Set();       // windows a rule already ran on
  }

  get engine() { return this.spoon.engine; }
  get list() { return this.spoon.store.config.actions || []; }

  find(name) { return A.findAction(this.list, name); }

  // Run an action (object or name) on a window (id), by default the focused one.
  run(actionOrName, winId) {
    if (this.stopped) return false;
    const a = typeof actionOrName === 'string' ? this.find(actionOrName) : actionOrName;
    if (!a) { this.spoon.ui.alert('No action called "' + actionOrName + '"'); return false; }
    if (a.type === 'layout') return !!this.engine.apply(a.layout);
    if (a.type === 'folder' && !a.chain) { this.spoon.ui.showPicker({ folder: a }); return true; }
    const id = winId != null ? winId : sys.focusedId();
    if (id == null) { this.spoon.ui.alert('No window to act on'); return false; }
    if (a.type === 'chain' || a.type === 'folder') return this.runChain(a, id);
    return this.runSteps([a], id, a.name);
  }

  runChain(chain, id) {
    const steps = A.chainSteps(chain, this.list);
    if (!steps.length) return false;
    const mode = A.chainMode(chain);
    if (mode === 'loop' || mode === 'loopPerWindow') {
      const i = this.cursor.next(chain.name, id, mode, steps.length);
      return this.runSteps([steps[i]], id, chain.name + ': ' + (steps[i].name || 'step ' + (i + 1)));
    }
    return this.runSteps(steps, id, chain.name);
  }

  // Geometric steps are worked out one after another from the window's frame and applied once,
  // so a "run all" chain doesn't flicker. Other steps apply what's pending first.
  runSteps(steps, id, label) {
    const win = hs.window.forID(id);
    if (!win) return false;
    const start = sys.frameOf(id);
    let frame = start;
    const flush = () => {
      if (!frame || G.nearlyEqual(frame, sys.frameOf(id) || frame, 1)) return;
      this.move(id, frame, label);
    };
    for (const step of steps) {
      if (GEOMETRIC.has(step.type)) {
        const screens = sys.screens();
        const cur = G.screenForFrame(frame, screens);
        const next = A.frameFor(step, { frame, screens, screen: Math.max(0, screens.indexOf(cur)) });
        if (next) frame = next;
      } else if (step.type === 'chain' || step.type === 'folder') {
        flush(); this.runChain(step, id); frame = sys.frameOf(id);
      } else if (step.type === 'revert') {
        flush(); this.revert(id); frame = sys.frameOf(id);
      } else if (step.type === 'fullscreen') {
        flush(); try { win.toggleFullscreen(); } catch (e) {} frame = null;
      } else if (step.type === 'layout') {
        flush(); this.engine.apply(step.layout); frame = sys.frameOf(id);
      }
    }
    if (frame) flush();
    return true;
  }

  move(id, frame, label) {
    const before = sys.applyMoves([{ id, frame }], this.engine.moveOpts({ raise: false }));
    for (const b of before) if (!this.originals.has(b.id)) this.originals.set(b.id, b.frame);
    this.engine.pushUndo(label, before);
    if (this.originals.size > 200) this.originals.delete(this.originals.keys().next().value);
  }

  revert(id) {
    const f = this.originals.get(id);
    if (!f) return false;
    this.originals.delete(id);
    const before = sys.applyMoves([{ id, frame: f }], this.engine.moveOpts({ raise: false }));
    this.engine.pushUndo('Revert', before);
    return true;
  }

  // ---- hotkeys and rules ------------------------------------------------------------------

  start() {
    this.stopped = false;
    this.bindHotkeys();
    this.watchNewWindows();
  }

  stop() {
    this.stopped = true;
    this.unbindHotkeys();
    if (this.filter) { try { this.filter.off('windowCreated', this.onCreated); this.filter.pause(); } catch (e) {} this.filter = null; }
  }

  bindHotkeys() {
    this.unbindHotkeys();
    for (const { action: a } of A.flatten(this.list)) {
      if (!a.hotkey) continue;
      try {
        const hk = hs.hotkey.bind(a.hotkey[0], a.hotkey[1], () => this.run(a.name));
        if (hk) this.hotkeys.push(hk);
      } catch (e) { console.log('[windOh] could not bind hotkey for ' + a.name + ': ' + e.message); }
    }
  }

  unbindHotkeys() {
    for (const hk of this.hotkeys) { try { hk.destroy(); } catch (e) {} }
    this.hotkeys = [];
  }

  watchNewWindows() {
    if (this.filter) return;
    this.onCreated = (win) => {
      if (this.stopped || !win) return;
      const rules = this.spoon.store.config.rules || [];
      if (!rules.length) return;
      let info;
      try { const app = win.application; info = { id: win.id, bundleID: app ? app.bundleID : null, app: app ? app.name : null, title: win.title || '' }; } catch (e) { return; }
      if (this.handled.has(info.id)) return;
      const rule = A.ruleFor(rules, info);
      if (!rule) return;
      this.handled.add(info.id);
      if (this.handled.size > 500) this.handled.delete(this.handled.values().next().value);
      // New windows often resize themselves right after appearing: act a moment later.
      this.engine.after(rule.delay != null ? rule.delay : 0.3, () => this.run(rule.action, info.id));
    };
    try {
      this.filter = hs.windowfilter.create({ default: { visible: true } });
      this.filter.on('windowCreated', this.onCreated);
    } catch (e) { console.log('[windOh] app rules unavailable: ' + e.message); this.filter = null; }
  }
}

module.exports = { Actions, GEOMETRIC };
