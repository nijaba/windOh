// core/extras.js: optional Spoons by other authors that windOh can install and run ("Extras").
// No Hammerspoon calls. windOh holds none of their code: each one is downloaded from its author's
// repository, at the commit below, the first time it is turned on.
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

// option kinds: color ("#RRGGBB"), colors (a list of them), number.
// hotkey.does: "toggle" shows or hides it; "show" calls the Spoon's show().
const CATALOG = [
  Object.assign({
    name: 'FocusBorder', title: 'Border around the active window',
    about: 'A colored line follows the active window. It hides during keyboard mode, which draws its own.',
    options: [
      { key: 'color', label: 'Color', kind: 'color', def: '#00D933' },
      { key: 'width', label: 'Thickness', kind: 'number', def: 4, min: 1, max: 30, step: 1, unit: 'pt' },
      { key: 'radius', label: 'Corner radius', hint: '0 is square.', kind: 'number', def: 16, min: 0, max: 60, step: 1, unit: 'pt' },
    ],
    hotkey: { label: 'Show or hide the border', def: [HYPER, 'b'], does: 'toggle' },
  }, CMSJ),
  Object.assign({
    name: 'MouseCircle', title: 'Pointer finder',
    about: 'Press the shortcut and rings close in on the pointer, on whichever display it is.',
    options: [
      { key: 'colors', label: 'Ring colors', kind: 'colors', def: ['#00E5FF', '#FF2D95', '#FFD60A'] },
      { key: 'dimAlpha', label: 'Dim the displays', hint: '0 is not at all, 1 is black.', kind: 'number', def: 0.45, min: 0, max: 1, step: 0.05 },
      { key: 'spotlightRadius', label: 'Clear area around the pointer', kind: 'number', def: 140, min: 20, max: 1000, step: 10, unit: 'pt' },
      { key: 'holdTime', label: 'Stay for', kind: 'number', def: 0.6, min: 0, max: 10, step: 0.1, unit: 's' },
    ],
    hotkey: { label: 'Find the pointer', def: [HYPER, 'm'], does: 'show' },
  }, CMSJ),
  Object.assign({
    name: 'ConfigReloader', title: 'Reload Hammerspoon when its files change',
    about: 'For when you edit init.js or a Spoon. Changes to windOh\'s own settings never need a reload.',
    options: [
      { key: 'debounce', label: 'Wait after the last change', kind: 'number', def: 1.5, min: 0.5, max: 10, step: 0.5, unit: 's' },
    ],
    hotkey: null,
  }, CMSJ),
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

// Its shortcut, or null.
function hotkeyOf(config, x) {
  if (!x.hotkey) return null;
  const e = entry(config, x.name);
  return e.hotkey !== undefined ? e.hotkey : x.hotkey.def;
}

function sourceURL(x) { return 'https://github.com/' + x.source + '/tree/' + x.ref + '/' + x.name + '.spoon2'; }

const isColor = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function optionProblem(o, v) {
  if (o.kind === 'color') return isColor(v) ? null : 'must be a color such as "#FF8800"';
  if (o.kind === 'colors') return Array.isArray(v) && v.length >= 1 && v.length <= 6 && v.every(isColor) ? null : 'must be a list of 1 to 6 colors such as "#FF8800"';
  return typeof v === 'number' && isFinite(v) && v >= o.min && v <= o.max ? null : 'must be a number from ' + o.min + ' to ' + o.max;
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
    const hk = e.hotkey;
    if (x.hotkey && hk !== undefined && hk !== null) {
      if (!Array.isArray(hk) || hk.length !== 2 || !Array.isArray(hk[0]) || typeof hk[1] !== 'string' || !hk[1] || !hk[0].every(m => MODS.includes(m))) {
        return at + '.hotkey" must look like [["ctrl","alt","cmd"], "k"] or null';
      }
    }
  }
  return null;
}

// Whether a reload ConfigReloader wants is only about Spoons windOh itself just installed.
// paths are relative to the config folder; names are those Spoons.
function onlyOurInstalls(paths, names) {
  return paths.length > 0 && paths.every(p => names.some(n => p.startsWith('Spoons/' + n + '/') || p.startsWith('Spoons/' + n + '.spoon2/')));
}

module.exports = { CATALOG, find, isEnabled, values, hotkeyOf, sourceURL, extrasProblem, onlyOurInstalls };
