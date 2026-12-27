// core/extras.js: optional Spoons by other authors that windOh can install and run ("Extras").
// No Hammerspoon calls. windOh holds none of their code: each one is downloaded from its author's
// repository, at the commit below, the first time it is turned on. The one exception is marked "bundled": it is
// windOh's own, in bundled/, and nothing is downloaded for it.
//
// In the settings file:
//   "extras": { "FocusBorder": { "enabled": true, "width": 6, "hotkey": [["ctrl","alt","cmd"], "b"] } }
// Everything is off unless "enabled" is true. A missing option or hotkey means the default;
// "hotkey": null means none.
'use strict';

const HYPER = ['ctrl', 'alt', 'cmd'];
const MODS = ['ctrl', 'alt', 'shift', 'cmd'];
// The commit was read and tried before it was put here. Do the same before changing it.
const CMSJ = { author: 'Chris Jones', source: 'cmsj/Spoons2', ref: '59c179a0ffad418d9a58444a2e558e0dba4e32dd' };

const { cleanName } = require('./match.js');
const { isApp } = require('./actions.js');

const FOLDER = '^[A-Za-z0-9][A-Za-z0-9 _-]{0,99}$';
const FOLDER_MUST = 'must be the folder name of a Chrome profile, such as "Default" or "Profile 1"';
const ACCOUNT = '^[^\\x00-\\x1f]{1,60}$';
const ACCOUNT_MUST = 'must be a name of at most 60 characters';
const APP_NAME = '^(?!.*\\.app$)[^/\\x00-\\x1f]{1,255}$';
const APP_NAME_MUST = 'must be the app\'s name as Finder shows it, such as "Visual Studio Code", without ".app"';
const CHECK_EVERY = 300;   // seconds, as in Statuslets
const HAMMERSPOON = 'net.tenshu.Hammerspoon-2';

// The settings page lists them by group, in the order of GROUPS.
const GROUPS = ['On screen', 'Apps and links', 'Mac and Hammerspoon'];

