// hs/desktop.js: moves a window to another desktop (Space) with the space-mover helper.
//
// macOS 27.3 lets no app move another app's window between Spaces, and Hammerspoon 2 dropped its call
// for it. The helper has the Dock carry the window along while it switches desktop. It is a program of
// its own because scripts can't call the Dock function it needs.
'use strict';

const A = require('../core/actions.js');

const DEFAULT_HELPER = '~/.local/bin/space-mover';

class DesktopMover {
  constructor(spoon) {
    this.spoon = spoon;
    this.pending = null;            // Promise<boolean> while a window is on its way; true: it arrived
    this.task = null;
  }

  helper() {
    const p = this.spoon.store.config.options.desktopHelper || DEFAULT_HELPER;
    return p.startsWith('~/') ? hs.fs.homeDirectory() + p.slice(1) : p;
  }

  move(id, action) {
    if (this.pending) return this.pending;
    const path = this.helper();
    if (!hs.fs.exists(path)) {
      this.spoon.ui.alert('Moving to another desktop needs the space-mover helper: see the README');
      return Promise.resolve(false);
    }
    // Keyboard mode takes ⌃← and ⌃→, which the helper presses.
    const km = this.spoon.keyboardMode;
    if (km && km.active) km.exit();
    const args = ['move', String(id), A.desktopTarget(action)];
    if (action.follow === false) args.push('--stay');
    let problem = '';
    const p = new Promise(resolve => {
      const done = (code, reason, launchError) => {
        this.task = null;
        this.pending = null;
        if (code !== 0 && !this.stopping) this.spoon.ui.alert(problem.trim().split('\n').pop() || (launchError ? 'space-mover could not start: ' + launchError : '') || 'The window could not be moved');
        this.stopping = false;
        resolve(code === 0);
      };
      try {
        this.task = hs.task.create(path, args, done, null, (stream, data) => { if (stream === 'stderr') problem += data; });
        this.task.start();
      } catch (e) { problem = e.message; Promise.resolve().then(() => done(-1)); }
    });
    this.pending = p;
    return p;
  }

  // The helper ends the Dock's drag when it is told to stop, so terminate it; never kill it.
  stop() {
    if (!this.task) return;
    this.stopping = true;
    try { this.task.terminate(); } catch (e) {}
  }
}

module.exports = { DesktopMover, DEFAULT_HELPER };
