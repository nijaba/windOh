# windOh: kickoff brief

You are building **windOh**, a window manager add-on for **Hammerspoon 2 (JavaScript)** on this Mac
(macOS 27, 3 displays). It is an experiment: the rules below apply to this project only. Start by
writing them into this folder's `CLAUDE.md`, then work autonomously.

## Rules for this project (local only)
- Decide by yourself. When in doubt, follow the reference app's user guide (named in CLAUDE.local.md, kept off the repo).
  If it is unclear, pick what best fits Apple's Human Interface Guidelines, simplicity and efficiency.
  Copy the reference app's behaviour, never its look: own icons, own wording, none of its assets or text.
- Never stop to wait for my validation. Show iterations instead (below). Stop only if I say "pause",
  or if something risks my data or other apps.
- Models: Opus 5.5 builds (medium effort; high for hover, event handling and window matching).
  Sonnet 5.5 does mechanical work (tests, docs, CI). Haiku 5.5 scans logs and console output.
  Fable reviews and codes only when a problem has failed twice. Sonnet does an end-of-milestone review.
- Pre-authorized, no need to ask: create the **public** GitHub repo `nijaba/windOh` (MIT), commit, push,
  open and **merge** PRs, tag releases; edit Hammerspoon 2's config (back it up first);
  use my screen with computer use; open, move and close test windows; switch display mirroring,
  resolution and arrangement; install named dev tools with Homebrew.
- Never: click macOS permission prompts, type passwords, change your own permission settings.
- Public repo: screenshots and recordings show only your own test windows, never mine. My personal
  layouts file is never committed.

## Testing on my screen
- Before each test run, save my window arrangement; restore it afterwards. Test mainly on throwaway
  TextEdit/Finder windows you open yourself.
- Simulate plugging displays in and out with mirroring (3 → 2 → 1 screens and different pairs). Any
  test that leaves screens mirrored switches back to extended by itself after 30 s.
- An emergency hotkey (⌃⌥⌘ Esc) stops windOh instantly.

## Stable build and iterations
- `main` only gets code that passed the tests and the milestone review; each gets a tag (v0.1, v0.2…).
  My Hammerspoon runs the latest stable tag. Switch to the dev version only during your test runs.
- On "pause" or at the end of a test run: switch back to stable, reload, restore my windows, stop.
- Log every iteration in `ITERATIONS.md` (what changed, screenshots or short recordings) and send it to
  me as a file. One PR per milestone.

## Milestones
0. **Hammerspoon 2 API inventory.** Use Hammerspoon 2 2.0.0-rc.1 (or newer); record the macOS 27.x
   version too. Check that it has what the plan needs: window and screen control, display watcher,
   wake/unlock events, overlay drawing (palette, grid, cheat sheet), mouse and key event taps (hover),
   web views (settings), mirroring control, hotkeys, menu bar, notifications, URL handlers. For any gap:
   work around it, or adjust that milestone. Write the result in `docs/api-inventory.md`, starting
   from the draft `windOh-api-inventory.md` I put in this folder (checked against the rc.1 source;
   confirm its "Still to confirm on the Mac" list), then delete the draft.
1. **Layouts:** save; Update (Replace/Merge); match by app, front-to-back order or any window; scale
   to other displays; launch apps; hide other apps; auto-apply for an exact display set or a display
   count, also on wake/unlock, with a notification offering Undo; remember the last arrangement per
   display set. Rules learned from an earlier prototype:
   - Store window positions as fractions of the screen's usable area (without menu bar and Dock), so
     layouts survive resolution changes. Clamp windows hanging off screen to stay on it.
   - Match saved windows to current ones per app (bundle ID, else app name): exact title first, then
     title ignoring case and numbers ("Inbox (12)" = "Inbox (3)"), then whatever is left in
     front-to-back order. Each window is used once.
   - Find a saved screen again by UUID, then by name, then by left-to-right position among the rest;
     anything left over goes to the main display.
   - A display set is identified by its sorted screen UUIDs. Auto-apply looks for an exact display set
     first, then a display count, then the last arrangement for that set.
   - After a display change, wait about 2.5 s for macOS to stop sending events, and take no "last
     arrangement" snapshot for 15 s (windows are where macOS dumped them).
   - Undo restores the frames from before each arrangement (keep the last 10). Set a frame twice
     (again after about 0.4 s) for apps that resize in steps or change screens.
   - Deleting or renaming a layout updates any default that points to it.
   - A config file that can't be parsed is never overwritten: warn, and save nothing until it's fixed.
   - Test these rules with plain unit tests that don't need Hammerspoon.
2. **Actions:**
   - move & resize on a grid, move to edge, centre (2 modes), resize from an anchor, grow/shrink,
     move to another display (proportional, loop), revert, app rules for new windows;
   - chains (run all, loop, loop per window) and folders;
   - search picker;
   - hotkey palette shown next to the active window (instead of a palette that pops up over the window's green button).
3. **Keyboard mode:** overlay on the active window, arrows and vim keys, ⌘+arrow for halves,
   Return/Tab/Space/Esc each set to an action, cheat sheet.
4. **Hover move/resize:** with modifiers held, the window under the pointer moves or resizes from the
   nearest corner; "live" and "outline" styles.
5. **Settings window** (General, Actions, Layouts, Keyboard, Hover, App rules) editing the same JSON
   file; hand edits keep working; a file with an error is never overwritten.

Also: a menu bar menu, `hammerspoon2://` links (apply, run, save, undo), and one JSON config file
(options, actions, layouts, rules, keyboard, hover). Package windOh as a `.spoon2` bundle.

Default hotkeys (⌃⌥⌘ +):
- L: picker
- P: palette
- Space: keyboard mode
- Z: undo
- S: save layout
- R: restore last arrangement
- Esc: emergency stop

Stop after milestone 5 and send me a summary.