// option kinds: color ("#RRGGBB"), colors (a list of them, used in
// order; label and hint are for the first, lastLabel and lastHint for the last), number, check, choice (one of
// choices: [[value, label]]), text (matching pattern, or empty), list (rows with these fields, each an
// option of its own; the first field, the row's name, and those with "required" must be there), hotkey
// (a shortcut or null; "does" is the function it calls, in a list with the row's place in it), browser (its bundle ID), command (see splitCommand). "when" names a check that must be on for the option to matter. "suggest" on a text
// names what the page offers while typing: installed (apps), profiles (named in URLDispatcher), chromeAccounts (in Chrome's menu). "needs" on an extra names a text it can't
// work without.
// hotkey.does: the Spoon's function to call, or "hide" to stop it until pressed again.
const CATALOG = [
  Object.assign({
    name: 'FocusBorder', title: 'Window border', group: 'On screen',
    about: 'A colored line follows the active window. It hides during keyboard mode, which draws its own.',
    options: [
      { key: 'color', label: 'Color', kind: 'color', def: '#00D933' },
      { key: 'width', label: 'Thickness', kind: 'number', def: 4, min: 1, max: 30, step: 1, unit: 'pt' },
      { key: 'radius', label: 'Corner radius', hint: '0 is square.', kind: 'number', def: 16, min: 0, max: 60, step: 1, unit: 'pt' },
    ],
    hotkey: { label: 'Show or hide the border', def: [HYPER, 'b'], does: 'hide' },
  }, CMSJ),
  Object.assign({
    name: 'MouseCircle', title: 'Pointer finder', group: 'On screen',
    about: 'Press the shortcut and rings close in on the pointer, on whichever display it is.',
    options: [
      { key: 'colors', label: 'Ring', hint: 'The rings close in one after another, in this order.', lastLabel: 'Last ring', lastHint: 'Stays around the pointer, and colors the glow and the pulse.', kind: 'colors', def: ['#00E5FF', '#FF2D95', '#FFD60A'] },
      { key: 'dimAlpha', label: 'Dim the displays', hint: '0 is not at all, 1 is black.', kind: 'number', def: 0.45, min: 0, max: 1, step: 0.05 },
      { key: 'spotlightRadius', label: 'Clear area around the pointer', kind: 'number', def: 140, min: 20, max: 1000, step: 10, unit: 'pt' },
      { key: 'holdTime', label: 'Stay for', hint: 'After the last ring has landed and pulsed.', kind: 'number', def: 0.6, min: 0, max: 10, step: 0.1, unit: 's' },
    ],
    hotkey: { label: 'Find the pointer', def: [HYPER, 'm'], does: 'show' },
  }, CMSJ),
  Object.assign({
    name: 'ConfigReloader', title: 'Auto reload', group: 'Mac and Hammerspoon',
    about: 'Reloads Hammerspoon when you edit init.js or a Spoon. Changes to windOh\'s own settings never need a reload.',
    options: [
      { key: 'debounce', label: 'Wait after the last change', kind: 'number', def: 1.5, min: 0.5, max: 10, step: 0.5, unit: 's' },
    ],
    hotkey: null,
  }, CMSJ),
  Object.assign({
    name: 'Seal', title: 'Launcher', group: 'Apps and links',
    about: 'Type to open apps, calculate, or run your windOh actions and layouts. Some parts have a keyword to type first.',
    options: [
      { key: 'apps', label: 'Apps', kind: 'check', def: true },
      { key: 'calc', label: 'Calculator', hint: 'Return copies the result.', kind: 'check', def: true },
      { key: 'windoh', label: 'windOh actions and layouts', hint: 'Type part of a name, or "win" to list them all.', kind: 'check', def: true },
      { key: 'filesearch', label: 'Files in your home folder', hint: 'Keyword: file', kind: 'check', def: false },
      { key: 'vpn', label: 'Connect a VPN', hint: 'Keyword: vpn', kind: 'check', def: false },
      { key: 'screencapture', label: 'Screenshot to the clipboard', hint: 'Keyword: cap', kind: 'check', def: false },
      { key: 'pasteboard', label: 'Clipboard history', hint: 'Keyword: pb. Skips what password managers mark as secret.', kind: 'check', def: false },
      { key: 'historySize', label: 'Entries to keep', kind: 'number', def: 1000, min: 10, max: 10000, step: 10, integer: true, when: 'pasteboard' },
      { key: 'saveHistory', label: 'Keep the clipboard history after a restart', hint: 'Saves what is in the history and everything you copy next, unencrypted, in a file only your account can read.', kind: 'check', def: false, when: 'pasteboard' },
    ],
    hotkey: { label: 'Open the launcher', def: [HYPER, 'a'], does: 'toggle' },
    restart: true,   // reads its settings only when it starts
  }, CMSJ),
  Object.assign({
    name: 'ScreenSharing', title: 'Screen sharing', group: 'Mac and Hammerspoon',
    about: 'The shortcut connects to one Mac, or ends the session. The password stays in Screen Sharing and your keychain.',
    options: [
      { key: 'host', label: 'Address of the Mac', hint: 'A name or IP address, such as studio.local.', kind: 'text', def: '', pattern: '^([A-Za-z0-9_]([A-Za-z0-9._-]*[A-Za-z0-9_.])?|\\[[0-9A-Fa-f:.]+\\])(:[0-9]{1,5})?$', must: 'must be a name or IP address, such as "studio.local"; IPv6 goes in [ ]' },
      { key: 'user', label: 'User name on that Mac', hint: 'Lets Screen Sharing find the saved password.', kind: 'text', def: '', pattern: '^[^\\x00-\\x1f]{1,255}$', must: 'must be a user name' },
      { key: 'mode', label: 'Type', kind: 'choice', def: 'highPerformance', choices: [['highPerformance', 'High Performance: its own display'], ['standard', 'Standard: what that Mac shows']] },
      { key: 'fullscreen', label: 'Full screen once connected', kind: 'check', def: true },
    ],
    needs: 'host',
    hotkey: { label: 'Connect or disconnect', def: [HYPER, 'c'], does: 'toggle' },
  }, CMSJ),
  Object.assign({
    name: 'AppHotkeys', title: 'App shortcuts', group: 'Apps and links',
    about: 'Each shortcut opens its app or brings it to the front. Pressed again, it hides the app. With a Chrome account, it goes to that account\'s window, or opens one.',
    options: [
      { key: 'apps', label: 'Apps', kind: 'list', def: [], add: 'Add App', fields: [
        { key: 'app', label: 'App', hint: 'name in the Applications folder', kind: 'text', suggest: 'installed', pattern: APP_NAME, must: APP_NAME_MUST },
        { key: 'account', label: 'Chrome account', hint: 'optional, as in Chrome\'s Profiles menu', kind: 'text', suggest: 'chromeAccounts', pattern: ACCOUNT, must: ACCOUNT_MUST },
        { key: 'hotkey', label: 'Shortcut', kind: 'hotkey' },
      ] },
    ],
    hotkey: null,
  }, CMSJ),
  Object.assign({
    name: 'URLDispatcher', title: 'Browser for links', group: 'Apps and links',
    about: 'Links you click in other apps open in the browser, and Chrome account, that you set for their site or for the app.',
    options: [
      { key: 'profiles', label: 'Chrome accounts', hint: 'Give each Chrome profile a name to use below. Its folder is the last part of "Profile Path" on the page chrome://version, opened in that profile, such as Default or Profile 1.', kind: 'list', def: [], add: 'Add Account', fields: [
        { key: 'name', label: 'Name', kind: 'text', pattern: ACCOUNT, must: ACCOUNT_MUST },
        { key: 'folder', label: 'Folder', kind: 'text', required: true, pattern: FOLDER, must: FOLDER_MUST },
      ] },
      { key: 'fallback', label: 'All other links', hint: 'Also used while this is off or windOh is stopped.', kind: 'browser', def: 'com.apple.Safari' },
      { key: 'fallbackProfile', label: 'Chrome account for those', hint: 'Only for Google Chrome. One of the names above.', kind: 'text', suggest: 'profiles', def: '', pattern: ACCOUNT, must: ACCOUNT_MUST },
      { key: 'rules', label: 'Sites', hint: 'The first row that matches wins. "example.com" includes its subdomains; "example.com/team" only that part of it; * stands for anything. "*example*" is any link with that word in its address.', kind: 'list', def: [], add: 'Add Site', fields: [
        { key: 'site', label: 'Site', kind: 'text', pattern: '^(?:\\*[A-Za-z0-9._-]{2,60}\\*|(?!(.*\\*){4})(https?://)?[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?(/[^\\s]*)?)$', must: 'must be a site such as "example.com" or "example.com/team", with at most three *, or a word such as "*example*"' },
        { key: 'browser', label: 'Opens in', kind: 'browser', required: true },
        { key: 'profile', label: 'Chrome account', kind: 'text', suggest: 'profiles', pattern: ACCOUNT, must: ACCOUNT_MUST },
      ] },
      { key: 'apps', label: 'Links from apps', hint: 'For links no site above matches. It goes by the app you were in when the link opened.', kind: 'list', def: [], add: 'Add App', fields: [
        { key: 'app', label: 'App', kind: 'text', suggest: 'installed', pattern: '^[^/\\x00-\\x1f]{1,255}$', must: 'must be the name of an app' },
        { key: 'browser', label: 'Opens in', kind: 'browser', required: true },
        { key: 'profile', label: 'Chrome account', kind: 'text', suggest: 'profiles', pattern: ACCOUNT, must: ACCOUNT_MUST },
      ] },
    ],
    hotkey: null,
  }, CMSJ),
  Object.assign({
    name: 'Statuslets', title: 'Status lights', group: 'On screen',
    about: 'Small labeled dots in the bottom-right corner of the main display, each showing whether a command works.',
    options: [
      { key: 'checks', label: 'Checks', hint: 'Each command runs as soon as this is on, then again and again. It works if its exit code is 0. No shell is involved, so | > $ * and ~ are plain characters.', kind: 'list', def: [], add: 'Add Check', fields: [
        { key: 'name', label: 'Name', kind: 'text', width: 130, pattern: '^[^\\x00-\\x1f]{1,40}$', must: 'must be a name of at most 40 characters' },
        { key: 'command', label: 'Command', hint: 'with the full path of the program', kind: 'command', required: true },
        { key: 'interval', label: 'Every (s)', kind: 'number', def: CHECK_EVERY, min: 5, max: 86400, step: 5, width: 80 },
      ] },
      { key: 'ok', label: 'Works', kind: 'color', def: '#28C940' },
      { key: 'fail', label: 'Doesn\'t work', kind: 'color', def: '#FF3B30' },
      { key: 'textColor', label: 'Names', kind: 'color', def: '#FFFFFF' },
      { key: 'textSize', label: 'Text size', hint: 'Smaller if the names don\'t fit beside the Dock.', kind: 'number', def: 12, min: 6, max: 30, step: 1, unit: 'pt' },
      { key: 'backdrop', label: 'Dark background', hint: 'Makes the names readable on any wallpaper.', kind: 'check', def: true },
    ],
    hotkey: null,
    restart: true,   // reads its settings only when it starts
  }, CMSJ),
  Object.assign({
    name: 'Caffeine', title: 'Keep awake', group: 'Mac and Hammerspoon',
    about: 'Adds a cup to the menu bar. Click it to keep the display awake: the cup is then full. Click again to let it sleep. It starts empty.',
    options: [],
    hotkey: { label: 'Keep awake or let sleep', def: [HYPER, 'n'], does: 'toggle' },
  }, CMSJ),
  {
    name: 'ClaudeTint', title: 'Second Claude', group: 'On screen', bundled: true,
    about: 'If you run more than one Claude app, each with its own data folder, their windows get a colored border and a label, so you can tell them apart.',
    options: [
      { key: 'match', label: 'Its data folder', hint: 'What you gave as --user-data-dir when starting it, or a part of that only it has.', kind: 'text', def: '', pattern: '^[^\\x00-\\x1f]{3,255}$', must: 'must be 3 to 255 characters' },
      { key: 'opener', label: 'App that starts it', hint: 'Its shortcut below opens this app if the second Claude isn\'t running.', kind: 'text', def: '', suggest: 'installed', pattern: APP_NAME, must: APP_NAME_MUST },
      { key: 'label', label: 'Label', hint: 'Shown at the top of its windows.', kind: 'text', def: '', pattern: '^[^\\x00-\\x1f]{1,40}$', must: 'must be at most 40 characters' },
      { key: 'color', label: 'Color', kind: 'color', def: '#009E94' },
      { key: 'width', label: 'Border thickness', hint: '0 is no border.', kind: 'number', def: 5, min: 0, max: 30, step: 1, unit: 'pt' },
      { key: 'radius', label: 'Corner radius', hint: '0 is square.', kind: 'number', def: 16, min: 0, max: 60, step: 1, unit: 'pt' },
      { key: 'tint', label: 'Tint over the window', hint: '0 is none.', kind: 'number', def: 0.05, min: 0, max: 0.5, step: 0.01 },
      { key: 'mainKey', label: 'Go to the main Claude', kind: 'hotkey', def: [HYPER, '1'], does: 'focusMain' },
      { key: 'secondKey', label: 'Go to the second Claude', kind: 'hotkey', def: [HYPER, '2'], does: 'focusSecond' },
      { key: 'others', label: 'More Claudes', hint: 'For a third Claude and any after it. They share the border, corners and tint above. The data folder is as above, and no part of another\'s.', kind: 'list', def: [], add: 'Add Claude', fields: [
        { key: 'label', label: 'Label', kind: 'text', width: 78, pattern: '^[^\\x00-\\x1f]{1,40}$', must: 'must be at most 40 characters' },
        { key: 'match', label: 'Its data folder', kind: 'text', required: true, width: 158, pattern: '^[^\\x00-\\x1f]{3,255}$', must: 'must be 3 to 255 characters' },
        { key: 'opener', label: 'App that starts it', kind: 'text', width: 110, suggest: 'installed', pattern: APP_NAME, must: APP_NAME_MUST },
        { key: 'color', label: 'Color', kind: 'color', def: '#7A3FF2', width: 40 },
        { key: 'key', label: 'Shortcut', kind: 'hotkey', does: 'focusOther' },
      ] },
    ],
    needs: 'match',
    hotkey: { label: 'Show or hide the marks', def: [HYPER, 't'], does: 'hide' },
  },
];

