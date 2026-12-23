// dev/m9-test.js: on-screen checks of Statuslets against the dev build and its test settings file.
// The dots themselves are checked by eye, from a capture of their corner only (m9.corner()).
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
  const st = () => W().extras.status.Statuslets;
  const X = 'c-x-Statuslets';
  const LOG = hs.fs.tempDirectory().replace(/\/$/, '') + '/windOh m9.log';
  const lines = () => (hs.fs.exists(LOG) ? hs.fs.read(LOG).split('\n').filter(Boolean) : []);
  const add = async (name, command, every) => {
    await type(X + '-checks-new-name', name); await type(X + '-checks-new-command', command);
    if (every) await type(X + '-checks-new-interval', every);
    await click(X + '-checks-add'); await sleep(0.6);
  };

  async function setUp() {
    if (hs.fs.exists(LOG)) hs.fs.deletePath(LOG);
    W().settings.open('extras'); await sleep(1.5); await click(X + '-line');
    await click(X);
    check('Downloads and starts', await until(() => st().state === 'on', 20), st());
    await sleep(0.5);
    await add('Good', '/usr/bin/true');
    await add('Bad', '/usr/bin/false');
    await add('Prints a lot', '/usr/bin/head -c 300000 /dev/zero');
    await add('No such program', '/no/such/program');
    await add('Log', '/bin/sh -c "echo \\"$0\\" >> \'' + LOG + '\'" "one $HOME word"', 5);
    check('The page adds checks', json().extras.Statuslets.checks.length === 5 && json().extras.Statuslets.checks[4].interval === 5, json().extras.Statuslets);
    check('A command without a full path is refused', await (async () => {
      await type(X + '-checks-0-command', 'true'); await sleep(0.5);
      return /Not saved/.test(await page('return document.querySelector("footer").textContent')) && json().extras.Statuslets.checks[0].command === '/usr/bin/true';
    })(), json().extras.Statuslets.checks[0]);
    check('A command gets its arguments as typed', await until(() => lines()[0] === 'one $HOME word', 3), lines());
    const n = lines().length;
    check('It runs again by itself', await until(() => lines().length > n, 8), lines().length);
    W().settings.close();
    return results;
  }
  async function stopping() {
    W().stop(); await sleep(0.5);
    let n = lines().length; await sleep(6.5);
    check('Nothing runs after the emergency stop', lines().length === n, [n, lines().length]);
    W().start();
    check('A start runs the checks again', await until(() => lines().length > n, 5), lines().length);
    const c = json(); c.extras.Statuslets.enabled = false; hs.fs.write(W().store.path, JSON.stringify(c));
    check('Turned off', await until(() => st().state === 'off', 5), st());
    await sleep(0.5); n = lines().length; await sleep(6.5);
    check('Nothing runs while off', lines().length === n, [n, lines().length]);
    hs.fs.deletePath(LOG);
    return results;
  }
  // The bottom-right corner of the main display, for screencapture -R.
  function corner() { const f = hs.screen.primary().fullFrame; return [f.x + f.w - 320, f.y + f.h - 90, 320, 90].join(','); }
  globalThis.m9 = { setUp, stopping, corner, results };
  return 'm9 ready';
})();
