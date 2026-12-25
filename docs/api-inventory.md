# windOh: Hammerspoon 2 API inventory

Checked on the Mac on **2026-12-20**: **macOS 27.3 (build 26C62)**, **Hammerspoon 2 2.0.0-rc.1**
(`net.tenshu.Hammerspoon-2`), three displays (a 4K external, the built-in Retina display at 120 Hz,
a 1080p external). Started from a draft checked against the rc.1 source; every row below was either
run on this Mac (**run**) or read from the app's bundled `hammerspoon.d.ts` (**typed**).

Legend: ✅ present · 🟡 present, with a caveat · 🔨 not built in, windOh builds it · ❌ missing

## Summary

Everything the plan needs is there. Not built in: grid and saved layouts (windOh's own job anyway).
Corrections to the draft: the canvas constructor is `hs.canvas.create()`, the frontmost app is
`hs.application.frontmost()`, event-tap watchers must be `start()`ed, and `AXEnhancedUserInterface`
is not implemented by any app tested here (it doesn't block resizing). One check still needs the
owner: clicking **Undo** on a notification (Notification Center can't be driven by computer use).

## By plan item

| Plan item | Hammerspoon 2 API | Status | How checked |
|---|---|---|---|
| List windows, front to back | `hs.window.orderedWindows()`, `allWindows()`, `visibleWindows()`, `forID()` | ✅ | run |
| Read and set a window's frame | `win.frame` get/set (an `HSRect`), `moveAndResize(rect, duration)`; `hs.window.animationDuration` is 0.2 by default | ✅ | run: exact on TextEdit, VS Code, Chrome, on all 3 displays, first try |
| Window properties for matching | `id`, `title`, `application`, `pid`, `role`, `subrole`, `isStandard`, `isMinimized`, `isFullscreen`, `screen` | ✅ | run |
| Move to another screen | `win.moveToScreen(screen, {resize, ensureInBounds, duration})`; setting `frame` across screens also works | ✅ | run (frame) / typed |
| Window under the mouse | `hs.window.windowAtPoint(new HSPoint(x, y))` | 🟡 costly per event, see hover | run |
| Centre | `win.centerOnScreen(screen, {ensureInBounds, duration})` | ✅ | typed |
| New windows (app rules) | `hs.windowfilter.create(rules)` then `.on("windowCreated", fn)` | ✅ | typed |
| Screens: list, names, UUIDs | `hs.screen.all()`, `main()`, `primary()`, `screen.uuid`, `name` | 🟡 compare screens by `uuid`, not with `===` (each call returns new objects) | run |
| Usable area | `screen.frame` is already the usable area (menu bar removed); `screen.fullFrame` is the whole display | ✅ | run |
| Display changes | `hs.screen.on("change", fn)` | ✅ one event per mirror/unmirror, 350–520 ms later | run |
| Wake and unlock | `hs.power.on("systemDidWake" \| "screensDidWake" \| "screensDidUnlock" \| "screensDidLock", fn)` | ✅ | run (registration) |
| Mirroring for tests | `screen.mirrorOf(other)`, `screen.mirrorStop()` | ✅ | run: 4 combinations, all restored |
| Resolution, arrangement (tests) | `setMode()`, `availableModes`, `setOrigin()`, `setPrimary()` | ✅ | typed |
| Menu bar menu | `hs.menubar.create()`; `HSImage.fromSymbol()` for an SF Symbol icon | ✅ | run (exists) |
| Search picker | `hs.chooser.create()` | ✅ | run (exists) |
| Global hotkeys | `hs.hotkey.bind()` | ✅ | run (exists) |
| Keyboard mode | `hs.hotkey.createModal()`; or a modify tap `hs.eventtap.addWatcher([eventTypes.keyDown], fn)` + `.start()` that consumes keys while the overlay is up | ✅ | run (exists) / typed |
| Overlays (palette, grid, cheat sheet, outlines) | `hs.canvas.create(rect)` + `appendElements`, `level()`, `show()`, `destroy()`, `mouseCallback`; or `hs.ui.window()` with stacks, text, buttons | ✅ | run: canvas created and shown |
| Hover move/resize | `hs.eventtap.addWatcher([eventTypes.mouseMoved, leftMouseDragged, flagsChanged], fn, true)` **then `.start()`**; `currentModifiers()`, `mouseLocation()` | 🟡 watcher is cheap; per-event window lookup is not | run |
| Settings window | `hs.ui.webview()` creates a `UIWebView`; `hs.ui.window(rect).webview(element)` embeds it (macOS 26+) | ✅ | run (`hs.ui.window`) / typed |
| Prompts and toasts | `hs.ui.textPrompt()`, `hs.ui.dialog()`, `hs.ui.alert()` | ✅ | run (exists) |
| Notification with Undo | `hs.notify.create({title, body, actions: [{identifier: "undo", title: "Undo"}], callback})` then `.send()` | 🟡 permission granted; the Undo click is not confirmed yet (needs the owner) | run (send) |
| `hammerspoon2://` links | `hs.urlevent.bind("windoh", (name, params, pid, url) => …)` | ✅ params decoded (`Test%20One` → `Test One`) | run |
| Config file and watcher | `hs.fs.read/write/exists/move/mkdir`, `hs.fs.createPathWatcher()`; native `JSON` | ✅ | run (read/write) / typed |
| Small saved state | `hs.userdefaults.get/set` | ✅ | run (exists) |
| Launch missing apps | `hs.application.launchOrFocus(bundleID)` → Promise | ✅ | typed |
| Hide other apps | `app.hide()`, `app.unhide()`, settable `app.isHidden`; `hs.application.runningApplications()` | ✅ | typed |
| Frontmost app | `hs.application.frontmost()` (not `frontmostApplication`) | ✅ | run |
| `AXEnhancedUserInterface` | `hs.ax.applicationElement(app).setAttributeValue(...)` | 🟡 **throws** `kAXErrorNotImplemented` on TextEdit, VS Code and Chrome 159; not needed: frames apply anyway | run |
| Timers | `hs.timer.doAfter/doEvery/create`; no `delayed()`: use `doAfter` and `stop()` to debounce | ✅ | run |
| Driving tests from the shell | `hs.ipc.start()` in `init.js`; CLI at `Hammerspoon 2.app/Contents/MacOS/hs2` (not on PATH) | ✅ | run |
| Packaging | `.spoon2` bundles via `hs.spoons.load()` | ✅ | run (exists) |
| Grid, layouts, tiling | none usable | 🔨 windOh builds its own | typed |
| Move windows between Spaces | removed (macOS 27.3) | 🟡 through the `space-mover` helper, run with `hs.task` | run (`dev/desktop-test.sh`, `dev/test-windows.sh`) |

## Measurements

**Hover CPU** (120 synthetic mouse moves per second for 10 s; Hammerspoon process CPU):

| Watcher | Hammerspoon CPU | Extra over baseline |
|---|---|---|
| none (baseline: posting the events) | 7% | — |
| idle: checks modifiers only | 8% | ≈ +1% |
| `windowAtPoint()` on every event | 35% | ≈ +28% |

Decision for milestone 4: keep the listen-only watcher running all the time (cheap); look up the
window **once** when the modifiers go down, then only do arithmetic per event, and throttle frame
writes to the display's refresh rate.

**Mirroring** (`hs.screen.on("change")`, measured from the `mirrorOf()` call):

| Change | Events | Delay |
|---|---|---|
| 1080p onto 4K (3→2) / back | 1 / 1 | 419 / 400 ms |
| Built-in onto 4K (3→2) / back | 1 / 1 | 385 / 522 ms |
| 1080p onto built-in (3→2) / back | 1 / 1 | 355 / 371 ms |
| 1080p + built-in onto 4K (3→1) / back | 2 (one per call) / 1 | 350, 715 / 495 ms |

Real cables send more events than mirroring, so the 2.5 s settle time from the brief stays.

## Gotchas found

1. `hs2` reads piped input **one line at a time**: multi-line code must be loaded with
   `eval(hs.fs.read(path))` (see `dev/arrangement.js`).
2. `hs.permissions.checkNotifications()` returns **false for a few seconds after launch** even when
   granted. Call `requestNotifications()` (resolves `true` at once, no prompt, when already granted).
3. Granting Input Monitoring takes effect only after restarting Hammerspoon 2.
4. rc.1 **crashed on quit** once (AppKit display-cycle exception while closing windows). Prefer
   `hs.reload()` over quitting; after a quit, check the process is gone and relaunch.
5. An **unedited** TextEdit document can make TextEdit quit by itself (automatic termination). Test
   windows use saved text files instead.
6. App names can carry invisible characters: WhatsApp's is `U+200E WhatsApp`. Matching by app name
   strips format characters; bundle ID is preferred anyway.
7. `hs.screen.main()` returns a new object each call: compare screens by `uuid`.

## Decisions

- **Virtual displays** (`scripts/virtual-displays/`): not now. Mirroring already gives three
  different 2-screen sets and a 1-screen set, which covers exact-set, count and fallback matching.
  Revisit if a test needs a display windOh has never seen.
- **Test safety**: `dev/mirror-test.sh` records the display setup with `displayplacer` (Homebrew)
  and runs a separate 30 s watchdog that restores it even if Hammerspoon dies. Windows are saved and
  restored with `dev/arrangement.js` around every run; this run restored 18/18 windows exactly.
  The script checks the recording before mirroring, restores displays and windows on any exit, and
  picks screens from the live list (no hard-coded names).

## Still open

1. Owner clicks **Undo** on the "windOh test" notification → confirm `callback` gets
   `actionIdentifier: "undo"`. Re-checked during milestone 1, where the real Undo banner is built.