function isObject(v) { return v != null && typeof v === 'object' && !Array.isArray(v); }
function find(name) { return CATALOG.find(x => x.name === name) || null; }
function entry(config, name) { return (config && config.extras && config.extras[name]) || {}; }
function isEnabled(config, name) { return entry(config, name).enabled === true; }

// The values to set on the Spoon: the settings file's, or the defaults.
function values(config, x) {
  const e = entry(config, x.name);
  const r = {};
  for (const o of x.options) r[o.key] = JSON.parse(JSON.stringify(e[o.key] !== undefined ? e[o.key] : o.def));
  return r;
}

// The properties to set on the Spoon for those values. Most Spoons use the same names.
function spoonConfig(name, v) {
  if (name === 'Seal') {
    // Parts with a keyword first, so the keyword wins.
    const parts = ['pasteboard', 'filesearch', 'vpn', 'screencapture', 'calc', 'apps', 'windoh'];
    return { plugins: parts.filter(p => v[p]), pasteboard_historySize: v.historySize, pasteboard_saveHistory: v.saveHistory };
  }
  // windOh binds the shortcuts and calls toggle(): the Spoon's own share one set of modifier keys.
  if (name === 'AppHotkeys') return { apps: {} };
  if (name === 'URLDispatcher') return {};   // set with its configure(), in hs/extras.js
  if (name === 'Statuslets') {
    return {
      statuslets: v.checks.map(c => { const [command, ...args] = splitCommand(c.command); return { name: c.name, command, args, interval: c.interval || CHECK_EVERY }; }),
      colors: { ok: v.ok, fail: v.fail, pending: '#8E8E93' }, textColor: v.textColor, textSize: v.textSize,
      backgroundColor: v.backdrop ? { red: 0, green: 0, blue: 0, alpha: 0.55 } : null,
    };
  }
  if (name === 'ClaudeTint') {
    const rgb = c => { const part = i => parseInt(c.slice(i, i + 2), 16) / 255; return { red: part(1), green: part(3), blue: part(5) }; };
    // The app's command line has the whole path, also if ~ or $HOME was typed in the Terminal.
    const folder = m => m.replace(/^(~|\$HOME|\$\{HOME\})(?=\/)/, '');
    const { mainKey, secondKey, ...look } = v;   // windOh binds the shortcuts
    const def = find(name).options.find(o => o.key === 'others').fields.find(f => f.key === 'color').def;
    const others = v.others.map(o => ({ label: o.label, match: folder(o.match), opener: o.opener || '', color: rgb(o.color || def) }));
    return Object.assign(look, { match: folder(v.match), color: rgb(v.color), others });
  }
  if (name === 'ScreenSharing') return Object.assign({}, v, { host: v.host || null, user: v.user || null });
  return v;
}

