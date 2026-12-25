// hs/keyboard.js: keyboard mode (⌃⌥⌘Space). A frame around the active window and a badge show
// that keys now move it; arrows, vim keys and single keys act on it (see core/keyboard.js).
// It stays on after each key and ends with Esc (by default), any key it doesn't use, a click,
// another window coming to the front, or a few seconds without a key.
// All moves in one keyboard-mode session make one undo step.
'use strict';

const K = require('../core/keyboard.js');
const A = require('../core/actions.js');
const G = require('../core/geometry.js');
const sys = require('./system.js');

const C = {
  ring: { red: 0.25, green: 0.55, blue: 1, alpha: 0.9 },
  bg: { red: 0.11, green: 0.11, blue: 0.12, alpha: 0.94 },
  text: { white: 1, alpha: 0.95 },
  dim: { white: 1, alpha: 0.6 },
  chip: { white: 1, alpha: 0.14 },
};
const BADGE_W = 230, BADGE_H = 58, SHEET_W = 320, LINE = 20, PAD = 12;

// Built-in fallbacks for the default Return/Tab/Space keys, if their actions were deleted.
const FALLBACK = {
  'Fill Screen': { name: 'Fill Screen', type: 'grid', cols: 1, rows: 1, x: 0, y: 0 },
  'Center': { name: 'Center', type: 'center', mode: 'actual' },
  'Revert': { name: 'Revert', type: 'revert' },
};

class KeyboardMode {
  constructor(spoon) {
    this.spoon = spoon;
    this.winId = null;
    this.ring = null; this.sheet = null;
    this.tap = null; this.clickTap = null; this.watch = null;
    this.showSheet = null;
  }

  get active() { return this.winId != null; }
  get kb() { return K.settings(this.spoon.store.config.keyboard); }
  get actionList() { return this.spoon.store.config.actions || []; }

  toggle() { if (this.active) this.exit(); else this.enter(); }

  enter() {
    this.exit();
    if (this.spoon.actions.stopped) return false;
    if (this.spoon.actions.desktops && this.spoon.actions.desktops.pending) return false;   // it would take the helper's keys
    const id = sys.focusedId();
    const frame = id != null && sys.frameOf(id);
    if (!frame) { this.spoon.ui.alert('No window to act on'); return false; }
    this.winId = id;
    this.undoId = null;
    this.lastKey = Date.now();
    this.held = new Set();          // keys down now: a second keyDown without keyUp is a repeat
    this.busy = false;              // an arrow move is being applied
    // Modifiers still held from ⌃⌥⌘Space: keys are ignored (not "unused") until they're let go.
    this.waitRelease = hs.eventtap.currentModifiers().length > 0;
    if (this.showSheet == null) this.showSheet = this.kb.cheatSheet !== false;
    try {
      // Ends when another window comes to the front, or after the timeout; follows the window.
      this.watch = hs.timer.doEvery(0.25, () => this.tick());
      if (this.spoon.extras) this.spoon.extras.pause('FocusBorder');   // one frame around the window is enough
      this.draw();
      // A modify tap: keys keyboard mode uses are taken; any other key ends it and goes through.
      const T = hs.eventtap.eventTypes;
      this.tap = hs.eventtap.addWatcher([T.keyDown, T.keyUp], ev => this.onKey(ev));
      if (!this.tap) { this.exit(); this.spoon.ui.alert('Keyboard mode needs Accessibility access'); return false; }
      this.tap.start();
      this.clickTap = hs.eventtap.addWatcher([T.leftMouseDown, T.rightMouseDown], () => { hs.timer.doAfter(0, () => this.exit()); return true; }, true);
      if (this.clickTap) this.clickTap.start();
    } catch (e) {
      console.log('[windOh] keyboard mode could not start: ' + e.message);
      this.exit();
      return false;
    }
    return true;
  }

  exit() {
    if (this.tap) { try { this.tap.stop(); hs.eventtap.removeWatcher(this.tap); } catch (e) {} this.tap = null; }
    if (this.clickTap) { try { this.clickTap.stop(); hs.eventtap.removeWatcher(this.clickTap); } catch (e) {} this.clickTap = null; }
    if (this.watch) { try { this.watch.stop(); } catch (e) {} this.watch = null; }
    for (const c of [this.ring, this.sheet]) if (c) { try { c.destroy(); } catch (e) {} }
    this.ring = this.sheet = null;
    this.winId = null;
    if (this.spoon.extras) this.spoon.extras.resume('FocusBorder');
  }

