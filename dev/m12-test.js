// dev/m12-test.js: on-screen check of Autozoom, against the dev build. Run by dev/test-windows.sh, which opens three
// locked TextEdit windows, "windOh sort one", "two" and "three". Autozoom is limited to those three here, so that no
// window of the owner is resized.
(function () {
  const W = windOhDev, z = W.autozoom, lines = [];
  const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); lines.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(want))); };
  const sleep = s => new Promise(r => hs.timer.doAfter(s, r));
  const wins = () => ['one', 'two', 'three'].map(n => hs.window.allWindows().find(w => (w.title || '').startsWith('windOh sort ' + n)));
  const fr = w => { const f = w.frame; return [f.x, f.y, f.w, f.h].map(Math.round); };
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 3);
  const area = () => hs.screen.primary().frame;
  const front = async w => { w.focus(); await sleep(1.1); };
  async function all() {
    const [a, b, c] = wins(), ids = [a.id, b.id, c.id];
    const f0 = area(), others = new Map(hs.window.orderedWindows().filter(w => !ids.includes(w.id)).map(w => [w.id, String(fr(w))]));
    [a, b, c].forEach((w, i) => w.moveAndResize(new HSRect(f0.x + 60 + 40 * i, f0.y + 60 + 40 * i, 500, 300), 0));
    await sleep(1); a.focus(); await sleep(0.5);
    const before = [a, b, c].map(fr), real = z.windows.bind(z);
    z.windows = () => real().filter(w => ids.includes(w.id));
    W.actions.run({ name: 'Autozoom', type: 'autozoom', width: 1200, gap: 8 }); await sleep(1.2);
    const tiles = [a, b, c].map(fr);
    check('on: three equal tiles', [z.on, new Set(tiles.map(t => t[2] + 'x' + t[3])).size, new Set(tiles.map(t => t[0] + ',' + t[1])).size], [true, 1, 3]);
    lines.push('  tiles ' + JSON.stringify(tiles));
    const big = w => { const f = fr(w); return Math.abs(f[2] - Math.min(1200, f0.w)) <= 3 && Math.abs(f[3] - f0.h) <= 25; };
    await front(b); check('b grows', [big(a), big(b), big(c)], [false, true, false]);
    lines.push('  b ' + fr(b) + ' on ' + f0.w + 'x' + f0.h);
    const t = Date.now(); c.focus(); let ms = null;
    for (let i = 0; i < 60; i++) { await sleep(0.02); if (big(c)) { ms = Date.now() - t; break; } }
    lines.push('  c was big after ' + ms + ' ms'); await sleep(0.8);
    check('c grows, b is back at its tile', [big(c), near(fr(b), tiles[1])], [true, true]);
    check('the keys show all tiles', z.escape(), true); await sleep(1.2);
    check('all at their tiles, none active', [[a, b, c].every((w, i) => near(fr(w), tiles[i])), ids.includes((hs.window.focusedWindow() || {}).id)], [true, false]);
    await front(c); check('the same window grows again', big(c), true);
    check('nothing is remembered as an arrangement', W.engine.held, true);
    const go = d => W.actions.run({ name: d, type: 'autozoom', go: d }), who = () => [a, b, c].findIndex(w => w.id === (hs.window.focusedWindow() || {}).id);
    const at = () => [z.tile.has(z.zoomedId) ? [a, b, c].findIndex(w => w.id === z.zoomedId) : null, who()];
    const seq = [...z.tile.keys()].map(id => [a, b, c].findIndex(w => w.id === id)), here = seq.indexOf(2);
    go('next'); await sleep(1.2); check('next: active and big', [at(), big([a, b, c][seq[(here + 1) % 3]])], [Array(2).fill(seq[(here + 1) % 3]), true]);
    go('previous'); await sleep(1.2); check('previous: back again', [at(), big(c)], [[2, 2], true]);
    go('next'); go('next'); await sleep(1.4); check('two quick presses', at(), Array(2).fill(seq[(here + 2) % 3]));
    z.escape(); await sleep(1.2); z.lastPress = 0; go('next'); await sleep(1.4); check('next from all tiles: the first', at(), Array(2).fill(seq[0]));
    z.widths = [{ app: 'TextEdit', width: 900 }]; go('next'); await sleep(1.2); check('its own width', Math.abs(fr([a, b, c][seq[1]])[2] - 900) <= 3, true);
    W.actions.run({ name: 'Autozoom', type: 'autozoom' }); await sleep(0.8);
    check('off: all back where they were', [a, b, c].map((w, i) => near(fr(w), before[i])), [true, true, true]);
    W.actions.run({ name: 'Autozoom', type: 'autozoom' }); await sleep(1); await front(a);
    z.lastPress = 0; const first = z.escape(), second = z.escape();
    check('twice stops windOh', [first, second], [true, false]);
    W.stop(); await sleep(0.8);
    check('the stop puts them back too', [a, b, c].map((w, i) => near(fr(w), before[i])), [true, true, true]);
    const now = new Map(hs.window.orderedWindows().map(w => [w.id, String(fr(w))]));
    check('no other window moved', [...others].filter(([id, f]) => now.has(id) && now.get(id) !== f).length, 0);
  }
  globalThis.m12 = { lines, done: false };
  all().catch(e => lines.push('FAIL error: ' + (e && e.message || e))).then(() => { z.stop(); m12.done = true; });
})();
