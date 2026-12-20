// hs/palette.js: the hotkey palette, shown next to the active window (⌃⌥⌘P).
// Press an action's key or click it; drag across the grid to place the window on those cells;
// Esc, a click outside it, another window coming to the front, or 20 s idle close it.
// While it is open, its keys (without modifiers) go to the palette, not to apps.
'use strict';

const A = require('../core/actions.js');
const G = require('../core/geometry.js');
const sys = require('./system.js');

const W = 280, PAD = 12, ROW = 24, SECTION = 20, HEAD = 42;
const GRID_COLS = 6, GRID_ROWS = 4, GRID_H = 108;
const C = {
  bg: { red: 0.11, green: 0.11, blue: 0.12, alpha: 0.96 },
  line: { white: 1, alpha: 0.12 },
  text: { white: 1, alpha: 0.95 },
  dim: { white: 1, alpha: 0.55 },
  chip: { white: 1, alpha: 0.14 },
  cell: { white: 1, alpha: 0.06 },
  pick: { red: 0.25, green: 0.55, blue: 1, alpha: 0.75 },
};
const KEY_LABEL = { left: '←', right: '→', up: '↑', down: '↓', space: '␣' };

class Palette {
  constructor(spoon) {
    this.spoon = spoon;
    this.canvas = null;
    this.modal = null;
    this.winId = null;
    this.rows = [];
    this.drag = null;
  }

  get actions() { return this.spoon.actions; }
  get isOpen() { return !!this.canvas; }

  toggle() { if (this.isOpen) this.close(); else this.open(); }

  // Entries shown: top-level actions, then each folder's actions under its name.
  // Hidden names (".x") and folders' own rows are left out; chained folders are one row.
  entries() {
    const out = [];
    const walk = (list, section) => {
      for (const a of list || []) {
        if (!a || A.isHidden(a)) continue;
        if (a.type === 'folder' && !a.chain) { walk(a.actions, section ? section + ' › ' + a.name : a.name); continue; }
        out.push({ action: a, section: section || '' });
      }
    };
    walk(this.spoon.store.config.actions, '');
    return out;
  }

