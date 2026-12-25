// hs/desktop.js: moves windows to other desktops (Spaces) with the space-mover helper.
//
// macOS 27.3 lets no app move another app's window between Spaces, and Hammerspoon 2 dropped its call
// for it. The helper has the Dock carry the window along while it switches desktop. It is a program of
// its own because scripts can't call the Dock function it needs.
'use strict';

const A = require('../core/actions.js');
const C = require('../core/config.js');
const S = require('../core/sort.js');
const sys = require('./system.js');

const NOT_ALLOWED = 4;               // the helper's exit code when a permission or shortcut is missing
const DEFAULT_HELPER = '~/.local/bin/space-mover';

class DesktopMover {
  constructor(spoon) {
    this.spoon = spoon;
    this.pending = null;            // Promise<boolean> while windows are on their way; true: they arrived
    this.task = null;
  }

  helper() {
    const p = this.spoon.store.config.options.desktopHelper || DEFAULT_HELPER;
    return p.startsWith('~/') ? hs.fs.homeDirectory() + p.slice(1) : p;
  }

  // Whether a move can start. Also ends keyboard mode, which takes ⌃← and ⌃→: the helper presses them.
  ready() {
    if (!hs.fs.exists(this.helper())) {
      this.spoon.ui.alert('Moving to another desktop needs the space-mover helper: see the README');
      return false;
    }
    const km = this.spoon.keyboardMode;
    if (km && km.active) km.exit();
    return true;
  }

  // One run of the helper. Resolves to {ok, code, reason}.
  run(id, target, stay) {
    const args = ['move', String(id), target];
    if (stay) args.push('--stay');
    let problem = '';
    return new Promise(resolve => {
      const done = (code, reason, launchError) => {
        this.task = null;
        resolve({ ok: code === 0, code, reason: problem.trim().split('\n').pop() || (launchError ? 'space-mover could not start: ' + launchError : '') || 'The window could not be moved' });
      };
      try {
        this.task = hs.task.create(this.helper(), args, done, null, (stream, data) => { if (stream === 'stderr') problem += data; });
        this.task.start();
      } catch (e) { problem = e.message; Promise.resolve().then(() => done(-1)); }
    });
  }

  // Holds `pending` until the work is done, whatever happens in it.
  hold(work) {
    this.stopping = false;
    const p = work.catch(e => { console.log('[windOh] ' + (e && e.message || e)); return false; })
      .then(ok => { if (this.pending === p) this.pending = null; return ok; });
    this.pending = p;
    return p;
  }

  move(id, action) {
    if (this.pending) return this.pending;
    if (!this.ready()) return Promise.resolve(false);
    return this.hold(this.run(id, A.desktopTarget(action), action.follow === false).then(r => {
      if (!r.ok && !this.stopping) this.spoon.ui.alert(r.reason);
      return r.ok;
    }));
  }

  // Moves the windows of a layout to the desktops set in it, one at a time, then comes back to the
  // desktop you were on. Resolves to true when nothing was left out.
  sort(name) {
    if (this.pending) return this.pending;
    const say = text => { this.spoon.ui.alert(text); return Promise.resolve(false); };
    const layout = C.findLayout(this.spoon.store.config, name);
    if (!layout) return say('No layout called "' + name + '"');
    if (!S.hasDesktops(layout)) return say('"' + name + '" has no desktops yet: set them in Settings, Layouts');
    const desktops = sys.desktops();
    if (!desktops.length) return say('Can\'t read the desktops on this macOS');
    const plan = S.planSort(layout, sys.windowsOnDesktops(), desktops);
    if (!plan.moves.length) { say(S.sortReport(plan, 0, [])); return Promise.resolve(!plan.elsewhere.length); }
    if (!this.ready()) return Promise.resolve(false);
    return this.hold(this.sortAll(plan, desktops.filter(d => d.current), sys.focusedId()));
  }

  async sortAll(plan, showing, focused) {
    const problems = [];
    let moved = 0;
    for (const m of plan.moves) {
      const r = await this.run(m.id, String(m.to));
      if (this.stopping) return false;
      if (r.ok) { moved++; continue; }
      problems.push({ app: m.app, reason: r.reason });
      if (r.code === NOT_ALLOWED) break;          // the next ones would fail too
    }
    for (const d of showing) {
      if (this.stopping) return false;
      if (d.space.isCurrent) continue;
      try { await d.space.goto(); } catch (e) { console.log('[windOh] ' + (e && e.message || e)); }
    }
    if (this.stopping) return false;
    sys.focusIfShowing(focused);
    this.spoon.ui.alert(S.sortReport(plan, moved, problems));
    return !problems.length && !plan.elsewhere.length;
  }

  // The helper ends the Dock's drag when it is told to stop, so terminate it; never kill it.
  stop() {
    if (!this.pending) return;
    this.stopping = true;
    if (this.task) try { this.task.terminate(); } catch (e) {}
  }
}

module.exports = { DesktopMover, DEFAULT_HELPER };
