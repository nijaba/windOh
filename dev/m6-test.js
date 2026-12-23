// dev/m6-test.js: on-screen checks of the Extras (FocusBorder, MouseCircle, ConfigReloader)
// against the dev build and its test settings file. Downloads the Spoons if they aren't installed.
(function () {
  const W = () => windOhDev;
  const sleep = s => new Promise(res => hs.timer.doAfter(s, res));
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': ' + detail));
  const json = () => JSON.parse(hs.fs.read(W().store.path));
  const page = script => new Promise(res => W().settings.wv.evalJSResult(script, (r, e) => res(e ? 'ERR ' + e : r)));
  const click = id => page('const el = document.getElementById(' + JSON.stringify(id) + '); if (!el) return "missing"; el.click(); return "ok"');
  const setValue = (id, v) => page('const el = document.getElementById(' + JSON.stringify(id) + '); if (!el) return "missing"; el.value = ' + JSON.stringify(v) + '; el.dispatchEvent(new Event("change")); return "ok"');
  const footer = () => page('return document.querySelector("footer").textContent');
  const st = n => W().extras.status[n];
  const until = async (fn, s) => { for (let i = 0; i < s * 5; i++) { if (fn()) return true; await sleep(0.2); } return false; };
  const key = k => { hs.eventtap.makeKeyEvent(k, true, ['ctrl', 'alt', 'cmd']).post(); hs.eventtap.makeKeyEvent(k, false, ['ctrl', 'alt', 'cmd']).post(); };
  const running = n => W().extras.running.has(n);

  async function main() {
    check('All off at first', ['FocusBorder', 'MouseCircle', 'ConfigReloader'].every(n => st(n).state === 'off' && !hs.spoons[n]), JSON.stringify(W().extras.status));
    W().settings.open('extras'); await sleep(1.5);
    // ConfigReloader first: the installs after it must not reload Hammerspoon.
    for (const n of ['ConfigReloader', 'FocusBorder', 'MouseCircle']) {
      await click('c-x-' + n + '-line'); await click('c-x-' + n);
      check(n + ' downloads and starts', await until(() => st(n).state === 'on', 20), JSON.stringify(st(n)));
      await sleep(0.5);
    }
    check('Saved in the settings file', json().extras.FocusBorder.enabled === true, JSON.stringify(json().extras));
    await sleep(4);
    check('No reload after the installs', running('ConfigReloader') && hs.spoons.ConfigReloader.isRunning(), 'not running');
    await click('c-x-FocusBorder-line');
    let r = await setValue('c-x-FocusBorder-width', 8); await sleep(0.4);
    check('An option reaches the Spoon', hs.spoons.FocusBorder.width === 8 && json().extras.FocusBorder.width === 8, r + ' ' + hs.spoons.FocusBorder.width + ' ' + await footer());
    r = await setValue('c-x-FocusBorder-width', 99); await sleep(0.4);
    check('A wrong value is refused', /Not saved/.test(await footer()) && json().extras.FocusBorder.width === 8, await footer());
    r = await setValue('c-x-FocusBorder-color', '#ff8800'); await sleep(0.4);
    check('A color reaches the Spoon', hs.spoons.FocusBorder.color === '#FF8800', r + ' ' + hs.spoons.FocusBorder.color);
    key('b'); await sleep(0.5);
    check('Shortcut hides the border', !running('FocusBorder'), 'still on');
    key('b'); await sleep(0.5);
    check('Shortcut shows it again', running('FocusBorder'), 'still off');
    let shown = 0; const show = hs.spoons.MouseCircle.show;
    hs.spoons.MouseCircle.show = () => { shown++; return show(); };
    key('m'); await sleep(2.5);
    hs.spoons.MouseCircle.show = show;
    check('Shortcut finds the pointer', shown === 1, shown);
    W().settings.close();
    const w = hs.window.orderedWindows().find(x => x.title === 'Act A.txt');
    if (w) {
      w.focus(); await sleep(0.6);
      const t0 = Date.now(); W().keyboardMode.enter(); const took = Date.now() - t0;
      check('Keyboard mode hides the border', W().keyboardMode.active && !running('FocusBorder'), JSON.stringify([W().keyboardMode.active, running('FocusBorder')]));
      await sleep(0.4);
      const t1 = Date.now(); W().keyboardMode.exit();
      check('It comes back afterwards', running('FocusBorder'), 'off');
      results.push('INFO enter ' + took + ' ms, exit ' + (Date.now() - t1) + ' ms');
    } else check('Test window', false, 'Act A.txt not open');
    return results;
  }
  globalThis.m6 = { main, results, sleep };
  return 'm6 ready';
})();