  open() {
    this.close();
    if (this.spoon.keyboardMode) this.spoon.keyboardMode.exit();                                  // never two palettes, never a stray modal
    const id = sys.focusedId();
    if (id == null) { this.spoon.ui.alert('No window to act on'); return; }
    const win = hs.window.forID(id);
    this.winId = id;
    const frame = sys.frameOf(id);
    if (!frame) { this.spoon.ui.alert('No window to act on'); return; }
    const screens = sys.screens();
    const scr = G.screenForFrame(frame, screens) || screens[0];
    const area = scr.frame;

    const entries = this.entries();
    const keys = A.paletteKeys(entries);
    // How many rows fit on this screen.
    const maxH = area.h - 20;
    let h = PAD + HEAD + GRID_H + PAD, shown = [];
    for (let i = 0; i < entries.length; i++) {
      const prev = shown.length ? entries[shown[shown.length - 1]].section : '';
      const extra = (entries[i].section !== prev ? SECTION : 0) + ROW;
      if (h + extra + ROW > maxH) break;
      h += extra; shown.push(i);
    }
    const more = entries.length - shown.length;
    if (more) h += ROW;
    h += PAD;

    // Next to the window: left of it if there's room, else right, else inside its top-left.
    let pos;
    if (this.spoon.store.config.options.palettePosition === 'center') pos = { x: area.x + (area.w - W) / 2, y: area.y + (area.h - h) / 2 };
    else if (frame.x - W - 10 >= area.x) pos = { x: frame.x - W - 10, y: frame.y };
    else if (frame.x + frame.w + 10 + W <= area.x + area.w) pos = { x: frame.x + frame.w + 10, y: frame.y };
    else pos = { x: frame.x + 20, y: frame.y + 40 };
    const box = G.clamp({ x: pos.x, y: pos.y, w: W, h }, area);

    const els = [{ type: 'rectangle', action: 'fill', fillColor: C.bg, roundedRectRadii: { xRadius: 12, yRadius: 12 } }];
    const app = win && win.application ? win.application.name : '';
    els.push({ type: 'text', text: app || 'Window', textSize: 13, textWeight: 'semibold', textColor: C.text, frame: { x: PAD, y: PAD - 2, w: W - 2 * PAD, h: 18 } });
    els.push({ type: 'text', text: (win && win.title) || '', textSize: 11, textColor: C.dim, frame: { x: PAD, y: PAD + 16, w: W - 2 * PAD, h: 16 } });

    // The grid: drag across cells to place the window there.
    this.gridRect = { x: PAD, y: PAD + HEAD, w: W - 2 * PAD, h: GRID_H - 8 };
    const cw = this.gridRect.w / GRID_COLS, ch = this.gridRect.h / GRID_ROWS;
    this.gridIndex = els.length;
    for (let r = 0; r < GRID_ROWS; r++) for (let c = 0; c < GRID_COLS; c++) {
      els.push({ type: 'rectangle', action: 'fill', fillColor: C.cell, roundedRectRadii: { xRadius: 3, yRadius: 3 },
        frame: { x: this.gridRect.x + c * cw + 1.5, y: this.gridRect.y + r * ch + 1.5, w: cw - 3, h: ch - 3 } });
    }

    // Action rows.
    this.rows = [];
    let y = PAD + HEAD + GRID_H;
    let lastSection = '';
    for (const i of shown) {
      const e = entries[i];
      if (e.section !== lastSection) {
        if (e.section) {
          els.push({ type: 'text', text: e.section.toUpperCase(), textSize: 10, textWeight: 'semibold', textColor: C.dim, frame: { x: PAD, y: y + 5, w: W - 2 * PAD, h: 14 } });
        } else {
          // Back to top-level actions after a folder: a thin divider.
          els.push({ type: 'rectangle', action: 'fill', fillColor: C.line, frame: { x: PAD, y: y + SECTION / 2, w: W - 2 * PAD, h: 1 } });
        }
        y += SECTION; lastSection = e.section;
      }
      const key = keys[i];
      const rowIndex = this.rows.length;
      els.push({ type: 'rectangle', action: 'fill', fillColor: { white: 1, alpha: 0.001 }, id: 'row' + rowIndex, trackMouseUp: true, trackMouseEnterExit: true,
        roundedRectRadii: { xRadius: 6, yRadius: 6 }, frame: { x: PAD - 4, y, w: W - 2 * PAD + 8, h: ROW } });
      this.rows.push({ action: e.action, key, element: els.length - 1 });
      if (key) {
        els.push({ type: 'rectangle', action: 'fill', fillColor: C.chip, roundedRectRadii: { xRadius: 4, yRadius: 4 }, frame: { x: PAD, y: y + 3, w: 22, h: 18 } });
        els.push({ type: 'text', text: KEY_LABEL[key] || key.toUpperCase(), textSize: 11, textWeight: 'semibold', textDesign: 'monospaced', textAlignment: 'center', textColor: C.text, frame: { x: PAD, y: y + 4, w: 22, h: 16 } });
      }
      const label = e.action.name + (e.action.type === 'chain' || e.action.chain ? '  ⟳' : '');
      els.push({ type: 'text', text: label, textSize: 13, textColor: C.text, frame: { x: PAD + 30, y: y + 3, w: W - 2 * PAD - 30, h: 18 } });
      y += ROW;
    }
    if (more) els.push({ type: 'text', text: more + ' more: find them with ⌃⌥⌘L', textSize: 11, textColor: C.dim, frame: { x: PAD, y: y + 4, w: W - 2 * PAD, h: 16 } });

    const cv = hs.canvas.create(box);
    cv.appendElements(els);
    cv.level('popUpMenu');
    cv.clickActivating(false);
    cv.canvasMouseEvents(true, true, false, true);
    cv.mouseCallback((c, msg, elId, x, yy) => this.mouse(msg, elId, x, yy));
    cv.show(0.08);
    this.canvas = cv;

    // Keys work while the palette is open.
    this.modal = hs.hotkey.createModal();
    for (const r of this.rows) {
      if (!r.key) continue;
      try { this.modal.bind([], r.key, () => this.choose(r.action)); } catch (e) { /* key not bindable */ }
    }
    this.modal.bind([], 'escape', () => this.close());
    this.modal.enter();

    // Close on a click outside, when another window comes to the front, or after 20 s idle.
    try {
      const T = hs.eventtap.eventTypes;
      this.clickTap = hs.eventtap.addWatcher([T.leftMouseDown, T.rightMouseDown], () => {
        const p = hs.eventtap.mouseLocation();
        const f = this.canvas && this.canvas.frame();
        if (f && !(p.x >= f.x && p.x < f.x + f.w && p.y >= f.y && p.y < f.y + f.h)) hs.timer.doAfter(0, () => this.close());
        return false;
      }, true);
      if (this.clickTap) this.clickTap.start();
    } catch (e) { this.clickTap = null; }
    this.opened = Date.now();
    this.watch = hs.timer.doEvery(0.3, () => {
      if (!this.canvas) return;
      if (sys.focusedId() !== this.winId || Date.now() - this.opened > 20000) this.close();
    });
  }

