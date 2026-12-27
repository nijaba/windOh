# windOh iterations

## Iteration 1 — milestone 0: API inventory (2026-12-20)

**What changed**
- Project set up: `CLAUDE.md` (project rules), MIT license, README, the brief in `docs/brief.md`,
  public repo `nijaba/windOh`.
- `docs/api-inventory.md` written from the draft, with every row checked on this Mac
  (macOS 27.3 / Hammerspoon 2 2.0.0-rc.1). The draft `windOh-api-inventory.md` is deleted.
- Test tools in `dev/`:
  - `arrangement.js`: save, restore and diff the owner's window arrangement (files kept outside the
    repo in `~/Library/Application Support/windOh-dev/`).
  - `mirror-test.sh`: mirroring test with a 30 s watchdog (`displayplacer`) independent of Hammerspoon.

**Test run**
- Saved 18 windows, ran 4 mirroring combinations (3→2 three ways, 3→1), restored all 18 windows
  exactly and the display setup identically.
- Frames set on throwaway TextEdit, VS Code and Chrome windows (separate profiles, so none of the
  owner's windows or workspaces) on all three displays: exact on the first set.
- Hover watcher CPU: idle ≈ +1%, window lookup on every event ≈ +28% → milestone 4 looks the window
  up once per drag.

**Findings that change the plan**
- `hs.canvas.create()`, `hs.application.frontmost()`, and event-tap watchers need `.start()`.
- `AXEnhancedUserInterface` isn't implemented by the apps tested and isn't needed.
- WhatsApp's app name starts with an invisible U+200E: name matching strips such characters.
- `checkNotifications()` is false for a few seconds after launch; use `requestNotifications()`.

**Open**
- Clicking **Undo** on a notification can't be automated (Notification Center is off limits to
  computer use). A test notification is waiting for the owner; re-checked in milestone 1.

No screenshots in this iteration: nothing visible was built yet, and the test windows were blank.

### Review fixes (Sonnet end-of-milestone review: pass with fixes)
- `dev/mirror-test.sh`: checks the display recording before mirroring and aborts if it looks wrong;
  restores displays and windows and removes its Hammerspoon listener on any exit; no hard-coded
  display names (screens come from the live list, every pair is tested, then all onto one).
  Re-run: 4 combinations, 15/15 windows restored, display setup identical.
- `dev/arrangement.js`: a window ID only matches with the same app; clear error when no save
  exists; keeps the 20 most recent saves.
- `docs/api-inventory.md`: correct web view call (`hs.ui.webview()` embedded with
  `window.webview(el)`), key tap option for keyboard mode, display models made generic.

## Iteration 2: milestone 1, layouts (2026-12-20)

**What changed**
- `windOh.spoon2`, the first runnable version (0.1.0):
  - `core/` holds plain logic with no Hammerspoon calls: geometry (fractions of the usable area,
    clamping), screen lookup (UUID → name → left-to-right → main), window matching (exact title →
    title ignoring case and numbers → front-to-back; app, order and any modes), layouts (save,
    plan, Update Replace/Merge), config (parse, validate, rename/delete updates defaults),
    auto-apply choice (exact set → count → last arrangement), undo history and debounce.
  - `hs/` is the Hammerspoon side: windows and screens, the settings file (watched, never
    overwritten while broken, atomic writes), the engine (auto-apply after a 2.5 s settle, no
    snapshot for 15 s after a display change, wake/unlock, launch missing apps, hide other apps,
    undo of the last 10 that also unhides apps), and the UI (menu bar menu, layout finder, save
    prompt, notification with Undo).
  - `init.js` binds the hotkeys (⌃⌥⌘ L find, S save, Z undo, R restore, Esc stop; all can be
    changed in the settings file) and handles `hammerspoon2://windoh?action=apply|save|undo|restore`.
- 103 unit tests (`npm test`) and GitHub Actions CI. README rewritten for users.
- `dev/m1-test.sh`: 17 on-screen checks on TextEdit test windows, mirroring displays to
  simulate unplugging them.

**Test runs**
- Run 1: 17 of 17 passed. Also checked by hand: Launch Missing Apps placed Calculator exactly,
  Hide Other Apps hid 17 apps and Undo showed them all again, and ⌃⌥⌘Esc released every hotkey,
  timer, listener, the menu and the file watcher.
- Review (Sonnet): pass with 11 fixes, all applied. The most important: saving deleted the old
  file before moving the new one into place (now one atomic write); a file briefly missing during
  an editor's save could have reset the layouts; a display change while asleep could auto-apply;
  a link could silently replace a layout (now needs `&mode=replace|merge`).
- Run 2 (after the fixes): 17 of 17 passed; the menu builds; a save link without a mode leaves
  the layout alone. The owner's 19 windows were restored exactly after each run.

**Known gaps**
- The loose-title check on screen can't tell loose matching from the front-to-back fallback
  (only one window is left at that point). Unit tests cover the loose rule itself.
- The notification's Undo button still needs a click from the owner to confirm (Notification
  Center can't be driven by computer use).
- No screenshots: windOh's visible parts in this milestone are the menu bar menu and system
  dialogs, and capturing them would mean capturing the owner's screen.

## Iteration 3: milestone 2, actions (2026-12-20)

![The palette next to a test window](docs/images/m2-palette.png)

**What changed**
- `core/actions.js` (pure, unit-tested) computes the frame each action produces:
  - grid
  - move by points or %
  - edge or corner, optionally centred along the edge
  - centre: the macOS position (a third of the free space above) or the actual middle
  - resize from any of 9 anchors, in points or %, with 0 keeping a dimension
  - grow and shrink, which stay on screen and never go below 100×60
  - move to another display: next, previous or a direction, proportional or not, with looping

  The same module holds the action tree, chain stepping (run all, loop, loop per window,
  nested chains, self-reference guarded), palette key assignment, validation of actions and app
  rules, and 11 starter actions. Existing settings files get the starter actions once.
- `hs/actions.js` runs actions on a window. "Run all" chains are worked out in memory and
  applied once, so there's no flicker. It also handles revert (the frame from before windOh first
  moved the window), per-action hotkeys and app rules for new windows (`hs.windowfilter`).
- `hs/palette.js` is the palette, shown next to the active window (left of it when there's
  room). It has key chips, folder sections and a 6×4 grid you drag across to place the window.
  Esc closes it. ⌃⌥⌘P opens it.
- The finder (⌃⌥⌘L) searches actions and layouts. A folder with a hotkey opens a finder with
  just that folder. The menu bar menu lists actions, with folders as submenus.
- Links: `action=run&name=…`, `action=palette`.

**Bug found by the on-screen test**
- Each move schedules a second frame set 0.4 s later, for apps that resize in steps. When
  actions came faster than that (tapping Thirds twice), the older second set put the window
  back. Each window now remembers its newest move, and a stale second set does nothing.
- Known and accepted: dragging a window yourself within 0.4 s of an action still gets the
  second set. That's rare, and the second set is what the brief asks for.

