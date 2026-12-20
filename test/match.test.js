'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { matchWindows, appKey, looseTitle, cleanName, titleTail } = require('../windOh.spoon2/core/match.js');

const w = (id, app, title, bundleID) => ({ id, app, title, bundleID });
const ids = pairs => pairs.map(p => [p.saved, p.id]);

test('cleanName strips invisible format characters', () => {
  assert.equal(cleanName('\u200EWhatsApp'), 'WhatsApp');
});

test('app name with an invisible character equals the plain name when there is no bundle ID', () => {
  assert.equal(appKey({ app: '\u200EWhatsApp' }), appKey({ app: 'WhatsApp' }));
});

test('bundle ID wins over app name', () => {
  assert.equal(appKey({ bundleID: 'com.a', app: 'One' }), appKey({ bundleID: 'com.a', app: 'Two' }));
  assert.notEqual(appKey({ bundleID: 'com.a', app: 'One' }), appKey({ bundleID: 'com.b', app: 'One' }));
});

test('looseTitle ignores case and numbers', () => {
  assert.equal(looseTitle('Inbox (12)'), looseTitle('inbox (3)'));
});

test('exact title is matched before loose title', () => {
  const saved = [w(0, 'Mail', 'Inbox (3)', 'm'), w(0, 'Mail', 'Inbox (12)', 'm')];
  const cur = [w(10, 'Mail', 'Inbox (12)', 'm'), w(11, 'Mail', 'Inbox (3)', 'm')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11], [1, 10]]);
});

test('loose title matches when the exact one is missing', () => {
  const saved = [w(0, 'Mail', 'Inbox (12)', 'm')];
  const cur = [w(10, 'Mail', 'Drafts', 'm'), w(11, 'Mail', 'inbox (3)', 'm')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11]]);
});

test('leftover windows of the same app are paired front to back', () => {
  const saved = [w(0, 'Code', 'a', 'c'), w(0, 'Code', 'b', 'c')];
  const cur = [w(10, 'Code', 'x', 'c'), w(11, 'Code', 'y', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 10], [1, 11]]);
});

test('each current window is used once', () => {
  const saved = [w(0, 'Code', 'a', 'c'), w(0, 'Code', 'a', 'c'), w(0, 'Code', 'a', 'c')];
  const cur = [w(10, 'Code', 'a', 'c'), w(11, 'Code', 'a', 'c')];
  const pairs = matchWindows(saved, cur, 'app');
  assert.equal(pairs.length, 2);
  assert.equal(new Set(pairs.map(p => p.id)).size, 2);
});

test('mode app never crosses apps', () => {
  const saved = [w(0, 'Mail', 'a', 'm')];
  const cur = [w(10, 'Safari', 'a', 's')];
  assert.deepEqual(matchWindows(saved, cur, 'app'), []);
});

test('default mode is app', () => {
  assert.deepEqual(matchWindows([w(0, 'Mail', 'a', 'm')], [w(10, 'Safari', 'a', 's')]), []);
});

test('mode order pairs n-th saved with n-th current, ignoring apps', () => {
  const saved = [w(0, 'Mail', 'a', 'm'), w(0, 'Code', 'b', 'c')];
  const cur = [w(10, 'Safari', 'x', 's'), w(11, 'Notes', 'y', 'n'), w(12, 'Terminal', 'z', 't')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'order')), [[0, 10], [1, 11]]);
});

test('mode order leaves extra saved windows unmatched', () => {
  const saved = [w(0, 'A', '', 'a'), w(0, 'B', '', 'b'), w(0, 'C', '', 'c')];
  assert.deepEqual(ids(matchWindows(saved, [w(10, 'Z', '', 'z')], 'order')), [[0, 10]]);
});

test('mode any matches same app first, then leftovers from any app front to back', () => {
  const saved = [w(0, 'Mail', 'a', 'm'), w(0, 'Code', 'b', 'c')];
  const cur = [w(10, 'Safari', 'x', 's'), w(11, 'Code', 'y', 'c')];
  // Code matches 11; Mail has no window so takes the remaining Safari window
  assert.deepEqual(ids(matchWindows(saved, cur, 'any')), [[0, 10], [1, 11]]);
});

test('mode any does not steal a window that a same-app saved window needs', () => {
  const saved = [w(0, 'Mail', 'a', 'm'), w(0, 'Code', 'b', 'c')];
  const cur = [w(10, 'Code', 'y', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'any')), [[1, 10]]);
});

test('saved entry with an id matches that window first within the same app', () => {
  const saved = [w(0, 'Code', 'same', 'c'), w(0, 'Code', 'same', 'c')];
  saved[0].id = 11;
  saved[1].id = 10;
  const cur = [w(10, 'Code', 'same', 'c'), w(11, 'Code', 'same', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11], [1, 10]]);
});

