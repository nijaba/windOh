// dev/desktop-test.js: on-screen checks of the "desktop" actions. Loaded by the init.js that
// dev/desktop-test.sh writes, which sets globalThis.T = {windOh, helper, win, sibling, log}.
// Needs desktops 1 to 3, with 1 visible.
(function () {
  const W = T.windOh, lines = [], alerts = [];
  let pass = 0, fail = 0;
  const say = s => { lines.push(s); hs.fs.write(T.log, lines.join('\n') + '\n'); };
  const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; say((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(want))); return ok; };
  const sleep = s => new Promise(r => hs.timer.doAfter(s, r));
  const helper = (...args) => new Promise(r => { let out = ''; hs.task.create(T.helper, args, code => r({ code, out }), null, (s, d) => { out += d; }).start(); });
  const where = async id => (await helper('where', String(id))).out.trim();
  const visible = async () => ((await helper('list')).out.match(/^\*.*desktop (\d+)/m) || [])[1];
  const frame = () => { const f = hs.window.forID(T.win).frame; return { x: f.x, y: f.y, w: f.w, h: f.h }; };
  const near = (a, b) => Math.abs(a - b) <= 12;
  const alertFn = W.ui.alert.bind(W.ui);
  W.ui.alert = (t, ...r) => { alerts.push(String(t)); return alertFn(t, ...r); };
  // Like a hotkey: acts on the focused window.
  const press = async name => {
    const w = hs.window.forID(T.win); if (w) w.focus();
    await sleep(0.4);
    say('> ' + name + ' (from desktop ' + (await visible()) + ')');
    const r = W.handleURL({ action: 'run', name });
    if (W.actions.desktops.pending) await W.actions.desktops.pending;
    await sleep(0.8);
    return r;
  };
  const at = async (name, win, vis) => { check(name + ': window on ' + win, await where(T.win), String(win)); check(name + ': desktop ' + vis + ' showing', await visible(), String(vis)); };
  const home = async () => { if ((await where(T.win)) !== '1' || (await visible()) !== '1') { say('> (test brings the window back to 1)'); await helper('move', String(T.win), '1'); await sleep(0.5); } };

  async function all() {
    check('starts on desktop 1', [await where(T.win), await visible()], ['1', '1']);
    await press('To Next'); await at('To Next', 2, 2);
    await press('To Previous'); await at('To Previous', 1, 1);
    alerts.length = 0;
    await press('To Previous'); await at('No desktop on that side', 1, 1);
    check('It says why', alerts, ['No desktop on that side.']);
    await press('Go to 3'); await at('Go to 3', 3, 3);
    await press('To Previous'); await at('One step back', 2, 2);
    await home();
    await press('Send to 3'); await at('Send to 3', 3, 1);
    await home(); await at('Fetched', 1, 1);

    const s = hs.screen.primary().frame;
    await press('Next, then Left Half'); await sleep(0.6); await at('Chain', 2, 2);
    const f = frame();
    check('Chain: left half after arriving', [near(f.x, s.x), near(f.w, s.w / 2)], [true, true]) || say('  frame ' + JSON.stringify(f));
    await home();

    say('> from keyboard mode');
    hs.window.forID(T.win).focus(); await sleep(0.4);
    check('Keyboard mode starts', [W.keyboardMode.enter(), W.keyboardMode.active], [true, true]); await sleep(0.4);
    W.actions.run('To Next', T.win);
    check('Keyboard mode ended, and cannot start now', [W.keyboardMode.active, W.keyboardMode.enter()], [false, false]);
    check('Undo waits', W.engine.undoLast(), false);
    await W.actions.desktops.pending; await sleep(0.8); await at('From keyboard mode', 2, 2);
    await home();

    say('> two presses at once');
    hs.window.forID(T.win).focus(); await sleep(0.4);
    W.handleURL({ action: 'run', name: 'To Next' });
    check('Second press is ignored', W.handleURL({ action: 'run', name: 'To Next' }), false);
    await W.actions.desktops.pending; await sleep(0.8); await at('Two presses', 2, 2);
    await home();

    say('> emergency stop during a move');
    W.handleURL({ action: 'run', name: 'Go to 3' }); const p = W.actions.desktops.pending;
    await sleep(0.2); W.stop();
    check('The move ends', await Promise.race([p.then(() => 'ended'), sleep(3).then(() => 'still running')]), 'ended');
    await sleep(1); say('  window on ' + (await where(T.win)) + ', desktop ' + (await visible()) + ' showing');
    await home(); await at('Moves work after a stop', 1, 1);
    check('The other window never moved', await where(T.sibling), '1');
  }
  return all().catch(e => { fail++; say('FAIL stopped by an error: ' + (e && e.message || e)); })
    .then(() => { say('RESULT: ' + pass + ' passed, ' + fail + ' failed'); say('DONE'); });
})();