**Test run**
- 133 unit tests.
- On screen, on TextEdit test windows:
  - 20 of 20 action checks: every starter action against frames worked out independently,
    Next Display through all 3 displays and back, revert after three actions, undo, Thirds
    looping per window, and a run-all chain.
  - 7 of 7 for the rest: an app rule placing a new "Rule test" window on the right half, an
    action hotkey, and the palette (placement, key C, grid drag, Esc).
- The palette's first draft ran folder sections into the top-level actions below them. Now a
  divider separates them (image above).
- The owner's 15 windows were restored exactly, and Hammerspoon is back on stable v0.1.

### Review fixes (Sonnet milestone 2 review: pass with fixes, all 10 applied)
- Palette: opening it closes any open palette first. Before, a second open could leave its
  bare-key hotkeys active everywhere. It now also closes on a click outside, when another window
  comes to the front, or after 20 s idle.
- Chains that contain themselves are refused when the file loads, with a depth limit as a
  backstop.
- A chain step after "full screen" no longer crashes.
- Numbers in actions, including inline chain steps, are validated, and an impossible frame is
  never set.
- App rules wait while a layout places or launches windows, and a plain folder can't be a
  rule's action.
- Move to the display north, south, east or west picks one that's really beside the current
  display.
- Every move counts as a window's newest move, even when the window is already in place, so a
  stale second set can't fire.
- Revert remembers frames from any windOh move (layouts too) and keeps the window on a
  connected display.
- Action hotkeys aren't rebound after a stop.
- Shrink never enlarges a small window.
- 141 unit tests. The on-screen rerun passed 27 of 27 plus 3 new palette checks (no leaked
  keys, closes on focus change, closes on a click outside). The owner's windows were restored
  exactly.

## Iteration 4: milestone 3, keyboard mode (2026-12-20)

![The keyboard mode cheat sheet](docs/images/m3-cheatsheet.png)

**What changed**
- ⌃⌥⌘Space (or the menu, or `hammerspoon2://windoh?action=keyboard`) starts keyboard mode.
  A blue frame and a "Keyboard mode" badge appear on the active window, with the cheat sheet
  beside it.
- Keys:
  - Arrows, and h j k l: move 50 pt, staying on the display. With ⇧: 1 pt.
  - ⌘ + arrow: half; from a half on the other axis, a quarter; at that half already, the
    opposite half of the display that way.
  - ⌥ + arrow grows that side and ⌥⇧ + arrow shrinks it.
  - ⌃ + arrow: the display that way. ⌥⌘ + arrow: that edge.
  - Return / Tab / Space / Esc: Fill Screen / Center / Revert / done. Each can be set to any
    action. Built-in versions stand in if the default actions were deleted.
  - Any action's single key (its `paletteKey`) runs it. ? shows or hides the cheat sheet.
- The mode stays on after each key. It ends with Esc, a key it doesn't use (that key still
  reaches the app), a click, another window coming to the front, ⌃⌥⌘Space again, opening the
  palette, or 5 s without a key.
- All arrow moves in one session make one undo step.
- `core/keyboard.js` (pure, unit-tested) maps keys to commands and works out frames and the
  cheat sheet. It also validates the `keyboard` settings.
- When the decision was mine (the guide doesn't say): the keys for each modifier, the 5 s
  timeout, and that an unused key ends the mode and still reaches the app.

**Bugs found on screen**
- ⇧ + arrow didn't move the window: windows within 1 pt of their target were skipped as
  "already there". Keyboard mode now asks for exact moves.
- Directional display moves could jump to a display that's only diagonal (the built-in display
  counted as "up" from the big one, because its centre sits higher). Keyboard mode now only
  moves to a display that's really beside the window's display.
- The cheat sheet cut off three descriptions and the badge's keyboard glyph rendered as a dash.
  Shorter wording, a wider sheet, and no glyph.

**Test run**
- 175 unit tests (31 new for keyboard mode, written by Sonnet).
- On screen, 29 of 29 keyboard checks with real keystrokes on TextEdit test windows: every
  modifier, both displays, Return/Tab/action keys, one undo per session, ? toggling, and each
  way of ending. The milestone 2 checks reran at 20 of 20.
- The owner's 15 windows were restored exactly, and Hammerspoon is back on stable v0.2.

### Review fixes (Sonnet milestone 3 review: pass with fixes, all 8 applied)
- Arrow moves never go against their key's direction. A window hanging past an edge used to
  snap back when you pressed toward that edge.
- `?` and vim keys work on other keyboard layouts. The typed character is used too, and vim
  keys fall back to their US key positions.
- Starting keyboard mode can't half-fail: any error leaves nothing running, and the timer
  starts before the key tap.
- Stricter settings checks: `keyboard` must be an object, `vim` and `cheatSheet` must be
  true/false, and a plain folder isn't accepted for Return/Tab/Space/Esc.
- Holding a key: actions run once, and arrows keep repeating but skip while a move is still
  being applied. Key-ups of the keys keyboard mode uses are taken too.
