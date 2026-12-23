// dev/m10-test.js: on-screen checks of Caffeine against the dev build and its test settings file.
// It asks macOS itself which sleep blocks Hammerspoon holds.
(function () {
  const W = () => windOhDev;
  const sleep = s => new Promise(res => hs.timer.doAfter(s, res));
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ': ' + JSON.stringify(detail)));
  const json = () => JSON.parse(hs.fs.read(W().store.path));
  const page = script => new Promise(res => W().settings.wv.evalJSResult(script, (r, e) => res(e ? 'ERR ' + e : r)));
  const until = async (fn, s) => { for (let i = 0; i < s * 5; i++) { if (fn()) return true; await sleep(0.2); } return false; };
  const st = () => W().extras.status.Caffeine;
  const held = () => hs.power.currentAssertions().filter(a => a.pid === hs.appinfo.pid && /DisplaySleep/.test(a.type || '')).length;
  const press = () => W().extras.press(require_x());
  const require_x = () => ({ name: 'Caffeine', title: 'Caffeine', options: [], hotkey: { does: 'toggle' } });

  async function run() {
    W().settings.open('extras'); await sleep(1.5);
    await page('document.getElementById("c-x-Caffeine-line").click(); return 1');
    check('Its switch is in the settings', await page('const e = document.getElementById("c-x-Caffeine"); if (!e) return "missing"; e.click(); return "ok"') === 'ok');
    check('Downloads and starts', await until(() => st().state === 'on', 20), st());
    check('Its shortcut is not taken', !st().clash, st());
    check('Saved', json().extras.Caffeine.enabled === true, json().extras.Caffeine);
    check('It starts without keeping the display awake', held() === 0, held());
    press(); await sleep(0.3);
    check('The shortcut keeps the display awake', held() === 1, held());
    press(); await sleep(0.3);
    check('The shortcut lets it sleep again', held() === 0, held());
    press(); await sleep(0.3); W().stop(); await sleep(0.5);
    check('The emergency stop lets it sleep', held() === 0, held());
    W().start(); await until(() => st().state === 'on', 5);
    check('A start is empty again', st().state === 'on' && held() === 0, [st(), held()]);
    press(); await sleep(0.3);
    const c = json(); c.extras.Caffeine.enabled = false; hs.fs.write(W().store.path, JSON.stringify(c));
    check('Turned off, it lets the display sleep', await until(() => st().state === 'off', 5) && held() === 0, [st(), held()]);
    W().settings.close();
    return results.join('\n');
  }
  globalThis.m10 = { run, results };
  return 'm10 ready';
})();
