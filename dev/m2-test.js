// dev/m2-test.js: milestone 2 on-screen checks (actions, chains, rules, revert, palette).
// Loaded into Hammerspoon with eval(); uses TextEdit test windows "Act A.txt" and "Act B.txt".
// Expected frames are computed here from the screen areas, independently of core/actions.js.
(function () {
  const W = () => windOhDev;
  const R = (x, y, w, h) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
  const win = t => hs.window.orderedWindows().find(w => w.application && w.application.bundleID === 'com.apple.TextEdit' && w.title === t);
  const fr = w => R(w.frame.x, w.frame.y, w.frame.w, w.frame.h);
  const near = (a, b, t) => ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) <= (t || 2));
  const screens = () => hs.screen.all();
  const big = () => screens().slice().sort((a, b) => b.frame.w * b.frame.h - a.frame.w * a.frame.h)[0];
  const areaOf = w => { const c = { x: w.frame.x + w.frame.w / 2, y: w.frame.y + w.frame.h / 2 }; return screens().find(s => c.x >= s.frame.x && c.x < s.frame.x + s.frame.w && c.y >= s.frame.y && c.y < s.frame.y + s.frame.h); };
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': ' + detail));
  // Direct moves wait out any pending second set (0.4 s) from the previous action.
  const put = (w, r) => new Promise(res => hs.timer.doAfter(0.45, () => { w.moveAndResize(new HSRect(r.x, r.y, r.w, r.h), 0); res(); }));
  const sleep = s => new Promise(res => hs.timer.doAfter(s, res));
  const run = (name, w) => W().actions.run(name, w.id);

  async function main() {
    const a = win('Act A.txt'), b = win('Act B.txt');
    if (!a || !b) return 'missing test windows';
    const s = big().frame;
    const start = R(s.x + s.w * 0.3, s.y + s.h * 0.3, 700, 500);
    put(a, start); await put(b, R(s.x + 100, s.y + 100, 600, 400)); await sleep(0.5);

    // Grid actions.
    const grid = {
      'Fill Screen': R(s.x, s.y, s.w, s.h),
      'Left Half': R(s.x, s.y, s.w / 2, s.h), 'Right Half': R(s.x + s.w / 2, s.y, s.w / 2, s.h),
      'Top Half': R(s.x, s.y, s.w, s.h / 2), 'Bottom Half': R(s.x, s.y + s.h / 2, s.w, s.h / 2),
      'Top Left Quarter': R(s.x, s.y, s.w / 2, s.h / 2), 'Bottom Right Quarter': R(s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2),
    };
    for (const [name, exp] of Object.entries(grid)) { run(name, a); await sleep(0.3); check(name, near(fr(a), exp), JSON.stringify(fr(a)) + ' != ' + JSON.stringify(exp)); }

    // Centre, two modes, keeping the size.
    await put(a, R(s.x + 50, s.y + 60, 800, 600)); await sleep(0.3);
    run('Center', a); await sleep(0.3);
    check('Center (actual)', near(fr(a), R(s.x + (s.w - 800) / 2, s.y + (s.h - 600) / 2, 800, 600)), JSON.stringify(fr(a)));
    run('Center (macOS)', a); await sleep(0.3);
    check('Center (macOS): a third of the free space above', near(fr(a), R(s.x + (s.w - 800) / 2, s.y + (s.h - 600) / 3, 800, 600)), JSON.stringify(fr(a)));

    // Resize from the centre, macOS placement, % sizes.
    run('Comfortable Size', a); await sleep(0.3);
    const cw = s.w * 0.6, ch = s.h * 0.75;
    check('Comfortable Size', near(fr(a), R(s.x + (s.w - cw) / 2, s.y + (s.h - ch) / 3, cw, ch)), JSON.stringify(fr(a)));

    // Grow and shrink around the centre by 80 pt in total.
    await put(a, R(s.x + 400, s.y + 300, 800, 600)); await sleep(0.3);
    run('Grow', a); await sleep(0.3);
    check('Grow', near(fr(a), R(s.x + 360, s.y + 260, 880, 680)), JSON.stringify(fr(a)));
    run('Shrink', a); await sleep(0.3);
    check('Shrink', near(fr(a), R(s.x + 400, s.y + 300, 800, 600)), JSON.stringify(fr(a)));
    await put(a, R(s.x, s.y, 300, 300)); await sleep(0.3);
    run('Grow', a); await sleep(0.3);
    check('Grow stays on screen at the corner', fr(a).x >= s.x && fr(a).y >= s.y, JSON.stringify(fr(a)));

    // Next display, proportional, through every display and back.
    await put(a, R(s.x + s.w * 0.25, s.y + s.h * 0.25, s.w * 0.5, s.h * 0.5)); await sleep(0.3);
    const seen = [areaOf(a).uuid];
    for (let i = 0; i < screens().length; i++) { run('Next Display', a); await sleep(0.6); seen.push(areaOf(a).uuid); }
    check('Next Display visits every display and loops back', new Set(seen.slice(0, -1)).size === screens().length && seen[seen.length - 1] === seen[0], JSON.stringify(seen.map(u => screens().find(x => x.uuid === u).name)));
    const sa = areaOf(a).frame;
    check('Next Display keeps proportions', near(fr(a), R(sa.x + sa.w * 0.25, sa.y + sa.h * 0.25, sa.w * 0.5, sa.h * 0.5), 3), JSON.stringify(fr(a)));

    // Revert goes back to before windOh first moved the window.
    W().actions.originals.delete(a.id); await sleep(0.5);
    const before = R(s.x + 123, s.y + 145, 640, 480);
    await put(a, before); await sleep(0.3);
    run('Left Half', a); await sleep(0.3); run('Center', a); await sleep(0.3); run('Grow', a); await sleep(0.3);
    run('Revert', a); await sleep(0.6);
    check('Revert after three actions', near(fr(a), before), JSON.stringify(fr(a)));

    // Undo (⌃⌥⌘Z) undoes the last action.
    run('Right Half', a); await sleep(0.3);
    W().engine.undoLast(); await sleep(0.6);
    check('Undo the last action', near(fr(a), before), JSON.stringify(fr(a)));

    // Thirds: a chain that loops per window.
    W().actions.cursor = new (W().actions.cursor.constructor)();
    const third = i => R(s.x + i * s.w / 3, s.y, s.w / 3, s.h);
    await put(b, R(s.x + 100, s.y + 100, 600, 400)); await sleep(0.3);
    run('Thirds', a); await sleep(0.3); const a1 = fr(a);
    run('Thirds', a); await sleep(0.3); const a2 = fr(a);
    run('Thirds', b); await sleep(0.3); const b1 = fr(b);
    check('Thirds loops through steps for one window', near(a1, third(0)) && near(a2, third(1)), JSON.stringify([a1, a2]));
    check('Thirds starts again for another window', near(b1, third(0)), JSON.stringify(b1));

    // A "together" chain: both steps at once.
    W().store.edit(c => { c.actions = c.actions.filter(x => x.name !== 'Test All'); c.actions.push({ name: 'Test All', type: 'chain', mode: 'together', steps: [{ ref: 'Left Half' }, { ref: 'Shrink' }] }); });
    run('Test All', a); await sleep(0.4);
    check('Together chain', near(fr(a), R(s.x, s.y + 40, s.w / 2 - 80, s.h - 80)) || near(fr(a), R(s.x + 40, s.y + 40, s.w / 2 - 80, s.h - 80)), JSON.stringify(fr(a)));

    // Settings files from up to v0.5.2 use the old mode names.
    W().store.edit(c => { c.actions = c.actions.filter(x => x.name !== 'Test Old'); c.actions.push({ name: 'Test Old', type: 'chain', mode: 'loopPerWindow', steps: [{ ref: 'Left Half' }, { ref: 'Right Half' }] }); });
    run('Test Old', a); await sleep(0.4); const o1 = fr(a);
    run('Test Old', a); await sleep(0.4); const o2 = fr(a);
    check('Old chain mode name still steps', near(o1, R(s.x, s.y, s.w / 2, s.h)) && near(o2, R(s.x + s.w / 2, s.y, s.w / 2, s.h)), JSON.stringify([o1, o2]));

    return results;
  }

  globalThis.m2 = { main, win, fr, near, big, put, sleep, results, check, R };
  return 'm2 ready';
})();
