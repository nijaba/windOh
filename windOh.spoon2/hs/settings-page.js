// hs/settings-page.js: the settings window's page (HTML, CSS and script) as one string.
// The page talks to hs/settings.js through webkit.messageHandlers.windoh; it never touches the
// file itself. pageMain is real code here (so it can be checked) and runs only inside the page.
'use strict';

const CSS = `
:root { color-scheme: light dark; --accent: #0a84ff; --sep: #8884; --label: CanvasText; --sub: GrayText;
  --panel: Canvas; --win: color-mix(in srgb, Canvas 94%, CanvasText); }
@supports (color: -apple-system-label) {
  :root { --accent: -apple-system-control-accent; --sep: -apple-system-separator; --label: -apple-system-label;
    --sub: -apple-system-secondary-label; --panel: -apple-system-control-background; --win: -apple-system-window-background; }
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { font: 13px -apple-system, system-ui; color: var(--label, CanvasText); background: var(--win, Canvas);
  display: flex; flex-direction: column; -webkit-user-select: none; user-select: none; cursor: default; }
input, select, textarea { font: inherit; -webkit-user-select: text; user-select: text; }
nav { display: flex; justify-content: center; gap: 2px; padding: 8px 10px 6px; border-bottom: 1px solid var(--sep, #8884); }
nav button { all: unset; display: flex; flex-direction: column; align-items: center; gap: 3px; width: 82px; padding: 5px 0 4px;
  border-radius: 7px; color: var(--sub, GrayText); font-size: 11px; }
nav button:hover { background: #8881; }
nav button.on { color: var(--accent, AccentColor); background: #8882; }
nav svg { width: 22px; height: 22px; stroke: currentColor; fill: none; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
main { flex: 1; overflow: auto; padding: 16px 22px 22px; }
footer { display: flex; align-items: center; gap: 8px; min-height: 30px; padding: 5px 14px; border-top: 1px solid var(--sep, #8884);
  font-size: 12px; color: var(--sub, GrayText); }
.err { color: #e5484d; }
footer .ok { color: var(--sub, GrayText); }
.banner { background: #e5484d22; border: 1px solid #e5484d66; border-radius: 8px; padding: 10px 12px; margin-bottom: 14px; }
.banner b { display: block; margin-bottom: 4px; }
.banner code { -webkit-user-select: text; user-select: text; }
h2 { font-size: 13px; font-weight: 600; margin: 18px 0 6px; }
h2:first-child { margin-top: 0; }
.group { background: var(--panel, Canvas); border: 1px solid var(--sep, #8884); border-radius: 8px; padding: 2px 12px; }
.row { display: flex; align-items: center; gap: 10px; min-height: 34px; padding: 5px 0; border-bottom: 1px solid var(--sep, #8883); }
.row:last-child { border-bottom: 0; }
.row > label.l { flex: 1; }
.row .hint { display: block; color: var(--sub, GrayText); font-size: 11px; margin-top: 1px; }
.row.top { align-items: flex-start; }
.muted { color: var(--sub, GrayText); }
.small { font-size: 11px; }
input[type=number] { width: 72px; text-align: right; }
input[type=text] { width: 220px; }
input[type=text], input[type=number], select { padding: 3px 6px; border-radius: 5px; border: 1px solid var(--sep, #8886);
  background: var(--panel, Field); color: inherit; }
input:focus, select:focus, button:focus-visible { outline: 3px solid color-mix(in srgb, var(--accent, AccentColor) 45%, transparent); outline-offset: 0; }
input[type=checkbox], input[type=radio] { accent-color: var(--accent, AccentColor); margin: 0 6px 0 0; }
button.b { font: inherit; padding: 3px 11px; border-radius: 6px; border: 1px solid var(--sep, #8886); background: var(--panel, ButtonFace); color: inherit; }
button.b:hover:not(:disabled) { background: #8882; }
button.b:disabled { opacity: .45; }
button.b.primary { background: var(--accent, AccentColor); color: white; border-color: transparent; }
button.b.danger { color: #e5484d; }
button.icon { padding: 2px 7px; min-width: 26px; }
.split { display: flex; gap: 16px; height: 100%; min-height: 380px; }
.list { width: 230px; flex: none; display: flex; flex-direction: column; border: 1px solid var(--sep, #8884); border-radius: 8px;
  background: var(--panel, Canvas); overflow: hidden; }
.list .items { flex: 1; overflow: auto; padding: 4px; }
.list .item { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 5px; white-space: nowrap; }
.list .item .n { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.list .item .k { color: var(--sub, GrayText); font-size: 11px; }
.list .item.on { background: var(--accent, AccentColor); color: white; }
.list .item.on .k, .list .item.on .muted { color: #fffc; }
.list .item .fold { width: 12px; color: var(--sub, GrayText); }
.list .tools { display: flex; gap: 4px; padding: 5px; border-top: 1px solid var(--sep, #8884); }
.list .tools .sp { flex: 1; }
.detail { flex: 1; min-width: 0; }
.empty { color: var(--sub, GrayText); padding: 30px 0; text-align: center; }
.grid { display: grid; gap: 2px; width: 240px; height: 150px; padding: 3px; border-radius: 6px; background: #8883; touch-action: none; }
.grid div { background: var(--panel, Canvas); border-radius: 2px; }
.grid div.on { background: var(--accent, AccentColor); }
.combo { min-width: 130px; text-align: center; }
.combo.rec { outline: 2px solid var(--accent, AccentColor); }
.chips { display: inline-flex; gap: 4px; }
.chip { font: inherit; min-width: 34px; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--sep, #8886); background: var(--panel, ButtonFace); color: inherit; }
.chip.on { background: var(--accent, AccentColor); color: white; border-color: transparent; }
.chip:disabled { opacity: .4; }
table.rules { width: 100%; border-collapse: collapse; }
table.rules th { text-align: left; font-weight: 500; color: var(--sub, GrayText); font-size: 11px; padding: 4px 6px; }
table.rules td { padding: 4px 6px; border-top: 1px solid var(--sep, #8883); }
table.rules input[type=text] { width: 100%; }
table.rules input[type=number] { width: 56px; }
table.rules select { max-width: 160px; }
table.rules button { white-space: nowrap; }
table.rules tr:has(input[type=color]) .combo:not(.rec) { min-width: 64px; }
table.rules input[type=color] { width: 36px; }
.steps .step { display: flex; align-items: center; gap: 6px; padding: 3px 0; }
.steps .step .i { width: 18px; color: var(--sub, GrayText); text-align: right; }
input[type=color] { width: 44px; height: 24px; padding: 0 2px; margin-left: 4px; }
.row .hint.err { color: #e5484d; }
.list .head { padding: 8px 8px 3px; color: var(--sub, GrayText); font-size: 11px; }
.list .item .dot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: #8886; }
.list .item .dot.on { background: #30a46c; }
.list .item .dot.bad { background: #e5484d; }
.list .item.on .dot { box-shadow: 0 0 0 1px #fffc; }
.list.stay { width: 196px; align-self: flex-start; position: sticky; top: 0; }
.rows { padding: 6px 0; border-bottom: 1px solid var(--sep, #8883); }
table.rules .hint { display: block; color: var(--sub, GrayText); font-size: 11px; margin-top: 1px; }
table.rules .hint.err { color: #e5484d; }
.row span.l { flex: 1; }
.about { color: var(--sub, GrayText); font-size: 12px; }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
`;

const ICONS = {
  general: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  actions: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15M3.5 12h8.5"/></svg>',
  layouts: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="11" height="8" rx="1.5"/><rect x="15.5" y="7" width="6" height="10" rx="1.5"/><path d="M6 17h4M8 13v4"/></svg>',
  keyboard: '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/></svg>',
  hover: '<svg viewBox="0 0 24 24"><path d="M6 3.5l11 8.2-4.6.9 2.8 5.6-2.3 1.2-2.8-5.7L6 17z"/></svg>',
  rules: '<svg viewBox="0 0 24 24"><path d="M9 7h11M9 12h11M9 17h11"/><path d="M3.5 7l1.2 1.2L7 6M3.5 12l1.2 1.2L7 11M3.5 17l1.2 1.2L7 16"/></svg>',
  extras: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 4v6M14 7h6"/></svg>',
};

