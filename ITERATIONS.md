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
