// dev/m5-test.js: milestone 5 on-screen checks (the settings window) against the dev build.
// Runs on the test settings file only (windOhDev was started with a test configPath). Clicks and
// typing go into the page through the web view; shortcut recording uses real posted key events.
(function () {
  const W = () => windOhDev;
  const S = () => windOhDev.settings;
  const sleep = s => new Promise(res => hs.timer.doAfter(s, res));
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': ' + detail));
  const path = () => W().store.path;
  const disk = () => hs.fs.read(path());
  const json = () => JSON.parse(disk());
  // Run a script in the page; resolves with its return value.
  const page = script => new Promise(res => {
    if (!S().wv) return res('NO PAGE');
    S().wv.evalJSResult(script, (r, e) => res(e ? 'ERR ' + e : r));
  });
  const click = sel => page('const el = document.querySelector(' + JSON.stringify(sel) + '); if (!el) return "missing"; el.click(); return "ok"');
  const setValue = (sel, v) => page('const el = document.querySelector(' + JSON.stringify(sel) + '); if (!el) return "missing"; el.value = ' + JSON.stringify(v) + '; el.dispatchEvent(new Event("change")); return "ok"');
  const status = () => page('return document.querySelector("footer").textContent');
  const tab = t => click('#tab-' + t);
  const key = (mods, k) => { hs.eventtap.makeKeyEvent(k, true, mods).post(); hs.eventtap.makeKeyEvent(k, false, mods).post(); };
  const front = () => { const w = hs.window.focusedWindow(); return w ? w.title : null; };

  async function main(sample) {
    hs.fs.write(path(), sample);
    await sleep(1.2);
    S().close();
    // 1. open
    S().open();
    await sleep(1.5);
    check('window opens and has focus', S().isOpen() && front() === 'windOh Settings', 'front=' + front());
    check('page shows seven tabs', await page('return document.querySelectorAll("nav button").length') === 7, 'tabs');
    // 2. an edit in the page goes to the file
    await click('#c-o-autoApply'); await sleep(0.6);
    check('checkbox saves to the file', json().options.autoApply === false, JSON.stringify(json().options));
    await click('#c-o-autoApply'); await sleep(0.6);
    check('and back', json().options.autoApply === true, '');
    // 3. numbers
    await setValue('#c-o-undoDepth', '7'); await sleep(0.6);
    check('number saves', json().options.undoDepth === 7 && W().engine.undo.limit === 7, JSON.stringify(json().options.undoDepth));
    await setValue('#c-o-undoDepth', '0'); await sleep(0.6);
    check('bad number refused, file unchanged', json().options.undoDepth === 7 && /Not saved/.test(await status()), await status());
    // 4. hand edit shows up in the open window
    const c = json(); c.rules.push({ app: 'com.apple.TextEdit', title: 'zzz', action: 'Center', delay: 0.5 });
    hs.fs.write(path(), JSON.stringify(c, null, 2));
    await sleep(1.5);
    await tab('rules'); await sleep(0.3);
    check('hand edit shows in the window', await page('return document.querySelectorAll("table.rules tr").length') === c.rules.length + 1, 'rows');
    // 5. an edit in another section keeps the hand edit
    await click('#c-r-on-0'); await sleep(0.6);
    check('rule toggle saves and keeps hand-added rule', json().rules[0].enabled === false && json().rules.some(r => r.title === 'zzz'), JSON.stringify(json().rules));
    // 6. stale page: the file changed by hand and the window hasn't seen it yet
    const stale = JSON.parse(JSON.stringify(S().base));
    const c2 = json(); c2.rules[0].delay = 2; const before = JSON.stringify(c2, null, 2);
    W().store.unwatch(); hs.fs.write(path(), before);
    S().base = stale;
    const rr = S().edit({ rules: stale.rules.map(r => Object.assign({}, r, { delay: 9 })) });
    check('conflicting edit refused, hand edit kept', !rr.ok && rr.reason === 'conflict' && disk() === before, JSON.stringify(rr).slice(0, 200));
    W().store.watch();
    // 7. file with an error: window goes read-only, nothing is written
    const broken = disk().replace('"rules"', '"rules" oops');
    hs.fs.write(path(), broken);
    await sleep(1.5);
    check('error banner shows', await page('return !!document.querySelector(".banner") && document.querySelector("main fieldset").disabled') === true, 'banner');
    const r2 = S().edit({ options: Object.assign({}, S().base.options, { autoApply: false }) });
    check('edit refused while file has an error', !r2.ok && r2.reason === 'file' && disk() === broken, JSON.stringify(r2).slice(0, 160));
    hs.fs.write(path(), before);
    await sleep(1.5);
    check('banner goes when fixed', await page('return !document.querySelector(".banner")') === true, 'banner still there');
    // 8. shortcut recording with real keys
    await tab('keyboard'); await sleep(0.3);
    S().focus(); await sleep(0.4);
    await click('#c-hk-undo'); await sleep(0.4);
    check('hotkeys off while recording, except the emergency stop', S().recording && W().hotkeys.length === 1 && W().actions.hotkeys.length === 0, 'n=' + W().hotkeys.length);
    key(['ctrl', 'alt', 'cmd'], 'p'); await sleep(0.5);
    check('a shortcut in use is refused', /already used/.test(await status()) && S().recording, await status());
    key(['ctrl', 'alt', 'cmd'], 'y'); await sleep(0.8);
    const hk = (json().keyboard.hotkeys || {}).undo;
    check('new shortcut saved', JSON.stringify(hk) === JSON.stringify([['ctrl', 'alt', 'cmd'], 'y']), JSON.stringify(json().keyboard));
    check('hotkeys back on with the new one', !S().recording && W().hotkeys.length >= 7 && W().hotkeySpecs().undo[1] === 'y', 'n=' + W().hotkeys.length);
    await click('#c-hk-undo'); await sleep(0.3);
    key([], 'escape'); await sleep(0.5);
    check('Esc cancels recording', !S().recording && W().hotkeys.length >= 7, 'rec=' + S().recording);
    // 9. rename an action: rules and keyboard keys follow
    await tab('actions'); await sleep(0.3);
    await page('const it = [...document.querySelectorAll(".list .item")].find(e => e.querySelector(".n").textContent === "Center"); it.click(); return "ok"'); await sleep(0.3);
    await setValue('#c-a-name', 'Middle'); await sleep(0.7);
    const j = json();
    check('rename updates rules and keys', j.rules.some(r => r.action === 'Middle') && !j.rules.some(r => r.action === 'Center') && j.keyboard.keys && j.keyboard.keys.tab === 'Middle', JSON.stringify([j.rules.map(r => r.action), j.keyboard.keys]));
    // 10. delete an action that is used: refused
    await click('button[title="Delete"]'); await sleep(0.5);
    check('deleting a used action is refused', /Can't delete/.test(await status()) && json().actions.some(a => a.name === 'Middle'), await status());
    // 11. hover: same keys for move and resize are refused
    await tab('hover'); await sleep(0.3);
    const hv0 = JSON.stringify(json().hover);
    await click('#c-hv-resize-shift'); await sleep(0.6);
    check('hover keys clash refused', JSON.stringify(json().hover) === hv0 && /Not saved/.test(await status()), await status());
    await click('#c-hv-move-cmd'); await sleep(0.6);
    // ⌃⌥⌘ is refused (those are the hotkey keys), so the file keeps the old move keys
    check('hover ⌃⌥⌘ refused', !(json().hover.move || []).includes('cmd'), JSON.stringify(json().hover));
    // 12. layouts: save from the page, settings window not in it
    await tab('layouts'); await sleep(0.3);
    await page('const el = document.querySelector("#c-new-layout"); el.value = "M5 Test"; el.dispatchEvent(new Event("input")); return "ok"');
    await click('.list .tools .b'); await sleep(1.2);
    const L = json().layouts.find(l => l.name === 'M5 Test');
    check('layout saved from the window', !!L, JSON.stringify(json().layouts.map(l => l.name)));
    check('settings window not saved in it', L && !L.windows.some(w => w.title === 'windOh Settings'), L && JSON.stringify(L.windows.map(w => w.title)));
    // 13. menu bar off and on
    await tab('general'); await sleep(0.3);
    await click('#c-o-menuBar'); await sleep(0.6);
    check('menu bar item goes away', W().ui.menu === null && json().options.menuBar === false, 'menu=' + !!W().ui.menu);
    await click('#c-o-menuBar'); await sleep(0.6);
    check('and comes back', !!W().ui.menu, '');
    // 14. ⌘W closes; hotkeys stay
    S().focus(); await sleep(0.4);
    key(['cmd'], 'w'); await sleep(0.8);
    check('⌘W closes the window', !S().isOpen() && W().hotkeys.length >= 7, 'open=' + S().isOpen());
    // 15. link opens a given tab
    hs.urlevent.openURL('hammerspoon2://windoh?action=settings&tab=hover');
    await sleep(1.8);
    check('link opens the Hover tab', S().isOpen() && await page('return document.querySelector("nav button.on").id') === 'tab-hover', 'open=' + S().isOpen());
    // 16. review fixes
    S().onMessage({ type: 'recording', on: true });
    S().onMessage({ type: 'ready' });
    check('a reloaded page ends recording', !S().recording && W().hotkeys.length >= 7, 'rec=' + S().recording);
    S().win.hide(); await sleep(0.5);
    check('the close button closes it for good', !S().isOpen() && !hs.window.orderedWindows().some(w => w.title === 'windOh Settings'), 'open=' + S().isOpen());
    // A hand edit the watcher hasn't reported yet is kept when windOh itself saves.
    W().store.unwatch();
    const hand = json(); hand.rules.push({ app: 'Finder', action: 'Fill Screen' }); hs.fs.write(path(), JSON.stringify(hand, null, 2));
    const ok = W().store.edit(c => { c.options.undoDepth = 5; });
    W().store.watch();
    check('a windOh save keeps a fresh hand edit', ok && json().rules.some(r => r.app === 'Finder') && json().options.undoDepth === 5, JSON.stringify([ok, json().options.undoDepth]));
    const brokenNow = disk().replace('"rules"', '"rules" oops');
    W().store.unwatch(); hs.fs.write(path(), brokenNow);
    const ok2 = W().store.edit(c => { c.options.undoDepth = 6; });
    W().store.watch();
    check('a windOh save never overwrites a fresh broken file', !ok2 && disk() === brokenNow && !!W().store.error, JSON.stringify([ok2, W().store.error]));
    hs.fs.write(path(), JSON.stringify(hand, null, 2)); await sleep(1.5);
    // Stale page: an edit made on data older than the window's newest is refused.
    S().open(); await sleep(1.2);
    const r3 = S().edit({ options: S().base.options }, S().rev - 1);
    check('an edit from an older page is refused', !r3.ok && r3.reason === 'conflict', JSON.stringify(r3).slice(0, 120));
    // 17. emergency stop while recording: everything stays off
    S().onMessage({ type: 'recording', on: true });
    W().stop(); await sleep(0.5);
    check('emergency stop closes it and leaves no hotkeys', !S().isOpen() && W().hotkeys.length === 0 && !W().running, 'n=' + W().hotkeys.length);
    W().start(W().options); await sleep(1);
    return results;
  }

  globalThis.m5 = { main, results, page };
})();
