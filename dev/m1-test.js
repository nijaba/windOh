// dev/m1-test.js: helpers for milestone 1 test runs, loaded into Hammerspoon with eval().
// Works only on TextEdit test windows whose titles start with "Notes " or "Inbox ".
(function () {
  const W = () => windOhDev;
  const isTest = w => w.application && w.application.bundleID === 'com.apple.TextEdit' && /^(Notes|Inbox) /.test(w.title || '');
  const tw = () => hs.window.orderedWindows().filter(isTest);
  const scr = i => hs.screen.all().find(s => s.uuid === globalThis.__m1Uuids[i]);
  const R = (x, y, w, h) => new HSRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  const fr = f => ({ x: Math.round(f.x), y: Math.round(f.y), w: Math.round(f.w), h: Math.round(f.h) });

  globalThis.__m1Uuids = globalThis.__m1Uuids || hs.screen.all().map(s => s.uuid);

  // Place test windows: spec {title: [screenIndex, fx, fy, fw, fh]} in fractions of the usable area.
  function place(spec) {
    hs.window.animationDuration = 0;
    for (const w of tw()) {
      const p = spec[w.title]; if (!p) continue;
      const a = scr(p[0]).frame;
      w.frame = R(a.x + p[1] * a.w, a.y + p[2] * a.h, p[3] * a.w, p[4] * a.h);
    }
    return frames();
  }

  function frames() {
    const o = {};
    for (const w of tw()) o[w.title] = fr(w.frame);
    return o;
  }

  // Keep only the test windows in a saved layout (so tests never move the owner's windows).
  function onlyTestWindows(name) {
    W().store.edit(c => {
      const l = c.layouts.find(l => l.name === name);
      l.windows = l.windows.filter(x => x.bundleID === 'com.apple.TextEdit' && /^(Notes|Inbox) /.test(x.title));
    });
    return W().store.config.layouts.find(l => l.name === name).windows.length;
  }

  function onlyTestWindowsInLast() {
    for (const k of Object.keys(W().store.state.last)) {
      const l = W().store.state.last[k];
      l.windows = l.windows.filter(x => x.bundleID === 'com.apple.TextEdit' && /^(Notes|Inbox) /.test(x.title));
    }
    W().store.saveState();
  }

  // Compare current frames with expected; returns list of differences (empty = pass).
  function diff(expected, tol) {
    const t = tol == null ? 2 : tol;
    const now = frames();
    const out = [];
    for (const [k, e] of Object.entries(expected)) {
      const n = now[k];
      if (!n) { out.push(k + ': missing'); continue; }
      if (['x', 'y', 'w', 'h'].some(p => Math.abs(n[p] - e[p]) > t)) out.push(k + ': ' + JSON.stringify(n) + ' != ' + JSON.stringify(e));
    }
    return out;
  }

  function onScreen() {
    const s = hs.screen.all().map(x => x.frame);
    return tw().filter(w => !s.some(a => w.frame.x >= a.x - 1 && w.frame.y >= a.y - 1 && w.frame.x + w.frame.w <= a.x + a.w + 1 && w.frame.y + w.frame.h <= a.y + a.h + 1)).map(w => w.title);
  }

  function screenOf(title) {
    const w = tw().find(w => w.title === title);
    const c = { x: w.frame.x + w.frame.w / 2, y: w.frame.y + w.frame.h / 2 };
    const s = hs.screen.all().find(s => c.x >= s.frame.x && c.x < s.frame.x + s.frame.w && c.y >= s.frame.y && c.y < s.frame.y + s.frame.h);
    return s ? s.name : null;
  }

  globalThis.m1 = { tw, place, frames, onlyTestWindows, onlyTestWindowsInLast, diff, onScreen, screenOf, scr };
  return 'm1 ready';
})();
