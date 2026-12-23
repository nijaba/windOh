// dev/m7-test.js: on-screen checks of AppHotkeys against the dev build and its test settings file.
// Uses Calculator, which must not be running. Presses no keys: it calls what the shortcut calls.
(function () {
  const W = () => windOhDev;
  const sleep = s => new Promise(res => hs.timer.doAfter(s, res));
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': ' + JSON.stringify(detail)));
  const json = () => JSON.parse(hs.fs.read(W().store.path));
  const page = script => new Promise(res => W().settings.wv.evalJSResult(script, (r, e) => res(e ? 'ERR ' + e : r)));
  const click = id => page('const el = document.getElementById(' + JSON.stringify(id) + '); if (!el) return "missing"; el.click(); return "ok"');
  const type = (id, v) => page('const el = document.getElementById(' + JSON.stringify(id) + '); if (!el) return "missing"; el.value = ' + JSON.stringify(v) + '; el.dispatchEvent(new Event("change")); return "ok"');
  const until = async (fn, s) => { for (let i = 0; i < s * 5; i++) { if (fn()) return true; await sleep(0.2); } return false; };
  const st = () => W().extras.status.AppHotkeys;
  const calc = () => hs.application.matchingBundleID('com.apple.calculator');
  const X = 'c-x-AppHotkeys';
  const HYPER = ['ctrl', 'alt', 'cmd'];

  async function main() {
    if (calc()) return ['FAIL Calculator is already running'];
    W().settings.open('extras'); await sleep(1.5); await click(X + '-line');
    check('Lists the installed apps', W().settings.installed.includes('Calculator') && W().settings.installed.includes('Safari'), W().settings.installed.length);
    if (st().state === 'off') await click(X);
    check('Downloads and starts', await until(() => st().state === 'on', 20), st());
    await sleep(0.5);
    await type(X + '-apps-new-app', 'Calculator'); await click(X + '-apps-add'); await sleep(0.6);
    check('The page adds a row', json().extras.AppHotkeys.apps.some(a => a.app === 'Calculator'), json().extras.AppHotkeys);
    check('A wrong name is refused', await (async () => {
      await type(X + '-apps-0-app', 'Calculator.app'); await sleep(0.6);
      return /Not saved/.test(await page('return document.querySelector("footer").textContent')) && json().extras.AppHotkeys.apps[0].app === 'Calculator';
    })(), await page('return document.querySelector("footer").textContent'));
    // Shortcuts through the settings file, as a hand edit would.
    const cfg = json();
    cfg.extras.AppHotkeys.apps = [{ app: 'Calculator', hotkey: [HYPER, 'f19'] }, { app: 'Safari', hotkey: [HYPER, 'p'] }, { app: 'Mail', hotkey: [HYPER, 'f19'] }];
    hs.fs.write(W().store.path, JSON.stringify(cfg, null, 2) + '\n');
    check('A hand edit is taken over, clashes named', await until(() => st().rows && st().rows[1] === 'Show palette' && st().rows[2] === 'Calculator', 5), st());
    await sleep(0.5);
    check('The page names the clash', /used by "Show palette"/.test(await page('return document.getElementById("' + X + '-apps-1-clash").textContent')), 'no text');
    W().settings.close(); await sleep(0.5);
    const x = { name: 'AppHotkeys' }, row = { app: 'Calculator' };
    W().extras.pressRow(x, row);
    check('Opens the app', await until(() => calc() && calc().isActive, 10), !!calc());
    await sleep(1);
    W().extras.pressRow(x, row);
    check('Hides it when in front', await until(() => calc() && calc().isHidden, 5), calc() && [calc().isActive, calc().isHidden]);
    await sleep(1);
    W().extras.pressRow(x, row);
    check('Shows it again', await until(() => calc() && calc().isActive && !calc().isHidden, 5), calc() && [calc().isActive, calc().isHidden]);
    const n = W().extras.hotkeys.length;
    W().settings.setRecording(true);
    check('No extra shortcuts while recording one', n > 0 && W().extras.hotkeys.length === 0, [n, W().extras.hotkeys.length]);
    W().settings.setRecording(false);
    check('They come back', W().extras.hotkeys.length === n, W().extras.hotkeys.length);
    W().stop();
    check('The emergency stop removes them', W().extras.hotkeys.length === 0, W().extras.hotkeys.length);
    W().start();
    check('A start brings them back', await until(() => W().extras.hotkeys.length === n, 5), W().extras.hotkeys.length);
    if (calc()) calc().kill();
    return results;
  }
  globalThis.m7 = { main, results };
  return 'm7 ready';
})();
