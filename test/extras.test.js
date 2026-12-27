'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../windOh.spoon2/core/extras.js');
const C = require('../windOh.spoon2/core/config.js');
const S = require('../windOh.spoon2/core/settings.js');

const HYPER = ['ctrl', 'alt', 'cmd'];
const K = S.kit();
const users = (config, spec) => K.comboUsers(config, spec, S.DEFAULT_HOTKEYS, S.HOTKEY_LABELS, X.CATALOG);
const parse = extras => C.parseConfig(JSON.stringify({ extras }));

test('extras: every one is pinned to a full commit and is off by default', () => {
  for (const x of X.CATALOG) {
    if (x.bundled) { assert.equal(x.source, undefined); assert.equal(X.isEnabled(C.defaultConfig(), x.name), false); continue; }
    assert.match(x.ref, /^[0-9a-f]{40}$/, x.name);
    assert.match(x.source, /^[\w-]+\/[\w-]+$/);
    assert.ok(x.author && x.title && x.about);
    assert.equal(X.isEnabled(C.defaultConfig(), x.name), false);
    assert.equal(X.sourceURL(x), 'https://github.com/' + x.source + '/tree/' + x.ref + '/' + x.name + '.spoon2');
  }
});

test('extras: default options pass their own checks', () => {
  const all = {};
  for (const x of X.CATALOG) { all[x.name] = Object.assign({ enabled: true }, X.values({}, x)); if (x.hotkey) all[x.name].hotkey = x.hotkey.def; }
  assert.equal(X.extrasProblem(all), null);
});

test('extras: default shortcuts are free and differ from each other', () => {
  const config = C.defaultConfig();
  for (const x of X.CATALOG) config.extras[x.name] = { enabled: true };
  for (const x of X.CATALOG.filter(e => e.hotkey)) assert.deepEqual(users(config, x.hotkey.def).map(u => u.name), [x.name]);
});

test('extras: values and shortcut come from the file, else the defaults', () => {
  const fb = X.find('FocusBorder');
  const config = { extras: { FocusBorder: { width: 9 } } };
  assert.deepEqual(X.values(config, fb), { color: '#00D933', width: 9, radius: 16 });
  assert.deepEqual(X.hotkeyOf(config, fb), [HYPER, 'b']);
  assert.equal(X.hotkeyOf({ extras: { FocusBorder: { hotkey: null } } }, fb), null);
  assert.equal(X.hotkeyOf({}, X.find('ConfigReloader')), null);
  X.values({}, X.find('MouseCircle')).colors.push('x');
  assert.equal(X.find('MouseCircle').options[0].def.length, 3, 'the defaults are not shared');
});

test('extras: a file without them gets an empty section', () => {
  const r = C.parseConfig('{}');
  assert.ok(r.ok);
  assert.deepEqual(r.config.extras, {});
});

test('extras: wrong values are refused and named', () => {
  const bad = [
    [[], '"extras" must be an object'],
    [{ FocusBorder: true }, '"extras.FocusBorder" must be an object'],
    [{ FocusBorder: { enabled: 'yes' } }, '.enabled" must be true or false'],
    [{ FocusBorder: { color: 'red' } }, '.color" must be a color'],
    [{ FocusBorder: { width: 0 } }, '.width" must be a number from 1 to 30'],
    [{ MouseCircle: { colors: [] } }, '.colors" must be a list'],
    [{ MouseCircle: { dimAlpha: '1' } }, '.dimAlpha" must be a number'],
    [{ MouseCircle: { hotkey: [['hyper'], 'm'] } }, '.hotkey" must look like'],
    [{ ConfigReloader: { debounce: 0 } }, '.debounce" must be a number from 0.5'],
  ];
  for (const [extras, text] of bad) {
    const r = parse(extras);
    assert.equal(r.ok, false, JSON.stringify(extras));
    assert.ok(r.error.includes(text), r.error);
  }
});

test('extras: unknown extras and unknown keys are kept', () => {
  const extras = { Later: { enabled: true }, FocusBorder: { note: 'mine' } };
  assert.deepEqual(parse(extras).config.extras, extras);
});

test('comboUsers: an extra counts only while it is on, with its own or default shortcut', () => {
  const at = e => users(Object.assign(C.defaultConfig(), { extras: { MouseCircle: e } }), [HYPER, 'm']);
  assert.deepEqual(at({ enabled: true }), [{ kind: 'extra', name: 'MouseCircle', label: 'Find the pointer' }]);
  assert.deepEqual(at({ enabled: false }), []);
  assert.deepEqual(at({ enabled: true, hotkey: null }), []);
  assert.deepEqual(at({ enabled: true, hotkey: [HYPER, 'x'] }), []);
});

test('onlyOurInstalls: true only when every path is in a Spoon just installed', () => {
  const f = X.onlyOurInstalls;
  assert.equal(f(['Spoons/FocusBorder/init.js'], ['FocusBorder']), true);
  assert.equal(f(['Spoons/FocusBorder.spoon2/init.js'], ['FocusBorder']), true);
  assert.equal(f(['Spoons/FocusBorder/init.js', 'init.js'], ['FocusBorder']), false);
  assert.equal(f(['Spoons/FocusBorder2/init.js'], ['FocusBorder']), false);
  assert.equal(f(['Spoons/FocusBorder/init.js'], []), false);
  assert.equal(f([], ['FocusBorder']), false);
});

// ---- hs/extras.js with a stand-in for Hammerspoon ------------------------------------------

function world(extras, opts) {
  const o = opts || {};
  const log = [];
  const bound = [];
  const spoon = name => ({ start() { log.push(name + ' start'); }, stop() { log.push(name + ' stop'); }, refresh() { log.push(name + ' refresh'); }, show() { log.push(name + ' show'); }, toggle() { log.push(name + ' toggle'); }, pluginSearchPaths: ['theirs'] });
  const disk = new Set(o.installed || []);
  let finish;
  const loaded = {};
  global.hs = {
    urlevent: { httpCallback: o.callback || null, getDefaultHandler: () => o.browser || 'com.apple.safari', openURLWithBundle: (url, id) => { log.push('open ' + url + ' in ' + id); return true; } },
    application: { pathForBundleID: id => ((o.gone || []).includes(id) ? null : '/Applications/' + id + '.app') },
    task: { runAsync: (path, args) => { log.push(path + ' ' + args.join('|')); return o.openFails ? Promise.reject(new Error('no')) : Promise.resolve({}); } },
    window: { focusedWindow: () => (o.focused ? { id: o.focused } : null) },
    timer: { doAfter: (s, fn) => { fn(); return { stop() {} }; } },
    hotkey: { bind: (mods, key, fn) => { const hk = { key, fn, destroy() { bound.splice(bound.indexOf(hk), 1); } }; bound.push(hk); return hk; } },
    spoons: Object.assign(loaded, {
      load(name) {
        if (!disk.has(name)) throw Object.assign(new Error('not installed'), { code: 'ENOTINSTALLED' });
        return loaded[name] || (loaded[name] = spoon(name));
      },
      install(name, how) {
        log.push(name + ' install ' + how.source + ' ' + how.ref.length);
        return new Promise((res, rej) => { finish = err => { if (err) rej(err); else { disk.add(name); res({}); } return new Promise(r => setImmediate(r)); }; });
      },
    }),
  };
  if (o.users) for (const n of o.users) loaded[n] = spoon(n);
  delete require.cache[require.resolve('../windOh.spoon2/hs/extras.js')];
  const { Extras } = require('../windOh.spoon2/hs/extras.js');
  const windOh = { store: { config: Object.assign(C.defaultConfig(), { extras }) }, ui: { alert(t) { log.push('alert ' + t); }, choices: () => [{ text: 'Left Half', subText: 'Halves · Grid 2×1', kind: 'action', name: 'Left Half', winId: windOh.ui.pickerWin }, { text: 'Home', subText: 'Layout · 3 windows', kind: 'apply', name: 'Home' }] }, keyboardMode: { exit() { log.push('keyboard mode ends'); } }, palette: { close() {} }, perform(r) { log.push('perform ' + r.name + ' ' + r.winId); }, settings: { recording: false, refreshExtras() { log.push('tell'); } } };
  const ex = new Extras(windOh);
  return { again: () => new Extras(windOh), ex, log, bound, windOh, loaded, finish: e => finish(e), config: windOh.store.config, take: () => log.splice(0).filter(l => l !== 'tell') };
}

