// dev/m11-test.js: on-screen check of sorting into desktops, against the dev build. Run by dev/test-windows.sh, which
// opens three locked TextEdit windows, "windOh sort one", "two" and "three". Needs desktops 1 to 3 on the main
// display, with 1 showing. The test layout lives in memory only, and matches no window but those three.
(function () {
  const W = windOhDev, sys = () => W.actions.desktops, lines = [];
  const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); lines.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(want))); };
  const sleep = s => new Promise(r => hs.timer.doAfter(s, r));
  const said = []; const alert = W.ui.alert.bind(W.ui); W.ui.alert = t => { said.push(t); alert(t); };
  const wins = () => ['one', 'two', 'three'].map(n => hs.window.allWindows().find(w => (w.title || '').startsWith('windOh sort ' + n)));
  const on = () => wins().map(w => (w ? Number(w.spaces[0].desktopNumber) : null));
  const others = ids => new Map(hs.window.allWindows().filter(w => !ids.includes(w.id)).map(w => [w.id, String(w.spaces.map(s => s.id))]));
  const showing = () => Number(hs.screen.allSpaces().find(s => s.isCurrent && s.screen.uuid === hs.screen.primary().uuid).desktopNumber);
  const layout = to => ({ name: 'Sort test', displays: [], windows: ['one', 'two', 'three'].map((n, i) => Object.assign({ bundleID: 'com.apple.TextEdit', app: 'TextEdit', title: 'windOh sort ' + n + '.txt', frac: { x: 0, y: 0, w: 1, h: 1 } }, { desktop: to[i] })) });
  async function sort(to) {
    W.store.config.layouts = W.store.config.layouts.filter(l => l.name !== 'Sort test').concat(layout(to));
    said.length = 0; const t = Date.now();
    W.actions.run({ name: 'Sort', type: 'sort', layout: 'Sort test' });
    if (sys().pending) await sys().pending;
    const took = Date.now() - t; await sleep(1);
    lines.push('  ' + took + ' ms, said: ' + said.join(' | '));
  }
  async function all() {
    // TextEdit may open them on another display, which has desktops of its own.
    const f0 = hs.screen.primary().frame;
    wins().forEach((w, i) => w.moveAndResize(new HSRect(f0.x + 60 + 40 * i, f0.y + 60 + 40 * i, 500, 300), 0));
    await sleep(1.5);
    check('starts on desktop 1', [on(), showing()], [[1, 1, 1], 1]);
    const ids = wins().map(w => w.id), before = others(ids), front = hs.window.focusedWindow(), frontId = front && front.id;
    await sort([3, 2, 1]); check('sorted, and back on 1', [on(), showing()], [[3, 2, 1], 1]);
    const f = hs.window.focusedWindow(); check('the same window is active', f && f.id, frontId);
    await sort([3, 2, 1]); check('again: nothing moves', [on(), said], [[3, 2, 1], ['Every window is already on its desktop']]);
    await sort([1, 1, 1]); check('gathered on 1', [on(), showing()], [[1, 1, 1], 1]);
    await sort([99, 1, 1]); check('no such desktop', [on(), said], [[1, 1, 1], ['0 windows moved. Not moved: TextEdit, no desktop 99 on its display']]);
    W.store.config.layouts = W.store.config.layouts.filter(l => l.name !== 'Sort test').concat(layout([3, 3, 3]));
    W.actions.run({ name: 'Sort', type: 'sort', layout: 'Sort test' }); const p = sys().pending;
    await sleep(0.3); W.actions.stop();
    check('a stop ends the sort', await Promise.race([p, sleep(4).then(() => 'still running')]), false);
    await sleep(1); check('at most one window moved', on().filter(d => d !== 1).length <= 1, true);
    W.actions.start(); lines.push('  after the stop: windows on ' + on() + ', desktop ' + showing() + ' showing');
    await sort([1, 1, 1]);
    if (showing() !== 1) await hs.screen.allSpaces().find(s => Number(s.desktopNumber) === 1).goto();
    check('back at the start', [on(), showing()], [[1, 1, 1], 1]);
    const after = others(ids);
    check('no other window changed desktop', [...before].filter(([id, d]) => after.has(id) && after.get(id) !== d), []);
  }
  globalThis.m11 = { lines, done: false };
  all().catch(e => lines.push('FAIL error: ' + (e && e.message || e))).then(() => { W.ui.alert = alert; m11.done = true; });
})();