  close() {
    if (this.watch) { try { this.watch.stop(); } catch (e) {} this.watch = null; }
    if (this.clickTap) { try { hs.eventtap.removeWatcher(this.clickTap); } catch (e) {} this.clickTap = null; }
    if (this.modal) { try { this.modal.exit(); this.modal.destroy(); } catch (e) {} this.modal = null; }
    if (this.canvas) { try { this.canvas.destroy(0.08); } catch (e) {} this.canvas = null; }
    this.drag = null;
  }

  choose(action) {
    const id = this.winId;
    this.close();
    this.actions.run(action, id);
  }

  cellAt(x, y) {
    const g = this.gridRect;
    if (x < g.x || y < g.y || x >= g.x + g.w || y >= g.y + g.h) return null;
    return { c: Math.floor((x - g.x) / (g.w / GRID_COLS)), r: Math.floor((y - g.y) / (g.h / GRID_ROWS)) };
  }

  highlight(a, b) {
    for (let r = 0; r < GRID_ROWS; r++) for (let c = 0; c < GRID_COLS; c++) {
      const on = a && b && c >= Math.min(a.c, b.c) && c <= Math.max(a.c, b.c) && r >= Math.min(a.r, b.r) && r <= Math.max(a.r, b.r);
      try { this.canvas.setElementAttribute(this.gridIndex + r * GRID_COLS + c, 'fillColor', on ? C.pick : C.cell); } catch (e) {}
    }
  }

  mouse(msg, elId, x, y) {
    if (!this.canvas) return;
    if (typeof elId === 'string' && elId.startsWith('row')) {
      const r = this.rows[Number(elId.slice(3))];
      if (!r) return;
      if (msg === 'mouseUp') return this.choose(r.action);
      if (msg === 'mouseEnter' || msg === 'mouseExit') {
        try { this.canvas.setElementAttribute(r.element, 'fillColor', msg === 'mouseEnter' ? C.chip : { white: 1, alpha: 0.001 }); } catch (e) {}
      }
      return;
    }
    const cell = this.cellAt(x, y);
    this.opened = Date.now();
    if (msg === 'mouseDown' && cell) { this.drag = { from: cell, to: cell }; this.highlight(cell, cell); }
    else if (msg === 'mouseMove' && this.drag && cell) { this.drag.to = cell; this.highlight(this.drag.from, cell); }
    else if (msg === 'mouseUp' && this.drag) {
      const a = this.drag.from, b = cell || this.drag.to;
      this.drag = null;
      const action = { name: 'Grid', type: 'grid', cols: GRID_COLS, rows: GRID_ROWS,
        x: Math.min(a.c, b.c), y: Math.min(a.r, b.r), w: Math.abs(a.c - b.c) + 1, h: Math.abs(a.r - b.r) + 1 };
      this.choose(action);
    }
  }
}

module.exports = { Palette };