test('Extras: nothing is loaded or downloaded while everything is off', () => {
  const w = world({}, { installed: ['FocusBorder'] });
  w.ex.start();
  assert.deepEqual(w.take(), []);
  assert.deepEqual(w.bound, []);
});

test('Extras: turning one on downloads it once, sets it up and starts it', async () => {
  const w = world({ FocusBorder: { enabled: true, width: 7 } });
  w.ex.start();
  w.ex.sync();
  assert.deepEqual(w.take(), ['FocusBorder install cmsj/Spoons2 40']);
  assert.equal(w.ex.status.FocusBorder.state, 'installing');
  await w.finish();
  assert.deepEqual(w.take(), ['FocusBorder start']);
  assert.equal(w.loaded.FocusBorder.width, 7);
  assert.equal(w.ex.status.FocusBorder.state, 'on');
  w.config.extras.FocusBorder.width = 8;
  w.ex.sync();
  assert.deepEqual(w.take(), ['FocusBorder refresh']);
  assert.equal(w.loaded.FocusBorder.width, 8);
  w.config.extras.FocusBorder.enabled = false;
  w.ex.sync();
  assert.deepEqual(w.take(), ['FocusBorder stop']);
  assert.deepEqual(w.bound, []);
});

test('Extras: turned off, or windOh stopped, while downloading: it does not start', async () => {
  const w = world({ FocusBorder: { enabled: true } });
  w.ex.start();
  w.config.extras.FocusBorder.enabled = false;
  w.ex.sync();
  await w.finish();
  assert.deepEqual(w.take(), ['FocusBorder install cmsj/Spoons2 40']);
  const v = world({ FocusBorder: { enabled: true } });
  v.ex.start();
  v.ex.stop();
  await v.finish();
  assert.deepEqual(v.take(), ['FocusBorder install cmsj/Spoons2 40']);
});

test('Extras: a failed download is reported, and tried again only when asked', async () => {
  const w = world({ FocusBorder: { enabled: true } });
  w.ex.start();
  await w.finish(new Error('no network'));
  assert.deepEqual(w.ex.status.FocusBorder, { state: 'error', error: 'no network' });
  w.ex.sync();
  assert.equal(w.take().length, 1);
  w.ex.retry('FocusBorder');
  assert.equal(w.ex.status.FocusBorder.state, 'installing');
});

test('Extras: a Spoon the user\'s init.js loaded is left alone', () => {
  const w = world({ FocusBorder: { enabled: true, width: 9 } }, { users: ['FocusBorder'], installed: ['FocusBorder'] });
  w.ex.start();
  assert.equal(w.ex.status.FocusBorder.state, 'yours');
  w.ex.pause('FocusBorder'); w.ex.resume('FocusBorder'); w.ex.stop();
  assert.deepEqual(w.take(), []);
  assert.equal(w.loaded.FocusBorder.width, undefined);
  assert.deepEqual(w.bound, []);
});

test('Extras: the shortcut hides and shows the border; keyboard mode does not undo that', () => {
  const w = world({ FocusBorder: { enabled: true } }, { installed: ['FocusBorder'] });
  w.ex.start();
  w.ex.pause('FocusBorder'); w.ex.resume('FocusBorder');
  assert.deepEqual(w.take(), ['FocusBorder start', 'FocusBorder stop', 'FocusBorder start']);
  w.bound[0].fn();
  w.ex.pause('FocusBorder'); w.ex.resume('FocusBorder'); w.ex.sync();
  assert.deepEqual(w.take(), ['FocusBorder stop']);
  w.bound[0].fn();
  assert.deepEqual(w.take(), ['FocusBorder start']);
});

test('Extras: a shortcut in use elsewhere is not bound, and says by what', () => {
  const w = world({ FocusBorder: { enabled: true, hotkey: [HYPER, 'z'] }, MouseCircle: { enabled: true } }, { installed: ['FocusBorder', 'MouseCircle'] });
  w.ex.start();
  assert.equal(w.ex.status.FocusBorder.clash, 'Undo');
  assert.deepEqual(w.bound.map(b => b.key), ['m']);
  w.config.extras.FocusBorder.hotkey = [HYPER, 'm'];
  w.ex.sync();
  assert.equal(w.ex.status.FocusBorder.clash, undefined);
  assert.equal(w.ex.status.MouseCircle.clash, 'Show or hide the border');
  assert.equal(w.bound.length, 1);
});

test('Extras: no shortcuts while the settings window records one', () => {
  const w = world({ MouseCircle: { enabled: true } }, { installed: ['MouseCircle'] });
  w.windOh.settings.recording = true;
  w.ex.start();
  assert.deepEqual(w.bound, []);
});

test('Extras: stop ends everything, and start brings it back', () => {
  const w = world({ FocusBorder: { enabled: true } }, { installed: ['FocusBorder'] });
  w.ex.start(); w.ex.stop();
  assert.deepEqual(w.take(), ['FocusBorder start', 'FocusBorder stop']);
  assert.deepEqual(w.bound, []);
  w.ex.start();
  assert.deepEqual(w.take(), ['FocusBorder start'], 'still known as windOh\'s own');
});

test('Extras: ConfigReloader ignores what windOh itself just installed', async () => {
  const w = world({ ConfigReloader: { enabled: true } }, { installed: ['ConfigReloader'] });
  w.ex.start();
  const ask = w.loaded.ConfigReloader.onReload;
  assert.equal(ask(['Spoons/FocusBorder/init.js']), true);
  w.config.extras.FocusBorder = { enabled: true };
  w.ex.sync();
  assert.equal(ask(['Spoons/FocusBorder/init.js']), false, 'while it downloads');
  await w.finish();
  assert.equal(ask(['Spoons/FocusBorder/init.js']), false);
  assert.equal(ask(['Spoons/FocusBorder/init.js', 'init.js']), true);
  const now = Date.now;
  Date.now = () => now() + 60000;
  try { assert.equal(ask(['Spoons/FocusBorder/init.js']), true); } finally { Date.now = now; }
});

test('Extras: windOh restarted while one downloads: one download, no error', async () => {
  const w = world({ FocusBorder: { enabled: true } });
  w.ex.start(); w.ex.stop();
  const second = w.again();
  second.start();
  await w.finish();
  assert.deepEqual(w.take(), ['FocusBorder install cmsj/Spoons2 40', 'FocusBorder start']);
  assert.equal(second.status.FocusBorder.state, 'on');
  assert.equal(w.ex.status.FocusBorder.state, 'off');
});

test('Extras: a start that fails partway is cleaned up, so Try Again starts afresh', () => {
  const w = world({ FocusBorder: { enabled: true } }, { installed: ['FocusBorder'] });
  const load = global.hs.spoons.load;
  let broken = true;
  global.hs.spoons.load = name => { const sp = load(name); const start = sp.start; sp.start = () => { if (broken) throw new Error('no canvas'); start(); }; return sp; };
  w.ex.start();
  assert.deepEqual(w.take(), ['FocusBorder stop']);
  assert.equal(w.ex.status.FocusBorder.error, 'no canvas');
  broken = false;
  w.ex.retry('FocusBorder');
  assert.deepEqual(w.take(), ['FocusBorder start']);
  assert.equal(w.ex.status.FocusBorder.state, 'on');
});

