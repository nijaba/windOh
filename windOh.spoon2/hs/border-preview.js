// hs/border-preview.js: while FocusBorder is on, draws its border around windOh's settings window.
// FocusBorder leaves Hammerspoon's own windows out, so without this, turning it on in the settings
// window would show nothing until another app comes to the front.
'use strict';

class BorderPreview {
  constructor(spoon, title) {
    this.spoon = spoon;
    this.title = title;
    this.canvas = null;
    this.drawn = '';      // what the canvas shows
    this.last = '';       // where the window was at the last tick
    this.front = false;
    this.timer = hs.timer.doEvery(0.1, () => { try { this.tick(); } catch (e) { this.hide(); } });
    try { this.tick(); } catch (e) {}
  }

  tick() {
    const w = hs.window.focusedWindow();
    const front = !!w && w.pid === hs.appinfo.pid && w.title === this.title && !w.isMinimized;
    const ex = this.spoon.extras;
    const on = !!ex && ex.running.has('FocusBorder');
    // Leaving the settings window: have FocusBorder look again at what is in front now.
    if (this.front && !front && on) hs.spoons.FocusBorder.refresh();
    this.front = front;
    if (!front || !on) { this.last = ''; return this.hide(); }
    const b = hs.spoons.FocusBorder, f = w.frame;
    const at = [f.x, f.y, f.w, f.h].join();
    const moving = this.last !== '' && at !== this.last;
    this.last = at;
    // Not while the window is being dragged: the border would trail behind.
    if (moving) return this.hide();
    const look = [at, b.color, b.width, b.radius].join();
    if (look === this.drawn) return;
    const o = b.width;
    const box = { x: f.x - o, y: f.y - o, w: f.w + 2 * o, h: f.h + 2 * o };
    const els = [{ type: 'rectangle', action: 'stroke', strokeColor: b.color, strokeWidth: o, frame: { x: o / 2, y: o / 2, w: box.w - o, h: box.h - o },
      roundedRectRadii: { xRadius: b.radius ? b.radius + o / 2 : 0, yRadius: b.radius ? b.radius + o / 2 : 0 } }];
    if (this.canvas) { this.canvas.setFrame(box); this.canvas.replaceElements(els); }
    else {
      this.canvas = hs.canvas.create(box);
      this.canvas.appendElements(els);
      this.canvas.level('floating');
      this.canvas.behaviorList(['canJoinAllSpaces', 'transient']);
      this.canvas.ignoreMouseEvents(true);
      this.canvas.show(0);
    }
    this.drawn = look;
  }

  hide() {
    if (this.canvas) { try { this.canvas.destroy(); } catch (e) {} this.canvas = null; }
    this.drawn = '';
  }

  stop() {
    if (this.timer) { try { this.timer.stop(); } catch (e) {} this.timer = null; }
    this.hide();
    const ex = this.spoon.extras;
    // The settings window is still closing: look again once another window is in front.
    if (this.front) hs.timer.doAfter(0.3, () => { if (ex && ex.running.has('FocusBorder')) { try { hs.spoons.FocusBorder.refresh(); } catch (e) {} } });
  }
}

module.exports = { BorderPreview };