// ---- the page script (runs in the web view) ------------------------------------------------
/* eslint-disable no-undef */
function pageMain(K, ICONS) {
  const TABS = [['general', 'General'], ['actions', 'Actions'], ['layouts', 'Layouts'], ['keyboard', 'Keyboard'], ['hover', 'Hover'], ['rules', 'App Rules'], ['extras', 'Extras']];
  const st = { tab: 'general', data: null, cfg: null, action: null, layout: null, extra: null, open: {}, status: '', statusErr: false, recording: null, newLayout: '', newRuleApp: '', drafts: {} };
  const clone = v => JSON.parse(JSON.stringify(v));
  const $ = s => document.querySelector(s);

  function send(type, body) {
    try { return webkit.messageHandlers.windoh.postMessage(Object.assign({ type }, body || {})); }
    catch (e) { return Promise.reject(e); }
  }

  // Tiny DOM builder: h('div', {class: 'x', onclick: fn}, child, ...)
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(5)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }

  const readOnly = () => !!(st.data && st.data.error);

  function setStatus(text, err) { st.status = text; st.statusErr = !!err; if (!err) st.confirmDelete = null; renderFooter(); }

  // Save the given sections of st.cfg. On failure the window goes back to what the file holds.
  async function commit(sections, okText) {
    if (readOnly()) return;
    const edits = {};
    for (const s of sections) edits[s] = st.cfg[s];
    let r;
    try { r = await send('edit', { edits, rev: st.data.rev }); } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
    if (r && r.data) load(r.data, true);
    else st.cfg = clone(st.data.config);
    if (r && r.ok) setStatus(okText || 'Saved', false);
    else setStatus('Not saved: ' + ((r && r.error) || 'unknown error'), true);
    render();
    return !!(r && r.ok);
  }

  function load(data, keepStatus) {
    st.data = data;
    st.cfg = clone(data.config);
    if (!keepStatus) setStatus(data.error ? '' : '', false);
  }

  // ---- controls ---------------------------------------------------------------------------
  const ids = { n: 0 };
  const nid = key => 'c-' + key;

  function check(key, label, hint, get, set) {
    return h('div', { class: 'row' },
      h('label', { class: 'l', for: nid(key) }, h('input', { type: 'checkbox', id: nid(key), checked: get(), onchange: e => set(e.target.checked) }), label,
        hint ? h('span', { class: 'hint', style: 'margin-left:22px' }, hint) : null));
  }

  function num(key, label, hint, get, set, o) {
    const opt = o || {};
    return h('div', { class: 'row' },
      h('label', { class: 'l', for: nid(key) }, label, hint ? h('span', { class: 'hint' }, hint) : null),
      h('input', { type: 'number', id: nid(key), value: get() == null ? '' : get(), min: opt.min, max: opt.max, step: opt.step || 'any',
        onchange: e => { const v = e.target.value === '' ? undefined : Number(e.target.value); set(v); } }),
      opt.unit ? h('span', { class: 'muted small', style: 'width:28px' }, opt.unit) : null);
  }

  function pick(key, label, hint, options, get, set) {
    const cur = get();
    return h('div', { class: 'row' },
      h('label', { class: 'l', for: nid(key) }, label, hint ? h('span', { class: 'hint' }, hint) : null),
      selectEl(key, options, cur, set));
  }

  function selectEl(key, options, cur, set, extra) {
    const known = options.some(o => o[0] === cur);
    const list = known || cur == null ? options : options.concat([[cur, String(cur) + ' (missing)']]);
    return h('select', Object.assign({ id: nid(key), onchange: e => { const o = list[e.target.selectedIndex]; set(o[0]); } }, extra || {}),
      list.map(([v, t]) => { const op = h('option', {}, t); if (v === cur) op.selected = true; return op; }));
  }

  function radios(key, options, get, set) {
    const cur = get();
    return h('span', { class: 'chips' }, options.map(([v, t]) =>
      h('label', { style: 'margin-right:12px' }, h('input', { type: 'radio', name: nid(key), id: nid(key + '-' + v), checked: v === cur, onchange: () => set(v) }), t)));
  }

  function textIn(key, get, set, attrs) {
    return h('input', Object.assign({ type: 'text', id: nid(key), value: get() || '', spellcheck: 'false', autocomplete: 'off',
      onchange: e => set(e.target.value), onkeydown: e => { if (e.key === 'Enter') e.target.blur(); } }, attrs || {}));
  }

  // A shortcut recorder: click, then type the keys. Esc cancels, ⌫ clears.
  function recorder(key, get, set, opts) {
    const o = opts || {};
    const rec = st.recording === key;
    const spec = get();
    return h('button', { class: 'b combo' + (rec ? ' rec' : ''), id: nid(key), disabled: readOnly(),
      onclick: e => { e.preventDefault(); startRecording(key, set, o); } },
      rec ? 'Type the shortcut…' : spec ? K.comboText(spec) : (o.empty || 'None'));
  }

  function startRecording(key, set, o) {
    if (st.recording) return;
    st.recording = key;
    send('recording', { on: true }).catch(() => {});
    setStatus('Type the new shortcut. Esc cancels; Delete clears it.', false);
    render();
    const btn = document.getElementById(nid(key));
    const stop = () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('mousedown', onBlur, true);
      st.recording = null;
      send('recording', { on: false }).catch(() => {});
    };
    const onBlur = () => { stop(); setStatus('', false); render(); };
    const onKey = e => {
      e.preventDefault(); e.stopPropagation();
      try { recordKey(e); } catch (err) { stop(); setStatus('Recording failed: ' + err.message, true); render(); }
    };
    const recordKey = e => {
      if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'].includes(e.key)) return;
      const mods = K.modsFromEvent(e);
      if (!mods.length && e.code === 'Escape') { stop(); setStatus('', false); render(); return; }
      if (!mods.length && (e.code === 'Backspace' || e.code === 'Delete')) {
        stop();
        if (o.canClear === false) { setStatus('This shortcut can be changed but not removed.', true); render(); return; }
        set(null); return;
      }
      const k = K.keyFromCode(e.code);
      if (!k) { setStatus('That key can\'t be used in a shortcut.', true); return; }
      const spec = [mods, k];
      const bad = K.comboProblem(spec);
      if (bad) { setStatus(K.comboText(spec) + ': ' + bad, true); return; }
      const users = K.comboUsers(st.cfg, spec, st.data.defaults.hotkeys, st.data.defaults.hotkeyLabels, st.data.defaults.extras)
        .filter(u => !(o.self && u.kind === o.self.kind && u.name === o.self.name && u.row === o.self.row));
      if (users.length) { setStatus(K.comboText(spec) + ' is already used by ' + users.map(u => '"' + u.label + '"').join(', ') + '. Try another.', true); return; }
      stop();
      set(spec);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onBlur);
    setTimeout(() => document.addEventListener('mousedown', onBlur, true), 0);
    if (btn) btn.focus();
  }

  function group(title, ...rows) { return [title ? h('h2', {}, title) : null, h('div', { class: 'group' }, rows)]; }

  // ---- General ----------------------------------------------------------------------------
  function opt(name) { const o = st.cfg.options; return o[name] !== undefined ? o[name] : st.data.defaults.options[name]; }
  function setOpt(name) { return v => { if (v === undefined) delete st.cfg.options[name]; else st.cfg.options[name] = v; commit(['options']); }; }

  function general() {
    const optCheck = (n, label, hint) => check('o-' + n, label, hint, () => !!opt(n), setOpt(n));
    const optNum = (n, label, hint, unit, o) => num('o-' + n, label, hint, () => opt(n), setOpt(n), Object.assign({ unit, min: 0 }, o || {}));
    return [
      group('Arrange windows',
        optCheck('autoApply', 'Arrange windows when displays change', 'Uses the layout chosen for those displays, or else the last arrangement.'),
        optCheck('applyOnWake', 'Also after wake or unlock', 'Only when the displays changed meanwhile.'),
        optCheck('notifyOnAutoApply', 'Show a notification with Undo after arranging')),
      group('Menu and palette',
        optCheck('menuBar', 'Show windOh in the menu bar', 'Without it, use the hotkeys or open this window from a link.'),
        h('div', { class: 'row' }, h('label', { class: 'l' }, 'Palette opens'),
          radios('o-palettePosition', [['window', 'Next to the active window'], ['center', 'In the middle of its screen']], () => opt('palettePosition'), setOpt('palettePosition')))),
      group('Timing',
        optNum('settleSeconds', 'Wait after the displays change', 'Displays often report several changes in a row.', 's', { step: 0.5 }),
        optNum('secondSetDelay', 'Place windows a second time after', 'For apps that resize in steps.', 's', { step: 0.1 }),
        optNum('launchTimeoutSeconds', 'Wait for launched apps', 'When a layout opens missing apps.', 's', { step: 1 }),
        optNum('snapshotEverySeconds', 'Remember the arrangement every', 'Used by Restore Last Arrangement.', 's', { step: 5 }),
        optNum('quietAfterChangeSeconds', 'Don\'t remember it for', 'After a display change, while windows settle.', 's', { step: 5 }),
        optNum('undoDepth', 'Undo steps kept', '', '', { min: 1, step: 1 })),
      group('Settings file',
        h('div', { class: 'row top' }, h('label', { class: 'l' }, h('span', { style: '-webkit-user-select:text;user-select:text' }, st.data.path),
          h('span', { class: 'hint' }, 'Everything here is stored in this file. You can edit it by hand too: changes show up here.')),
          h('button', { class: 'b', onclick: () => send('run', { what: 'openFile' }) }, 'Open'),
          h('button', { class: 'b', onclick: () => send('run', { what: 'revealFile' }) }, 'Show in Finder'))),
      st.data.version ? h('p', { class: 'muted small' }, 'windOh ' + st.data.version) : null,
    ];
  }

  // ---- Actions ----------------------------------------------------------------------------
  const TYPE_NAMES = [['grid', 'Grid area'], ['move', 'Move by'], ['edge', 'Move to edge'], ['center', 'Center'],
    ['resize', 'Resize'], ['grow', 'Grow'], ['shrink', 'Shrink'], ['display', 'Move to display'], ['desktop', 'Move to desktop'],
    ['fullscreen', 'Toggle full screen'], ['revert', 'Revert'], ['layout', 'Apply layout'], ['sort', 'Sort into desktops'], ['autozoom', 'Autozoom'], ['chain', 'Chain'], ['folder', 'Folder']];
  const EDGES8 = [['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom'], ['topLeft', 'Top left'], ['topRight', 'Top right'], ['bottomLeft', 'Bottom left'], ['bottomRight', 'Bottom right']];
  const ANCHORS = [['topLeft', 'Top left'], ['top', 'Top'], ['topRight', 'Top right'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right'], ['bottomLeft', 'Bottom left'], ['bottom', 'Bottom'], ['bottomRight', 'Bottom right']];
  const UNITS = [['pt', 'points'], ['%', '% of display']];

  function describe(a) {
    switch (a.type) {
      case 'grid': return a.cols + '×' + a.rows;
      case 'folder': return a.chain ? 'chain' : (a.actions || []).length + '';
      case 'chain': return (a.steps || []).length + ' steps';
      default: return '';
    }
  }

  function actionTree(list, depth, out) {
    for (const a of list || []) {
      if (!a || typeof a !== 'object') continue;
      out.push({ a, depth });
      if (a.type === 'folder' && st.open[a.name] !== false) actionTree(a.actions, depth + 1, out);
    }
    return out;
  }

  function allNames() { return K.flatten(st.cfg.actions).map(x => x.action.name); }

  function addAction(folder) {
    const sel = st.action && K.locate(st.cfg.actions, st.action);
    const a = folder ? { name: K.freeName(allNames(), 'New Folder'), type: 'folder', actions: [] }
      : Object.assign({ name: K.freeName(allNames(), 'New Action'), type: 'grid' }, clone(K.TYPE_DEFAULTS.grid));
    if (sel && sel.action.type === 'folder' && !folder) sel.action.actions.push(a);
    else if (sel) sel.list.splice(sel.index + 1, 0, a);
    else st.cfg.actions.push(a);
    st.action = a.name;
    commit(['actions'], 'Added "' + a.name + '"');
  }

  function duplicateAction() {
    const sel = st.action && K.locate(st.cfg.actions, st.action);
    if (!sel) return;
    const copy = clone(sel.action);
    const taken = allNames();
    const rename = x => { x.name = K.freeName(taken, x.name + ' copy'); taken.push(x.name); delete x.hotkey; delete x.paletteKey; if (x.type === 'folder') (x.actions || []).forEach(rename); };
    rename(copy);
    sel.list.splice(sel.index + 1, 0, copy);
    st.action = copy.name;
    commit(['actions'], 'Duplicated');
  }

  function deleteAction() {
    const sel = st.action && K.locate(st.cfg.actions, st.action);
    if (!sel) return;
    const names = K.flatten([sel.action]).map(x => x.action.name);
    const users = [];
    for (const n of names) for (const u of K.actionUsers(st.cfg, n, st.data.defaults.keyboard.keys)) users.push('"' + n + '" is used by ' + u);
    // Uses inside the deleted folder itself don't count.
    const outside = users.filter(u => !names.some(n => u.endsWith('chain "' + n + '"')));
    if (outside.length) { setStatus('Can\'t delete: ' + outside.join('; ') + '. Change that first.', true); return; }
    sel.list.splice(sel.index, 1);
    const next = sel.list[Math.min(sel.index, sel.list.length - 1)];
    st.action = next ? next.name : null;
    commit(['actions'], 'Deleted "' + names[0] + '"');
  }

  function moveAction(d) {
    const sel = st.action && K.locate(st.cfg.actions, st.action);
    if (!sel) return;
    const j = sel.index + d;
    if (j < 0 || j >= sel.list.length) return;
    const [a] = sel.list.splice(sel.index, 1);
    sel.list.splice(j, 0, a);
    commit(['actions'], 'Moved');
  }

  function actions() {
    if (!Array.isArray(st.cfg.actions)) return h('div', { class: 'empty' }, 'No actions list.');
    const rows = actionTree(st.cfg.actions, 0, []);
    if (st.action && !K.locate(st.cfg.actions, st.action)) st.action = null;
    if (!st.action && rows.length) st.action = rows[0].a.name;
    const sel = st.action && K.locate(st.cfg.actions, st.action);
    const ro = readOnly();
    const list = h('div', { class: 'list' },
      h('div', { class: 'items', tabindex: 0, id: 'action-list', onkeydown: e => listKeys(e, rows.map(r => r.a.name), n => { st.action = n; render(); }) },
        rows.map(({ a, depth }) => h('div', { class: 'item' + (a.name === st.action ? ' on' : ''), style: 'padding-left:' + (8 + depth * 16) + 'px',
          onclick: () => { st.action = a.name; render(); } },
          a.type === 'folder' ? h('span', { class: 'fold', onclick: e => { e.stopPropagation(); st.open[a.name] = st.open[a.name] === false; render(); } }, st.open[a.name] === false ? '▸' : '▾') : h('span', { class: 'fold' }),
          h('span', { class: 'n' + (a.name.startsWith('.') ? ' muted' : '') }, a.name),
          h('span', { class: 'k' }, a.hotkey ? K.comboText(a.hotkey) : a.paletteKey ? String(a.paletteKey).toUpperCase() : describe(a))))),
      h('div', { class: 'tools' },
        h('button', { class: 'b icon', title: 'New action', disabled: ro, onclick: () => addAction(false) }, '+'),
        h('button', { class: 'b icon', title: 'New folder', disabled: ro, onclick: () => addAction(true) }, '+▢'),
        h('button', { class: 'b icon', title: 'Duplicate', disabled: ro || !sel, onclick: duplicateAction }, '⧉'),
        h('button', { class: 'b icon', title: 'Delete', disabled: ro || !sel, onclick: deleteAction }, '−'),
        h('span', { class: 'sp' }),
        h('button', { class: 'b icon', title: 'Move up', disabled: ro || !sel || sel.index === 0, onclick: () => moveAction(-1) }, '↑'),
        h('button', { class: 'b icon', title: 'Move down', disabled: ro || !sel || sel.index === sel.list.length - 1, onclick: () => moveAction(1) }, '↓')));
    return h('div', { class: 'split' }, list, h('div', { class: 'detail' }, sel ? actionEditor(sel) : h('div', { class: 'empty' }, 'No actions. Add one with +.')));
  }

  function listKeys(e, names, choose) {
    const i = names.indexOf({ 'action-list': st.action, 'layout-list': st.layout, 'extra-list': st.extra }[e.currentTarget.id]);
    if (e.key === 'ArrowDown' && i < names.length - 1) { e.preventDefault(); choose(names[i + 1]); }
    if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); choose(names[i - 1]); }
  }

  function folderPaths(list, path, out, skip) {
    for (const a of list || []) {
      if (!a || a.type !== 'folder' || a === skip) continue;
      out.push([a.name, path.concat(a.name).join(' › ')]);
      folderPaths(a.actions, path.concat(a.name), out, skip);
    }
    return out;
  }

  function actionEditor(sel) {
    const a = sel.action;
    const save = text => commit(['actions'], text);
    const field = (k, conv) => v => { if (v === undefined || v === null || v === '') delete a[k]; else a[k] = conv ? conv(v) : v; save(); };
    const parentFolder = (() => { const p = K.flatten(st.cfg.actions).find(x => x.action === a); return p && p.path.length ? p.path[p.path.length - 1] : ''; })();
    const rows = [];
    rows.push(h('div', { class: 'row' }, h('label', { class: 'l', for: nid('a-name') }, 'Name',
      h('span', { class: 'hint' }, 'A name starting with "." hides it from menus and the palette.')),
      textIn('a-name', () => a.name, v => {
        const err = K.renameAction(st.cfg, a.name, v, st.data.defaults.keyboard.keys);
        if (err) { setStatus('Not renamed: ' + err, true); render(); return; }
        st.action = String(v).trim(); commit(['actions', 'rules', 'keyboard'], 'Renamed');
      })));
    rows.push(pick('a-type', 'Kind', '', TYPE_NAMES.filter(t => t[0] !== 'folder' || a.type === 'folder').filter(t => a.type !== 'folder' || t[0] === 'folder'), () => a.type, v => {
      const r = K.retype(a, v); sel.list[sel.index] = r; save();
    }));
    rows.push(pick('a-folder', 'In folder', '', [['', 'Top level']].concat(folderPaths(st.cfg.actions, [], [], a)), () => parentFolder, v => {
      sel.list.splice(sel.index, 1);
      if (!v) st.cfg.actions.push(a);
      else { const f = K.locate(st.cfg.actions, v); f.action.actions.push(a); st.open[v] = true; }
      save('Moved');
    }));
    if (a.type !== 'folder' || a.chain) {
      rows.push(h('div', { class: 'row' }, h('label', { class: 'l' }, 'Shortcut', h('span', { class: 'hint' }, 'Works everywhere. Click, then type the keys.')),
        recorder('a-hotkey', () => a.hotkey, v => { if (v) a.hotkey = v; else delete a.hotkey; save(); }, { self: { kind: 'action', name: a.name } })));
      rows.push(h('div', { class: 'row' }, h('label', { class: 'l', for: nid('a-pk') }, 'Palette and keyboard mode key', h('span', { class: 'hint' }, 'One key that runs it from the palette or in keyboard mode.')),
        textIn('a-pk', () => a.paletteKey, v => { v = String(v || '').trim().toLowerCase(); if (v.length > 1) { setStatus('Use a single key.', true); render(); return; } field('paletteKey')(v); }, { maxlength: 1, style: 'width:44px;text-align:center' })));
    }
    const body = typeFields(a, field, save);
    return [h('h2', {}, a.type === 'folder' ? 'Folder' : 'Action'), h('div', { class: 'group' }, rows), body];
  }

  function typeFields(a, field, save) {
    const n = (k, label, hint, o) => num('a-' + k, label, hint, () => a[k], field(k), o);
    const unit = () => pick('a-unit', 'Unit', '', UNITS, () => a.unit || 'pt', field('unit'));
    switch (a.type) {
      case 'grid': return group('Area', h('div', { class: 'row top' }, h('label', { class: 'l' }, 'Drag across the cells the window should fill.',
          h('span', { class: 'hint' }, 'Columns ' + a.cols + ', rows ' + a.rows + '; from column ' + (a.x + 1) + ', row ' + (a.y + 1) + ', ' + (a.w || 1) + ' wide, ' + (a.h || 1) + ' high.')), gridPicker(a, save)),
        n('cols', 'Columns', '', { min: 1, step: 1 }), n('rows', 'Rows', '', { min: 1, step: 1 }));
      case 'move': return group('Distance', n('dx', 'Across', 'Negative moves left.'), n('dy', 'Down', 'Negative moves up.'), unit());
      case 'edge': return group('Edge', pick('a-edge', 'Edge or corner', '', EDGES8, () => a.edge, field('edge')),
        check('a-coe', 'Center along that edge', 'For left, right, top and bottom.', () => !!a.centerOnEdge, field('centerOnEdge')));
      case 'center': return group('Center', h('div', { class: 'row' }, h('label', { class: 'l' }, 'Position'),
        radios('a-mode', [['macos', 'Like macOS (a bit above the middle)'], ['actual', 'Exact middle']], () => a.mode || 'actual', field('mode'))));
      case 'resize': return group('Size', n('w', 'Width', '0 keeps the width.', { min: 0 }), n('h', 'Height', '0 keeps the height.', { min: 0 }), unit(),
        pick('a-anchor', 'Keep fixed', 'This point of the window stays where it is.', ANCHORS, () => a.anchor || 'topLeft', field('anchor')),
        a.anchor === 'center' ? pick('a-cm', 'Centered', '', [['around', 'Around its current center'], ['macos', 'On the display, like macOS']], () => a.centerMode || 'around', field('centerMode')) : null);
      case 'grow': case 'shrink': return group(a.type === 'grow' ? 'Grow' : 'Shrink',
        pick('a-edge', a.type === 'grow' ? 'Toward' : 'From', '', [['all', 'All sides']].concat(EDGES8), () => a.edge || 'all', field('edge')),
        n('amount', 'By', '', { min: 0 }), unit());
      case 'display': return group('Display', pick('a-dir', 'Which display', '', [['next', 'Next'], ['previous', 'Previous'], ['east', 'To the right'], ['west', 'To the left'], ['north', 'Above'], ['south', 'Below']], () => a.direction || 'next', field('direction')),
        check('a-prop', 'Keep the same relative size and place', '', () => a.proportional !== false, field('proportional')),
        check('a-loop', 'Wrap around after the last display', '', () => a.loop !== false, field('loop')));
      case 'desktop': {
        const numbers = Array.from({ length: Math.max(9, Number(a.to) || 0) }, (_, i) => [String(i + 1), 'Desktop ' + (i + 1)]);
        return group('Desktop', pick('a-to', 'Which desktop', 'On the window\'s display. Needs a helper: see the README.', [['next', 'Next'], ['previous', 'Previous']].concat(numbers),
          () => String(a.to || 'next'), field('to', v => (/^\d+$/.test(v) ? Number(v) : v))),
          check('a-follow', 'Go there with the window', 'Otherwise you come back to the desktop you were on.', () => a.follow !== false, field('follow')));
      }
      case 'layout': return group('Layout', pick('a-layout', 'Apply', '', st.cfg.layouts.map(l => [l.name, l.name]).concat(a.layout ? [] : [['', 'Choose…']]), () => a.layout || '', field('layout')));
      case 'autozoom': return [group('Autozoom', pick('a-go', 'What it does', 'The other two work while Autozoom is on. Give them shortcuts.', [['', 'Turns Autozoom on or off'], ['next', 'Goes to the next window'], ['previous', 'Goes to the previous window']], () => a.go || '', field('go')),
        a.go ? null : [n('width', 'Width of the active window', 'In points. It gets the full height of the display.', { min: 200 }), n('gap', 'Space between tiles', 'In points.', { min: 0 })]),
        a.go ? null : appWidths(a, save)];
      case 'sort': return group('Sort into desktops', pick('a-layout', 'Desktops of', 'Set each window\'s desktop in the Layouts tab. Needs a helper: see the README.', st.cfg.layouts.map(l => [l.name, l.name]).concat(a.layout ? [] : [['', 'Choose…']]), () => a.layout || '', field('layout')));
      case 'chain': {
        const sp = steps(a, save);
        return [group('Chain', pick('a-cmode', 'Each press', '', [['together', 'Runs every step in turn'], ['step', 'Runs the next step'], ['stepPerWindow', 'Runs the next step for that window']], () => K.chainModeName(a.mode || 'together'), field('mode')), sp[0]), sp.slice(1)];
      }
      case 'folder': return group('Folder', pick('a-fchain', 'Shows as', '', [['', 'A submenu of its actions'], ['together', 'One action: runs every action in turn'], ['step', 'One action: runs the next one on each press'], ['stepPerWindow', 'One action: the next one per window']], () => K.chainModeName(a.chain || ''), field('chain')));
      default: return group('', h('div', { class: 'row muted' }, 'Nothing to set for this kind.'));
    }
  }

  // Autozoom's own width for some apps.
  function appWidths(a, save) {
    const list = a.widths || [];
    const put = (next, text) => { if (next.length) a.widths = next; else delete a.widths; save(text); };
    const app = (key, value, set) => textIn(key, () => value, set, { list: 'apps', 'aria-label': 'App', placeholder: 'App name or bundle ID' });
    const add = v => { v = v.trim(); if (v) put(list.concat([{ app: v, width: a.width || 1200 }]), 'Added: now set its width'); };
    return group('Other widths', h('div', { class: 'rows' }, h('table', { class: 'rules' },
      h('tr', {}, h('th', {}, 'App'), h('th', { style: 'width:100px' }, 'Width (pt)'), h('th', {})),
      list.map((r, i) => h('tr', {},
        h('td', {}, app('a-w-app-' + i, r.app, v => { v = v.trim(); if (v) { r.app = v; put(list); } else put(list.filter(x => x !== r), 'Deleted'); })),
        h('td', {}, h('input', { type: 'number', id: nid('a-w-' + i), value: r.width, min: 200, step: 'any', 'aria-label': 'Width', onchange: e => { r.width = e.target.value === '' ? a.width || 1200 : Number(e.target.value); put(list); } })),
        h('td', { style: 'text-align:right' }, h('button', { class: 'b icon', title: 'Delete', onclick: () => put(list.filter(x => x !== r), 'Deleted "' + r.app + '"') }, '−')))),
      h('tr', {}, h('td', {}, app('a-w-new', '', add)), h('td', {}), h('td', {})))),
      h('datalist', { id: 'apps' }, st.data.apps.map(x => h('option', { value: x }))));
  }

  function steps(a, save) {
    const names = K.flatten(st.cfg.actions).map(x => x.action).filter(x => x !== a && !(x.type === 'folder' && !x.chain)).map(x => [x.name, x.name]);
    const list = a.steps || (a.steps = []);
    if (st.stepOf !== a.name) { st.stepOf = a.name; st.step = null; }
    const label = s => (s.name ? s.name + ' · ' : '') + (TYPE_NAMES.find(t => t[0] === s.type) || [0, s.type])[1] + (describe(s) ? ' ' + describe(s) : '');
    const rows = h('div', { class: 'row top' }, h('label', { class: 'l' }, 'Steps', h('span', { class: 'hint' }, 'A step runs another action, or is its own move. Click a step\'s name to change it.')),
      h('div', { class: 'steps' }, list.map((s, i) => h('div', { class: 'step' }, h('span', { class: 'i' }, (i + 1) + '.'),
        s && s.ref ? selectEl('step-' + i, names, s.ref, v => { s.ref = v; save(); })
          : h('button', { class: 'b' + (st.step === i ? ' primary' : ''), id: nid('step-' + i), onclick: () => { st.step = st.step === i ? null : i; render(); } }, s ? label(s) : '?'),
        h('button', { class: 'b icon', title: 'Move up', disabled: i === 0, onclick: () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); st.step = null; save(); } }, '↑'),
        h('button', { class: 'b icon', title: 'Remove', onclick: () => { list.splice(i, 1); st.step = null; save(); } }, '−'))),
      h('div', { class: 'step' },
        h('button', { class: 'b', disabled: !names.length, onclick: () => { list.push({ ref: names[0][0] }); save('Step added'); } }, 'Add Action'),
        h('button', { class: 'b', onclick: () => { list.push(Object.assign({ type: 'grid' }, clone(K.TYPE_DEFAULTS.grid))); st.step = list.length - 1; save('Step added'); } }, 'Add Own Step'))));
    const s = st.step != null && list[st.step] && !list[st.step].ref ? list[st.step] : null;
    if (!s) return [rows];
    const field = k => v => { if (v === undefined || v === null || v === '') delete s[k]; else s[k] = v; save(); };
    const kinds = TYPE_NAMES.filter(t => !['chain', 'folder'].includes(t[0]));
    return [rows, h('h2', {}, 'Step ' + (st.step + 1)), h('div', { class: 'group' },
      h('div', { class: 'row' }, h('label', { class: 'l', for: nid('s-name') }, 'Step name', h('span', { class: 'hint' }, 'Optional; shown in messages.')), textIn('s-name', () => s.name, field('name'))),
      pick('s-type', 'Kind', '', kinds, () => s.type, v => { list[st.step] = K.retype(s, v); save(); })), typeFields(s, field, save)];
  }

  function gridPicker(a, save) {
    const cols = Math.max(1, Math.min(24, a.cols | 0)), rows = Math.max(1, Math.min(24, a.rows | 0));
    const g = h('div', { class: 'grid', style: 'grid-template-columns:repeat(' + cols + ',1fr);grid-template-rows:repeat(' + rows + ',1fr)' });
    let start = null;
    const paint = (x0, y0, x1, y1) => {
      [...g.children].forEach((c, i) => { const x = i % cols, y = Math.floor(i / cols); c.classList.toggle('on', x >= x0 && x <= x1 && y >= y0 && y <= y1); });
    };
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      g.append(h('div', { 'data-x': x, 'data-y': y,
        onmousedown: e => { if (readOnly()) return; e.preventDefault(); start = [x, y]; paint(x, y, x, y); },
        onmouseenter: () => { if (start) paint(Math.min(start[0], x), Math.min(start[1], y), Math.max(start[0], x), Math.max(start[1], y)); },
        onmouseup: () => {
          if (!start) return;
          const x0 = Math.min(start[0], x), y0 = Math.min(start[1], y);
          a.x = x0; a.y = y0; a.w = Math.abs(x - start[0]) + 1; a.h = Math.abs(y - start[1]) + 1; start = null; save();
        } }));
    }
    g.addEventListener('mouseleave', () => { if (start) { start = null; paint(a.x, a.y, a.x + (a.w || 1) - 1, a.y + (a.h || 1) - 1); } });
    paint(a.x, a.y, a.x + (a.w || 1) - 1, a.y + (a.h || 1) - 1);
    return g;
  }

  // ---- Layouts ----------------------------------------------------------------------------
  function displayNames(keyStr) {
    const uuids = String(keyStr).split(',');
    const names = uuids.map(u => {
      const s = st.data.screens.find(x => x.uuid === u);
      if (s) return s.name;
      for (const l of st.cfg.layouts) { const d = (l.displays || []).find(x => x.uuid === u); if (d && d.name) return d.name; }
      return 'unknown display';
    });
    return names.join(', ');
  }

  function layouts() {
    const L = st.cfg.layouts;
    if (st.layout && !L.some(l => l.name === st.layout)) st.layout = null;
    if (!st.layout && L.length) st.layout = L[0].name;
    const l = L.find(x => x.name === st.layout);
    const ro = readOnly();
    const list = h('div', { class: 'list' },
      h('div', { class: 'items', tabindex: 0, id: 'layout-list', onkeydown: e => listKeys(e, L.map(x => x.name), n => { st.layout = n; st.confirmDelete = null; render(); }) },
        L.length ? L.map(x => h('div', { class: 'item' + (x.name === st.layout ? ' on' : ''), onclick: () => { st.layout = x.name; st.confirmDelete = null; render(); } },
          h('span', { class: 'n' }, x.name), h('span', { class: 'k' }, (x.windows || []).length + ' win'))) : h('div', { class: 'empty small' }, 'No layouts yet')),
      h('div', { class: 'tools' },
        h('input', { type: 'text', id: nid('new-layout'), placeholder: 'New layout name', value: st.newLayout, style: 'width:auto;flex:1;min-width:0', disabled: ro,
          oninput: e => { st.newLayout = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') saveNewLayout(); } }),
        h('button', { class: 'b', disabled: ro, title: 'Save the current windows as a new layout', onclick: saveNewLayout }, 'Save')));
    return [h('div', { class: 'split' }, list, h('div', { class: 'detail' }, l ? layoutEditor(l) : h('div', { class: 'empty' }, 'Arrange your windows, type a name and click Save.'))),
      autoSection()];
  }

  async function saveNewLayout() {
    const name = (st.newLayout || '').trim();
    if (!name) { setStatus('Type a name for the new layout first.', true); return; }
    if (st.cfg.layouts.some(l => l.name === name)) { setStatus('A layout called "' + name + '" exists. Use Replace or Merge on it instead.', true); return; }
    await runHost({ what: 'saveLayout', name }, 'Saved "' + name + '" from the current windows');
    st.layout = name; st.newLayout = ''; render();
  }

  async function runHost(body, okText) {
    let r;
    try { r = await send('run', body); } catch (e) { r = { ok: false, error: String(e) }; }
    if (r && r.data) load(r.data, true);
    setStatus(r && r.ok ? okText : 'Didn\'t work: ' + ((r && r.error) || 'unknown error'), !(r && r.ok));
    render();
  }

  function layoutEditor(l) {
    const save = text => commit(['layouts'], text);
    const tog = k => v => { l[k] = v; save(); };
    const apps = [...new Set((l.windows || []).map(w => w.app || w.bundleID).filter(Boolean))];
    return [
      group('Layout',
        h('div', { class: 'row' }, h('label', { class: 'l', for: nid('l-name') }, 'Name'), textIn('l-name', () => l.name, v => {
          const err = K.renameLayout(st.cfg, l.name, v);
          if (err) { setStatus('Not renamed: ' + err, true); render(); return; }
          st.layout = String(v).trim(); commit(['layouts', 'auto', 'actions'], 'Renamed');
        })),
        h('div', { class: 'row top' }, h('label', { class: 'l' }, (l.windows || []).length + ' windows on ' + (l.displays || []).length + ' display' + ((l.displays || []).length === 1 ? '' : 's'),
          h('span', { class: 'hint' }, apps.join(', ') || 'no windows'),
          h('span', { class: 'hint' }, 'Displays: ' + ((l.displays || []).map(d => d.name).join(', ') || 'unknown') + (l.savedAt ? ' · saved ' + String(l.savedAt).slice(0, 10) : ''))))),
      group('Options',
        h('div', { class: 'row' }, h('label', { class: 'l' }, 'Match windows'),
          selectEl('l-match', [['app', 'By app and title'], ['order', 'By front-to-back order'], ['any', 'Any window of the app']], l.match || 'app', v => { l.match = v; save(); })),
        check('l-scale', 'Scale to other displays', 'Fit the layout to displays of another size.', () => l.scale !== false, tog('scale')),
        check('l-launch', 'Open apps that aren\'t running', '', () => !!l.launchApps, tog('launchApps')),
        check('l-hide', 'Hide apps that aren\'t in the layout', '', () => !!l.hideOthers, tog('hideOthers'))),
      (l.windows || []).length ? group('Desktops',
        h('div', { class: 'row muted small' }, 'Used by a "Sort into desktops" action. Applying the layout doesn\'t change desktops.'),
        l.windows.map((w, i) => pick('l-desk-' + i, w.app || w.bundleID, w.title || '', [[0, 'Any']].concat(Array.from({ length: Math.max(9, w.desktop || 0) }, (_, n) => [n + 1, 'Desktop ' + (n + 1)])),
          () => w.desktop || 0, v => { if (v) w.desktop = v; else delete w.desktop; save(); }))) : null,
      h('div', { class: 'row', style: 'border:0;gap:8px' },
        h('button', { class: 'b primary', disabled: readOnly(), onclick: () => runHost({ what: 'applyLayout', name: l.name }, 'Applied "' + l.name + '"') }, 'Apply Now'),
        h('button', { class: 'b', disabled: readOnly(), title: 'Make the layout your current windows', onclick: () => runHost({ what: 'updateLayout', name: l.name, mode: 'replace' }, 'Replaced "' + l.name + '" with the current windows') }, 'Replace with Current'),
        h('button', { class: 'b', disabled: readOnly(), title: 'Add your current windows to the layout', onclick: () => runHost({ what: 'updateLayout', name: l.name, mode: 'merge' }, 'Merged the current windows into "' + l.name + '"') }, 'Merge Current In'),
        h('span', { style: 'flex:1' }),
        h('button', { class: 'b danger', disabled: readOnly(), onclick: () => {
          if (st.confirmDelete !== l.name) { st.confirmDelete = l.name; setStatus('Click Delete again to delete "' + l.name + '".', true); return; }
          st.confirmDelete = null;
          const users = K.flatten(st.cfg.actions).filter(x => (x.action.type === 'layout' || x.action.type === 'sort') && x.action.layout === l.name).map(x => '"' + x.action.name + '"');
          if (users.length) { setStatus('Can\'t delete: the action ' + users.join(', ') + ' uses it. Change that first.', true); return; }
          K.deleteLayout(st.cfg, l.name); commit(['layouts', 'auto'], 'Deleted "' + l.name + '"');
        } }, 'Delete')),
    ];
  }

  function autoSection() {
    const A = st.cfg.auto;
    const names = [['', 'None']].concat(st.cfg.layouts.map(l => [l.name, l.name]));
    const n = st.data.screens.length;
    const setSet = key => v => { if (v) A.sets[key] = v; else delete A.sets[key]; commit(['auto']); };
    const setCount = c => v => { if (v) A.counts[String(c)] = v; else delete A.counts[String(c)]; commit(['auto']); };
    const rows = [];
    if (st.data.setKey) rows.push(pick('auto-here', 'With these displays', st.data.screens.map(s => s.name).join(', '), names, () => A.sets[st.data.setKey] || '', setSet(st.data.setKey)));
    const counts = [...new Set([1, 2, 3, n].concat(Object.keys(A.counts).map(Number)))].filter(c => c > 0).sort((a, b) => a - b);
    for (const c of counts) rows.push(pick('auto-c' + c, 'With any ' + c + ' display' + (c > 1 ? 's' : ''), 'When no layout is chosen for the exact displays.', names, () => A.counts[String(c)] || '', setCount(c)));
    for (const key of Object.keys(A.sets)) {
      if (key === st.data.setKey) continue;
      rows.push(h('div', { class: 'row' }, h('label', { class: 'l' }, 'With ' + displayNames(key), h('span', { class: 'hint' }, 'Not connected now.')),
        selectEl('auto-s-' + key, names, A.sets[key] || '', setSet(key))));
    }
    return group('Use automatically', rows);
  }

  // ---- Keyboard ---------------------------------------------------------------------------
  function keyboard() {
    const kb = st.cfg.keyboard || (st.cfg.keyboard = {});
    const D = st.data.defaults;
    const get = k => kb[k] !== undefined ? kb[k] : D.keyboard[k];
    const set = k => v => { if (v === undefined) delete kb[k]; else kb[k] = v; commit(['keyboard']); };
    const hk = () => kb.hotkeys || {};
    const hotRows = Object.keys(D.hotkeys).map(name => {
      const has = Object.prototype.hasOwnProperty.call(hk(), name);
      const cur = has ? hk()[name] : D.hotkeys[name];
      return h('div', { class: 'row' }, h('label', { class: 'l' }, D.hotkeyLabels[name] || name),
        recorder('hk-' + name, () => cur, v => {
          kb.hotkeys = Object.assign({}, kb.hotkeys);
          if (K.sameCombo(v, D.hotkeys[name]) || (v === null && D.hotkeys[name] === null)) delete kb.hotkeys[name]; else kb.hotkeys[name] = v;
          if (!Object.keys(kb.hotkeys).length) delete kb.hotkeys;
          commit(['keyboard']);
        }, { self: { kind: 'hotkey', name }, canClear: name !== 'stop' }),
        h('button', { class: 'b icon', title: 'Back to the default', disabled: readOnly() || !has, onclick: () => { delete kb.hotkeys[name]; if (!Object.keys(kb.hotkeys).length) delete kb.hotkeys; commit(['keyboard']); } }, '↺'));
    });
    const actionNames = K.flatten(st.cfg.actions).map(x => x.action).filter(a => !(a.type === 'folder' && !a.chain)).map(a => [a.name, a.name]);
    const keyNames = { return: 'Return', tab: 'Tab', space: 'Space', escape: 'Esc' };
    const keysGet = k => { const m = Object.assign({}, D.keyboard.keys, kb.keys || {}); return m[k] === undefined ? null : m[k]; };
    return [
      group('Hotkeys', hotRows),
      h('p', { class: 'muted small' }, 'Actions can have their own shortcuts too: see Actions.'),
      group('Keyboard mode',
        pick('kb-arrows', 'Arrow keys', 'With no other key held.', [['move', 'Move the window'], ['moveFree', 'Move it, even off the display'], ['halves', 'Halves, then quarters'], ['edge', 'Move to that edge'], ['display', 'Move to that display'], ['grow', 'Grow toward that edge']], () => get('arrows'), set('arrows')),
        num('kb-step', 'Step', 'How far an arrow moves, grows or shrinks.', () => get('step'), set('step'), { min: 1, step: 1, unit: 'pt' }),
        num('kb-fine', 'Step with ⇧', '', () => get('fineStep'), set('fineStep'), { min: 1, step: 1, unit: 'pt' }),
        num('kb-timeout', 'End after no key for', '0 keeps it on until Esc or a click.', () => get('timeoutSeconds'), set('timeoutSeconds'), { min: 0, step: 1, unit: 's' }),
        check('kb-vim', 'H J K L work as arrows', '', () => !!get('vim'), set('vim')),
        check('kb-cheat', 'Show the key list', 'Press ? to show or hide it while in keyboard mode.', () => !!get('cheatSheet'), set('cheatSheet'))),
      group('Keys in keyboard mode', Object.keys(keyNames).map(k => pick('kb-key-' + k, keyNames[k], '', [['exit', 'End keyboard mode'], [null, 'Nothing (the key ends it and reaches the app)']].concat(actionNames), () => keysGet(k), v => {
        kb.keys = Object.assign({}, kb.keys || {});
        if (v === D.keyboard.keys[k]) delete kb.keys[k]; else kb.keys[k] = v;
        if (!Object.keys(kb.keys).length) delete kb.keys;
        commit(['keyboard']);
      }))),
    ];
  }

  // ---- Hover ------------------------------------------------------------------------------
  function hover() {
    const hv = st.cfg.hover || (st.cfg.hover = {});
    const D = st.data.defaults.hover;
    const get = k => hv[k] !== undefined ? hv[k] : D[k];
    const set = k => v => { if (v === undefined) delete hv[k]; else hv[k] = v; commit(['hover']); };
    const keys = (k, label, hint) => {
      const cur = get(k);
      const on = Array.isArray(cur);
      const mods = on ? K.normMods(cur) : [];
      return h('div', { class: 'row' }, h('label', { class: 'l' }, label, h('span', { class: 'hint' }, hint)),
        h('span', { class: 'chips' }, K.MODS.map(m => h('button', { class: 'chip' + (mods.includes(m) ? ' on' : ''), id: nid('hv-' + k + '-' + m), disabled: readOnly() || !on || !get('enabled'),
          title: { ctrl: 'Control', alt: 'Option', shift: 'Shift', cmd: 'Command' }[m],
          onclick: () => { const next = mods.includes(m) ? mods.filter(x => x !== m) : K.normMods(mods.concat(m)); set(k)(next); } }, K.MOD_SYMBOL[m]))),
        h('label', { style: 'margin-left:8px' }, h('input', { type: 'checkbox', id: nid('hv-' + k + '-on'), checked: on, disabled: !get('enabled'),
          onchange: e => set(k)(e.target.checked ? clone(D[k]) : null) }), 'On'));
    };
    return [
      group('', check('hv-enabled', 'Move and resize windows by holding keys', 'Point at a window and hold the keys; no click needed. Let go to stop.', () => !!get('enabled'), set('enabled'))),
      group('Keys', keys('move', 'Move', 'Hold these keys and move the pointer.'), keys('resize', 'Resize', 'Each needs ⌃, ⌥ or ⌘, can\'t be ⌃⌥⌘, and move and resize need different keys.')),
      group('Behavior',
        h('div', { class: 'row' }, h('label', { class: 'l' }, 'Resize from'), radios('hv-corner', [['nearest', 'The corner nearest the pointer'], ['bottomRight', 'Always the bottom-right corner']], () => get('corner'), set('corner'))),
        h('div', { class: 'row' }, h('label', { class: 'l' }, 'While moving'), radios('hv-style', [['live', 'The window follows'], ['outline', 'An outline follows; the window moves at the end']], () => get('style'), set('style'))),
        check('hv-raise', 'Bring the window to the front', '', () => !!get('raise'), set('raise'))),
    ];
  }

  // ---- App rules --------------------------------------------------------------------------
  function rules() {
    const R = st.cfg.rules || (st.cfg.rules = []);
    const save = t => commit(['rules'], t);
    const actionNames = K.flatten(st.cfg.actions).map(x => x.action).filter(a => !(a.type === 'folder' && !a.chain)).map(a => [a.name, a.name]);
    const ro = readOnly();
    const table = h('table', { class: 'rules' },
      h('tr', {}, h('th', {}, 'On'), h('th', {}, 'App (name or bundle ID)'), h('th', {}, 'Title contains'), h('th', {}, 'Action'), h('th', {}, 'Wait (s)'), h('th', {})),
      R.map((r, i) => h('tr', {},
        h('td', {}, h('input', { type: 'checkbox', id: nid('r-on-' + i), checked: r.enabled !== false, disabled: ro, onchange: e => { if (e.target.checked) delete r.enabled; else r.enabled = false; save(); } })),
        h('td', {}, textIn('r-app-' + i, () => r.app, v => { r.app = String(v).trim(); save(); }, { list: 'apps', disabled: ro })),
        h('td', {}, textIn('r-title-' + i, () => r.title, v => { if (v) r.title = v; else delete r.title; save(); }, { placeholder: 'any window', disabled: ro })),
        h('td', {}, selectEl('r-action-' + i, actionNames, r.action, v => { r.action = v; save(); }, { disabled: ro })),
        h('td', {}, h('input', { type: 'number', id: nid('r-delay-' + i), value: r.delay != null ? r.delay : 0.3, min: 0, step: 0.1, disabled: ro,
          onchange: e => { r.delay = e.target.value === '' ? 0.3 : Number(e.target.value); save(); } })),
        h('td', { style: 'white-space:nowrap' },
          h('button', { class: 'b icon', title: 'Move up (the first matching rule wins)', disabled: ro || i === 0, onclick: () => { R.splice(i - 1, 0, R.splice(i, 1)[0]); save('Moved'); } }, '↑'),
          h('button', { class: 'b icon', title: 'Delete', disabled: ro, onclick: () => { R.splice(i, 1); save('Rule deleted'); } }, '−')))));
    const add = () => {
      const app = (st.newRuleApp || '').trim();
      if (!app) { setStatus('Type or pick an app first.', true); return; }
      if (!actionNames.length) { setStatus('Add an action first.', true); return; }
      R.push({ app, title: '', action: actionNames[0][0], delay: 0.3 });
      st.newRuleApp = '';
      save('Rule added: change its action as needed');
    };
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, 'Run an action on each new window of an app. The first matching rule wins.'),
      R.length ? table : h('div', { class: 'empty' }, 'No rules yet.'),
      h('div', { class: 'row', style: 'border:0;gap:8px' },
        h('input', { type: 'text', id: nid('new-rule-app'), list: 'apps', placeholder: 'App name or bundle ID', value: st.newRuleApp, disabled: ro,
          oninput: e => { st.newRuleApp = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') add(); } }),
        h('button', { class: 'b', disabled: ro, onclick: add }, 'Add Rule')),
      h('datalist', { id: 'apps' }, st.data.apps.map(a => h('option', { value: a }))),
    ];
  }

  // ---- Extras -----------------------------------------------------------------------------
  // What an extra is doing. These two are also redrawn alone, when only that changed.
  function extraState(x) {
    const s = st.data.extras[x.name] || {};
    const e = (st.cfg.extras && st.cfg.extras[x.name]) || {};
    if (e.enabled !== true) return null;
    const row = (...c) => h('div', { class: 'row', style: 'border-bottom:1px solid var(--sep, #8883)' }, c);
    if (s.state === 'installing') return row(h('span', { class: 'muted' }, 'Downloading…'));
    if (s.state === 'yours') return row(h('span', { class: 'muted' }, 'Your init.js already loads this Spoon, so windOh leaves it alone. The settings here are not used.'));
    if (s.state === 'error') return row(h('span', { class: 'err l' }, 'Not running: ' + s.error), h('button', { class: 'b', onclick: () => runHost({ what: 'extraRetry', name: x.name }, '') }, 'Try Again'));
    if (x.name === 'URLDispatcher' && s.state === 'on' && !st.data.linksHere) return row(h('span', { class: 'l' }, 'One step left: choose Hammerspoon 2 as the default web browser in System Settings, Desktop & Dock. Until then, links open as before.'));
    return null;
  }

  function extraClash(x) {
    const s = st.data.extras[x.name] || {};
    const e = (st.cfg.extras && st.cfg.extras[x.name]) || {};
    if (!s.clash) return null;
    return h('span', { class: 'hint err' }, 'Not active: ' + K.comboText(e.hotkey !== undefined ? e.hotkey : x.hotkey.def) + ' is used by "' + s.clash + '". Pick another.');
  }

  function extraRowClash(x, row) {
    const by = ((st.data.extras[x.name] || {}).rows || {})[row];
    return by ? h('span', { class: 'hint err' }, 'Not active: used by "' + by + '"') : null;
  }

  function links() { return (st.cfg.extras || {}).URLDispatcher || {}; }
  function accounts() { return (links().profiles || []).map(p => p.name); }
  // What can be picked for a field, and a note if what it has isn't among it.
  function suggested(f) { return f.suggest === 'profiles' ? accounts() : f.suggest ? st.data[f.suggest] : []; }
  function notFound(f, v, row) {
    if (f.suggest === 'chromeAccounts' && v && row && row.app && row.app.toLowerCase() !== 'google chrome') return h('span', { class: 'hint err' }, 'Only for Google Chrome');
    if (!f.suggest || !v || suggested(f).some(n => n.toLowerCase() === v.toLowerCase())) return null;
    if (f.suggest === 'profiles') return K.isAccount(links(), v) ? null : h('span', { class: 'hint err' }, 'Not one of your Chrome accounts, so Chrome chooses the profile');
    if (f.suggest === 'chromeAccounts') return suggested(f).length ? h('span', { class: 'hint err' }, 'Not in Chrome\'s Profiles menu') : null;
    return suggested(f).length ? h('span', { class: 'hint' }, 'Not found in your Applications folders') : null;
  }

  // The rows of a list option, and an empty one to add. What is typed there is kept until added, and
  // a note says so; typing doesn't redraw it, or the click that ends the typing would be lost.
  // With a name, a shortcut and what else it needs, nothing is missing, so such a row is added by itself.
  function listEditor(x, o, rows, set) {
    const id = 'x-' + x.name + '-' + o.key;
    const ro = readOnly();
    const name = o.fields[0];
    const save = (next, text) => set(next.length ? next : undefined, text);
    const cell = (f, key, row, change, self) => {
      if (f.kind === 'hotkey') return recorder(key, () => row[f.key], v => change(f, v || undefined), { self });
      if (f.kind === 'browser') return selectEl(key, (row[f.key] ? [] : [[undefined, 'Choose…']]).concat(st.data.browsers), row[f.key], v => change(f, v), { 'aria-label': f.label, disabled: ro });
      if (f.kind === 'color') return h('input', { type: 'color', id: nid(key), value: row[f.key] || f.def, 'aria-label': f.label, disabled: ro, onchange: e => change(f, e.target.value.toUpperCase()) });
      if (f.kind === 'number') return h('input', { type: 'number', id: nid(key), value: row[f.key] == null ? f.def : row[f.key], min: f.min, max: f.max, step: 'any', 'aria-label': f.label, disabled: ro,
        onchange: e => change(f, e.target.value === '' ? undefined : Number(e.target.value)) });
      // Take the suggested spelling: AppHotkeys tells upper and lower case apart.
      const spelled = v => suggested(f).find(n => n.toLowerCase() === v.toLowerCase()) || v;
      return [textIn(key, () => row[f.key], v => change(f, spelled(v.trim()) || undefined), { list: f.suggest ? 'list-' + f.suggest : null, 'aria-label': f.label, disabled: ro }),
        notFound(f, row[f.key], row)];
    };
    const put = (row, f, v) => { if (v === undefined) delete row[f.key]; else row[f.key] = v; };
    const draft = st.drafts[id] || (st.drafts[id] = {});
    const hot = o.fields.find(f => f.kind === 'hotkey');
    const waiting = () => (Object.keys(draft).length ? 'Not saved yet: click ' + o.add + '.' : '');
    const add = () => {
      if (st.drafts[id] !== draft || draft.adding) return;   // already added, by itself
      const none = o.fields.find(f => (f === name || f.required) && !draft[f.key]);
      if (none) { setStatus('Fill in "' + none.label + '" first.', true); return; }
      const row = clone(draft);
      Object.defineProperty(draft, 'adding', { value: true, configurable: true });   // hidden: not a field
      save(rows.concat([row]), 'Added').then(ok => { delete draft.adding; if (ok) delete st.drafts[id]; render(); });
    };
    const typed = (f, v) => {
      put(draft, f, v);
      setStatus('', false);
      if (hot && draft[hot.key] && o.fields.every(g => !(g === name || g.required) || draft[g.key])) return add();
      const note = $('#' + nid(id + '-new-note'));
      if (note) note.textContent = waiting();
      const line = document.getElementById(nid('x-' + x.name + '-line'));
      if (line) line.replaceChildren(...extraLine(x));
      if (f.kind === 'hotkey') render();
    };
    return h('div', { class: 'rows' }, o.hint ? [h('div', {}, o.label), h('span', { class: 'about small' }, o.hint)] : null, h('table', { class: 'rules' },
      h('tr', {}, o.fields.map(f => h('th', { style: f.width ? 'width:' + f.width + 'px' : null }, f.label, f.hint ? ' (' + f.hint + ')' : '')), h('th', {})),
      rows.map((r, i) => h('tr', {},
        o.fields.map(f => h('td', {}, cell(f, id + '-' + i + '-' + f.key, r, (g, v) => { if (o.key === 'profiles' && g === name && v) K.renameAccount(links(), r.name, v); put(r, g, v); save(rows); }, { kind: 'extra', name: x.name, row: i }),
          f.kind === 'hotkey' ? h('span', { id: nid(id + '-' + i + '-clash') }, extraRowClash(x, i)) : null)),
        h('td', { style: 'white-space:nowrap;text-align:right' },
          h('button', { class: 'b icon', title: 'Move up', disabled: ro || i === 0, onclick: () => { rows.splice(i - 1, 0, rows.splice(i, 1)[0]); save(rows, 'Moved'); } }, '↑'), ' ',
          h('button', { class: 'b icon', title: 'Delete', disabled: ro, onclick: () => { rows.splice(i, 1); save(rows, 'Deleted "' + r[name.key] + '"'); } }, '−')))),
      h('tr', {}, o.fields.map(f => h('td', {}, cell(f, id + '-new-' + f.key, draft, typed, null))),
        h('td', { style: 'text-align:right' }, h('button', { class: 'b', id: nid(id + '-add'), disabled: ro, onclick: add }, o.add)))),
      h('div', { id: nid(id + '-new-note'), class: 'hint err', role: 'status', style: 'text-align:right' }, waiting()));
  }

  // Its line in the list: a dot for on, off or a problem, and its shortcut.
  function extraLine(x) {
    const s = st.data.extras[x.name] || {};
    const e = (st.cfg.extras && st.cfg.extras[x.name]) || {};
    const on = e.enabled === true;
    // Also one that is on but still waits for a step from you, which its settings then name.
    const yours = s.state === 'yours';   // loaded by init.js: nothing here is used
    const waits = (x.needs && !e[x.needs] && !yours) || (x.name === 'URLDispatcher' && s.state === 'on' && (!st.data.linksHere || K.lostAccounts(e).length > 0));
    const bad = on && (s.state === 'error' || !!s.clash || Object.keys(s.rows || {}).length > 0 || waits);
    const half = on && x.options.some(o => Object.keys(st.drafts['x-' + x.name + '-' + o.key] || {}).length > 0);
    const spec = on && !yours && x.hotkey && (e.hotkey !== undefined ? e.hotkey : x.hotkey.def);
    const text = bad ? 'Needs attention' : half ? 'Has a row that is not saved yet' : on ? 'On' : 'Off';
    return [h('span', { class: 'dot' + (bad || half ? ' bad' : on ? ' on' : ''), role: 'img', 'aria-label': text, title: text }),
      h('span', { class: 'n' }, x.title), h('span', { class: 'k' }, spec ? K.comboText(spec) : '')];
  }

  // Mostly Spoons by other authors; the list and their options come from core/extras.js.
  function extras() {
    const all = st.cfg.extras || (st.cfg.extras = {});
    const save = t => commit(['extras'], t);
    const one = x => {
      const e = all[x.name] || {};
      const on = e.enabled === true;
      const id = 'x-' + x.name;
      // On the settings as they are now: a reply may have replaced them since this was drawn.
      const set = k => (v, text) => { const now = st.cfg.extras; const n = Object.assign({}, now[x.name]); if (v === undefined) delete n[k]; else n[k] = v; now[x.name] = n; return save(text); };
      const get = o => e[o.key] !== undefined ? e[o.key] : o.def;
      const color = (key, value, change) => h('input', { type: 'color', id: nid(key), value, onchange: ev => change(ev.target.value.toUpperCase()) });
      const field = o => {
        const key = id + '-' + o.key;
        if (o.kind === 'number') return num(key, o.label, o.hint, () => get(o), set(o.key), { min: o.min, max: o.max, step: o.step, unit: o.unit });
        if (o.kind === 'check') return check(key, o.label, o.hint, () => get(o), set(o.key));
        if (o.kind === 'hotkey') return h('div', { class: 'row' }, h('label', { class: 'l' }, o.label, h('span', { id: nid(key + '-clash') }, extraRowClash(x, o.key))),
          recorder(key, () => get(o), v => set(o.key)(K.sameCombo(v, o.def) ? undefined : v), { self: { kind: 'extra', name: x.name, row: o.key } }),
          h('button', { class: 'b icon', title: 'Back to the default', disabled: readOnly() || e[o.key] === undefined, onclick: () => set(o.key)(undefined) }, '↺'));
        if (o.kind === 'browser') return pick(key, o.label, o.hint, st.data.browsers, () => get(o), set(o.key));
        if (o.kind === 'choice') return pick(key, o.label, o.hint, o.choices, () => get(o), set(o.key));
        if (o.kind === 'text') return h('div', { class: 'row' }, h('label', { class: 'l', for: nid(key) }, o.label, h('span', { class: 'hint' }, o.hint), notFound(o, get(o))),
          textIn(key, () => get(o), v => set(o.key)(v.trim() || undefined), { list: o.suggest ? 'list-' + o.suggest : null, placeholder: o.key === x.needs ? 'Needed' : 'Optional' }));
        if (o.kind === 'list') return listEditor(x, o, clone(get(o)), set(o.key));
        const colorRow = (k, label, hint, value, change) => h('div', { class: 'row' },
          h('label', { class: 'l', for: nid(k) }, label, hint ? h('span', { class: 'hint' }, hint) : null), color(k, value, change));
        if (o.kind === 'color') return colorRow(key, o.label, o.hint, get(o), set(o.key));
        // One row each, as they are used at different moments.
        const list = get(o);
        return list.map((c, i) => {
          const last = i === list.length - 1;
          return colorRow(key + '-' + i, last ? o.lastLabel : o.label + ' ' + (i + 1), last ? o.lastHint : i === 0 ? o.hint : '', c, v => set(o.key)(list.map((old, j) => j === i ? v : old)));
        });
      };
      const spec = x.hotkey && (e.hotkey !== undefined ? e.hotkey : x.hotkey.def);
      return h('div', {}, group('',
        check(id, x.title, x.about, () => on, v => { all[x.name] = Object.assign({}, e, { enabled: v }); save(v ? 'Turned on' : 'Turned off'); }),
        h('div', { id: nid(id + '-state') }, extraState(x)),
        on || x.bundled ? null : h('div', { class: 'row about' }, 'Turning it on downloads it from GitHub the first time, at a version checked for windOh; a copy you already installed is used as it is. It then runs with the same permissions as Hammerspoon.'),
        on ? [
          x.hotkey ? h('div', { class: 'row' }, h('label', { class: 'l' }, x.hotkey.label, h('span', { id: nid(id + '-clash') }, extraClash(x))),
            recorder(id + '-hotkey', () => spec, v => set('hotkey')(K.sameCombo(v, x.hotkey.def) ? undefined : v), { self: { kind: 'extra', name: x.name } }),
            h('button', { class: 'b icon', title: 'Back to the default', disabled: readOnly() || e.hotkey === undefined, onclick: () => set('hotkey')(undefined) }, '↺')) : null,
          x.options.filter(o => !o.when || get(x.options.find(p => p.key === o.when))).map(field),
        ] : null,
        h('div', { class: 'row' }, h('span', { class: 'l about' }, x.bundled ? 'Part of windOh' : x.name + ' by ' + x.author),
          h('button', { class: 'b', title: 'Open its source on GitHub', onclick: () => send('run', { what: 'extraSource', name: x.name }) }, 'Source'))));
    };
    const X = st.data.defaults.extras;
    const groups = st.data.defaults.extraGroups.map(g => [g, X.filter(x => x.group === g)]);
    const order = groups.reduce((a, g) => a.concat(g[1]), []);
    const sel = order.find(x => x.name === st.extra) || order[0];
    st.extra = sel.name;
    const choose = name => { if (st.extra === name) return; st.extra = name; setStatus('', false); render(); $('main').scrollTop = 0; };
    return [
      h('div', { class: 'split' },
        h('div', { class: 'list stay' }, h('div', { class: 'items', tabindex: 0, id: 'extra-list', onkeydown: e => listKeys(e, order.map(x => x.name), choose) },
          groups.map(([g, list]) => [h('div', { class: 'head' }, g), list.map(x =>
            h('div', { class: 'item' + (x === sel ? ' on' : ''), id: nid('x-' + x.name + '-line'), onclick: () => choose(x.name) }, extraLine(x)))]))),
        h('div', { class: 'detail' }, one(sel))),
      h('datalist', { id: 'list-installed' }, st.data.installed.map(a => h('option', { value: a }))),
      h('datalist', { id: 'list-chromeAccounts' }, st.data.chromeAccounts.map(a => h('option', { value: a }))),
      h('datalist', { id: 'list-profiles' }, accounts().map(a => h('option', { value: a }))),
    ];
  }

  // ---- frame ------------------------------------------------------------------------------
  function renderFooter() {
    const f = $('footer');
    if (!f) return;
    f.replaceChildren(h('span', { class: st.statusErr ? 'err' : 'ok', role: 'status' }, st.status || (readOnly() ? '' : 'Changes are saved as you make them.')));
  }

  function render() {
    if (!st.data) return;
    const active = document.activeElement && document.activeElement.id;
    const scroll = $('main') ? $('main').scrollTop : 0;
    const nav = h('nav', { role: 'tablist' }, TABS.map(([k, t]) => h('button', { class: k === st.tab ? 'on' : '', role: 'tab', id: 'tab-' + k, 'aria-selected': k === st.tab ? 'true' : 'false',
      onclick: () => { if (st.tab !== k) { st.tab = k; setStatus('', false); render(); $('main').scrollTop = 0; } } }, h('span', { html: ICONS[k] }), t)));
    const views = { general, actions, layouts, keyboard, hover, rules, extras };
    const banner = st.data.error ? h('div', { class: 'banner' }, h('b', {}, 'The settings file has an error, so nothing can be changed here until it is fixed.'),
      h('code', {}, st.data.error), h('div', { style: 'margin-top:8px' }, h('button', { class: 'b', onclick: () => send('run', { what: 'openFile' }) }, 'Open Settings File'))) : null;
    const main = h('main', {}, banner, h('fieldset', { disabled: readOnly() }, views[st.tab]()));
    document.body.replaceChildren(nav, main, h('footer', {}));
    renderFooter();
    $('main').scrollTop = scroll;
    if (active) { const el = document.getElementById(active); if (el) el.focus(); }
  }

  // Called by the window when the file changed on disk.
  window.windOhUpdate = data => {
    if (st.recording) return;
    load(data, true);
    if (data.error) setStatus('', false);
    render();
  };
  // Called when only what the extras are doing changed.
  window.windOhExtras = status => {
    if (!st.data) return;
    st.data.extras = status;
    if (st.tab !== 'extras') return;
    for (const x of st.data.defaults.extras) {
      for (const [part, draw] of [['state', extraState], ['clash', extraClash], ['line', extraLine]]) {
        const el = document.getElementById(nid('x-' + x.name + '-' + part));
        if (el) el.replaceChildren(...[].concat(draw(x)).filter(Boolean));
      }
      for (const o of x.options.filter(p => p.kind === 'hotkey')) {
        const el = document.getElementById(nid('x-' + x.name + '-' + o.key + '-clash'));
        if (el) el.replaceChildren(...[extraRowClash(x, o.key)].filter(Boolean));
      }
      for (const o of x.options.filter(p => p.kind === 'list')) {
        for (let i = 0, el; (el = document.getElementById(nid('x-' + x.name + '-' + o.key + '-' + i + '-clash'))); i++) el.replaceChildren(...[extraRowClash(x, i)].filter(Boolean));
      }
    }
  };
  window.windOhShowTab = tab => { if (TABS.some(t => t[0] === tab)) { st.tab = tab; render(); } };

  document.addEventListener('keydown', e => {
    if (st.recording) return;
    if (e.metaKey && e.key === 'w') { e.preventDefault(); send('run', { what: 'close' }); }
    const i = TABS.findIndex(t => t[0] === st.tab);
    if (e.metaKey && /^[1-7]$/.test(e.key)) { e.preventDefault(); st.tab = TABS[+e.key - 1][0]; render(); }
    else if (e.metaKey && e.shiftKey && (e.key === ']' || e.key === '}')) { st.tab = TABS[(i + 1) % TABS.length][0]; render(); }
    else if (e.metaKey && e.shiftKey && (e.key === '[' || e.key === '{')) { st.tab = TABS[(i + TABS.length - 1) % TABS.length][0]; render(); }
  });

  send('ready').then(data => { load(data); if (data.tab) st.tab = data.tab; render(); }, e => {
    document.body.textContent = 'windOh settings could not load: ' + e;
  });
}

// The full page. kitSource: core/settings.js kit, as source text.
function html(kitSource) {
  const script = 'const K = (' + kitSource + ')();\n(' + pageMain.toString() + ')(K, ' + JSON.stringify(ICONS) + ');';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>windOh Settings</title>' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:">' +
    '<style>' + CSS + '</style></head><body><script>' + script.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--') + '</script></body></html>';
}

module.exports = { html, pageMain, CSS, ICONS };