test('Extras: one that is not running does not keep its shortcut from another', () => {
  const w = world({ FocusBorder: { enabled: true }, MouseCircle: { enabled: true, hotkey: [HYPER, 'b'] } }, { users: ['FocusBorder'], installed: ['FocusBorder', 'MouseCircle'] });
  w.ex.start();
  assert.equal(w.ex.status.MouseCircle.clash, undefined);
  assert.equal(w.bound.length, 1);
});

test('Seal: the parts that are on, keyword parts first', () => {
  const seal = X.find('Seal');
  const cfg = e => X.spoonConfig('Seal', X.values({ extras: { Seal: e } }, seal));
  assert.deepEqual(cfg({}), { plugins: ['calc', 'apps', 'windoh'], pasteboard_historySize: 1000, pasteboard_saveHistory: false });
  assert.deepEqual(cfg({ pasteboard: true, vpn: true, apps: false, saveHistory: true, historySize: 50 }),
    { plugins: ['pasteboard', 'vpn', 'calc', 'windoh'], pasteboard_historySize: 50, pasteboard_saveHistory: true });
});

test('ScreenSharing: the address goes into a link, so only names and IP addresses pass', () => {
  for (const host of ['studio', 'studio.local', '192.168.1.5', 'my_mac-2.local.', 'studio.local:5901', '[fe80::1]:5900', '']) {
    assert.equal(X.extrasProblem({ ScreenSharing: { host } }), null, host);
  }
  for (const host of ['a b', 'x?quality=low', 'me@studio', 'vnc://studio', 'a/b', '-x', 'studio:', 'a\n', 5, null]) {
    assert.match(X.extrasProblem({ ScreenSharing: { host } }) || '', /host" must be a name or IP address/, String(host));
  }
  assert.equal(X.extrasProblem({ ScreenSharing: { user: 'José Müller' } }), null);
  assert.match(X.extrasProblem({ ScreenSharing: { mode: 'fast' } }), /must be one of "highPerformance", "standard"/);
  assert.match(X.extrasProblem({ Seal: { apps: 1 } }), /must be true or false/);
  assert.match(X.extrasProblem({ Seal: { historySize: 10.5 } }), /must be a whole number/);
  assert.deepEqual(X.spoonConfig('ScreenSharing', X.values({}, X.find('ScreenSharing'))), { host: null, user: null, mode: 'highPerformance', fullscreen: true });
});

test('matchRows: words in any order; descriptions only when listing', () => {
  const rows = [{ text: 'Left Half', subText: 'Halves · Grid' }, { text: 'Home', subText: 'Layout · 3 windows' }];
  const names = (t, all) => X.matchRows(rows, t, all).map(r => r.text);
  assert.deepEqual(names('half left'), ['Left Half']);
  assert.deepEqual(names('layout'), []);
  assert.deepEqual(names('layout', true), ['Home']);
  assert.deepEqual(names('', true), ['Left Half', 'Home']);
  assert.equal(X.matchRows(Array(20).fill(rows[0]), 'left').length, 9);
});

test('Extras: Seal lists windOh\'s rows and acts on the window that was in front', () => {
  const w = world({ Seal: { enabled: true } }, { installed: ['Seal'], focused: 42 });
  w.ex.start();
  const sp = w.loaded.Seal;
  assert.equal(sp.pluginSearchPaths[0], 'theirs');
  assert.equal(sp.pluginSearchPaths.length, 2);
  // The real plugin, set up the way Seal does it.
  const plugin = require(sp.pluginSearchPaths[1] + '/windoh.js');
  const ctx = { settings: Object.assign({}, plugin.defaults, { rows: sp.windoh_rows, run: sp.windoh_run }) };
  w.take();
  w.bound[0].fn();
  assert.deepEqual(w.take(), ['keyboard mode ends', 'Seal toggle']);
  assert.equal(plugin.query('saf', '', ctx), null);
  assert.equal(plugin.query('win', '', ctx).length, 2);
  assert.equal(plugin.bare('', ctx), null);
  plugin.select(plugin.bare('left', ctx)[0], ctx);
  assert.deepEqual(w.take(), ['perform Left Half 42']);
  w.ex.stop();
  assert.deepEqual(plugin.query('win', '', ctx), []);
});

test('Extras: Seal restarts when its settings change, and only then', () => {
  const w = world({ Seal: { enabled: true } }, { installed: ['Seal'] });
  w.ex.start();
  delete w.loaded.Seal.refresh;
  w.take();
  w.ex.sync();
  assert.deepEqual(w.take(), []);
  w.config.extras.Seal.vpn = true;
  w.ex.sync();
  assert.deepEqual(w.take(), ['Seal stop', 'Seal start']);
  assert.equal(w.loaded.Seal.pluginSearchPaths.length, 2);
});

test('Extras: ScreenSharing asks for the address before connecting anywhere', () => {
  const w = world({ ScreenSharing: { enabled: true } }, { installed: ['ScreenSharing'] });
  w.ex.start();
  w.take();
  w.bound[0].fn();
  assert.deepEqual(w.take(), ['alert Screen sharing: fill in "Address of the Mac" in windOh Settings, Extras']);
  w.config.extras.ScreenSharing.host = 'studio.local';
  w.ex.sync(); w.take();
  w.bound[0].fn();
  assert.deepEqual(w.take(), ['ScreenSharing toggle']);
  delete w.config.extras.ScreenSharing.host;
  w.loaded.ScreenSharing.isConnected = () => true;
  w.ex.sync(); w.take();
  w.bound[0].fn();
  assert.deepEqual(w.take(), ['ScreenSharing toggle'], 'can still end an open session');
});

// ---- AppHotkeys and lists --------------------------------------------------------------------

const APPS = [{ app: 'Safari', hotkey: [HYPER, 's'] }, { app: 'Visual Studio Code', hotkey: [['alt'], 'v'] }, { app: 'Mail' }];

test('lists: rows are checked and the bad one is named', () => {
  const problem = apps => X.extrasProblem({ AppHotkeys: { apps } });
  assert.equal(problem(APPS), null);
  assert.equal(problem([{ app: 'Mail', hotkey: null, note: 'mine' }]), null);
  for (const [apps, text] of [
    ['Safari', 'must be a list'],
    [['Safari'], 'row 1: must be an object'],
    [[APPS[0], { hotkey: [HYPER, 'x'] }], 'row 2: "app" is missing'],
    [[{ app: '' }], 'row 1: "app" is missing'],
    [[{ app: 5 }], 'row 1: "app" must be the app\'s name'],
    [[{ app: 'Safari.app' }], 'without ".app"'],
    [[{ app: '/Applications/Safari' }], 'must be the app\'s name'],
    [[{ app: 'Safari', hotkey: 's' }], 'row 1: "hotkey" must look like'],
  ]) assert.ok((problem(apps) || '').includes(text), JSON.stringify(apps) + ': ' + problem(apps));
});

test('comboUsers: shortcuts in a list count while the extra is on, with their row', () => {
  const at = (enabled, spec) => users(Object.assign(C.defaultConfig(), { extras: { AppHotkeys: { enabled, apps: APPS } } }), spec);
  assert.deepEqual(at(true, [['alt'], 'v']), [{ kind: 'extra', name: 'AppHotkeys', label: 'Visual Studio Code', row: 1 }]);
  assert.deepEqual(at(false, [['alt'], 'v']), []);
});

test('Extras: AppHotkeys toggles the app of the shortcut, and only while on', () => {
  const w = world({ AppHotkeys: { enabled: true, apps: APPS } }, { installed: ['AppHotkeys'] });
  w.ex.start();
  w.loaded.AppHotkeys.toggle = name => w.log.push('toggle ' + name);
  assert.deepEqual(w.loaded.AppHotkeys.apps, {}, 'the Spoon binds none itself');
  assert.deepEqual(w.ex.status.AppHotkeys, { state: 'on', rows: { 0: 'Save layout' } });
  assert.deepEqual(w.bound.map(b => b.key), ['v']);
  w.take();
  w.bound[0].fn();
  assert.deepEqual(w.take(), ['toggle Visual Studio Code']);
  w.config.extras.AppHotkeys.apps = [{ app: 'Mail', hotkey: [HYPER, 'x'] }, { app: 'Notes', hotkey: [HYPER, 'x'] }];
  w.ex.sync();
  assert.deepEqual(w.ex.status.AppHotkeys.rows, { 1: 'Mail' });
  assert.equal(w.bound.length, 1);
  w.windOh.settings.recording = true;
  w.ex.bindHotkeys();
  assert.equal(w.bound.length, 0);
  w.windOh.settings.recording = false;
  w.ex.bindHotkeys();
  w.ex.stop();
  assert.deepEqual(w.bound, []);
});

test('Extras: a list shortcut gives way to an earlier extra', () => {
  const w = world({ FocusBorder: { enabled: true }, AppHotkeys: { enabled: true, apps: [{ app: 'Books', hotkey: [HYPER, 'b'] }] } }, { installed: ['AppHotkeys', 'FocusBorder'] });
  w.ex.start();
  assert.deepEqual(w.ex.status.AppHotkeys.rows, { 0: 'Show or hide the border' });
});

test('AppHotkeys: a row can name a Chrome account', () => {
  const apps = [{ app: 'Google Chrome', account: 'Work', hotkey: [HYPER, 'x'] }];
  assert.equal(X.extrasProblem({ AppHotkeys: { apps } }), null);
  assert.match(X.extrasProblem({ AppHotkeys: { apps: [{ app: 'Google Chrome', account: 5 }] } }), /row 1: "account" must be a name/);
  assert.equal(X.isChromeRow(apps[0]), true);
  assert.equal(X.isChromeRow({ app: 'google chrome', account: 'Work' }), true);
  assert.equal(X.isChromeRow({ app: 'Google Chrome' }), false);
  assert.equal(X.isChromeRow({ app: 'Safari', account: 'Work' }), false);
  const config = Object.assign(C.defaultConfig(), { extras: { AppHotkeys: { enabled: true, apps } } });
  assert.equal(users(config, [HYPER, 'x'])[0].label, 'Google Chrome, Work');
});

test('Extras: a Chrome account\'s shortcut goes to the account, the others to the Spoon', async () => {
  const w = world({ AppHotkeys: { enabled: true, apps: [
    { app: 'Google Chrome', account: 'Work', hotkey: [HYPER, 'x'] }, { app: 'Google Chrome', hotkey: [HYPER, 'y'] }, { app: 'Safari', account: 'Work', hotkey: [HYPER, 'w'] }] } }, { installed: ['AppHotkeys'] });
  w.ex.start();
  w.loaded.AppHotkeys.toggle = name => w.log.push('toggle ' + name);
  const chrome = require('../windOh.spoon2/hs/chrome.js');
  const real = chrome.goTo;
  chrome.goTo = async name => { w.log.push('account ' + name); return name === 'Work'; };
  try {
    w.take();
    for (const b of w.bound) b.fn();
    assert.deepEqual(w.take(), ['account Work', 'toggle Google Chrome', 'toggle Safari']);
    w.config.extras.AppHotkeys.apps[0].account = 'Gone';
    w.ex.sync();
    w.take();
    w.bound[0].fn();
    await new Promise(r => setImmediate(r));
    assert.deepEqual(w.take(), ['account Gone', 'alert Chrome has no account "Gone" in its Profiles menu']);
  } finally { chrome.goTo = real; }
});

// ---- URLDispatcher ---------------------------------------------------------------------------

test('siteRegex: a site, its subdomains and its parts, but not look-alikes', () => {
  const hit = (site, url) => X.siteRegex(site).test(url);
  for (const [site, url] of [
    ['example.com', 'https://example.com'], ['example.com', 'http://Example.com:8080/x'], ['example.com', 'https://docs.example.com/?a=1'],
    ['https://example.com/', 'https://example.com#top'], ['example.com', 'https://me:pw@example.com/'],
    ['example.com/team', 'https://example.com/team'], ['example.com/team', 'https://example.com/team/x'], ['example.com/team', 'https://example.com/team?x'],
    ['example.com/a*z', 'https://example.com/abcz/1'], ['example.com/a*', 'https://example.com/abc'], ['example.com/a+b?c=(1)', 'https://example.com/a+b?c=(1)'],
    ['localhost:3000', 'http://localhost:3000/'], ['example.com/team/', 'https://example.com/team'], ['example.com', 'https://example.com./x'],
    ['example.com/café', 'https://example.com/caf%C3%A9/1'], ['example.com/*/b*c', 'https://example.com/a/b/bxc'], ['example.com/a**b', 'https://example.com/axb'],
  ]) assert.ok(hit(site, url), site + ' ' + url);
  for (const [site, url] of [
    ['example.com', 'https://example.com.evil.net/'], ['example.com', 'https://example.com@evil.net/'], ['example.com', 'https://example.com:1@evil.net/'],
    ['example.com', 'https://myexample.com/'], ['example.com', 'https://evil.net/example.com'], ['example.com', 'https://evil.net/?u=https://example.com/'],
    ['example.com', 'https://examplexcom/'], ['example.com/team', 'https://example.com/teams'], ['localhost:3000', 'http://localhost:3001/'], ['example.com/*/x', 'https://example.com/a/xy'],
  ]) assert.ok(!hit(site, url), site + ' ' + url);
});

test('siteRegex: a word anywhere in the link', () => {
  const r = X.siteRegex('*acme.io*');
  for (const url of ['https://acme.io', 'https://www.ACME.io/x', 'https://code.example/acme.io/app', 'https://example.com/?next=https%3A%2F%2Facme.io%2F', 'https://mail.example/?authuser=me@acme.io']) assert.ok(r.test(url), url);
  for (const url of ['https://example.com/', 'https://acmexio.com/']) assert.ok(!r.test(url), url);
  const problem = site => X.extrasProblem({ URLDispatcher: { rules: [{ site, browser: 'com.apple.Safari' }] } });
  for (const ok of ['*acme*', '*acme-team*', 'example.com/*acme*']) assert.equal(problem(ok), null, ok);
  for (const bad of ['**', '*a*', '*acme', '*a b*', '*a*b*', '*x/y*']) assert.match(problem(bad) || '', /must be a site/, bad);
});

test('URLDispatcher: wrong rules are refused', () => {
  const problem = e => X.extrasProblem({ URLDispatcher: e }) || '';
  const chrome = 'com.google.Chrome';
  assert.equal(problem({ fallback: chrome, fallbackProfile: 'Profile 1', rules: [{ site: 'example.com', browser: chrome, profile: 'Default' }] }), '');
  for (const site of ['exa mple.com', 'ftp://x.com', '*.com', '-x', 'a.com/*/*/*/*', 'mailto:me@x.com']) assert.match(problem({ rules: [{ site, browser: chrome }] }), /row 1: "site" must be a site/, site);
  assert.match(problem({ rules: [{ site: 'example.com' }] }), /row 1: "browser" is missing/);
  assert.match(problem({ rules: [{ site: 'example.com', browser: chrome, profile: 'a\nb' }] }), /"profile" must be a name/);
  assert.match(problem({ profiles: [{ name: 'Work', folder: '../x' }] }), /"folder" must be the folder name/);
  assert.match(problem({ profiles: [{ name: 'Work' }] }), /"folder" is missing/);
  assert.match(problem({ apps: [{ app: 'Slack' }] }), /"browser" is missing/);
  assert.match(problem({ fallback: '' }), /must be a bundle ID/);
  assert.match(problem({ fallback: 'net.tenshu.hammerspoon-2' }), /send the link to itself/);
});

test('openWith: a link is always one argument, and only web links pass', () => {
  const url = 'https://example.com/?a=1&b=$(x) "y"; z';
  assert.deepEqual(X.openWith(url, 'com.google.Chrome', 'Profile 1'), { bundleID: 'com.google.Chrome', args: ['-n', '-b', 'com.google.Chrome', '--args', '--profile-directory=Profile 1', url] });
  assert.deepEqual(X.openWith(url, 'com.google.Chrome', ''), { bundleID: 'com.google.Chrome' });
  assert.deepEqual(X.openWith(url, 'com.apple.Safari', 'Profile 1'), { bundleID: 'com.apple.Safari' });
  assert.equal(X.openWith('--load-extension=x', 'com.google.Chrome', 'Default'), null);
  assert.equal(X.openWith('file:///etc/hosts', 'com.apple.Safari'), null);
});

// The Spoon's own matching, in short.
function dispatcher() {
  let patterns = [];
  let started = false;
  return {
    configure(c) { patterns = c.urlPatterns; },
    start() { started = true; global.hs.urlevent.httpCallback = (s, h, p, url) => patterns.find(x => x.regex.test(url)).handler(url); },
    stop() { if (started) global.hs.urlevent.httpCallback = null; started = false; },
  };
}
function linkWorld(e, opts) {
  const w = world({ URLDispatcher: e }, Object.assign({ installed: ['URLDispatcher'] }, opts));
  const load = global.hs.spoons.load;
  global.hs.spoons.load = name => { if (name === 'URLDispatcher') return w.loaded[name] || (w.loaded[name] = dispatcher()); return load(name); };
  w.link = url => { w.take(); global.hs.urlevent.httpCallback('https', '', {}, url, -1); return w.take(); };
  return w;
}
const CHROME = 'com.google.Chrome';

test('Extras: links go to the browser and profile of their site, others to the fallback', () => {
  const w = linkWorld({ enabled: true, fallback: 'org.mozilla.firefox', rules: [{ site: 'work.com', browser: CHROME, profile: 'Profile 2' }, { site: 'gone.com', browser: 'gone' }] }, { gone: ['gone'] });
  w.ex.start();
  assert.deepEqual(w.link('https://work.com/a'), ['/usr/bin/open -n|-b|com.google.Chrome|--args|--profile-directory=Profile 2|https://work.com/a']);
  assert.deepEqual(w.link('https://other.com/'), ['open https://other.com/ in org.mozilla.firefox']);
  assert.deepEqual(w.link('https://gone.com/'), ['open https://gone.com/ in org.mozilla.firefox'], 'its browser was removed');
  w.config.extras.URLDispatcher.fallback = 'gone';
  w.ex.sync();
  assert.deepEqual(w.link('https://other.com/'), ['open https://other.com/ in com.apple.Safari']);
});

test('Extras: links still open after the emergency stop and with the extra off', () => {
  const w = linkWorld({ enabled: true, fallback: 'org.mozilla.firefox' });
  w.ex.start();
  w.ex.stop();
  assert.deepEqual(w.link('https://a.com/'), ['open https://a.com/ in org.mozilla.firefox']);
  const again = w.again();
  again.start();
  w.config.extras.URLDispatcher = { enabled: false, fallback: 'org.other' };
  again.sync();
  assert.deepEqual(w.link('https://a.com/'), ['open https://a.com/ in org.other']);
});

test('Extras: a failed Chrome profile start still opens the link', async () => {
  const w = linkWorld({ enabled: true, fallback: CHROME, fallbackProfile: 'Default' }, { openFails: true });
  w.ex.start();
  w.link('https://a.com/');
  await new Promise(r => setImmediate(r));
  assert.deepEqual(w.take(), ['open https://a.com/ in com.google.Chrome']);
});

test('Extras: links are left alone if the extra was never used, or is the user\'s own', () => {
  const w = world({}, {});
  w.ex.start();
  assert.equal(global.hs.urlevent.httpCallback, null);
  const v = world({ URLDispatcher: { enabled: true } }, { users: ['URLDispatcher'] });
  v.ex.start(); v.ex.stop();
  assert.equal(global.hs.urlevent.httpCallback, null);
});

test('siteRegex: a long link that does not match is refused quickly', () => {
  const t = Date.now();
  assert.equal(X.siteRegex('x.com/a*a*a*z').test('https://x.com/' + 'a'.repeat(20000)), false);
  assert.ok(Date.now() - t < 500, (Date.now() - t) + ' ms');
});

test('Extras: links are not lost when the settings file lacks the extra or has an error', () => {
  const w = world({}, { browser: 'net.tenshu.hammerspoon-2' });
  w.ex.start();
  global.hs.urlevent.httpCallback('https', '', {}, 'https://a.com/', -1);
  assert.deepEqual(w.take(), ['open https://a.com/ in com.apple.Safari']);
  const v = linkWorld({ enabled: true });
  v.ex.start();
  delete v.config.extras.URLDispatcher;
  v.ex.sync();
  assert.deepEqual(v.link('https://a.com/'), ['open https://a.com/ in com.apple.Safari']);
});

test('Extras: a link callback of the user\'s own is never replaced', () => {
  const mine = () => {};
  const w = linkWorld({ enabled: true }, { callback: mine });
  w.ex.start();
  assert.equal(w.ex.status.URLDispatcher.state, 'error');
  assert.match(w.ex.status.URLDispatcher.error, /already takes links/);
  w.config.extras.URLDispatcher.enabled = false;
  w.ex.sync(); w.ex.stop();
  assert.equal(global.hs.urlevent.httpCallback, mine);
});

test('profileFolder: a name from the list, or a folder; never a folder Chrome would have to make', () => {
  const list = [{ name: 'Work', folder: 'Profile 2' }, { name: 'Default', folder: 'Profile 5' }];
  for (const [name, want] of [['Work', 'Profile 2'], [' work ', 'Profile 2'], ['Default', 'Profile 5'], ['Profile 1', 'Profile 1'], ['profile 1', 'Profile 1'], ['Wrok', ''], ['', ''], [undefined, ''], ['../x', '']]) assert.equal(X.profileFolder(list, name), want, String(name));
  assert.equal(X.profileFolder([{ name: 'Guest', folder: 'Guest Profile' }], 'guest profile'), 'Guest Profile');
  for (const n of ['Default', 'Guest Profile']) assert.equal(X.profileFolder([], n), n, 'without a list, as before');
  assert.equal(X.profileFolder(undefined, '../x'), '');
});

test('rowForApp: by name, bundle ID or file name', () => {
  const rows = [{ app: 'WhatsApp' }, { app: 'com.tinyspeck.slackmacgap' }, { app: 'Visual Studio Code' }];
  assert.equal(X.rowForApp(rows, { app: '\u200eWhatsApp', bundleID: 'net.whatsapp.WhatsApp' }), rows[0]);
  assert.equal(X.rowForApp(rows, { app: 'Slack', bundleID: 'com.tinyspeck.slackmacgap' }), rows[1]);
  assert.equal(X.rowForApp(rows, { app: 'Code', bundleID: 'com.microsoft.VSCode', path: '/Applications/Visual Studio Code.app/' }), rows[2]);
  assert.equal(X.rowForApp(rows, { app: 'Mail', bundleID: 'com.apple.mail', path: '/System/Applications/Mail.app' }), null);
  assert.equal(X.rowForApp(rows, null), null);
});

test('Extras: links from an app go to its account, after the sites and before the fallback', () => {
  const chat = { name: 'Chat', bundleID: 'org.chat', bundlePath: '/Applications/Chat.app' };
  const w = linkWorld({ enabled: true, fallback: 'com.apple.Safari', profiles: [{ name: 'Work', folder: 'Profile 2' }],
    rules: [{ site: 'mine.com', browser: CHROME, profile: 'Default' }], apps: [{ app: 'chat', browser: CHROME, profile: 'work' }] });
  let front = chat; const on = [];
  Object.assign(global.hs.application, { frontmost: () => front, on: (e, fn) => on.push(fn), off: (e, fn) => on.splice(on.indexOf(fn), 1) });
  w.ex.start(); w.ex.sync();
  const at = p => '/usr/bin/open -n|-b|com.google.Chrome|--args|--profile-directory=' + p + '|';
  assert.equal(on.length, 1);
  assert.deepEqual(w.link('https://a.com/'), [at('Profile 2') + 'https://a.com/']);
  assert.deepEqual(w.link('https://mine.com/'), [at('Default') + 'https://mine.com/'], 'a site comes first');
  front = { name: 'Hammerspoon 2', bundleID: X.HAMMERSPOON };
  assert.deepEqual(w.link('https://a.com/'), [at('Profile 2') + 'https://a.com/'], 'Hammerspoon came to the front to take the link');
  front = { name: 'Mail', bundleID: 'com.apple.mail' }; on[0]();
  front = { name: 'Hammerspoon 2', bundleID: X.HAMMERSPOON };
  assert.deepEqual(w.link('https://a.com/'), ['open https://a.com/ in com.apple.Safari']);
  w.config.extras.URLDispatcher.apps = []; w.ex.sync();
  assert.equal(on.length, 0, 'nothing is watched without such a row');
  w.config.extras.URLDispatcher.apps = [{ app: 'Chat', browser: CHROME }]; w.ex.sync();
  w.ex.stop();
  assert.equal(on.length, 0);
});

// ---- Statuslets ------------------------------------------------------------------------------

test('splitCommand: words, quotes and escapes, and nothing a shell would do', () => {
  const f = X.splitCommand;
  assert.deepEqual(f('/sbin/ping -c 1  1.1.1.1 '), ['/sbin/ping', '-c', '1', '1.1.1.1']);
  assert.deepEqual(f('/bin/sh -c "a | b \\"c\\" $x" \'d "e\''), ['/bin/sh', '-c', 'a | b "c" $x', 'd "e']);
  assert.deepEqual(f('/a\\ b/c "" x"y z"\'\''), ['/a b/c', '', 'xy z']);
  assert.deepEqual(f('/x "a\\nb" $(rm) ; > *'), ['/x', 'a\\nb', '$(rm)', ';', '>', '*']);
  assert.deepEqual(f('/x "\\$a \\`b\\`"'), ['/x', '$a `b`']);
  for (const bad of ['', '  ', 'ping x', '~/x', '/x "a', "/x 'a", '/x \\', '/', '/x\na']) assert.equal(f(bad), null, JSON.stringify(bad));
});

test('Statuslets: the settings become checks for the Spoon, and wrong ones are refused', () => {
  const config = e => X.spoonConfig('Statuslets', X.values({ extras: { Statuslets: e } }, X.find('Statuslets')));
  assert.deepEqual(config({}).statuslets, []);
  const c = config({ checks: [{ name: 'Net', command: '/sbin/ping -c 1 "a b"', interval: 60 }, { name: 'B', command: '/x' }], ok: '#00FF00', backdrop: false });
  assert.deepEqual(c.statuslets, [{ name: 'Net', command: '/sbin/ping', args: ['-c', '1', 'a b'], interval: 60 }, { name: 'B', command: '/x', args: [], interval: 300 }]);
  assert.equal(c.colors.ok, '#00FF00');
  assert.equal(c.backgroundColor, null);
  const problem = row => X.extrasProblem({ Statuslets: { checks: [row] } }) || '';
  assert.match(problem({ name: 'Net' }), /row 1: "command" is missing/);
  assert.match(problem({ name: 'Net', command: 'ping' }), /full path of a program/);
  assert.match(problem({ name: 'Net', command: ['/x'] }), /full path of a program/);
  assert.match(problem({ name: 'Net', command: '/x', interval: 0 }), /"interval" must be a number from 5/);
  assert.match(problem({ name: 'x'.repeat(41), command: '/x' }), /at most 40/);
});

test('Extras: Statuslets restarts when a check changes', () => {
  const w = world({ Statuslets: { enabled: true, checks: [{ name: 'A', command: '/a' }] } }, { installed: ['Statuslets'] });
  w.ex.start();
  delete w.loaded.Statuslets.refresh;
  assert.deepEqual(w.take(), ['Statuslets start']);
  w.ex.sync();
  assert.deepEqual(w.take(), []);
  w.config.extras.Statuslets.checks[0].command = '/b';
  w.ex.sync();
  assert.deepEqual(w.take(), ['Statuslets stop', 'Statuslets start']);
});

test('Extras: a status check runs its command with a time limit, and says whether it worked', async () => {
  const checks = [{ name: 'A', command: '/a "b c"' }, { name: 'B', command: '/b', interval: 10 }];
  const w = world({ Statuslets: { enabled: true, checks } }, { installed: ['Statuslets'] });
  w.ex.start();
  const [a, b] = w.loaded.Statuslets.statuslets;
  assert.equal(a.command, undefined, 'the Spoon would prefer it to the check');
  assert.deepEqual([a.name, a.interval, b.interval], ['A', 300, 10]);
  const calls = [];
  global.hs.task.runAsync = (...c) => { calls.push(c); return c[0] === '/a' ? Promise.resolve({}) : Promise.reject(new Error('1')); };
  assert.equal(await a.check(), true);
  assert.equal(await b.check(), false);
  assert.deepEqual(calls, [['/a', ['b c'], { timeout: 30 }], ['/b', [], { timeout: 10 }]]);
});

// ---- Caffeine --------------------------------------------------------------------------------

test('Extras: the Caffeine shortcut says whether the display stays awake', () => {
  const w = world({ Caffeine: { enabled: true } }, { installed: ['Caffeine'] });
  let awake = false;
  global.hs.power = { isSleepPrevented: () => awake };
  w.ex.start();
  assert.deepEqual(w.take(), ['Caffeine start'], 'it starts without keeping the display awake');
  w.loaded.Caffeine.toggle = () => { awake = !awake; };
  w.bound[0].fn();
  w.bound[0].fn();
  assert.deepEqual(w.take(), ['alert The display stays awake', 'alert The display can sleep']);
  w.ex.stop();
  assert.deepEqual(w.take(), ['Caffeine stop']);
});

// ---- the settings list -----------------------------------------------------------------------

test('Extras: each has a short name and a group for the settings list', () => {
  assert.equal(new Set(X.CATALOG.map(x => x.title)).size, X.CATALOG.length);
  for (const x of X.CATALOG) {
    assert.ok(x.title.length <= 18, x.title);
    assert.ok(X.GROUPS.includes(x.group), x.name);
  }
  for (const g of X.GROUPS) assert.ok(X.CATALOG.some(x => x.group === g), g);
});

// ---- ClaudeTint, windOh's own ------------------------------------------------------------------

test('Extras: a bundled one is never downloaded, and a copy init.js loads is left alone', () => {
  const file = require.resolve('../windOh.spoon2/bundled/ClaudeTint.js');
  const log = [];
  const mine = { start() { log.push('start'); }, stop() { log.push('stop'); }, refresh() { log.push('refresh'); } };
  require.cache[file] = { id: file, filename: file, loaded: true, exports: mine };
  try {
    const w = world({ ClaudeTint: { enabled: true, match: 'work-data', color: '#FF0080' } });
    w.ex.start();
    assert.deepEqual([w.ex.status.ClaudeTint.state, w.take(), log.splice(0)], ['on', [], ['start']]);
    assert.equal(mine.match, 'work-data');
    assert.deepEqual(mine.color, { red: 1, green: 0, blue: 128 / 255 });
    w.config.extras.ClaudeTint.width = 9;
    w.ex.sync();
    assert.deepEqual([mine.width, log.splice(0)], [9, ['refresh']]);
    w.bound.find(b => b.key === 't').fn();
    w.ex.stop();
    assert.deepEqual(log.splice(0), ['stop']);
    const v = world({ ClaudeTint: { enabled: true, match: 'work-data' } }, { users: ['ClaudeTint'] });
    v.ex.start();
    assert.deepEqual([v.ex.status.ClaudeTint.state, v.take(), v.bound, log], ['yours', [], [], []]);
  } finally { delete require.cache[file]; }
});

test('ClaudeTint: a folder typed with ~ or $HOME matches the whole path', () => {
  const m = match => X.spoonConfig('ClaudeTint', X.values({ extras: { ClaudeTint: { match } } }, X.find('ClaudeTint'))).match;
  assert.deepEqual(['~/.work', '$HOME/.work', '${HOME}/.work', '/Users/x/.work', '.work', ''].map(m), ['/.work', '/.work', '/.work', '/Users/x/.work', '.work', '']);
});

function claudes(list) {
  const drawn = [], on = {}, front = [], alerts = [], opens = [], reopens = [], apps = {};
  global.hs = {
    ui: { alert: t => ({ duration: () => ({ show() { alerts.push(t); } }) }) },
    appinfo: { pid: 1 },
    application: { runningApplications: () => list.map(c => ({ pid: c.pid, bundleID: 'com.anthropic.claudefordesktop', activate() { front.push(c.pid); } })), on(e, fn) { apps[e] = fn; }, off() {} },
    task: { runAsync: async (path, args) => { if (path === '/usr/bin/open') { opens.push(args.join(' ')); return {}; } if (path === '/usr/bin/osascript') { reopens.push(args.at(-1)); if (hs.failReopen) throw new Error('no'); return {}; } return { stdout: list.find(c => c.pid === Number(args[2])).command }; } },
    timer: { doAfter: (s, fn) => { const t = setTimeout(fn, 0); return { stop() { clearTimeout(t); } }; } },
    window: { allWindows: () => hs.window.orderedWindows(), orderedWindows: () => list.flatMap(c => c.windows.map(w => Object.assign({ pid: c.pid, isStandard: true }, w))) },
    windowfilter: { create: () => { const f = { setOverrideRule: () => f, on(e, fn) { on[e] = fn; }, off(e) { delete on[e]; } }; return f; } },
    canvas: { create: f => {
      const c = { frame: f, els: null, destroy() { drawn.splice(drawn.indexOf(c), 1); } };
      for (const k of ['level', 'behaviorList', 'clickActivating', 'ignoreMouseEvents', 'show']) c[k] = () => c;
      c.setFrame = r => { c.frame = r; return c; }; c.replaceElements = e => { c.els = e; return c; };
      drawn.push(c); return c;
    } },
  };
  const file = require.resolve('../windOh.spoon2/bundled/ClaudeTint.js');
  delete require.cache[file];
  return { tint: require(file), drawn, on, front, alerts, opens, reopens, quit: a => apps.didTerminate(a), settle: () => new Promise(r => setTimeout(r, 20)) };
}
const at = (id, x) => ({ id, frame: { x, y: 0, w: 100, h: 100 } });

test('ClaudeTint: marks only the second Claude, and only windows nothing covers', async () => {
  const list = [
    { pid: 10, command: '/Applications/Claude', windows: [at(1, 0)] },
    { pid: 11, command: '/Applications/Claude --user-data-dir=/x/work-data', windows: [at(2, 50), at(3, 300)] },
  ];
  const w = claudes(list);
  w.tint.start(); await w.settle();
  assert.deepEqual(w.drawn, [], 'without its folder, nothing is marked');
  w.tint.match = 'work-data'; w.tint.label = 'Work';
  w.tint.refresh(); await w.settle();
  assert.deepEqual(w.drawn.map(c => c.frame.x), [300], 'window 2 is partly covered');
  assert.equal(w.drawn[0].els.find(e => e.type === 'text').text, 'Work');
  list.reverse(); w.on.windowFocused(); await w.settle();
  assert.deepEqual(w.drawn.map(c => c.frame.x).sort(), [300, 50]);
  list.unshift({ pid: 1, command: 'Hammerspoon', windows: [Object.assign(at(8, 300), { isStandard: false }), at(9, 60)] });
  w.on.windowFocused(); await w.settle();
  assert.deepEqual(w.drawn.map(c => c.frame.x), [300], 'the settings window covers 2; a canvas covers nothing');
  w.tint.stop(); await w.settle();
  assert.deepEqual([w.drawn, w.on], [[], {}]);
});

test('ClaudeTint: goes to either Claude, and opens one that is not running', async () => {
  const small = at(4, 0); small.isMinimized = true; small.focus = () => { small.focused = true; };
  const list = [{ pid: 11, command: '/Applications/Claude --user-data-dir=/x/work-data', windows: [small] }, { pid: 10, command: '/Applications/Claude', windows: [at(1, 0)] }];
  const w = claudes(list);
  // The list's own windows, so that a change to one stays.
  hs.window.allWindows = () => list.flatMap(c => c.windows.map(v => Object.assign(v, { pid: c.pid, isStandard: true })));
  w.tint.match = 'work-data';
  await w.tint.focusMain(); await w.tint.focusSecond();
  assert.deepEqual([w.front, w.opens, w.alerts, small.isMinimized, small.focused], [[10, 11], [], [], false, true]);
  list.length = 0;
  await w.tint.focusMain(); await w.tint.focusMain();
  assert.deepEqual(w.opens.splice(0), ['-n -b com.anthropic.claudefordesktop'], 'opened once');
  await w.tint.focusSecond();
  assert.match(w.alerts.splice(0).join(), /^The second Claude is not running\. To open it/);
  w.tint.opener = 'Claude Work'; await w.tint.focusSecond();
  assert.deepEqual([w.opens.splice(0), w.alerts], [['-a Claude Work'], []]);
  w.tint.start(); w.quit({ bundleID: 'com.anthropic.claudefordesktop' }); await w.tint.focusSecond(); w.tint.stop();
  assert.deepEqual(w.opens, ['-a Claude Work'], 'quit meanwhile: opened again');
});

test('ClaudeTint: a Claude without a window is asked to show it, never started a second time', async () => {
  const list = [{ pid: 10, command: '/Applications/Claude', windows: [] }, { pid: 11, command: '/Applications/Claude --user-data-dir=/x/work-data', windows: [] }];
  const w = claudes(list);
  w.tint.match = 'work-data'; w.tint.opener = 'Claude Work';
  await w.tint.focusMain(); await w.tint.focusSecond();
  assert.deepEqual([w.reopens.splice(0), w.front.splice(0), w.opens, w.alerts], [['10', '11'], [10, 11], [], []]);
  w.tint.opener = ''; await w.tint.focusSecond();
  assert.deepEqual([w.reopens.splice(0), w.alerts], [['11'], []], 'needs no opener');
  list.push({ pid: 12, command: '/Applications/Claude', windows: [at(1, 0)] }); w.front.length = 0;
  await w.tint.focusMain();
  assert.deepEqual([w.reopens, w.front], [[], [12]], 'a copy with a window comes first');
  list.splice(0, 3); await w.tint.focusMain();
  list.push({ pid: 13, command: '/Applications/Claude', windows: [] }); await w.tint.focusMain();
  assert.deepEqual([w.opens, w.reopens.splice(0)], [['-n -b com.anthropic.claudefordesktop'], ['13']], 'closed soon after it was opened');
  hs.failReopen = true; await w.tint.focusMain();
  assert.deepEqual([w.opens.length, w.alerts], [1, ['The main Claude could not be opened']], 'a failure starts nothing');
});

test('ClaudeTint: a press while a window is on its way back comes after it, and wins', async () => {
  const list = [{ pid: 10, command: '/Applications/Claude', windows: [] }, { pid: 11, command: '/Applications/Claude --user-data-dir=/x/work-data', windows: [at(2, 0)] }];
  const w = claudes(list), run = hs.task.runAsync;
  w.tint.match = 'work-data';
  let send; hs.task.runAsync = async (path, args) => { const r = await run(path, args); if (path === '/usr/bin/osascript') await new Promise(done => { send = done; }); return r; };
  const first = w.tint.focusMain(); await w.settle();
  const second = w.tint.focusSecond(); await w.settle();
  assert.deepEqual(w.front, [], 'waits');
  send(); await Promise.all([first, second]);
  assert.deepEqual(w.front, [11]);
});

test('ClaudeTint: of two quick presses, the last one wins', async () => {
  const small = at(4, 0); small.isMinimized = true; small.focus = () => {};
  const w = claudes([{ pid: 11, command: '/Applications/Claude --user-data-dir=/x/work-data', windows: [small] }, { pid: 10, command: '/Applications/Claude', windows: [at(1, 0)] }]);
  w.tint.match = 'work-data';
  await Promise.all([w.tint.focusSecond(), w.tint.focusMain()]);
  assert.deepEqual(w.front, [10]);
});

test('ClaudeTint: each further Claude has its own mark and shortcut, and can be opened', async () => {
  const list = [
    { pid: 10, command: '/Applications/Claude', windows: [at(1, 0)] },
    { pid: 11, command: '/Applications/Claude --user-data-dir=/x/work/desktop', windows: [at(2, 200)] },
    { pid: 12, command: '/Applications/Claude --user-data-dir=/x/work2/desktop', windows: [at(3, 400)] },
    { pid: 13, command: '/Applications/Claude --user-data-dir=/x/unknown/desktop', windows: [at(4, 600)] },
  ];
  const w = claudes(list);
  Object.assign(w.tint, X.spoonConfig('ClaudeTint', X.values({ extras: { ClaudeTint: { match: '/work/', label: 'Work', color: '#FF0000',
    others: [{ label: 'Club', match: '~/work2/', color: '#0000FF' }, { label: 'Lab', match: '/lab/', opener: 'Claude Lab' }] } } }, X.find('ClaudeTint'))));
  w.tint.start(); await w.settle();
  const seen = () => w.drawn.map(c => [c.frame.x, c.els.find(e => e.type === 'text').text, c.els[0].fillColor.red, c.els[0].fillColor.blue]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(seen(), [[200, 'Work', 1, 0], [400, 'Club', 0, 1]], 'the main one and one it does not know have no mark');
  await w.tint.focusOther(0); await w.tint.focusSecond(); await w.tint.focusMain();
  assert.deepEqual([w.front, w.opens, w.alerts], [[12, 11, 10], [], []]);
  await w.tint.focusOther(1); await w.tint.focusOther(1);
  assert.deepEqual(w.opens.splice(0), ['-a Claude Lab'], 'opened once');
  list.splice(2, 1); await w.tint.focusOther(0);
  assert.match(w.alerts.splice(0).join(), /^Claude "Club" is not running\. To open it/);
  assert.deepEqual(w.opens, []);
  w.tint.others = []; w.tint.refresh(); await w.settle();
  assert.deepEqual(seen(), [[200, 'Work', 1, 0]]);
  w.tint.match = ''; w.tint.others = [{ label: 'Work', match: '/work/', opener: '', color: { red: 0, green: 1, blue: 0 } }]; w.tint.refresh(); await w.settle();
  assert.deepEqual(seen(), [[200, 'Work', 0, 0]], 'also without a second one');
  w.tint.stop();
});

test('Extras: the shortcut of a further Claude goes to that one, and its row is checked', () => {
  const file = require.resolve('../windOh.spoon2/bundled/ClaudeTint.js');
  const log = [];
  require.cache[file] = { id: file, filename: file, loaded: true, exports: { start() {}, stop() {}, refresh() {}, focusOther: i => log.push(i) } };
  try {
    const others = [{ label: 'Club', match: '/club/' }, { label: 'Lab', match: '/lab/', key: [HYPER, '9'] }, { label: 'Pub', match: '/pub/', key: [HYPER, '2'] }];
    const w = world({ ClaudeTint: { enabled: true, match: '/work/', others } });
    w.ex.start();
    w.bound.find(b => b.key === '9').fn();
    assert.deepEqual(log, [1]);
    assert.deepEqual(Object.keys(w.ex.status.ClaudeTint.rows), ['2'], 'the second Claude has that shortcut');
  } finally { delete require.cache[file]; }
  const problem = o => parse({ ClaudeTint: { others: [o] } });
  assert.equal(problem({ label: 'Lab', match: '/lab/', color: '#112233', key: [HYPER, '3'] }).ok, true);
  for (const bad of [{ label: 'Lab' }, { match: '/lab/' }, { label: 'Lab', match: 'x' }, { label: 'Lab', match: '/lab/', color: 'red' }]) assert.equal(problem(bad).ok, false, JSON.stringify(bad));
});

test('Extras: the other shortcuts of an extra call their function, also while its marks are hidden', () => {
  const file = require.resolve('../windOh.spoon2/bundled/ClaudeTint.js');
  const log = [];
  const mine = {}; for (const k of ['start', 'stop', 'refresh', 'focusMain', 'focusSecond']) mine[k] = () => log.push(k);
  require.cache[file] = { id: file, filename: file, loaded: true, exports: mine };
  try {
    const w = world({ ClaudeTint: { enabled: true, match: 'work-data', secondKey: [HYPER, '9'] } });
    w.ex.start();
    const press = k => w.bound.find(b => b.key === k).fn();
    press('t'); press('1'); press('9');
    assert.deepEqual(log.splice(0), ['start', 'stop', 'focusMain', 'focusSecond']);
    assert.equal(mine.mainKey, undefined);
    w.config.extras.ClaudeTint.mainKey = null; w.ex.sync();
    assert.deepEqual(w.bound.map(b => b.key), ['t', '9']);
    w.config.extras.ClaudeTint.secondKey = [HYPER, 'l']; w.ex.sync();
    assert.ok(w.ex.status.ClaudeTint.rows.secondKey, 'used by windOh itself');
    delete w.config.extras.ClaudeTint.match; delete w.config.extras.ClaudeTint.secondKey; w.ex.sync(); w.take(); log.length = 0;
    press('2');
    assert.deepEqual([log, w.take().length], [[], 1], 'without the folder it asks for it');
  } finally { delete require.cache[file]; }
});

test('comboUsers: a shortcut that is an option counts, by its key', () => {
  const config = C.defaultConfig(); config.extras.ClaudeTint = { enabled: true };
  assert.deepEqual(users(config, [HYPER, '2']), [{ kind: 'extra', name: 'ClaudeTint', label: 'Go to the second Claude', row: 'secondKey' }]);
  assert.equal(parse({ ClaudeTint: { mainKey: ['x'] } }).ok, false);
});
