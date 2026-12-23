// dev/m4-test.js: milestone 4 on-screen checks (hover move and resize).
// Needs dev/m2-test.js loaded first (helpers) and TextEdit test windows "Act A.txt", "Act B.txt".
// Real pointer events are posted; the modifier keys are fed straight to hover.onFlags, since a
// script can't hold keys down (the 2 s "keys let go?" check is paused meanwhile).
(function () {
  const W = () => windOhDev;
  const hv = () => windOhDev.hover;
  const { win, fr, near, big, R } = m2;
  const sleep = s => new Promise(res => hs.timer.doAfter(s, res));
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': ' + detail));
  const put = async (w, r) => { await sleep(0.45); w.moveAndResize(new HSRect(r.x, r.y, r.w, r.h), 0); await sleep(0.3); };
  const T = hs.eventtap.eventTypes;
  const point = p => { hs.mouse.setAbsolutePosition(p.x, p.y); };
  // Glide the pointer by (dx, dy) in n posted mouseMoved events.
  const glide = async (from, dx, dy, n) => {
    for (let i = 1; i <= n; i++) {
      hs.eventtap.makeMouseEvent(T.mouseMoved, from.x + dx * i / n, from.y + dy * i / n, 0).post();
      await sleep(0.02);
    }
    await sleep(0.15);
  };
  const setHover = h => { W().store.config.hover = h; };
  const keys = async f => { hv().onFlags(f); await sleep(0.12); };
  const undoTop = () => { const e = W().engine.undo.peek(); return e ? e.label : null; };

  async function main() {
    const a = win('Act A.txt'), b = win('Act B.txt');
    if (!a || !b) return ['FAIL missing test windows'];
    const s = big().frame;
    const start = R(s.x + 600, s.y + Math.min(400, s.h - 760), 800, 600);   // room to grow on a 1080 pt display
    await put(b, R(s.x + 1700, s.y + 400, 600, 500));
    await put(a, start); a.focus(); await sleep(0.5);
    const savedHover = W().store.config.hover;
    setHover({});
    check('hover watches the modifier keys after start', !!hv().flagsTap && hv().flagsTap.isEnabled(), 'no tap');
    if (hv().watch) { hv().watch.stop(); hv().watch = null; }

    // Real modifier events, if the system lets a script post them.
    point({ x: start.x + 400, y: start.y + 300 });
    hs.eventtap.makeKeyEvent('ctrl', true, ['ctrl']).post(); hs.eventtap.makeKeyEvent('alt', true, ['ctrl', 'alt']).post();
    await sleep(0.3);
    const realMode = hv().mode;
    hs.eventtap.makeKeyEvent('alt', false, ['ctrl']).post(); hs.eventtap.makeKeyEvent('ctrl', false, []).post();
    await sleep(0.3);
    results.push('INFO posted ⌃⌥ key events give mode: ' + realMode + ', after release: ' + hv().mode);
    hv().end(false);

    // Move.
    const p0 = { x: start.x + 400, y: start.y + 300 };
    point(p0); await sleep(0.1);
    await keys(['ctrl', 'alt']);
    check('⌃⌥ starts hover move on the window under the pointer', hv().mode === 'move' && hv().win && hv().win.id === a.id, 'mode=' + hv().mode + ' win=' + (hv().win && hv().win.id));
    await glide(p0, 200, 100, 12);
    check('the window follows the pointer while ⌃⌥ is held (live)', near(fr(a), R(start.x + 200, start.y + 100, 800, 600)), JSON.stringify(fr(a)));
    await keys([]);
    await sleep(0.6);
    check('letting go ends the hover', hv().mode === null && !hv().moveTap, 'mode=' + hv().mode);
    check('window stays where it was let go', near(fr(a), R(start.x + 200, start.y + 100, 800, 600)), JSON.stringify(fr(a)));
    check('one undo step "Hover move"', undoTop() === 'Hover move', undoTop());
    W().engine.undoLast(); await sleep(0.6);
    check('undo puts it back', near(fr(a), start), JSON.stringify(fr(a)));

    // Dead zone and other keys.
    const n0 = W().engine.undo.entries.length;
    point(p0); await keys(['ctrl', 'alt']); await glide(p0, 2, 1, 2); await keys([]); await sleep(0.3);
    check('a 2 pt wobble while pressing the keys does not move the window', near(fr(a), start, 0) && W().engine.undo.entries.length === n0, JSON.stringify(fr(a)));
    await keys(['ctrl', 'alt', 'cmd']);
    check('⌃⌥⌘ (the hotkey keys) is not hover', hv().mode === null, hv().mode);
    await keys([]);

    // Resize from the nearest corner (top-left here): the bottom-right corner stays.
    const tl = { x: start.x + 60, y: start.y + 60 };
    point(tl); await sleep(0.1);
    await keys(['ctrl', 'alt', 'shift']);
    check('⌃⌥⇧ starts hover resize from the nearest corner', hv().mode === 'resize' && hv().session && hv().session.corner.h === 'left' && hv().session.corner.v === 'top', JSON.stringify(hv().session && hv().session.corner));
    await glide(tl, -100, -80, 10);
    await keys([]); await sleep(0.6);
    check('top-left corner follows, bottom-right stays', near(fr(a), R(start.x - 100, start.y - 80, 900, 680)), JSON.stringify(fr(a)));
    check('one undo step "Hover resize"', undoTop() === 'Hover resize', undoTop());
    W().engine.undoLast(); await sleep(0.6);

    // Bottom-right corner, near it.
    const br = { x: start.x + 760, y: start.y + 560 };
    point(br); await keys(['ctrl', 'alt', 'shift']);
    await glide(br, 120, 90, 10); await keys([]); await sleep(0.6);
    check('bottom-right corner follows, top-left stays', near(fr(a), R(start.x, start.y, 920, 690)), JSON.stringify(fr(a)));
    W().engine.undoLast(); await sleep(0.6);

    // corner: bottomRight always uses the bottom-right corner.
    setHover({ corner: 'bottomRight' });
    point(tl); await keys(['ctrl', 'alt', 'shift']);
    await glide(tl, 50, 40, 6); await keys([]); await sleep(0.6);
    check('"bottomRight": the pointer near top-left still resizes from bottom-right', near(fr(a), R(start.x, start.y, 850, 640)), JSON.stringify(fr(a)));
    W().engine.undoLast(); await sleep(0.6);
    setHover({});

    // Never below the minimum size.
    point(br); await keys(['ctrl', 'alt', 'shift']);
    await glide(br, -1500, -1500, 10); await keys([]); await sleep(0.6);
    const m = fr(a);
    check('shrinking stops at a minimum size, top-left stays', m.w >= 120 && m.h >= 80 && near({ x: m.x, y: m.y, w: 0, h: 0 }, { x: start.x, y: start.y, w: 0, h: 0 }), JSON.stringify(m));
    W().engine.undoLast(); await sleep(0.6);

    // Outline style: only a frame moves until the keys are let go.
    setHover({ style: 'outline' });
    point(p0); await keys(['ctrl', 'alt']);
    await glide(p0, -150, 120, 10);
    check('outline: a frame follows the pointer', !!hv().outline && near(hv().outlineFrame, R(start.x - 150, start.y + 120, 800, 600)), JSON.stringify(hv().outlineFrame));
    check('outline: the window has not moved yet', near(fr(a), start), JSON.stringify(fr(a)));
    try { const img = hv().outline.imageFromCanvas(); if (img) img.saveToFile('/private/tmp/claude-502/s/895397167140/scratchpad/m4-outline.png'); } catch (e) {}
    await keys([]); await sleep(0.6);
    check('outline: the window moves when the keys are let go', near(fr(a), R(start.x - 150, start.y + 120, 800, 600)) && !hv().outline, JSON.stringify(fr(a)));
    W().engine.undoLast(); await sleep(0.6);
    setHover({});

    // Move → resize without letting go: two undo steps.
    const n1 = W().engine.undo.entries.length;
    point(br); await keys(['ctrl', 'alt']);
    await glide(br, 100, 0, 6);
    const br2 = { x: br.x + 100, y: br.y };
    await keys(['ctrl', 'alt', 'shift']);
    check('adding ⇧ switches to resize on the same window', hv().mode === 'resize' && hv().win && hv().win.id === a.id, hv().mode);
    await glide(br2, 50, 50, 6); await keys([]); await sleep(0.6);
    check('move then resize', near(fr(a), R(start.x + 100, start.y, 850, 650)), JSON.stringify(fr(a)));
    check('two undo steps', W().engine.undo.entries.length === n1 + 2, (W().engine.undo.entries.length - n1) + ' steps');
    W().engine.undoLast(); await sleep(0.5); W().engine.undoLast(); await sleep(0.6);
    check('both undone', near(fr(a), start), JSON.stringify(fr(a)));

    // Raise: a window partly behind another comes to the front when it starts moving.
    await put(b, R(start.x + 400, start.y + 200, 600, 500)); b.focus(); await sleep(0.5);
    const pa = { x: start.x + 100, y: start.y + 100 };    // on A, outside B
    point(pa); await keys(['ctrl', 'alt']);
    await glide(pa, 30, 0, 4); await keys([]); await sleep(0.6);
    const front = hs.window.orderedWindows().find(w => w.isStandard);
    check('the moved window comes to the front', front && front.id === a.id, front && front.title);
    W().engine.undoLast(); await sleep(0.5);
    await put(b, R(s.x + 1700, s.y + 400, 600, 500));

    // Guards from the review.
    await keys(['ctrl', 'alt', 'cmd']); await keys(['ctrl', 'alt']);
    check('letting go of ⌘ after ⌃⌥⌘ does not start a hover', hv().mode === null, hv().mode);
    await keys([]);
    a.focus(); await sleep(0.3);
    W().keyboardMode.enter(); await sleep(0.2);
    await keys(['ctrl', 'alt']);
    check('no hover while keyboard mode is on', hv().mode === null, hv().mode);
    W().keyboardMode.exit(); await keys([]);
    point(p0); await keys(['ctrl', 'alt']);
    await glide(p0, 60, 0, 4);
    hs.eventtap.makeMouseEvent(T.leftMouseDown, p0.x + 60, p0.y, 0).post();
    hs.eventtap.makeMouseEvent(T.leftMouseUp, p0.x + 60, p0.y, 0).post();
    await sleep(0.6);
    check('a click ends the hover and keeps the move', hv().mode === null && near(fr(a), R(start.x + 60, start.y, 800, 600)), hv().mode + ' ' + JSON.stringify(fr(a)));
    check('…as one undo step', undoTop() === 'Hover move', undoTop());
    await keys([]);
    W().engine.undoLast(); await sleep(0.6);

    // Turned off.
    setHover({ enabled: false });
    await keys(['ctrl', 'alt']);
    check('"enabled": false turns hover off', hv().mode === null, hv().mode);
    await keys([]);
    setHover({ move: null });
    await keys(['ctrl', 'alt']);
    check('"move": null turns hover move off', hv().mode === null, hv().mode);
    setHover(savedHover);

    // Emergency stop and start again.
    point(p0); await keys(['ctrl', 'alt']);
    W().stop(); await sleep(0.3);
    check('emergency stop removes the hover taps', !W().hover.flagsTap && !W().hover.moveTap && W().hover.mode === null, 'taps left');
    W().start(W().options); await sleep(0.5);
    check('start brings hover back', !!W().hover.flagsTap, 'no tap');

    return results;
  }

  globalThis.m4 = { main, results };
  return 'm4 ready';
})();
