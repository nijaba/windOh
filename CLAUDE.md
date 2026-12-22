# windOh: project rules

windOh is a window manager add-on (`.spoon2`) for **Hammerspoon 2 (JavaScript)** on this Mac
(macOS 27, 3 displays). These rules apply to this project only and come from the owner's kickoff
brief (2026-12-20).

## Deciding
- Decide by yourself. When in doubt, follow the reference app's user guide (named in CLAUDE.local.md, kept off the repo).
  If that is unclear, pick what best fits Apple's Human Interface Guidelines, simplicity and efficiency.
- Copy the reference app's **behaviour**, never its look: own icons, own wording, none of its assets or text.
- Never stop to wait for validation; show iterations instead. Stop only on "pause", or if something
  risks the owner's data or other apps.

## Models
- Opus 5.5 builds (medium effort; high for hover, event handling and window matching).
- Sonnet 5.5 does mechanical work (tests, docs, CI) and the end-of-milestone review.
- Haiku 5.5 scans logs and console output.
- Fable reviews and codes only when a problem has failed twice.

## Pre-authorized (no need to ask)
- Create the **public** GitHub repo `nijaba/windOh` (MIT); commit, push, open and **merge** PRs, tag releases.
- Edit Hammerspoon 2's config (`~/.config/hammerspoon2`), backing it up first.
- Use the screen with computer use; open, move and close test windows.
- Switch display mirroring, resolution and arrangement.
- Install named dev tools with Homebrew.

## Never
- Click macOS permission prompts, type passwords, or change Claude's own permission settings.
- Change the code of the extras' Spoons (by Chris Jones), in a copy, an install or at run time. windOh only
  sets their options and calls their public functions. If one needs a change, propose it upstream, with
  the owner's OK (decided 2026-12-22).
- Commit the owner's personal layouts file. Screenshots and recordings in the repo show only
  test windows Claude opened, never the owner's windows.

## Testing on the owner's screen
- Before each test run, save the owner's window arrangement; restore it afterwards. Test mainly on
  throwaway TextEdit/Finder windows opened for the test.
- Simulate plugging displays in and out with mirroring (3 → 2 → 1 screens and different pairs). Any
  test that leaves screens mirrored switches back to extended by itself after 30 s.
- Emergency hotkey ⌃⌥⌘ Esc stops windOh instantly.
- Other projects (TaskMenu) test on this Mac too: hold the shared lock while anything is on screen
  (`dev/screen-lock.sh`; `dev/hs-switch.sh` takes and frees it). If it is held, do other work first.
- The owner may be typing during a test. Name the test window in every action, and check that it is in
  front before anything that acts on the active window; if it isn't, stop and try again later.
- Stop processes only by ID, and only our own: `dev/hs-switch.sh` only quits
  the Hammerspoon it started itself. Open test documents locked (`chflags uchg`), so stray typing
  can't change them.

## Stable build and iterations
- `main` only gets code that passed the tests and the milestone review; each gets a tag (v0.1, v0.2…).
- The owner's Hammerspoon runs the latest stable tag. Switch to the dev version only during test runs.
- On "pause" or at the end of a test run: switch back to stable, reload, restore windows, stop.
  (Before v0.1 exists, "stable" means the backed-up original config.)
- Log every iteration in `ITERATIONS.md` (what changed, screenshots or short recordings) and send it
  to the owner as a file. One PR per milestone.

## Milestones
0. Hammerspoon 2 API inventory → `docs/api-inventory.md`.
1. Layouts. 2. Actions. 3. Keyboard mode. 4. Hover move/resize. 5. Settings window.
Stop after milestone 5 and send a summary. The full brief is kept in `docs/brief.md`.

## Technical facts
- URL scheme is `hammerspoon2://`; add-ons are `.spoon2` bundles loaded with `hs.spoons.load()`.
- Config lives in `~/.config/hammerspoon2/init.js`.
- Default hotkeys (⌃⌥⌘ +): L picker, P palette, Space keyboard mode, Z undo, S save layout,
  R restore last arrangement, Esc emergency stop.
- Pure logic (matching, fractions, display sets, config parsing) lives in modules testable with plain
  Node, no Hammerspoon needed.
