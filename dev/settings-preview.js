// dev/settings-preview.js: writes a stand-alone settings page with a fake host, for looking at the
// page in a browser without Hammerspoon. Usage: node dev/settings-preview.js <config.json> <out.html>
const fs = require('fs');
const C = require('../windOh.spoon2/core/config.js');
const S = require('../windOh.spoon2/core/settings.js');
const { html } = require('../windOh.spoon2/hs/settings-page.js');
const [cfgPath, out, tab, err] = process.argv.slice(2);
const parsed = C.parseConfig(cfgPath ? fs.readFileSync(cfgPath, 'utf8') : '');
const data = S.pageData(parsed.config, {
  path: '~/.config/hammerspoon2/windOh.json', error: err || null, version: require('../windOh.spoon2/spoon.json').version,
  screens: [{ name: 'Studio Display', uuid: 'A' }, { name: 'Built-in Retina Display', uuid: 'B' }], setKey: 'A,B',
  apps: ['Finder', 'Safari', 'Terminal', 'TextEdit'],
  installed: ['Calendar', 'Finder', 'Google Chrome', 'Mail', 'Safari', 'Visual Studio Code'],
  chromeAccounts: ['Home', 'Work'],
  browsers: [['com.google.Chrome', 'Google Chrome'], ['com.apple.Safari', 'Safari']],
  extras: { Statuslets: { state: 'on' }, URLDispatcher: { state: 'on' }, AppHotkeys: { state: 'on', rows: { 1: 'Undo' } }, FocusBorder: { state: 'on' }, MouseCircle: { state: 'on', clash: 'Left Half' }, ConfigReloader: { state: 'error', error: 'no network' } },
});
if (tab) data.tab = tab;
const mock = `<script>
window.__data = ${JSON.stringify(data)};
window.webkit = { messageHandlers: { windoh: { postMessage(b) {
  console.log('host <-', JSON.stringify(b).slice(0, 300));
  if (b.type === 'ready') return Promise.resolve(window.__data);
  if (b.type === 'edit') { Object.assign(window.__data.config, JSON.parse(JSON.stringify(b.edits))); return Promise.resolve({ ok: true, data: window.__data }); }
  return Promise.resolve({ ok: true, data: window.__data });
} } } };
</script>`;
fs.writeFileSync(out, html(S.kit.toString()).replace('<body>', '<body>' + mock));