// A command line as [path, argument...], or null if it isn't one. Quotes and \ keep spaces together, as in
// Terminal, but no shell runs it: | > $ * and ~ are plain characters.
function splitCommand(line) {
  const out = [];
  let word = null;
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote !== "'" && c === '\\' && (!quote || '"\\$`'.includes(line[i + 1]))) {
      if (++i === line.length) return null;
      word = (word || '') + line[i];
    } else if (quote) { if (c === quote) quote = ''; else word += c; }
    else if (c === '"' || c === "'") { quote = c; word = word || ''; }
    else if (c === ' ' || c === '\t') { if (word !== null) out.push(word); word = null; }
    else word = (word || '') + c;
  }
  if (word !== null) out.push(word);
  return !quote && out.length && /^\/./.test(out[0]) && !/[\x00-\x08\x0a-\x1f]/.test(line) ? out : null;
}

// A site from the settings as a pattern for whole links. "*word*": the word is anywhere in the link.
function siteRegex(site) {
  const word = /^\*([^*]+)\*$/.exec(site);
  if (word) return new RegExp(word[1].replace(/[.]/g, '\\.'), 'i');
  const m = /^(?:https?:\/\/)?([^/:]+)(:[0-9]+)?(\/.*)?$/i.exec(site);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Links come with other letters encoded. "/team/" means the same as "/team".
  const parts = (m[3] || '').replace(/\/+$/, '').replace(/[^\x00-\x7f]+/g, encodeURIComponent).split('*');
  const end = '(?=[/?#]|$)';
  let path = '';
  let n = 0;
  parts.forEach((p, i) => {
    const text = esc(p) + (i === parts.length - 1 && p ? end : '');
    if (!text) return;
    // After a *, the first place the text is found counts, and is never given up: no slow searches.
    path += i ? '(?=(.*?' + text + '))\\' + (++n) : text;
  });
  // The end of the host is checked, so that example.com@other.site and example.com.other.site don't match.
  return new RegExp('^https?://(?:[^/?#]*@)?(?:[^/?#@:]+\\.)?' + esc(m[1]) + '\\.?' + (m[2] || '(?::[0-9]*)?') + end + path, 'i');
}