- If macOS turns the key tap off, it's turned back on.
- Modifiers still held from ⌃⌥⌘Space don't end the mode. This one isn't checked on screen
  (synthetic keystrokes don't hold keys).
- ⌘ + arrow recognises a half even when an app keeps the window a bit wider than half.
- The rerun caught one regression from these fixes (Shift+/ no longer opened the list, since
  synthetic keys report "/"), which is now fixed.
- 176 unit tests. On screen: 31 of 31 keyboard checks (2 new for holding a key) and 20 of 20
  milestone 2 checks. The owner's windows were restored exactly.

## Iteration 5: milestone 4, hover move and resize (2026-12-20)

![Resizing in outline style](docs/images/m4-outline-resize.png)

**What changed**
- Hold ⌃⌥ and the window under the pointer follows it. Hold ⌃⌥⇧ and it resizes from the corner
  nearest the pointer; the opposite corner stays. No click needed; let go to stop. This is the
  behaviour of the reference app's hover feature; the key choice for resize is mine (the guide gives none).
- Two styles: `live` (the window follows) and `outline` (a blue frame follows, and the window
  moves once when you let go). `corner: "bottomRight"` always resizes from the bottom-right.
- Each hover is one undo step ("Hover move" / "Hover resize"), and Revert knows the window's
  frame from before.
- Keys must match exactly, so the ⌃⌥⌘ hotkeys never start a hover. A 3 pt dead zone stops
  small wobbles while reaching for a hotkey. Nothing starts while a mouse button is held.
  Adding or removing ⇧ mid-hover switches between move and resize.
- Cost when idle: one listen-only tap for modifier keys. The pointer tap only runs while the
  keys are held, the window is looked up once per hover (not on every pointer event), and
  live updates are capped at about 60 a second; a move only sets the position.
- `core/hover.js` (pure, unit-tested) holds the key matching, corner choice, frame math and the
  `hover` settings checks. ⌃⌥⌘ Esc removes the hover taps with everything else.

**Test run**
- 219 unit tests (43 new for hover, written by Sonnet).
- On screen, 27 of 27 hover checks on TextEdit test windows. Pointer events were real posted
  events. Keys were fed to the hover code directly, plus one end-to-end check with real posted
  ⌃⌥ key events. The checks covered: move, all four resize corners, bottomRight, minimum size,
  outline, move→resize switching, raise, the dead zone, ⌃⌥⌘, turning hover off, undo and the
  emergency stop. The milestone 2 and 3 checks reran at 51 of 51.
- The owner's 17 windows were restored exactly.

### Review fixes (Sonnet milestone 4 review: pass with fixes, all applied)
- Tap callbacks only record events. Window lookups and moves run on a timer right after, so a
  slow app can't make macOS switch the taps off. The lookup checks frames first and only asks
  the windows under the pointer anything more.
- No hover while keyboard mode or the palette is open, or when ⌃⌥ is left held after letting go
  of ⌘ from a ⌃⌥⌘ hotkey (only keys going down start a hover).
- If an app keeps a window bigger or smaller than asked (its own limits), resizing from a left
  or top corner no longer drags the fixed corner along.
- Settings: each key set needs ctrl, alt or cmd, and can't be ⌃⌥⌘.
- Outline updates are capped at about 60 a second, like live ones. The outline style raises
  the window when you let go, not when the frame starts moving.
- If the key tap couldn't start (no permission yet), it is retried every 2 s.
- A click during a hover ends it and keeps what was done.
- An undo step is recorded whenever the window ended up elsewhere, even if the hover was cut
  short. There is none for a window closed mid-hover.
- Panels and dialogs are skipped, as in the reference app; this is now in the README.
- Rerun: 223 unit tests. On screen, 31 of 31 hover checks (4 new for the fixes), 51 of 51
  milestone 2 and 3 checks, and the end-to-end check with real posted ⌃⌥ keys. The owner's
  windows were restored exactly.

**Found along the way (not windOh)**
- When this run started, Hammerspoon 2 sat at 100% CPU, stuck redrawing its own menu bar icon
  (an AppKit/SwiftUI loop in `MenuBarExtraController`, after the displays woke). It did the same
  with windOh not loaded at all. Switching Hammerspoon's icon setting to Dock only
  (`dockMenuBehaviour = dock`) stopped it: 0.5% CPU. The old setting was `both`, and the
  preferences were backed up first. windOh's own menu bar item is unaffected.

## Iteration 6: milestone 5 (settings window) → v0.5

**What changed**
- New settings window (menu: Settings…, or the link `hammerspoon2://windoh?action=settings&tab=…`)
  with six tabs: General, Actions, Layouts, Keyboard, Hover and App Rules. It is a web page in a
  Hammerspoon 2 window; changes are saved as you make them.
- It edits the same settings file. Each change sends only the sections it touches; windOh reads
  the file as it is on disk right then and merges them in (`core/settings.js` applyEdits). It
  refuses when the file has an error (the window goes read-only and shows the error), when the
  section was changed by hand since the window showed it, or when the result would fail the same
  checks as a hand-edited file. Hand edits show up in the open window.
- Actions tab: add, duplicate, delete (refused while something uses it), reorder, move into a
  folder, change kind; a grid action is set by dragging across cells; chains list their steps,
  each running another action or being its own move. Renames carry over to chain steps, app
  rules and keyboard-mode keys (also the default ones).
- Shortcuts are recorded by typing them. One in use, or without ⌃, ⌥ or ⌘, is refused. While
  recording, windOh's other hotkeys are off; the emergency stop stays on.
- Layouts tab: rename, options, Apply Now, Replace or Merge with the current windows, Delete,
  save the current windows as a new layout (the settings window itself is never saved in one),
  and the automatic choice per display set and per display count.
- The settings file now also checks `options` values and `keyboard.hotkeys`. A new `settings`
  hotkey name exists (none by default).
- `dev/settings-preview.js` writes the page with a fake host, to look at it in a browser.
- The name of the reference app no longer appears anywhere in the repo's files (owner's request);
  the local, untracked `CLAUDE.local.md` names it.

![The settings window, Actions tab](docs/images/m5-settings-actions.png)

**Test run**
- Unit tests: 295 (72 new for the settings core, written by Sonnet).
- On screen (`dev/m5-test.js`, test settings file only): 28 of 28 at first, then 33 of 33 after
  the review fixes. Real clicks and typing go into the page; shortcut recording uses real posted
  key events.
- The milestone 2 and 3 checks: 51 of 51. The hover checks failed 5 of 31 on the first try
  because the owner was using the mouse during the run; with the Mac idle, 31 of 31. Runs that
  drive the pointer now wait until the Mac has been idle for a minute.
- The owner's windows were restored exactly; their settings file was not touched.

### Review fixes (Sonnet milestone 5 review: pass with fixes, all applied)
- Stopping windOh while a shortcut was being recorded turned the hotkeys back on. Fixed.
- Closing the window with its close button left a hidden copy behind. It is now destroyed.
- Hotkeys could stay off if the page reloaded mid-recording. A reload ends recording, recording
  ends by itself after 20 s, and the emergency stop stays on throughout.
- windOh's own saves (layouts, menu choices) check the disk first: a hand edit the file watcher
  hasn't reported yet is taken in, not lost, and a file that has just broken is not overwritten.
- An edit from a page holding older data is refused instead of writing over newer data.
- Hotkeys and the menu bar item follow hand edits merged in by a save from the window.
- A layout that an "Apply layout" action uses can't be deleted; the delete confirmation resets
  when you pick another layout.

## After v0.5: housekeeping (2026-12-20)

**The reference app's name taken out of the repo**
- At the owner's request, the name no longer appears in any file, commit message, PR, release
  or the repo description. The rule naming it now lives only in an untracked `CLAUDE.local.md`,
  and in the owner's global Claude rules for all projects: check with
  `git grep -i` before every commit or release.
- The public history was rewritten with git-filter-repo to remove the two old mentions (in the
  commit that added the brief, and in the milestone 4 log), then `main` and the tags v0.1–v0.4
  were force-pushed. The rewritten files changed only on those lines; releases still sit on
  their tags. A full backup of the old history was kept locally until this is settled.
