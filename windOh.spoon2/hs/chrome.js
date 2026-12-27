// hs/chrome.js: goes to a Chrome account's window, for App shortcuts. Chrome's own Profiles menu does the work: choosing
// an account there shows its window, or opens one.
'use strict';

const CHROME = 'com.google.Chrome';
const START_LIMIT = 10;      // seconds for Chrome to start and have its menu
const STEP = 0.2;            // seconds between two looks

let asks = 0;                // only the last shortcut pressed counts
const wait = s => new Promise(done => hs.timer.doAfter(s, done));
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

function running() { return hs.application.runningApplications().find(a => a.bundleID === CHROME) || null; }

// The Profiles menu as {title, accounts}, or null. In other languages it has another name, but the same place: before
// Tab, Window and Help.
function profilesMenu(app) {
  const bar = app.axElement() && app.axElement().attributeValue('AXMenuBar');
  const tops = bar ? bar.children() : [];
  const top = tops.find(t => t.title === 'Profiles') || (tops.length >= 10 ? tops[tops.length - 4] : null);
  const menu = top && top.childAtIndex(0);
  if (!menu) return null;
  // The accounts, a line, then the items to edit and add them.
  const titles = menu.children().map(i => i.title || '');
  const line = titles.indexOf('');
  return { title: top.title, accounts: line < 0 ? [] : titles.slice(0, line) };
}

// The names of the accounts, for the settings window. Empty when Chrome isn't running.
function accounts() {
  const app = running(), menu = app && profilesMenu(app);
  return menu ? menu.accounts : [];
}

function stop() { asks++; }

// Resolves to true, or to false if Chrome has no such account. Rejects if Chrome doesn't open or its menu doesn't work.
async function goTo(name) {
  const mine = ++asks;
  if (!running()) await hs.task.runAsync('/usr/bin/open', ['-b', CHROME]);
  let last = null;           // the accounts seen last time: while Chrome starts, the menu can still be filling
  for (let i = 0; i < START_LIMIT / STEP; i++) {
    if (mine !== asks) return true;
    const app = running(), menu = app && profilesMenu(app);
    if (menu && menu.accounts.length) {
      const account = menu.accounts.find(a => same(a, name));
      if (account && app.selectMenuItemByPath([menu.title, account])) { await settle(app, account, menu.accounts.length === 1, mine); return true; }
      const now = menu.accounts.join('\n');
      if (!account && now === last) return false;
      last = now;
    }
    await wait(STEP);
  }
  throw new Error('its Profiles menu did not answer');
}

// When the window is on another desktop, macOS can switch to that desktop and leave another app's window in front. So
// this looks until the account's window has stayed in front, and brings it forward again if it hasn't.
async function settle(app, account, only, mine) {
  // A window's title ends with its account, unless there is only one. The dash before it depends on Chrome's language.
  const isIts = w => { const t = (w && w.title) || ''; return !!w && w.pid === app.pid && (only || t.endsWith(account) && /\s[-\u2013\u2014]\s$/.test(t.slice(0, -account.length))); };
  await wait(STEP);
  if (mine !== asks) return;
  app.activate();
  for (let i = 0, inFront = 0; i < 12 && inFront < 2; i++) {
    await wait(STEP);
    if (mine !== asks) return;
    const seen = hs.window.orderedWindows().filter(w => w.isStandard);
    const front = hs.application.frontmost();
    if (front && front.pid === app.pid && isIts(seen[0])) { inFront++; continue; }
    inFront = 0;
    const its = seen.find(isIts);
    if (its) { its.focus(); app.activate(); }   // not there yet: its desktop isn't showing, so wait
  }
}

module.exports = { accounts, goTo, stop };
