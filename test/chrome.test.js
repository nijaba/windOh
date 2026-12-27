// hs/chrome.js with a stand-in for Hammerspoon and Chrome. Time passes only while the code waits.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const chrome = require('../windOh.spoon2/hs/chrome.js');

const EN = ['Apple', 'Chrome', 'File', 'Edit', 'View', 'History', 'Bookmarks', 'Profiles', 'Tab', 'Window', 'Help'];
const FR = ['Apple', 'Chrome', 'Fichier', 'Modifier', 'Afficher', 'Historique', 'Favoris', 'Profils', 'Onglet', 'Fenêtre', 'Aide'];

// away: the account's window is on another desktop, which shows 0.7 s after it was chosen, with another app in front.
function mac(o) {
  const m = { t: 0, log: [], running: o.running !== false, showAt: null };
  const menuReady = () => m.running && m.t >= (o.menuAt || 0);
  const slack = { pid: 9, title: 'Slack', isStandard: true };
  const other = { pid: 1, title: 'X - Google Chrome - Home', isStandard: true };
  const border = { pid: 5, title: '', isStandard: false };
  const its = { pid: 1, title: o.title || 'Mail - Google Chrome - Work', isStandard: true, focus() { m.log.push('focus'); there = [its, slack]; } };
  let there = [slack, its], here = [o.accounts && o.accounts.length === 1 ? { pid: 7, title: 'Notes', isStandard: true } : other];
  const stack = () => { if (m.showAt !== null && m.t >= m.showAt) here = there; return [border].concat(here === there ? there : here); };
  m.front = () => stack()[1];
  const item = title => ({ title });
  const tops = o.menus || EN;
  const bar = { children: () => tops.map((title, i) => ({ title, childAtIndex: () => ({ children: () => (i === tops.length - 4 ? [...(o.accounts || ['Home', 'Work']).map(item), item(null), item('Edit…'), item('Add Profile…')] : [item('Work')]) }) })) };
  const app = {
    pid: 1, bundleID: 'com.google.Chrome',
    axElement: () => ({ attributeValue: () => (menuReady() ? bar : null) }),
    activate() { m.log.push('activate'); return true; },
    selectMenuItemByPath(p) { m.log.push(p.join(' > ')); if (o.away) m.showAt = m.t + 0.7; else { there = [its, slack]; m.showAt = m.t; } return true; },
  };
  global.hs = {
    timer: { doAfter: (s, f) => { setImmediate(() => { m.t += s; f(); }); } },
    application: { runningApplications: () => (m.running ? [{ pid: 9, bundleID: 'slack' }, app] : []), frontmost: () => ({ pid: m.front().pid }) },
    window: { orderedWindows: stack },
    task: { runAsync: async (path, args) => { m.log.push(path + ' ' + args.join(' ')); if (o.openFails) throw new Error('no'); m.running = true; } },
  };
  return m;
}

test('accounts: the names in the Profiles menu, in any language, and none while Chrome is not running', () => {
  mac({}); assert.deepEqual(chrome.accounts(), ['Home', 'Work']);
  mac({ menus: FR }); assert.deepEqual(chrome.accounts(), ['Home', 'Work']);
  mac({ running: false }); assert.deepEqual(chrome.accounts(), []);
  mac({ menuAt: 9 }); assert.deepEqual(chrome.accounts(), []);
});

test('goTo: a window on this desktop comes forward, without another try', async () => {
  const m = mac({});
  assert.equal(await chrome.goTo('work'), true);
  assert.deepEqual(m.log, ['Profiles > Work', 'activate']);
  assert.match(m.front().title, /Work$/);
});

test('goTo: on another desktop, it is brought forward once that desktop shows', async () => {
  const m = mac({ away: true });
  await chrome.goTo('Work');
  assert.deepEqual(m.log, ['Profiles > Work', 'activate', 'focus', 'activate']);
  assert.match(m.front().title, /Work$/);
  assert.ok(m.t < 2, 'took ' + m.t);
});

test('goTo: also with the longer dash some languages have in the title, and not for a name that only ends the same', async () => {
  let m = mac({ away: true, menus: FR, title: 'Mail - Google Chrome – Work' });
  await chrome.goTo('Work');
  assert.deepEqual(m.log, ['Profils > Work', 'activate', 'focus', 'activate']);
  m = mac({ away: true, title: 'Mail - Google Chrome - Home Work', accounts: ['Work', 'Home Work'] });
  await chrome.goTo('Work');
  assert.ok(!m.log.includes('focus'));
});

test('goTo: with one account its windows do not name it, and still come forward', async () => {
  const m = mac({ away: true, accounts: ['Work'], title: 'Mail - Google Chrome' });
  await chrome.goTo('Work');
  assert.deepEqual(m.log, ['Profiles > Work', 'activate', 'focus', 'activate']);
});

test('goTo: starts Chrome and waits for its menu', async () => {
  const m = mac({ running: false, menuAt: 3 });
  assert.equal(await chrome.goTo('Work'), true);
  assert.deepEqual(m.log.slice(0, 2), ['/usr/bin/open -b com.google.Chrome', 'Profiles > Work']);
});

test('goTo: an account Chrome does not have, a menu that never comes, and a Chrome that does not open', async () => {
  let m = mac({});
  assert.equal(await chrome.goTo('Gone'), false);
  assert.deepEqual(m.log, []);
  assert.ok(m.t < 1);
  m = mac({ menuAt: 99 });
  await assert.rejects(chrome.goTo('Work'), /menu/);
  assert.ok(m.t < 11);
  mac({ running: false, openFails: true });
  await assert.rejects(chrome.goTo('Work'));
});

test('goTo: a later press, or stopping windOh, ends the one before', async () => {
  const m = mac({ away: true });
  const first = chrome.goTo('Work');
  const second = chrome.goTo('Home');
  await Promise.all([first, second]);
  assert.deepEqual(m.log.filter(l => l.includes('>')), ['Profiles > Work', 'Profiles > Home']);
  const n = mac({ away: true });
  const going = chrome.goTo('Work');
  chrome.stop();
  await going;
  assert.deepEqual(n.log, ['Profiles > Work']);
});
