// dev/m3-test.js: milestone 3 on-screen checks (keyboard mode), driven by real keystrokes.
// Needs dev/m2-test.js loaded first (helpers) and TextEdit test windows "Act A.txt", "Act B.txt".
(function () {
  const HY = ['ctrl', 'alt', 'cmd'];
  const W = () => windOhDev;
  const km = () => windOhDev.keyboardMode;
  const { win, fr, near, big, R } = m2;
  const sleep = s => new Promise(res => hs.timer.doAfter(s, res));
  const key = async (mods, k, wait) => { hs.eventtap.keyStroke(mods, k); await sleep(wait || 0.35); };
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': ' + detail));
  const put = async (w, r) => { await sleep(0.45); w.moveAndResize(new HSRect(r.x, r.y, r.w, r.h), 0); await sleep(0.3); };

  async function main() {
    const a = win('Act A.txt'), b = win('Act B.txt');
    if (!a || !b) return ['FAIL missing test windows'];
    const s = big().frame;
    const start = R(s.x + 400, s.y + 300, 800, 600);
    await put(a, start); a.focus(); await sleep(0.5);

    await key(HY, 'space', 0.5);
    check('⌃⌥⌘Space starts keyboard mode on the active window', km().active && km().winId === a.id && !!km().ring, 'active=' + km().active);
    check('cheat sheet shown', !!km().sheet, 'no sheet');
    const img = km().sheet && km().sheet.imageFromCanvas(); if (img) img.saveToFile(globalThis.__repo + '/docs/images/m3-cheatsheet.png');
    const badge = km().ring && km().ring.imageFromCanvas(); if (badge) badge.saveToFile('/private/tmp/claude-502/s/895397167140/scratchpad/m3-ring.png');

    await key([], 'right');
    check('→ moves 50 pt', near(fr(a), R(start.x + 50, start.y, 800, 600)), JSON.stringify(fr(a)));
    await key(['shift'], 'right');
    check('⇧→ moves 1 pt', near(fr(a), R(start.x + 51, start.y, 800, 600), 0.5), JSON.stringify(fr(a)));
    await key([], 'l');
    check('L (vim) moves right', near(fr(a), R(start.x + 101, start.y, 800, 600), 0.5), JSON.stringify(fr(a)));
    await key([], 'j');
    check('J (vim) moves down', near(fr(a), R(start.x + 101, start.y + 50, 800, 600), 0.5), JSON.stringify(fr(a)));
    check('still in keyboard mode after keys', km().active, 'ended');
    check('ring follows the window', km().drawnFrame && near(km().drawnFrame, fr(a)), JSON.stringify(km().drawnFrame));

    await key(['cmd'], 'left', 0.6);
    check('⌘← left half', near(fr(a), R(s.x, s.y, s.w / 2, s.h)), JSON.stringify(fr(a)));
    await key(['cmd'], 'up', 0.6);
    check('⌘↑ from the left half: top-left quarter', near(fr(a), R(s.x, s.y, s.w / 2, s.h / 2)), JSON.stringify(fr(a)));
    await key(['cmd'], 'right', 0.6);
    check('⌘→ right half', near(fr(a), R(s.x + s.w / 2, s.y, s.w / 2, s.h)), JSON.stringify(fr(a)));
    await key(['alt'], 'left', 0.6);
    check('⌥← grows left by 50', near(fr(a), R(s.x + s.w / 2 - 50, s.y, s.w / 2 + 50, s.h)), JSON.stringify(fr(a)));
    await key(['alt', 'shift'], 'left', 0.6);
    check('⌥⇧← shrinks back', near(fr(a), R(s.x + s.w / 2, s.y, s.w / 2, s.h)), JSON.stringify(fr(a)));
    await key(['alt', 'cmd'], 'down', 0.6);
    check('⌥⌘↓ to the bottom edge (already there: no change)', near(fr(a), R(s.x + s.w / 2, s.y, s.w / 2, s.h)), JSON.stringify(fr(a)));

    // Ctrl+arrow: to the display that way. Where the big display has a neighbour on the right.
    const scr = hs.screen.all();
    const east = scr.filter(x => x.frame.x >= s.x + s.w - 1);
    if (east.length) {
      await key(['ctrl'], 'right', 0.8);
      const on = scr.find(x => { const f = fr(a), c = { x: f.x + f.w / 2, y: f.y + f.h / 2 }; return c.x >= x.frame.x && c.x < x.frame.x + x.frame.w && c.y >= x.frame.y && c.y < x.frame.y + x.frame.h; });
      check('⌃→ moves to the display on the right', on && on.frame.x >= s.x + s.w - 1, JSON.stringify(fr(a)));
      await key(['ctrl'], 'left', 0.8);
      check('⌃← comes back, proportionally', near(fr(a), R(s.x + s.w / 2, s.y, s.w / 2, s.h), 3), JSON.stringify(fr(a)));
    }

    await key([], 'return', 0.6);
    check('Return: Fill Screen', near(fr(a), R(s.x, s.y, s.w, s.h)), JSON.stringify(fr(a)));
    await key(['cmd'], 'left', 0.6);
    await key([], 'tab', 0.6);
    check('Tab: Center', near(fr(a), R(s.x + s.w / 4, s.y, s.w / 2, s.h)), JSON.stringify(fr(a)));
    await key([], 'n', 0.8);
    check('N (an action key) runs Next Display', !near(fr(a), R(s.x + s.w / 4, s.y, s.w / 2, s.h)), JSON.stringify(fr(a)));
    await key([], 'escape', 0.4);
    check('Esc ends keyboard mode', !km().active && !km().ring && !km().tap, 'active=' + km().active);

    // One undo step for a whole session.
    await put(a, start); a.focus(); await sleep(0.4);
    await key(HY, 'space', 0.5);
    await key([], 'right'); await key([], 'right'); await key([], 'down');
    await key([], 'escape');
    W().engine.undoLast(); await sleep(0.7);
    check('one undo takes back the whole session', near(fr(a), start), JSON.stringify(fr(a)));

    // ? hides and shows the cheat sheet; an unused key ends the mode.
    a.focus(); await sleep(0.3);
    await key(HY, 'space', 0.5);
    await key(['shift'], '/');
    check('? hides the cheat sheet', km().active && !km().sheet, 'sheet=' + !!km().sheet);
    await key(['shift'], '/');
    check('? shows it again', !!km().sheet, 'no sheet');
    await key([], 'q', 0.4);
    check('an unused key (Q) ends keyboard mode', !km().active, 'still active');

    // Another window coming to the front ends it.
    a.focus(); await sleep(0.3);
    await key(HY, 'space', 0.5);
    b.focus(); await sleep(0.7);
    check('focus on another window ends it', !km().active, 'still active');

    // ⌃⌥⌘Space again ends it.
    a.focus(); await sleep(0.3);
    await key(HY, 'space', 0.5);
    await key(HY, 'space', 0.5);
    check('⌃⌥⌘Space again ends it', !km().active, 'still active');

    // Timeout.
    W().store.edit(c => { c.keyboard = Object.assign({}, c.keyboard, { timeoutSeconds: 1 }); });
    a.focus(); await sleep(0.3);
    await key(HY, 'space', 0.5);
    await sleep(1.4);
    check('ends after the timeout (1 s)', !km().active, 'still active');
    W().store.edit(c => { delete c.keyboard.timeoutSeconds; });

    // A click ends it (clicking the test window's title bar).
    a.focus(); await sleep(0.3);
    await key(HY, 'space', 0.5);
    const f = fr(a);
    hs.eventtap.leftClick(f.x + f.w / 2, f.y + 10); await sleep(0.5);
    check('a click ends it', !km().active, 'still active');

    // The palette and keyboard mode never show together.
    a.focus(); await sleep(0.3);
    await key(HY, 'space', 0.5);
    W().palette.open(); await sleep(0.3);
    check('opening the palette ends keyboard mode', !km().active && W().palette.isOpen, 'km=' + km().active + ' palette=' + W().palette.isOpen + ' front=' + JSON.stringify((hs.window.focusedWindow() || {}).title));
    W().palette.close();

    // Holding a key down: an action key runs once; an arrow repeats.
    const post = (k, down) => hs.eventtap.makeKeyEvent(k, down, []).post();
    await put(a, R(s.x + 400, s.y + 300, 800, 600)); a.focus(); await sleep(0.4);
    await key(HY, 'space', 0.5);
    const onBig = () => { const f = fr(a); return f.x >= s.x && f.x < s.x + s.w; };
    post('n', true); await sleep(0.3); post('n', true); await sleep(0.3); post('n', true); await sleep(0.3); post('n', false); await sleep(0.6);
    check('holding N runs Next Display once', !onBig() && km().active, JSON.stringify(fr(a)) + ' km=' + km().active);
    await key([], 'escape');
    await put(a, R(s.x + 400, s.y + 300, 800, 600)); a.focus(); await sleep(0.4);
    await key(HY, 'space', 0.5);
    for (let i = 0; i < 4; i++) { post('right', true); await sleep(0.15); }
    post('right', false); await sleep(0.6);
    check('holding → keeps moving', fr(a).x >= s.x + 400 + 150, JSON.stringify(fr(a)));
    await key([], 'escape');

    return results;
  }

  globalThis.m3 = { main, results };
  return 'm3 ready';
})();