// macOS sometimes gives these in lower case.
function browserId(id) {
  return ['com.apple.Safari', 'com.google.Chrome', HAMMERSPOON].find(k => k.toLowerCase() === String(id).toLowerCase()) || id;
}

// The folder of a Chrome account named in the settings. A folder's own name works too, and without a list every name is
// a folder, as before v0.16.0. '' if it is neither: Chrome would make a new, empty profile for a folder it doesn't know.
function profileFolder(profiles, name) {
  const want = cleanName(String(name || '')).toLowerCase();
  const list = profiles || [], by = k => want && list.find(r => cleanName(r[k]).toLowerCase() === want);
  const p = by('name') || by('folder');
  if (!list.length) return new RegExp(FOLDER).test(name || '') ? name : '';
  return p ? p.folder : /^(default|profile [0-9]+)$/.test(want) ? want.replace(/^./, c => c.toUpperCase()) : '';
}

// The row for links from the app in front, {app, bundleID, path}, or null. Its name can differ from its file's.
function rowForApp(rows, front) {
  const file = String((front && front.path) || '').replace(/\/$/, '').replace(/^.*\//, '').replace(/\.app$/, '');
  return (front && rows.find(r => isApp(r.app, front) || isApp(r.app, { app: file }))) || null;
}

// How to open a link: {bundleID} or {args} for /usr/bin/open, or null if it isn't a web link.
// The link is one argument of its own, never part of a command line.
function openWith(url, bundleID, profile) {
  if (!/^https?:\/\//i.test(url)) return null;
  if (browserId(bundleID) !== 'com.google.Chrome' || !profile) return { bundleID };
  return { bundleID, args: ['-n', '-b', bundleID, '--args', '--profile-directory=' + profile, url] };
}

// Whether a row of App shortcuts is for one Chrome account. An account set for another app is ignored.
function isChromeRow(row) { return !!row.account && String(row.app).toLowerCase() === 'google chrome'; }

// The label of the text it needs and doesn't have yet, or null.
function missing(config, x) {
  return x.needs && !values(config, x)[x.needs] ? x.options.find(o => o.key === x.needs).label : null;
}

// The launcher's windOh rows: every word typed is in the name (or, with all, in the description).
function matchRows(rows, text, all) {
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean);
  const hit = rows.filter(r => { const t = (r.text + (all ? ' ' + (r.subText || '') : '')).toLowerCase(); return words.every(w => t.includes(w)); });
  return all ? hit : hit.slice(0, 9);
}

// Its shortcut, or null.
function hotkeyOf(config, x) {
  if (!x.hotkey) return null;
  const e = entry(config, x.name);
  return e.hotkey !== undefined ? e.hotkey : x.hotkey.def;
}

function sourceURL(x) { return x.bundled ? 'https://github.com/nijaba/windOh/blob/main/windOh.spoon2/bundled/' + x.name + '.js' : 'https://github.com/' + x.source + '/tree/' + x.ref + '/' + x.name + '.spoon2'; }

const isColor = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function hotkeyProblem(hk) {
  const ok = hk === null || (Array.isArray(hk) && hk.length === 2 && Array.isArray(hk[0]) && typeof hk[1] === 'string' && hk[1] && hk[0].every(m => MODS.includes(m)));
  return ok ? null : 'must look like [["ctrl","alt","cmd"], "k"] or null';
}

function listProblem(o, rows) {
  if (!Array.isArray(rows)) return 'must be a list [ ... ]';
  for (let i = 0; i < rows.length; i++) {
    const at = 'row ' + (i + 1) + ': ';
    if (!isObject(rows[i])) return at + 'must be an object';
    const none = o.fields.find((f, n) => (n === 0 || f.required) && !rows[i][f.key]);
    if (none) return at + '"' + none.key + '" is missing';
    for (const f of o.fields) {
      const bad = rows[i][f.key] !== undefined && optionProblem(f, rows[i][f.key]);
      if (bad) return at + '"' + f.key + '" ' + bad;
    }
  }
  return null;
}

function optionProblem(o, v) {
  if (o.kind === 'list') return listProblem(o, v);
  if (o.kind === 'hotkey') return hotkeyProblem(v);
  if (o.kind === 'command') return typeof v === 'string' && splitCommand(v) ? null : 'must start with the full path of a program, such as "/sbin/ping -c 1 example.com", with matching quotes';
  if (o.kind === 'browser') {
    if (typeof v !== 'string' || !/^[A-Za-z0-9.-]{1,255}$/.test(v)) return 'must be a bundle ID, such as "com.apple.Safari"';
    return browserId(v) === HAMMERSPOON ? 'can\'t be Hammerspoon: it would send the link to itself' : null;
  }
  if (o.kind === 'color') return isColor(v) ? null : 'must be a color such as "#FF8800"';
  if (o.kind === 'colors') return Array.isArray(v) && v.length >= 1 && v.length <= 6 && v.every(isColor) ? null : 'must be a list of 1 to 6 colors such as "#FF8800"';
  if (o.kind === 'check') return typeof v === 'boolean' ? null : 'must be true or false';
  if (o.kind === 'choice') return o.choices.some(c => c[0] === v) ? null : 'must be one of ' + o.choices.map(c => '"' + c[0] + '"').join(', ');
  if (o.kind === 'text') return v === '' || (typeof v === 'string' && new RegExp(o.pattern).test(v)) ? null : o.must;
  return typeof v === 'number' && isFinite(v) && v >= o.min && v <= o.max && (!o.integer || Number.isInteger(v)) ? null : 'must be a ' + (o.integer ? 'whole ' : '') + 'number from ' + o.min + ' to ' + o.max;
}

// Extras windOh doesn't know (from a later version) and unknown keys are left alone.
function extrasProblem(extras) {
  if (extras === undefined) return null;
  if (!isObject(extras)) return '"extras" must be an object';
  for (const x of CATALOG) {
    const e = extras[x.name];
    if (e === undefined) continue;
    const at = '"extras.' + x.name;
    if (!isObject(e)) return at + '" must be an object';
    if (e.enabled !== undefined && typeof e.enabled !== 'boolean') return at + '.enabled" must be true or false';
    for (const o of x.options) {
      const bad = e[o.key] !== undefined && optionProblem(o, e[o.key]);
      if (bad) return at + '.' + o.key + '" ' + bad;
    }
    const bad = x.hotkey && e.hotkey !== undefined && hotkeyProblem(e.hotkey);
    if (bad) return at + '.hotkey" ' + bad;
  }
  return null;
}

// Whether a reload ConfigReloader wants is only about Spoons windOh itself just installed.
// paths are relative to the config folder; names are those Spoons.
function onlyOurInstalls(paths, names) {
  return paths.length > 0 && paths.every(p => names.some(n => p.startsWith('Spoons/' + n + '/') || p.startsWith('Spoons/' + n + '.spoon2/')));
}

module.exports = { CATALOG, GROUPS, HAMMERSPOON, splitCommand, siteRegex, browserId, profileFolder, rowForApp, openWith, isChromeRow, find, isEnabled, values, spoonConfig, missing, matchRows, hotkeyOf, sourceURL, extrasProblem, onlyOurInstalls };