test('id match is ignored when the window id belongs to another app', () => {
  const saved = [Object.assign(w(0, 'Mail', 't', 'm'), { id: 10 })];
  const cur = [w(10, 'Safari', 't', 's')];
  assert.deepEqual(matchWindows(saved, cur, 'app'), []);
});

test('WhatsApp with a left-to-right mark in the current name still matches the saved plain name', () => {
  const saved = [w(0, 'WhatsApp', 'Chat', null)];
  const cur = [w(10, '\u200EWhatsApp', 'Chat', null)];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 10]]);
});

test('result is sorted by saved index', () => {
  const saved = [w(0, 'A', '', 'a'), w(0, 'B', '', 'b')];
  const cur = [w(10, 'B', '', 'b'), w(11, 'A', '', 'a')];
  assert.deepEqual(matchWindows(saved, cur, 'app').map(p => p.saved), [0, 1]);
});

test('titleTail takes the last part after a spaced separator, loosely', () => {
  assert.equal(titleTail('Inbox - Google Chrome - Sam (work.example)'), 'sam (work.example)');
  assert.equal(titleTail('Page \u2014 Work'), 'work');
  assert.equal(titleTail('Page \u2013 Work'), 'work');
});

test('titleTail is empty without a spaced separator', () => {
  assert.equal(titleTail('Plain title'), '');
  assert.equal(titleTail('e-mail'), '');
  assert.equal(titleTail(''), '');
});

test('titleTail ignores invisible format characters and case', () => {
  assert.equal(titleTail('Page - \u200EWORK\u200F'), 'work');
});

test('Chrome windows of different profiles keep their profile when the pages changed', () => {
  const saved = [
    w(0, 'Chrome', 'Inbox - Google Chrome - studio (studio.example)', 'chr'),
    w(0, 'Chrome', 'PR #4 - Google Chrome - Sam', 'chr'),
    w(0, 'Chrome', 'Proposal - Google Chrome - Sam (work.example)', 'chr'),
  ];
  const cur = [
    w(10, 'Chrome', 'Docs - Google Chrome - Sam (work.example)', 'chr'),
    w(11, 'Chrome', 'Calendar - Google Chrome - studio (studio.example)', 'chr'),
    w(12, 'Chrome', 'Issues - Google Chrome - Sam', 'chr'),
  ];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11], [1, 12], [2, 10]]);
});

test('exact title wins over tail', () => {
  const saved = [w(0, 'Code', 'Inbox - Work', 'c')];
  const cur = [w(10, 'Code', 'Other - Work', 'c'), w(11, 'Code', 'Inbox - Work', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11]]);
});

test('loose title wins over tail', () => {
  const saved = [w(0, 'Code', 'Inbox (3) - Work', 'c')];
  const cur = [w(10, 'Code', 'Other - Work', 'c'), w(11, 'Code', 'inbox (5) - work', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11]]);
});

test('a window whose tail matches nothing falls back to front-to-back order with what is left', () => {
  const saved = [w(0, 'Code', 'A - Work', 'c'), w(0, 'Code', 'B - Gone', 'c')];
  const cur = [w(10, 'Code', 'X - Home', 'c'), w(11, 'Code', 'Y - Work', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11], [1, 10]]);
});

test('saved windows with the same tail take current windows with that tail front to back', () => {
  const saved = [w(0, 'Code', 'A - Work', 'c'), w(0, 'Code', 'B - Work', 'c')];
  const cur = [w(10, 'Code', 'Z - Home', 'c'), w(11, 'Code', 'P - Work', 'c'), w(12, 'Code', 'Q - Work', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11], [1, 12]]);
});

test('empty titles still pair by order', () => {
  const saved = [w(0, 'Code', '', 'c'), w(0, 'Code', '', 'c')];
  const cur = [w(10, 'Code', '', 'c'), w(11, 'Code', '', 'c')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 10], [1, 11]]);
});

test('an empty saved title still takes an empty current title before order', () => {
  const saved = [w(0, 'Ed', '', 'e'), w(0, 'Ed', 'Zed', 'e')];
  const cur = [w(10, 'Ed', 'Q', 'e'), w(11, 'Ed', '', 'e')];
  assert.deepEqual(ids(matchWindows(saved, cur, 'app')), [[0, 11], [1, 10]]);
});

test('titleTail ignores a last part with no letter or digit', () => {
  assert.equal(titleTail('a - -'), '');
  assert.equal(titleTail('a - ...'), '');
  assert.equal(titleTail('a - 2'), '');   // digits are dropped by looseTitle, so nothing is left to compare
});