  tick() {
    if (!this.active) return;
    if (this.tap && !this.tap.isEnabled()) { try { this.tap.start(); } catch (e) { return this.exit(); } }   // macOS turned it off
    if (this.waitRelease && hs.eventtap.currentModifiers().length === 0) this.waitRelease = false;
    const t = this.kb.timeoutSeconds;
    if (sys.focusedId() !== this.winId || (t > 0 && Date.now() - this.lastKey > t * 1000)) return this.exit();
    const f = sys.frameOf(this.winId);
    if (!f) return this.exit();
    if (!this.drawnFrame || !G.nearlyEqual(f, this.drawnFrame, 1)) this.draw();
  }

  onKey(ev) {
    const T = hs.eventtap.eventTypes;
    const code = ev.keyCode;
    if (ev.code === T.keyUp) {
      // Our keys' keyUps are taken too, so apps don't see a keyUp without its keyDown.
      if (this.held.has(code)) { this.held.delete(code); return hs.eventtap.consume; }
      return hs.eventtap.emit;
    }
    const flags = ev.flags || [];
    // ⌃⌥⌘ combinations are windOh's own hotkeys (toggle, emergency stop): let them through.
    if (['ctrl', 'alt', 'cmd'].every(m => flags.includes(m))) return hs.eventtap.emit;
    const repeat = this.held.has(code);
    const name = (hs.keycodes.names && hs.keycodes.names[code]) || '';
    const cmd = K.resolveKey(name, flags, this.spoon.store.config.keyboard, this.actionList, ev.characters, code);
    if (!cmd) {
      if (this.waitRelease && flags.some(f => f === 'ctrl' || f === 'alt' || f === 'cmd')) return hs.eventtap.consume;   // still holding the hotkey's modifiers
      hs.timer.doAfter(0, () => this.exit());
      return hs.eventtap.emit;
    }
    this.held.add(code);
    this.lastKey = Date.now();
    // Holding a key: arrows repeat (skipping while a move is still being applied); others don't.
    if (repeat && (cmd.kind !== 'arrow' || this.busy)) return hs.eventtap.consume;
    if (cmd.kind === 'arrow') this.busy = true;
    hs.timer.doAfter(0, () => {
      try { this.perform(cmd); } catch (e) { console.log('[windOh] keyboard mode: ' + e.message); }
      this.busy = false;
    });
    return hs.eventtap.consume;
  }

  perform(cmd) {
    if (!this.active) return;
    const id = this.winId;
    if (cmd.kind === 'exit') return this.exit();
    if (cmd.kind === 'help') { this.showSheet = !this.showSheet; return this.draw(); }
    if (cmd.kind === 'action') {
      const a = A.findAction(this.actionList, cmd.name) || FALLBACK[cmd.name];
      if (!a) return this.spoon.ui.alert('No action called "' + cmd.name + '"');
      this.spoon.actions.run(a, id);
      hs.timer.doAfter(0.15, () => { if (this.active) this.draw(); });
      return;
    }
    const frame = sys.frameOf(id);
    if (!frame) return this.exit();
    const screens = sys.screens();
    const cur = G.screenForFrame(frame, screens);
    const next = K.arrowFrame(cmd, { frame, screens, screen: Math.max(0, screens.indexOf(cur)) }, this.spoon.store.config.keyboard);
    if (!next) return;
    const before = sys.applyMoves([{ id, frame: next }], this.spoon.engine.moveOpts({ raise: false, exact: true }));
    // One undo step for the whole session.
    if (this.undoId == null) this.undoId = this.spoon.engine.pushUndo('Keyboard mode', before);
    else this.spoon.engine.extendUndo(this.undoId, 'Keyboard mode', before);
    this.draw(next);
  }

  // ---- drawing ------------------------------------------------------------------------------

