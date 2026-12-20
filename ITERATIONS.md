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