- GitHub keeps read-only copies of pull requests #1–#5, which still reach the old commits. A
  request to GitHub Support asks them to remove those; waiting for their answer (they may
  decline, as it isn't sensitive data).

**Hammerspoon 2 bug reported**
- The menu bar icon redraw loop found during milestone 4 (100% CPU, and 18 GB of memory four
  minutes after launch, after the displays woke) is reported upstream as
  [Hammerspoon/Hammerspoon2#653](https://github.com/Hammerspoon/Hammerspoon2/issues/653), with
  the full `sample` output in a linked gist. It has no personal details in it.
- The workaround stays on: Hammerspoon 2 shows in the Dock only. Once the bug is fixed, run
  `defaults write net.tenshu.Hammerspoon-2 dockMenuBehaviour both` and restart it.

**Still to try in normal use**
- Undo on an "arranged" notification, and holding real keys down in keyboard mode.

## Iteration 7: Chrome profiles in layouts (v0.5.1, 2026-12-20)

**Why:** the owner asked for the best arrangement of their three screens. Their three Chrome
windows belong to three different profiles (work, personal, own company). A saved layout
matched them by full title, which changes with every page, so they fell back to front-to-back
order and could swap places.

**What changed**
- Matching has a new pass between "title without case and numbers" and "front-to-back order":
  the last part of the title, after the final " - " (or en or em dash). Chrome ends its titles
  with the profile name, many other apps with the document or folder. The last part must hold a
  letter or a digit.
- Sonnet's review found that an untitled window no longer matched another untitled window first.
  That is fixed, with a test.
- 11 new tests (306 pass).

**Checked on screen:** a 12-window layout on three displays, whose saved Chrome titles matched
none of the open pages. Each profile went to its own place:
- Two chat apps have minimum heights a little above a quarter of the display, so in quarters they overlap their
  neighbour by up to 35 points.

No screenshots: every window on screen was the owner's, so none go in the repo.

**After the release (same day)**
- Installed v0.5.1 as the owner's stable build.
- `dev/hs-switch.sh dev` had saved a config with the command-line hook still on as "stable",
  because the "ipc" switch ran first. It now leaves that line out; the owner's config was fixed.

## Iteration 8: the first window comes to the front (v0.5.2, 2026-12-20)

**Why:** windOh raised a layout's windows from back to front so the first one would end on top,
but macOS keeps the windows of the app in use above windows that were only raised. When
a layout stacked everything full screen, the app in use stayed in front instead of the window saved first.

**What changed**
- After raising, applying a layout focuses its first window that is open: from the picker, the
  menu, a URL or a hotkey always; after a display change only when a window actually moved, so
  a change that leaves everything in place doesn't take the keyboard away.
- Sonnet's review: a layout step inside a chain and the settings window's Apply Now now raise
  without focusing, so the chain's window and the settings window keep the keyboard. Undo,
  actions, hover and keyboard mode don't raise, so they don't take focus either.

**Checked on screen:** a stacking layout put the windows in exactly the saved order, with the first one in front and
focused, and another layout then put every window back.

## Iteration 9: clearer chain mode names (v0.5.3, 2026-12-22)

**Why:** the owner wants to offer windOh to the Hammerspoon community, with names of its own for
its features.

**What changed**
- Chain modes in the settings file are now `together`, `step` and `stepPerWindow`. They were
  `all`, `loop` and `loopPerWindow`; those still work, and windOh doesn't rewrite them in an
  existing file. The wording in the settings window is the same as before.
- A chain inside another chain that has no `mode` now counts as one step, like any `together`
  chain. It used to be split into its steps.
- windOh v0.5.2 and older don't know the new names: going back to one of them with a new settings
  file makes stepping chains run all their steps at once.
- Five new tests (311 pass). Sonnet's review found no problems.

**Checked on screen:** all 21 action and chain checks pass on two TextEdit test windows, among
them a `together` chain, a settings file whose Thirds chain still says `loopPerWindow`, and a new
chain written with that old name.

## Unplug test with v0.5.3 (2026-12-22)

The owner unplugged both external displays and plugged them back in, with a read-only script
noting where every window was each second.

- **Unplug:** the layout for one display applied by itself about 3 seconds after the last external display went.
- **Spaces:** the other five windows were not in the stack. macOS had turned each display's desktop
  into its own Space on the MacBook, and windOh can't move windows between Spaces. The README now
  says so.
- **Replug:** the layout for three displays applied by itself 4 to 5 seconds after the displays settled, and all ten
  windows were back in place. macOS had already put most of them back before that.
- **Open question:** within 3 seconds three apps' windows went from their exact places back to
  the sizes they had before the unplug, at most 25 points off. Whether macOS or the apps do this
  is not known.

## Iteration 10: Extras (v0.6.0, 2026-12-22)

**Why:** the owner asked for useful Spoons from `cmsj/Spoons2` inside windOh's settings, loaded
from their source, not copied, optional and configurable.

**What changed**
- New Extras tab with FocusBorder (a border around the active window), MouseCircle (finds the
  pointer) and ConfigReloader (reloads Hammerspoon when its files change), all by Chris Jones. Each
  has a switch, its main options and a link to its source. All are off by default.
- Turning one on downloads it from its repository, at one commit that was read and tried. None of
  its code is in windOh.
- Shortcuts, active only while the extra is on: ⌃⌥⌘ B shows or hides the border, ⌃⌥⌘ M finds the
  pointer. The clash check covers them.
- The border hides during keyboard mode, and the emergency stop stops the extras. A Spoon that
  `init.js` loads itself is left alone.
- Small fixes: the palette said "Centre" where the rest says "Center"; the README's status line.
- 22 new tests (333 pass).

![The Extras tab](docs/images/extras-tab.jpg)

**Sonnet's review (pass with fixes), all fixed**
- Restarting windOh during a download started a second one, which failed and showed an error.
- The end of a download redrew the page and lost what was being typed. Now only the status changes.
- An extra whose start failed partway was not cleaned up, so Try Again could show it on with no
  border.
- ConfigReloader never waits more than 10 seconds, so the setting now stops there.
- An extra that wasn't running could still keep its shortcut from another one.

**Checked on screen** with real downloads: all three install and start with ConfigReloader already
watching and no reload; options and colors reach the Spoons; wrong values are refused; both
shortcuts, keyboard mode, the emergency stop, a reload on editing a `.js` file, starting with
extras already on, and a Spoon loaded by `init.js`. The shortcuts were pressed before the review
fixes; after them, only that they are registered was checked.

## Iteration 11: Seal and ScreenSharing (v0.7.0, 2026-12-22)

**Why:** the second step of the extras the owner asked for.

**What changed**
- **Seal**, a launcher (⌃⌥⌘ A): apps, a calculator, and windOh's own actions and layouts, through a
  small plugin in `seal/`. `win` lists them all. Files, VPN, screenshots and clipboard history are
  there too, off until turned on. Clipboard history isn't saved to disk unless asked.
- **ScreenSharing** (⌃⌥⌘ C): connects to one Mac, or ends the session. It needs the address first.
- The Extras tab has new kinds of options: switches, choices and text, checked before saving.
- 6 new tests (339 pass).

**Sonnet's review (pass with fixes)**
- Opening Seal in keyboard mode left keyboard mode taking the letters. It now ends first.
- With the address cleared, an open session couldn't be ended any more. Now it can.
- The README and settings now say that saving the clipboard history also saves what it already
  holds, and that a file in `seal_plugins` can replace a part.

**Checked on screen:** both install and start; the launcher lists windOh's actions, ends keyboard
mode and moves the window that was in front; changed options take effect; the emergency stop. For
ScreenSharing, the link it opens was checked without opening it: no real session was tried, as
there was no second Mac to test with.

**Testing next to other projects:** TaskMenu is built on the same Mac. On-screen tests now hold a
lock both projects can use (`dev/screen-lock.sh`), wait while an Xcode test runs, leave TaskMenu and
Simulator windows alone, and stop if the test window isn't in front. The first run acted on a save
prompt instead of the test window, caused by a stray letter typed into the test document, so test
documents are now locked. `dev/hs-switch.sh` only quits a Hammerspoon it started itself.

## Iteration 12: a border you can see at once (v0.7.1, 2026-12-22)

**Why:** the owner turned FocusBorder on and saw nothing, and couldn't tell what MouseCircle's three
colors were for.

**What changed**
- FocusBorder leaves out Hammerspoon's own windows, and the settings window is one. windOh now draws
  a matching border around it while it is in front, so turning the border on, or changing its look,
  shows at once. It is windOh's own code: FocusBorder itself is not changed.
- Each ring color has its own line that says when it is used. The last one stays on the pointer.
- New rule: the extras' code is never changed here. A change they need is proposed to their author.
- 3 new tests (342 pass).

**Checked on screen:** the border appears around the settings window when turned on, follows a
thickness change, and moves to the test window when that comes to the front, and comes back to it after the settings window
is closed.

**Review (Sonnet):** four small points, all fixed: the hand-over when the settings window closes, the
border's Space, a minimized settings window, and the wording of "Stay for".

**Found, not fixed:** with Hammerspoon 2.0.0-rc.1, windows opened after FocusBorder started often get no
border until they are moved. It is a Hammerspoon bug: with no windOh and no Spoons, a filter for the
current Space missed three of four new Finder and TextEdit windows until they moved.
`dev/hs-switch.sh bare` runs Hammerspoon alone for checks like this.

## Iteration 13: AppHotkeys (v0.8.0, 2026-12-22)

**Why:** the third step of the extras the owner asked for, one Spoon per release.

**What changed**
- **AppHotkeys**: your own shortcuts for apps. Each opens its app, brings it to the front, or hides it.
  The settings window suggests the installed apps and says when a name isn't found.
- Each app can have any shortcut. The Spoon's own hotkeys share one set of modifier keys, so windOh
  binds the shortcuts and calls the Spoon's `toggle()`. The clash check covers them, and they are off
  while a shortcut is recorded and after the emergency stop.
- The Extras tab has a list editor (add, change, move, delete), made to be used by the next extras.
- `dev/hs-switch.sh` loads windOh from its own checkout, and a worktree holds the screen lock under its
  own name.
- 4 new tests (346 pass).

**Sonnet's review:** two small points fixed. An app name typed without its capitals never hid the
app; it now takes the right spelling. A shortcut recorded just after changing a name could be lost.
Not changed: the screen lock must be freed from the checkout that took it.

**Checked on screen** with Calculator: 13 of 13 (`dev/m7-test.js`), among them the download, adding an app in the page, a
hand edit with clashing shortcuts, open, hide and show, and the emergency stop. The shortcuts were
not pressed on a keyboard: the test calls the same function and checks that they are registered.

## Iteration 14: URLDispatcher (v0.9.0, 2026-12-22)

**Why:** the next extra the owner asked for: which browser opens which links.

**What changed**
- **URLDispatcher**: a list of sites, each with a browser and, for Chrome, a profile. All other links
  go to a fallback browser. It needs Hammerspoon 2 as the default browser, which only the owner can set;
  the settings window says so until it is done.
- Links are never lost while Hammerspoon runs: windOh opens them in the fallback browser when the extra
  is off, after the emergency stop, when a browser is gone, and when the settings file has an error.
- A link is passed on as one argument, never as part of a command line.
- Chrome profiles are typed as folder names. A list of them would mean reading Chrome's own files, which
  macOS protects.
- Not possible: rules by the app a link comes from. Hammerspoon 2.0.0-rc.1 always reports it as unknown.
- 10 new tests (356 pass).

**Sonnet's review (five findings), all fixed**
- With an error in the settings file at launch, or the extra deleted from it, links were lost.
- A link callback set in the owner's own `init.js` was replaced. Now URLDispatcher doesn't start.
- A site with several `*` could be slow on long links.
- `site.com/team/`, letters with accents, and `site.com.` didn't match.

**Checked on screen** (`dev/m8-test.sh`, 10 of 10) with real links handed to Hammerspoon, going to a small
local server that notes which browser asks: rules, a look-alike path, the fallback, the emergency
stop, a start, the extra off, and the extra gone from the settings. Also that a callback of the user's
own stays. Not checked: Hammerspoon as the default browser, and that Chrome used the chosen profile
(only that Chrome opened the page).

## Iteration 15: Statuslets (v0.10.0, 2026-12-22)

**Why:** the last of the extras the owner asked for.

![Status lights: test checks that work, fail and hang](docs/images/statuslets.png)

**What changed**
- **Statuslets**: a list of checks, each a name, a command and how often it runs. A dot in the corner of
  the main display is green when the command works and red when it doesn't. Colors, text size and a
  dark background can be set.
- Commands are split into words by windOh and run without a shell.
- 4 new tests (360 pass).

**Sonnet's review (three findings), all fixed**
- A command that prints a lot would have hung, with one more stuck copy at each interval: given a
  command, the Spoon doesn't read what it prints. windOh now gives it a check function that runs the
  command and stops it after 30 seconds, or after its interval if that is shorter.
- `\$` and `` \` `` inside double quotes now work as in Terminal.
- The settings and the README now say that `~` isn't expanded.

**Checked on screen** (`dev/m9-test.js`, 9 of 9): the download, adding checks in the page, a refused
command, arguments passed as typed, repeating, the emergency stop, a start, and turning it off. In the
image: a command that works, one that fails, one that prints 300 KB, one that doesn't exist, and one
that hangs, which was stopped. The image is the Spoon's own drawing, not a photo of the screen, so
its place beside the Dock was not checked.

## Iteration 16: Caffeine (v0.11.0, 2026-12-22)

**Why:** the owner looked for it among the extras; it had been left out.

**What changed**
- **Caffeine**: a cup in the menu bar that keeps the display awake while it is full. It starts empty.
- The shortcut (⌃⌥⌘ N) also shows a short message, since the cup can be behind a MacBook's notch.
- The README's install line names the current version again (it still said v0.7.1).
- 1 new test (361 pass).

**Review (Sonnet):** no bugs; one README sentence, about closing the lid, corrected.

**Checked on screen** (`dev/m10-test.js`, 10 of 10), asking macOS which sleep blocks Hammerspoon holds:
the download, the shortcut on and off, the emergency stop, a start, and turning it off while the
display is kept awake. Not checked: clicking the cup itself, and leaving the Mac alone until the
display would have slept.

## Iteration 17: list rows save themselves (v0.11.1, 2026-12-22)

**Why:** the owner filled in an app and a shortcut in AppHotkeys, and nothing happened: the row was
never saved, because it also needed a click on Add App, and nothing said so.

**What changed**
- A row with a name and a shortcut is added by itself.
- Any other row that isn't added yet says "Not saved yet: click Add App" (or Add Rule, Add Check).

**Review (Sonnet):** no bugs.

**Checked:** 361 tests pass; both orders of filling in the row, and a click on Add App at the same moment,
in a browser preview. In a temporary virtual machine, with real key presses: the row is saved, the
shortcut opens Calculator, and pressing it again hides it. Not run on the owner's screen.

## Iteration 18: Extras as a list with details (v0.12.0, 2026-12-23)

**Why:** nine extras made one very long page. The owner picked this from three proposals.

**What changed**
- The Extras tab has a list on the left, in three groups, and the settings of the one you pick on the
  right, like Actions and Layouts. ↑ and ↓ move through the list.
- Each line shows its shortcut and a dot: green for on, gray for off, red if something is missing, such as
  the address for Screen sharing, a shortcut already in use, or a row not saved yet.
- Shorter names, such as "Window border". The Spoon's own name is under its settings.
- Nothing changes in the settings file.
- 1 new test (362 pass).

![The Extras tab](docs/images/extras-tab.jpg)

**Review (Sonnet):** three findings, all fixed: a half-filled row was out of sight after picking another
extra; and an extra loaded by your own init.js could show a red dot, and a shortcut windOh doesn't set.

**Checked** in a browser preview and, in a temporary virtual machine, in the real app: the list and its
dots, ↓ with real key presses, turning extras on from the new page, and Screen sharing's red dot without
an address. The picture is from there. Not run on the owner's screen.

## Check: Hammerspoon 2.0.0-rc.2 (2026-12-23)

windOh v0.12.0 on 2.0.0-rc.1 and 2.0.0-rc.2, in a temporary virtual machine with three displays. windOh itself
is unchanged.

- Same results on both: actions, hover (31 of 31), Settings (33 of 33), the extras' tests, app rules, and 15
  restarts without a crash.
- Better on rc.2: new windows are seen on the current Space at once (8 of 8 in every run; 0 or 1 of 8 on
  rc.1). That is the bug that left new windows without a border.
- Keyboard mode: 29 of 31 on both. "Opening the palette ends keyboard mode" and "holding N runs Next Display
  once" fail in the full run. The first works when tried alone; the cause is not found.
- Twice, new windows or an app rule seemed to be missed on rc.2. It was the test: TextEdit reopened the windows
  of the version tested before, so they were not new. With the order swapped, rc.1 showed the same.
- Two on-screen tests corrected: Settings has seven tabs, and the hover test fits a 1080 pt display.

Not checked: the border as drawn on screen, and the menu bar icon after the displays wake, which needs real displays.

## Check: Hammerspoon 2.0.0-rc.3 (2026-12-24)

windOh v0.12.0 on 2.0.0-rc.2 and 2.0.0-rc.3, in a temporary virtual machine with three displays. windOh itself is
unchanged.

- Same results on both: actions, hover (31 of 31), Settings (33 of 33), the extras' tests, 8 new windows
  noticed, an app rule on 8 windows, and 12 launches without a crash.
- rc.3 changed how `hs.ui` windows size their contents. The Settings window opens at the right size, and its page fills
  it from 300×200 to 1000×800.
- Keyboard mode: the same two checks fail as before (29 of 31 on both). At that point of the full run, macOS
  reports no active window. The same steps work on their own. Cause not found; it isn't where the test clicks.
- New: `dev/vm-suite.sh` runs all this on any versions of Hammerspoon 2.

Not checked: anything on the owner's own screen.

## Iteration 19: Moving windows to another desktop (v0.13.0, 2026-12-25)

macOS 27.3 refuses Hammerspoon's request to move a window to another Space, and Hammerspoon 2 dropped the call.
New action type `desktop` (next, previous or a number; follow the window or stay). It runs a separate helper,
`space-mover`, which has the Dock carry the window along. Not in the starter actions.

- 377 unit tests, 15 of them new.
- `dev/desktop-test.sh`: 26 of 26 on the owner's screen (one display, three desktops, TextEdit windows): both
  directions, by number, send and stay, no desktop on that side, a chain that snaps after arriving, two presses
  at once, and an emergency stop during a move. It starts Hammerspoon 2 with a configuration of its own, for one
  launch, so the owner's `init.js` is not swapped.
- With Hammerspoon's Console open on another desktop, macOS jumps back for a moment after a window lands on an
  empty desktop (9 of 9), and the helper corrects it. With no Hammerspoon window open: 0 of 4.
- "Send and stay" took 3.2 seconds to be back from desktop 3. The helper now goes back before it watches for the
  jump: about 2 seconds from desktop 3 and 1 from desktop 2, which is macOS's own switching time. Checked with
  the helper alone (18 of 18 moves, Console open and closed), then through windOh: 26 of 26 again.
- With an iPad as second screen: macOS switches desktops on the screen the pointer is on, so moves failed while it
  was on the other one (3 of 3). The helper now puts the pointer on the window's screen for the move, and back
  afterwards. 23 of 23 checks with the helper alone; windOh's code didn't change.
- Between two desktops of the iPad: 28 of 28, also with the helper alone. Desktop numbers never move a window to
  the other screen.

**Review (Sonnet), of windOh's part and the helper:** 12 findings, all fixed. The important ones: keyboard mode took
the ⌃←/⌃→ the helper presses, so a move now ends it; stopping the helper at a bad moment could leave the Dock's drag
open; and its time limit was too short for long moves. Also: layouts, undo and hover leave windows alone during a
move, later chain steps are dropped when the helper is missing, and chains inside chains are checked.

After the fixes, with the iPad connected: `dev/desktop-test.sh` 31 of 31, now with keyboard mode, and 26 of 26 for
the helper (stopped at seven moments, two moves at once, ⌃⌥⌘ held down). Not tried on screen: moves of more than two
desktops, and changing displays during a move.

Not checked: full screen apps in between, and apps other than TextEdit. The helper is
published as [nijaba/space-mover](https://github.com/nijaba/space-mover), and has to be built from source.

## Check: Hammerspoon 2.0.0-rc.5 (2026-12-25)

windOh's `main` (v0.12.0 and the desktop actions) on 2.0.0-rc.3 and 2.0.0-rc.5, in a temporary virtual machine with
three displays. windOh itself is unchanged.

- Same results on both: 156 checks pass and the same 2 fail, both in keyboard mode (opening the palette from it, and
  holding N). Their cause isn't known yet.
- 8 of 8 new windows noticed, 8 of 8 placed by an app rule, and 12 of 12 restarts without a crash, on both.
- On the owner's Mac, `dev/desktop-test.sh` on rc.5: 31 of 31.

A first run on the Mac failed because the screen was locked, which said nothing about rc.5. `dev/desktop-test.sh` now
stops if the screen is locked, and rejects a result if it is locked at the end.

## Iteration 20: Sorting windows into desktops (v0.14.0, 2026-12-25)

New action type `sort`: moves the windows of a layout to the desktops set in it, with the `space-mover` helper, then
comes back. On demand only. Each window of a layout can have a desktop, set in the settings window's Layouts tab.

- A window goes where all its app's windows go; otherwise its title decides, or the title's last part (a browser's
  profile). It never guesses: a window that fits none, or several, stays put.
- Renaming a layout from the menu now also updates the actions that use it, as Settings already did.
- 390 unit tests, 13 of them new.
- `dev/m11-test.sh`: 10 of 10 on the owner's screen, with three TextEdit windows and an iPad connected: two windows
  sorted in 3.3 seconds, the same window active afterwards, a second sort that moves nothing, gathering on desktop 1,
  a desktop that doesn't exist, and an emergency stop during a sort. No other window changed desktop.
- A first run failed because the test windows opened on the iPad, whose desktops have other numbers. windOh left them
  there and said so; the test now puts them on the main display.

**Review (Sonnet):** two findings, both fixed. Updating a layout lost the desktops of windows with the same title,
and the README promised that a sort could gather windows from several displays.

Not checked on screen: apps other than TextEdit, and moves of more than two desktops.

## Iteration 21: Autozoom (v0.15.0, 2026-12-25)

New action type `autozoom`, asked for by the owner: every window of a display becomes a tile, and the active one grows to
1200 points by the full height, then goes back to its tile when another window or the desktop becomes active.

- While it is on, the emergency stop's keys first show all the tiles; twice within 2 seconds stops windOh.
- While it is on, no arrangement is remembered. Turning it off, stopping windOh or applying a layout puts the windows
  back where they were.
- 404 unit tests, 14 of them new.
- `dev/test-windows.sh m12`: 11 of 11 on the owner's screen, limited to three TextEdit windows, with an iPad connected.
  A window is at full size about 0.16 seconds after it becomes active. No other window moved.
- The first runs showed that `activate()` on the Finder is often ignored by macOS when the Finder has no window, which left
  a window active in the overview. `setFrontmost()` works.

**Review (Sonnet):** four findings, all fixed: a focus change just before turning it off could keep windows from growing the next
time; a layout left the windows it didn't place as tiles; a window slow to shrink could keep its big size as its tile; and the
tiles didn't follow a change of the display's size or the Dock.

Not checked on screen: more than three windows, apps with a minimum size, and changes of display while it is on.

## Iteration 22: Sorting and Autozoom in the Layouts menu (v0.15.1, 2026-12-25)

At the owner's request, `sort` and `autozoom` actions are listed with the layouts in the menu: a sort right after its layout,
Autozoom last, with a checkmark while it is on. Inside a folder they stay in the folder. Layouts are each user's own settings:
windOh comes with none. This log and a test described the owner's own layouts; those passages are now general.

## Check: Hammerspoon's menu bar icon after the displays wake (2026-12-25)

Hammerspoon 2.0.0-rc.5, which has the upstream fix for
[#653](https://github.com/Hammerspoon/Hammerspoon2/issues/653) (the icon redrawn without end, at 100% CPU, after the
displays woke). Run with the icon turned back on (`dockMenuBehaviour = both`), on a built-in display and a second
one over AirPlay, both Retina.

- The displays went to sleep and woke three times, with the screen locked each time. Hammerspoon stayed at or under
  1.2% CPU and about 80 MB throughout: dark, locked, and for over a minute after the first and the last unlock.
- It still answered commands afterwards, and no window had moved.
- The icon stays on; the Dock-only workaround is no longer used.

Not checked: displays of different sharpness side by side, as when the bug was first seen, and the Mac itself asleep.

## Iteration 23: Links by Chrome account, and Autozoom extras (v0.16.0, 2026-12-25)

**Why:** the owner picked these from the list of ideas.

**What changed**
- **Browser for links**: Chrome accounts get a name once, with their folder. Sites and "all other links" then use the
  name. Renaming an account changes it everywhere; one that is gone is flagged. Folder names still work.
- **Links from apps**: links no site matches can go by the app you were in, such as all links from a chat app to the
  work account. Hammerspoon doesn't say which app a link comes from, so windOh notes the app in front.
- **Autozoom**: some apps can have their own width, and two new actions go to the next and previous window.
- 9 new tests (416 pass).

**Sonnet's review (two findings), both fixed**
- A profile folder with another name than "Default" or "Profile 1" stopped working.
- After renaming an account, its links went to whichever account Chrome chose.

**Checked on screen** in a temporary virtual machine, on Hammerspoon 2.0.0-rc.5 (`dev/m12-test.js`, 16 of 16): both new keys,
quick presses, and a window with its own width. Real links handed to Hammerspoon from three apps went to the right rule,
although Hammerspoon itself comes to the front to take them. Not checked: Hammerspoon as the default browser, and that
Chrome used the chosen account, as the virtual machine has no Chrome.

## Iteration 24: Links by a word in their address (v0.16.1, 2026-12-25)

**Why:** the owner wants every link that mentions a company to open in that company's account, on any site.

**What changed**
- **Browser for links**: a site can be a word between stars, such as `*acme*`. It matches the word anywhere in the link's
  address. Only the address counts: windOh doesn't see the message the link was in.
- One new test (417 pass).

## Iteration 25: A shorter menu (v0.17.0, 2026-12-25)

**Why:** the owner found the windOh menu too long. It had 34 lines at the top level; the same settings now give 12.

**What changed**
- Layouts, sorts and Autozoom come first, one click away. Window actions share one "Window" submenu, with the palette and
  keyboard mode.
- "Manage Layouts" lists each layout, with everything that can be done to it: update, use automatically, options, rename
  and delete. Before, each of these had its own list of layouts.
- The actions for the next and previous window show only while Autozoom is on; their shortcuts are unchanged.
- "Open Settings File" is only in the Settings window (General) now. If the file has an error, the menu's first line opens
  that window.
- 4 more tests (421 pass).

**Sonnet's review (two small findings), both fixed:** without any layout, "Arrange Automatically" was missing, and hidden
actions could leave a stray line.

**Checked** in a temporary virtual machine on Hammerspoon 2.0.0-rc.5: the menu as drawn, a window action, undo, and setting a
layout to be used automatically. The submenus were read from Hammerspoon, not looked at open.

## Iteration 26: Telling two Claude windows apart (v0.18.0, 2026-12-25)

**Why:** with a second copy of the Claude app, signed in to another account, the two look the same. The owner had a small
Spoon that marks the second one, and wanted it in windOh.

**What changed**
- **Second Claude**, a new extra: the windows of a Claude app started with its own data folder get a colored border, a light
  tint and a label. Folder, label, color, thickness, corners and tint are set in the Extras tab. ⌃⌥⌘ T shows or hides
  the marks. Like every extra, it is off until turned on.
- It is the first extra that is part of windOh: nothing is downloaded for it. A copy loaded by `init.js` is left alone.
- A window that another one partly covers isn't marked, as the marks float above all windows.
- 3 new tests (424 pass).

**Sonnet's review (two small findings), both fixed:** the marks showed over windOh's own settings window, and a folder typed
with `~` or `$HOME` matched nothing.

**Checked** in a temporary virtual machine on Hammerspoon 2.0.0-rc.5, with a second TextEdit standing in for the second
Claude: only its window was marked, hiding and stopping removed the mark, and the settings window on top was left clear.

## Iteration 27: Switching between two Claudes (v0.19.0, 2026-12-25)

**Why:** the owner asked for shortcuts to switch between the two, and whether they open a Claude that isn't running.

**What changed**
- **Second Claude**: ⌃⌥⌘ 1 goes to the main Claude and ⌃⌥⌘ 2 to the second one, also while the marks are hidden. Both can
  be changed or removed in the Extras tab.
- One that isn't running, or has no window, is opened. The second is opened through an app that starts it, named in the
  settings, as only that app knows its folder and other settings.
- A minimized window comes back from the Dock.
- An extra can now have several shortcuts. 4 new tests (428 pass).

**Sonnet's review (two small findings), both fixed:** a press soon after quitting a Claude did nothing, and of two quick
presses the first could win.

**Checked** in a temporary virtual machine on Hammerspoon 2.0.0-rc.5, with two copies of TextEdit standing in and the real
keys: opening both, switching, and minimized windows. That found one problem, now fixed: a minimized window came back
behind the other copy. Not checked: a Claude that runs without a window.

## Iteration 28: A Claude without a window (v0.19.1, 2026-12-26)

**Why:** the one case iteration 27 left unchecked. Tested with the real Claude app, it was wrong: with its window closed,
⌃⌥⌘ 1 didn't bring the main Claude back but started another copy of it on the same data folder, and both kept running.

**What changed**
- A Claude that runs without a window is now asked to show it, with the event a click in the Dock sends, addressed to that
  one process. Only a Claude that isn't running is started.
- This also works for the second Claude when no app that starts it is named in the settings.
- 2 more tests (430 pass).

**Sonnet's review (two small findings), both fixed:** a press while a window was on its way back could lose to the earlier
one, and a window closed within 10 s of starting Claude didn't come back.

**Checked** in a temporary virtual machine on Hammerspoon 2.0.0-rc.5, with two copies of the real Claude app, signed out,
and the real keys: windows closed, hidden, minimized and in full screen, quick presses, and a Claude that had quit. Each time
the right one came forward, and no extra copy started. Not checked: a Claude that is signed in.

## Docs: a safe app to start the second Claude (2026-12-26)

**Why:** the README suggested an app made with `open -n` alone. Opened while that Claude ran without a window, such an app
started another copy on the same data folder (seen in a temporary virtual machine with the real Claude app).

**What changed:** the README has a script that shows the window of a Claude that runs, and starts only one that doesn't. No
change to windOh itself.

**Checked** in a temporary virtual machine, taken from the README as printed, in zsh and bash, with two copies of the real
Claude app, signed out: not running, without a window, and behind another app. No extra copy started. Not checked: the
Automator app itself.

## Docs: second-claude-launcher replaces the Automator app (2026-12-26)

**Why:** the owner made [second-claude-launcher](https://github.com/nijaba/second-claude-launcher), which installs the
second Claude as its own app with one command. Unlike an Automator app, it becomes Claude, so Claude gets its Dock icon.

**What changed:** the Second Claude part of the README points to it instead of the Automator script, and its examples
use `.claude-instances/work/` (with the final slash, so `work2` doesn't match) and `Claude Work`. No change to windOh
itself: the extra's hints name no folder.

**Checked** with windOh 0.19.1 and copies made by that project: matching `.claude-instances/test/` marked its window and
not the other second Claude's; with `.claude-instances/work/` and the copy named Work as the app that starts it,
⌃⌥⌘ 2 opened it when it wasn't running.

## Iteration 29: More than one extra Claude (v0.20.0, 2026-12-27)

**Why:** Second Claude marked only one copy, while second-claude-launcher can install several.

**What changed**
- More Claudes, a list in the Second Claude settings: each row has a label, a data folder, a color and, optionally, the app
  that starts it and a shortcut. The border's thickness, the corners and the tint are shared.
- Settings made before this work as they were, and ⌃⌥⌘ 1 and 2 are unchanged.
- In the settings page, a list can hold a color, and a row is added by itself only once all it needs is filled in.
- 2 more tests (432 pass).

**Checked** in a temporary virtual machine on Hammerspoon 2.0.0-rc.5, with three copies of the real Claude app, signed out,
two of them made by second-claude-launcher: each got its own border and label and the main one none; ⌃⌥⌘ 1, 2 and 3 went to
the right one, also when the third had no window or had quit, and no extra copy started. The settings page was checked in a
browser. Not checked: Claudes that are signed in.

## Check: Hammerspoon 2.0.1 (2026-12-27)

windOh v0.20.0 on 2.0.0-rc.5 and 2.0.1, in a temporary virtual machine with three displays. windOh itself is unchanged.
2.0.0 is rc.5 with a new version number, so it wasn't tested separately.

- Same results on both: 156 checks pass and the same 2 fail as on earlier versions, both in keyboard mode (opening the
  palette from it, and holding N). Their cause isn't known yet.
- 8 of 8 new windows noticed, 8 of 8 placed by an app rule, the same Settings window sizes, and 12 of 12 restarts without a
  crash, on both.
- 2.0.1 lets a key or mouse watcher send extra events by returning a list. windOh's watchers return only yes or no.

Not checked: anything on the owner's own screen, Autozoom, sorting windows into desktops, and Second Claude.

## Iteration 30: Shortcuts for Chrome accounts (v0.21.0, 2026-12-27)

**Why:** App shortcuts brought up whichever Chrome window was used last. The owner uses four Chrome accounts and wanted a
shortcut for each.

**What changed**
- A row in App shortcuts can name a Chrome account, as in Chrome's Profiles menu. Its shortcut goes to that account's
  window, or opens one, and starts Chrome if needed. It never hides Chrome. Other rows work as before.
- windOh chooses the account in Chrome's own menu, so it reads none of Chrome's files. The AppHotkeys Spoon is unchanged.
- With the window on another desktop, macOS can switch to that desktop and leave another app in front. windOh looks until
  the window has stayed in front, for up to about 2.5 s.
- The settings suggest the accounts while Chrome is running, and say when a name isn't one of them.
- 10 more tests (442 pass).

**Checked** in a temporary virtual machine on Hammerspoon 2.0.0-rc.5, with Chrome 159 and three made-up accounts, using the
real shortcuts: Chrome not running, no window yet, behind another app, minimized, Chrome hidden, and on another desktop
under another app (one press each time). Also with Chrome in French, whose window titles use another dash. The earlier
on-screen checks of App shortcuts and of the first extras still pass. Not checked there: signed-in accounts, or a Chrome
with a single account.