  draw(frame) {
    const id = this.winId;
    const f = frame || sys.frameOf(id);
    if (!f) return;
    this.drawnFrame = f;
    const screens = sys.screens();
    const scr = G.screenForFrame(f, screens) || screens[0];
    const area = scr.full || scr.frame;

    // The ring around the window, with the badge in its middle. Clicks go through.
    const o = 4;
    const box = { x: f.x - o, y: f.y - o, w: f.w + 2 * o, h: f.h + 2 * o };
    const win = hs.window.forID(id);
    const app = win && win.application ? win.application.name : 'Window';
    const bx = Math.max(o, (box.w - BADGE_W) / 2), by = Math.max(o, (box.h - BADGE_H) / 2);
    const els = [
      { type: 'rectangle', action: 'stroke', strokeColor: C.ring, strokeWidth: 4, roundedRectRadii: { xRadius: 10, yRadius: 10 }, frame: { x: 2, y: 2, w: box.w - 4, h: box.h - 4 } },
      { type: 'rectangle', action: 'fill', fillColor: C.bg, roundedRectRadii: { xRadius: 12, yRadius: 12 }, frame: { x: bx, y: by, w: BADGE_W, h: BADGE_H } },
      { type: 'text', text: 'Keyboard mode', textSize: 14, textWeight: 'semibold', textAlignment: 'center', textColor: C.text, frame: { x: bx, y: by + 9, w: BADGE_W, h: 20 } },
      { type: 'text', text: app + (this.showSheet ? '' : '  ·  ? for keys'), textSize: 11, textAlignment: 'center', textColor: C.dim, frame: { x: bx + 8, y: by + 32, w: BADGE_W - 16, h: 16 } },
    ];
    if (this.ring) { this.ring.setFrame(box); this.ring.replaceElements(els); }
    else {
      this.ring = hs.canvas.create(box);
      this.ring.appendElements(els);
      this.ring.level('popUpMenu');
      this.ring.ignoreMouseEvents(true);
      this.ring.show(0.08);
    }
    this.drawSheet(f, scr.frame);
  }

  // The cheat sheet: left of the window if there's room, else right, else inside it, under the badge.
  drawSheet(f, area) {
    if (!this.showSheet) { if (this.sheet) { try { this.sheet.destroy(); } catch (e) {} this.sheet = null; } return; }
    const lines = K.cheatSheet(this.spoon.store.config.keyboard, this.actionList);
    const h = PAD * 2 + 22 + lines.length * LINE;
    let pos;
    if (f.x - SHEET_W - 12 >= area.x) pos = { x: f.x - SHEET_W - 12, y: f.y };
    else if (f.x + f.w + 12 + SHEET_W <= area.x + area.w) pos = { x: f.x + f.w + 12, y: f.y };
    else pos = { x: f.x + (f.w - SHEET_W) / 2, y: f.y + f.h / 2 + BADGE_H / 2 + 12 };
    const box = G.clamp({ x: pos.x, y: pos.y, w: SHEET_W, h }, area);
    const els = [
      { type: 'rectangle', action: 'fill', fillColor: C.bg, roundedRectRadii: { xRadius: 12, yRadius: 12 } },
      { type: 'text', text: 'Keys', textSize: 12, textWeight: 'semibold', textColor: C.dim, frame: { x: PAD, y: PAD - 2, w: SHEET_W - 2 * PAD, h: 18 } },
    ];
    lines.forEach(([keys, what], i) => {
      const y = PAD + 22 + i * LINE;
      els.push({ type: 'text', text: keys, textSize: 12, textWeight: 'semibold', textColor: C.text, frame: { x: PAD, y, w: 118, h: LINE } });
      els.push({ type: 'text', text: what, textSize: 12, textColor: C.text, frame: { x: PAD + 122, y, w: SHEET_W - 2 * PAD - 122, h: LINE } });
    });
    if (this.sheet) { this.sheet.setFrame(box); this.sheet.replaceElements(els); }
    else {
      this.sheet = hs.canvas.create(box);
      this.sheet.appendElements(els);
      this.sheet.level('popUpMenu');
      this.sheet.ignoreMouseEvents(true);
      this.sheet.show(0.08);
    }
  }
}

module.exports = { KeyboardMode };
