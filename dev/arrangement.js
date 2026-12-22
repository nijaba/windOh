// dev/arrangement.js: save and restore the owner's window arrangement around test runs.
// Not part of windOh itself. Saved files go to ~/Library/Application Support/windOh-dev/
// (outside the repo: they describe the owner's windows and are never committed).
//
// Usage from hs2:  eval(hs.fs.read('<repo>/dev/arrangement.js')); devArrangement.save()
//                  devArrangement.restore()            // latest save
(function () {
  const dir = hs.fs.homeDirectory() + '/Library/Application Support/windOh-dev';
  const latest = dir + '/arrangement-latest.json';

  function snapshot() {
    return hs.window.orderedWindows()
      // Other projects may be testing in these: never move them back.
      .filter(w => w.isStandard && !/^(com\.apple\.iphonesimulator|dev\.nijaba\.TaskMenu)/i.test((w.application && w.application.bundleID) || ''))
      .map(w => {
        const app = w.application;
        const f = w.frame;
        return {
          id: w.id,
          bundleID: app ? app.bundleID : null,
          app: app ? app.name : null,
          title: w.title,
          minimized: w.isMinimized,
          frame: f ? { x: f.x, y: f.y, w: f.w, h: f.h } : null,
        };
      });
  }

  function save() {
    if (!hs.fs.exists(dir)) hs.fs.mkdir(dir);
    const data = { savedAt: new Date().toISOString(), windows: snapshot() };
    const json = JSON.stringify(data, null, 1);
    const stamped = dir + '/arrangement-' + data.savedAt.replace(/[:.]/g, '-') + '.json';
    hs.fs.write(stamped, json);
    hs.fs.write(latest, json);
    // Keep the 20 most recent timestamped saves.
    const old = (hs.fs.list(dir) || []).filter(n => /^arrangement-\d/.test(n)).sort();
    for (const n of old.slice(0, Math.max(0, old.length - 20))) hs.fs.deletePath(dir + '/' + n);
    return 'saved ' + data.windows.length + ' windows to ' + stamped;
  }

  function load(path) {
    const text = hs.fs.read(path || latest);
    if (text == null) throw new Error('no saved arrangement at ' + (path || latest));
    return JSON.parse(text);
  }

  function setFrame(win, fr) {
    win.frame = new HSRect(fr.x, fr.y, fr.w, fr.h);
  }

  // Restore by window ID (stable while the app runs), else by app + exact title.
  // Frames are set twice, 0.4 s apart, for apps that resize in steps.
  function restore(path) {
    const data = load(path);
    const current = hs.window.allWindows();
    const used = new Set();
    const pairs = [];
    let missing = 0;
    const bid = c => (c.application ? c.application.bundleID : null);
    for (const s of data.windows) {
      // Window IDs can be reused after an app restarts: the ID only counts with the same app.
      let w = current.find(c => c.id === s.id && !used.has(c.id) && bid(c) === s.bundleID);
      if (!w) w = current.find(c => !used.has(c.id) && c.application && c.application.bundleID === s.bundleID && c.title === s.title);
      if (!w || !s.frame) { missing++; continue; }
      used.add(w.id);
      pairs.push([w, s]);
    }
    for (const [w, s] of pairs) {
      if (s.minimized) { if (!w.isMinimized) w.minimize(); continue; }
      if (w.isMinimized) w.unminimize();
      setFrame(w, s.frame);
    }
    hs.timer.doAfter(0.4, () => { for (const [w, s] of pairs) if (!s.minimized) setFrame(w, s.frame); });
    // Re-stack front-to-back: raise from the back so the saved front window ends on top.
    for (let i = pairs.length - 1; i >= 0; i--) { try { pairs[i][0].raise(); } catch (e) {} }
    return 'restored ' + pairs.length + ' windows, ' + missing + ' not found';
  }

  // Compare the current arrangement with a save: list windows more than 2 pt off.
  function diff(path) {
    const data = load(path);
    const off = [];
    for (const s of data.windows) {
      const w = hs.window.forID(s.id);
      if (!w || !s.frame || s.minimized) continue;
      const f = w.frame;
      if (Math.abs(f.x - s.frame.x) > 2 || Math.abs(f.y - s.frame.y) > 2 || Math.abs(f.w - s.frame.w) > 2 || Math.abs(f.h - s.frame.h) > 2)
        off.push({ id: s.id, app: s.app, saved: s.frame, now: { x: f.x, y: f.y, w: f.w, h: f.h } });
    }
    return off;
  }

  globalThis.devArrangement = { save, restore, diff, snapshot };
  return 'devArrangement ready';
})();
