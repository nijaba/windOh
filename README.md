# windOh

windOh is a Spoon for [Hammerspoon 2](https://www.hammerspoon.org/2) that saves your window
layouts and puts them back when your displays change. Plug in a monitor, wake your Mac or
undock it, and your windows go where you left them. It also has window actions, a keyboard
mode, moving or resizing windows by holding keys and pointing, and a settings window.

windOh is new and used daily by its author on one Mac with three displays. Reports from other
setups are welcome in the [issues](https://github.com/nijaba/windOh/issues).

## Install

Install the Spoon once, from the Hammerspoon 2 Console:

```js
hs.spoons.install('windOh', { source: 'nijaba/windOh', ref: 'v0.21.0' })
```

Then load and start it in `~/.config/hammerspoon2/init.js`:

```js
hs.spoons.load('windOh').start()
```

windOh needs two permissions:

- Accessibility, to move and resize windows.
- Notifications, for the banner with an Undo button after an automatic arrangement.

## Hotkeys

All hotkeys use ⌃⌥⌘ (Control, Option, Command) plus a key.

| Keys | Action |
| --- | --- |
| ⌃⌥⌘ L | Find an action or layout |
| ⌃⌥⌘ P | Open the palette |
| ⌃⌥⌘ Space | Keyboard mode |
| ⌃⌥⌘ S | Save layout: save where your windows are now |
| ⌃⌥⌘ Z | Undo the last arrangement |
| ⌃⌥⌘ R | Restore last arrangement |
| ⌃⌥⌘ Esc | Stop windOh |

Change them in the settings window (Keyboard tab), or add `keyboard.hotkeys` to the settings file. Each entry is
`[modifiers, key]`; `null` turns a hotkey off. Stop can be moved but not removed.

```json
"keyboard": {
  "hotkeys": { "undo": [["ctrl", "alt", "cmd"], "u"], "palette": null }
}
```

The names are `picker`, `save`, `undo`, `restore`, `stop`, `palette`, `keyboard` and
`settings` (opens the settings window; no hotkey by default).

## Actions

An action moves or resizes the active window. windOh adds a set of starter actions the first
time it runs: Fill Screen, a Halves folder (left, right, top, bottom), a Quarters folder,
Thirds (a chain), Center, Center (macOS), Comfortable Size, Grow, Shrink, Next Display and
Revert. Edit, delete or add your own in the settings file.

- **Palette** (⌃⌥⌘ P): a small panel next to the active window. Each action's key is shown on
  the left; press it to run the action. Drag across the grid to place the window on those
  cells. Esc closes it. Set `palettePosition` to `"center"` to open it in the middle of the screen.
  ![The palette](docs/images/m2-palette.png)
- **Finder** (⌃⌥⌘ L): type to find an action or a layout, then Return.
- **Menu**: actions are also in the windOh menu bar menu, under Window. Those for the next and previous window show
  while Autozoom is on.
- **Folders** group actions in the menu and palette. A name that starts with `.` is hidden from
  menus and the palette but can still be used by chains, links and hotkeys.
- **Chains** run several steps. `together` runs every step in one go; `step` runs one step each
  time you trigger it; `stepPerWindow` does the same but remembers the step for each window.
  A folder with `"chain": "step"` behaves as a chain of its actions. The names used up to
  v0.5.2 (`all`, `loop` and `loopPerWindow`) still work.
- **Revert** puts a window back to where it was before windOh first moved it.
- Each action can have `"hotkey": [["ctrl","alt","cmd"], "k"]` and `"paletteKey": "k"`
  (a single key; arrow names such as `left` also work).

### Writing actions

Every action has a unique `name` and a `type`:

| Type | Fields |
| --- | --- |
| `grid` | `cols`, `rows`, `x`, `y`, `w`, `h`: cells on a grid over the usable area |
| `move` | `dx`, `dy`, `unit` (`pt` or `%`): move by a distance |
| `edge` | `edge` (`left`, `right`, `top`, `bottom`, `topLeft`, ...), `centerOnEdge`: go to an edge, keep the size |
| `center` | `mode` (`macos` or `actual`): macOS puts it a little above the middle |
| `resize` | `anchor`, `w`, `h`, `unit`, `centerMode`: resize around a fixed point; 0 keeps that size |
| `grow` | `edge` (or `all`), `amount`, `unit`: grow toward an edge, staying on screen |
| `shrink` | `edge` (or `all`), `amount`, `unit`: shrink from an edge |
| `display` | `direction` (`next`, `previous`, `east`, `west`, `north`, `south`), `proportional`, `loop` |
| `desktop` | `to` (`next`, `previous` or a desktop number), `follow` (default `true`): to another desktop (Space); see [Moving to another desktop](#moving-to-another-desktop) |
| `fullscreen` | toggle full screen |
| `revert` | back to the frame from before windOh first moved the window |
| `layout` | `layout`: apply a saved layout |
| `sort` | `layout`: move windows to the desktops set in that layout; see [Sorting windows into desktops](#sorting-windows-into-desktops) |
| `autozoom` | `width` (default 1200), `gap` (default 8), `widths`: turn [Autozoom](#autozoom) on or off; or `go`: `next` or `previous` window while it is on |
| `chain` | `mode` (`together`, `step`, `stepPerWindow`), `steps`: actions or `{"ref": "name"}` |
| `folder` | `actions`, optional `chain` mode |

A folder:

```json
{ "name": "Halves", "type": "folder", "actions": [
  { "name": "Left Half", "type": "grid", "cols": 2, "rows": 1, "x": 0, "y": 0, "paletteKey": "left" },
  { "name": "Right Half", "type": "grid", "cols": 2, "rows": 1, "x": 1, "y": 0, "paletteKey": "right" }
] }
```

A chain that reuses actions by name, one step per press:

```json
{ "name": "Left, then right", "type": "chain", "mode": "stepPerWindow",
  "hotkey": [["ctrl", "alt", "cmd"], "h"],
  "steps": [ { "ref": "Left Half" }, { "ref": "Right Half" } ] }
```

### Autozoom

Tiles every window of a display, and grows the active one. Add an action that turns it on and off:

```json
{ "name": "Autozoom", "type": "autozoom", "width": 1200 }
```

- Every window on the display you are on becomes a tile. The one you click, or switch to, becomes `width`
  points wide and as tall as the display, over its tile. It goes back to its tile when another window, or
  the desktop, becomes active. Dialogs and Spotlight change nothing.
- **The emergency stop's keys (⌃⌥⌘ Esc) work differently while it is on:** the first press shows all the
  tiles. A second press within 2 seconds stops windOh, as usual.
- It is listed with the layouts in the menu, with a checkmark while it is on. Choose it again to turn it off: the windows go back to where they were. Stopping windOh or applying
  a layout ends it too, and so does a change of displays.
- Tiles are sorted by app name, so an app keeps its place. New windows get a tile, and closed ones leave no gap.
- Apps with a minimum size can cover part of the tile next to them.
- `widths` gives some apps their own width, by app name or bundle ID:
  `"widths": [{ "app": "Slack", "width": 900 }]`
- Two more actions go through the windows, in the order of the tiles and round again at the end. They only work while
  Autozoom is on, and need a shortcut to be of use:

```json
{ "name": "Next Window", "type": "autozoom", "go": "next", "hotkey": [["ctrl", "alt", "cmd"], "right"] },
{ "name": "Previous Window", "type": "autozoom", "go": "previous", "hotkey": [["ctrl", "alt", "cmd"], "left"] }
```
- It stays on one display and one desktop (Space); it waits while you are on another desktop.

### Moving to another desktop

Experimental, and off until you add an action for it. macOS 27.3 no longer lets apps move windows
between desktops (Spaces), so this needs a small helper program, [`space-mover`](https://github.com/nijaba/space-mover#install), which has the Dock carry
the window along while it switches desktop. windOh looks for it at `~/.local/bin/space-mover`; set
`desktopHelper` in `options` if it is somewhere else.

```json
{ "name": "Desktops", "type": "folder", "actions": [
  { "name": "To Next Desktop", "type": "desktop", "to": "next" },
  { "name": "To Previous Desktop", "type": "desktop", "to": "previous" },
  { "name": "Send to Desktop 3", "type": "desktop", "to": 3, "follow": false }
] }
```

- You see the desktops switch, even with `"follow": false`, which brings you back afterwards.
- "Move left a space" and "Move right a space" must be on in System Settings › Keyboard › Keyboard
  Shortcuts › Mission Control.
- Desktop numbers count across displays, as in Mission Control: with 3 desktops on the first, the second
  display's start at 4. A number on another display than the window's does nothing but say so.
- With several displays, the pointer goes to the window's display for the move, then back.
- It stays on the window's display, and stops at the first and last desktop and at full screen apps.
- It ends keyboard mode, and nothing else arranges windows until the window has arrived.
- Undo and Revert don't bring a window back to its earlier desktop.
- It relies on undocumented parts of macOS, so an update can break it.

### Sorting windows into desktops

Give the windows of a layout a desktop, in the settings window's Layouts tab (or `"desktop": 2` in a
window of the settings file). Then add an action that sorts them, with the same helper as above:

```json
{ "name": "Sort Work", "type": "sort", "layout": "Work" }
```

- It is listed in the menu right after its layout.
- It runs only when you ask, moves one window after another (1 to 2 seconds each), and comes back to the
  desktop you were on. Don't use the mouse buttons meanwhile. The emergency stop ends it.
- If all of an app's windows in the layout have the same desktop, every window of that app goes there.
  Otherwise the title decides, or its last part: Chrome's ends with the profile, so each profile can have a
  desktop. A window that fits none, or several, stays where it is.
- It doesn't change sizes or positions, and applying the layout doesn't change desktops.
- Windows that were on another desktop when Hammerspoon started are left out until you have shown that
  desktop once: macOS hides them from it.
- To bring a layout's windows together again, sort with a layout whose windows all have the same desktop. A window
  stays on its display, so one that is on another display than that desktop is left there, and windOh says so.

## Keyboard mode

Press ⌃⌥⌘ Space (or choose Keyboard Mode in the menu, or open the `keyboard` link) to move the
active window with the keyboard. A blue frame and a small badge show that it is on. Keys keep
working until it ends: with Esc, a key it does not use (that key still reaches the app), a click,
another window coming to the front, or a few seconds without a key. All moves in one session
make a single undo step.

| Keys | What they do |
| --- | --- |
| Arrows or H J K L | Plain arrows do what `arrows` says (default: move 50 pt, staying on the display) |
| ⇧ + arrow | Move by the fine step (1 pt) |
| ⌘ + arrow | Half, then quarter, then the next display that way |
| ⌥ + arrow | Grow toward that edge |
| ⌥⇧ + arrow | Shrink from that edge |
| ⌃ + arrow | Move to the display that way |
| ⌥⌘ + arrow | Move to that edge |
| Return, Tab, Space | Fill Screen, Center, Revert |
| Esc | End keyboard mode |
| An action's `paletteKey` | Run that action |
| ? | Show or hide the cheat sheet |

![The cheat sheet](docs/images/m3-cheatsheet.png)

Settings go in `keyboard` in the settings file:

| Key | Default | Meaning |
| --- | --- | --- |
| `step` | `50` | Points an arrow moves, grows or shrinks the window |
| `fineStep` | `1` | Points with ⇧ held |
| `timeoutSeconds` | `5` | End after this long without a key; `0` never |
| `cheatSheet` | `true` | Show the key list under the badge |
| `arrows` | `"move"` | Plain arrows: `move`, `moveFree` (may leave the display), `halves`, `edge`, `display` or `grow` |
| `vim` | `true` | H J K L work as arrows |
| `keys` | see below | Actions for `return`, `tab`, `space`, `escape`: an action name, `"exit"` or `null` |

The default `keys` are Fill Screen, Center, Revert and `"exit"`. For example:

```json
"keyboard": {
  "arrows": "halves",
  "step": 100,
  "keys": { "space": "Thirds", "return": "Fill Screen", "escape": "exit" }
}
```

## Hover move and resize

Hold ⌃⌥ and move the pointer: the window under it follows. Hold ⌃⌥⇧ instead to resize it from
the corner nearest the pointer, while the opposite corner stays put. You don't need to click;
let go of the keys to stop. Each move or resize is one undo step (⌃⌥⌘ Z).

- The keys must match exactly, so ⌃⌥⌘ (the hotkey keys) never starts a hover. The first 3 pt
  of pointer movement are ignored, so a small wobble while you reach for a hotkey doesn't nudge
  the window.
- The window is looked up once, when the keys go down. Over the desktop, it starts as soon as
  the pointer reaches a window.
- Nothing happens while a mouse button is held, so drags and selections are left alone. A click
  during a hover ends it, and the click still goes through.
- It doesn't start while keyboard mode or the palette is open, or when you let go of ⌘ after a
  ⌃⌥⌘ hotkey and are left holding ⌃⌥.
- A window never gets smaller than 120 × 80 pt this way. If an app keeps a window bigger or
  smaller than asked, the fixed corner still stays put.
- Panels and dialogs are skipped: pointing at one moves the window behind it.

![Resizing in outline style: the frame shows the new size; the window follows on release](docs/images/m4-outline-resize.png)

Settings go in `hover` in the settings file:

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Turn hover move and resize on or off |
| `move` | `["ctrl", "alt"]` | Keys to hold for moving; `null` turns moving off |
| `resize` | `["ctrl", "alt", "shift"]` | Keys to hold for resizing; `null` turns resizing off |
| `corner` | `"nearest"` | `nearest`, or `bottomRight` to always resize from the bottom-right corner |
| `style` | `"live"` | `live`: the window follows. `outline`: a frame follows and the window moves when you let go |
| `raise` | `true` | Bring the window to the front when it starts moving |

Key names are `ctrl`, `alt`, `shift` and `cmd`; `control`, `option` and `command` work too. Each
set needs ctrl, alt or cmd (shift alone is held while typing), can't be ⌃⌥⌘ (the hotkey keys),
and move and resize can't use the same keys. For example:

```json
"hover": { "move": ["ctrl", "cmd"], "resize": ["ctrl", "cmd", "shift"], "style": "outline" }
```

## App rules

Rules run an action on new windows. They are the `rules` list in the settings file:

```json
"rules": [
  { "app": "com.apple.Terminal", "title": "", "action": "Right Half", "delay": 0.3, "enabled": true }
]
```

This puts every new Terminal window on the right half. `app` is a bundle ID or an app name
(any case). `title`, if given, must appear in the window title. `action` is an action name.
`delay` is seconds to wait after the window appears (default 0.3). `enabled: false` pauses a
rule. The first matching rule wins.

## Layouts

Your layouts are at the top of the windOh menu bar menu: choose one to apply it. What you can do to a layout is under
Manage Layouts, then its name. The hotkeys above work too.

- **Applying a layout** brings its windows forward in saved order and focuses the first one, so
  windows saved in the same place stack with the first on top. After a display change it only
  takes focus when a window moved; Apply Now in the settings window and chain steps don't.
- **Save Layout** stores the position of your windows now, along with the displays you have.
  If the name already exists, you choose Update.
- **Update** has two modes. Replace makes the layout your current windows. Merge adds
  your current windows to it and replaces saved windows of the same app and title.
- **Options**, per layout:
  - Match windows: by app and title, by front-to-back order, or any window.
  - Scale to Other Displays: fit the layout to displays of a different size.
  - Launch Missing Apps: start apps the layout uses that are not running.
  - Hide Other Apps: hide apps that are not in the layout.
- **Use Automatically** picks the layout windOh applies by itself: one for these exact
  displays, and one for any N displays. The menu shows the current choice; choose it again to turn it off.
- **Last arrangement**: windOh remembers where your windows are every so often. Restore Last
  Arrangement puts them back where they were on the displays you have now.
- **Undo**: after an automatic arrangement, a notification says how many windows moved and has
  an Undo button. Undo is also in the menu and on the hotkey.

You can also rename and delete layouts there. "Arrange Automatically", at the end of Manage Layouts, turns
the automatic arrangement on or off.

**Spaces:** layouts arrange the windows on the Spaces you can see, and don't move windows from
one Space to another ([actions](#moving-to-another-desktop) can). When you unplug a display, macOS can keep that display's windows on a Space
of their own. They are still open, so swipe between Spaces to reach them. When you plug the
display back in, macOS brings them back.

## Extras

windOh can install and run a few Spoons by other authors, and has one extra of its own. They are all off until you turn one on
in the settings window's Extras tab. Pick one in the list to see its settings; a green dot means it is on,
a red one that it needs attention.

![The settings window, Extras tab](docs/images/extras-tab.jpg)

| In the list | Spoon | What it does | Shortcut |
| --- | --- | --- | --- |
| Window border | [FocusBorder](https://github.com/cmsj/Spoons2) | Draws a border around the active window | ⌃⌥⌘ B shows or hides it |
| Pointer finder | [MouseCircle](https://github.com/cmsj/Spoons2) | Shows where the pointer is | ⌃⌥⌘ M |
| Auto reload | [ConfigReloader](https://github.com/cmsj/Spoons2) | Reloads Hammerspoon when a `.js` file in its config folder changes, such as `init.js` or a Spoon | |
| Launcher | [Seal](https://github.com/cmsj/Spoons2) | A launcher for apps, sums and windOh's own actions and layouts | ⌃⌥⌘ A |
| Screen sharing | [ScreenSharing](https://github.com/cmsj/Spoons2) | Connects to another Mac, or ends the session | ⌃⌥⌘ C |
| App shortcuts | [AppHotkeys](https://github.com/cmsj/Spoons2) | Opens, shows or hides an app, or goes to a Chrome account | Yours, one per app or account |
| Browser for links | [URLDispatcher](https://github.com/cmsj/Spoons2) | Opens each link in the browser and Chrome account you chose for its site or app | |
| Status lights | [Statuslets](https://github.com/cmsj/Spoons2) | Shows small lights that say whether something works, such as your internet connection | |
| Keep awake | [Caffeine](https://github.com/cmsj/Spoons2) | A cup in the menu bar that keeps the display awake | ⌃⌥⌘ N |
| Second Claude | Part of windOh | Marks the windows of a second Claude app, and of any others, with a colored border and a label | ⌃⌥⌘ T shows or hides them; ⌃⌥⌘ 1 and 2 go to the main and the second Claude |

The nine Spoons are by Chris Jones, under the MIT license.

- **None of the Spoons' code is in windOh.** Turning one on downloads it from its author's repository
  the first time, at one exact commit that was checked for windOh. A Spoon runs with all of
  Hammerspoon's permissions, so windOh doesn't update them by itself.
- **Your own Spoons stay yours.** If your `init.js` already loads one of these, windOh leaves it
  alone. If one is installed but not loaded, windOh uses the installed copy, whatever its
  version. If your own ConfigReloader is running, turning on an extra makes it reload once.
- The emergency stop also stops the extras. The shortcuts work only while their extra is on.
- Turning an extra off leaves its files installed. To remove them, run
  `hs.spoons.uninstall('FocusBorder')` in the Hammerspoon Console.

In the settings file, a missing option means the default, and `"hotkey": null` means none:

```json
"extras": {
  "FocusBorder": { "enabled": true, "color": "#FF8800", "width": 6, "radius": 16 },
  "MouseCircle": { "enabled": true, "hotkey": [["ctrl", "alt", "cmd"], "m"] },
  "ConfigReloader": { "enabled": true, "debounce": 1.5 }
}
```

`MouseCircle` also has `colors`, `dimAlpha`, `spotlightRadius` and `holdTime`. Its `colors` are the
rings, in the order they close in; the last one stays around the pointer.

**Second Claude** is for a second copy of the Claude app, signed in to another account and started with its own data
folder. To make one, use [SecundOh](https://github.com/nijaba/secundoh), a separate and unofficial Mac app. SecundOh can
also draw the colored borders and has the same shortcuts, so with it you may not need this extra. Use one or the other: with
both on, you see two borders, and both answer a shortcut. To keep only windOh's shortcuts, set the border thickness and the
tint to 0 and leave the label empty.

A Claude called Work in SecundOh is the app `Claude Work`, with its data in `~/.claude-instances/work/`. In the extra's
settings, put `.claude-instances/work/` as its data folder, with the final slash so that `work2` doesn't match, `Claude
Work` as the app that starts it, and a label. windOh reads the folder from the app's command line (`ps`) and draws over the
window; nothing inside Claude is changed. A window that another one partly covers, or that is full screen, isn't marked.
⌃⌥⌘ 1 brings the main Claude to the front and ⌃⌥⌘ 2 the second one, also while
the marks are hidden (`mainKey` and `secondKey` in the settings file). One without a window shows it again, and one
that isn't running is opened; for the second, through the app that starts it (`opener`).

Don't start the second Claude with `open -n` alone: if it is running without a window, that starts another copy on the
same data folder, and both keep running.

```json
"ClaudeTint": { "enabled": true, "match": ".claude-instances/work/", "opener": "Claude Work", "label": "Work", "color": "#009E94", "width": 5, "radius": 16, "tint": 0.05 }
```

For a third Claude and any after it, add a row under More Claudes, each with its own label, data folder, color and, if you
like, app that starts it and shortcut. They share the border's thickness, the corners and the tint. In the settings file:

```json
"others": [{ "label": "Club", "match": ".claude-instances/club/", "opener": "Claude Club", "color": "#7A3FF2", "key": [["ctrl", "alt", "cmd"], "3"] }]
```

With Hammerspoon 2.0.0-rc.1, a new window may get its `FocusBorder` border only once it is moved: a bug
in Hammerspoon's window filters, fixed in 2.0.0-rc.2.

### Seal

Type part of an app, action or layout name, or a sum such as `12*7`. An action applies to the
window that was in front. Type `win` to list all windOh actions and layouts. These parts are off
until you turn them on:

| Part | Keyword | In the settings file |
| --- | --- | --- |
| Files in your home folder | `file` | `filesearch` |
| Connect a VPN | `vpn` | `vpn` |
| Screenshot to the clipboard | `cap` | `screencapture` |
| Clipboard history | `pb` | `pasteboard`, `historySize`, `saveHistory` |

Clipboard history skips what password managers mark as secret, and is forgotten when Hammerspoon
restarts, not when you turn it off. With `saveHistory` on, everything else you copy, and what the
history already holds, is kept unencrypted in
`~/.config/hammerspoon2/Seal_pasteboard_history.json`. Turning it off later doesn't delete that
file.

A file in `~/.config/hammerspoon2/seal_plugins` with the name of one of these parts, such as
`calc.js`, replaces it. To use plugins of your own with other names, load Seal from your `init.js`.

### ScreenSharing

Fill in the address of the other Mac (`host`), which must have Screen Sharing turned on. With the
user name (`user`) too, Screen Sharing can use the password you saved in it; windOh never sees
passwords. `mode` is `highPerformance` or `standard`, and `fullscreen` is on by default.

If exactly one session is open, the shortcut ends it, even one to another Mac that you opened
yourself.

### AppHotkeys

Add a row for each app and record its shortcut. The shortcut opens the app, brings it to the front,
or hides it if it is already in front. Use the app's name as Finder shows it in the Applications
folder, with the same capitals; the settings window suggests them as you type.

```json
"AppHotkeys": { "enabled": true, "apps": [
  { "app": "Safari", "hotkey": [["ctrl", "alt", "cmd"], "1"] },
  { "app": "Visual Studio Code", "hotkey": [["ctrl", "alt", "cmd"], "v"] }
] }
```

If you use several Chrome accounts (profiles), give each its own row, with the account's name as in Chrome's Profiles
menu. Its shortcut goes to that account's window, also on another desktop, or opens one if there is none. It never
hides Chrome.

```json
{ "app": "Google Chrome", "account": "Work", "hotkey": [["ctrl", "alt"], "1"] }
```

These are the names in Chrome's menu, not those you give under `profiles` in URLDispatcher. If you rename an account in
Chrome, change it here too.

A shortcut that something else in windOh already uses doesn't work, and the settings window says
what uses it. If two rows have the same one, the first row gets it.

### URLDispatcher

Links you click in other apps open in the browser you set for their site or for the app, and in the Chrome
account (profile) you set, if you use several. After turning it on, choose Hammerspoon 2 as the default web browser in
System Settings, Desktop & Dock: macOS then hands it every link.

```json
"URLDispatcher": { "enabled": true,
  "profiles": [ { "name": "Home", "folder": "Default" }, { "name": "Work", "folder": "Profile 1" } ],
  "fallback": "com.google.Chrome", "fallbackProfile": "Home",
  "rules": [
    { "site": "github.com/my-team", "browser": "com.google.Chrome", "profile": "Work" },
    { "site": "apple.com", "browser": "com.apple.Safari" }
  ],
  "apps": [ { "app": "Slack", "browser": "com.google.Chrome", "profile": "Work" } ]
}
```

- The first row that matches wins. `example.com` includes its subdomains, `example.com/team` is only
  that part of the site, and `*` stands for anything. `*acme*` is any link with that word in its address, such as
  `github.com/acme/app`; the text around the link or on the page doesn't count.
- `apps` is for links no site matches. Hammerspoon can't tell which app a link comes from, so windOh goes by the
  app you were in when it opened. A link in a notification counts as from the app you were in, not the one that sent it.
- `fallback` is the browser for all other links (Safari if you don't choose one). It also opens links
  while URLDispatcher is off, after the emergency stop, and when a site's browser is gone. If windOh
  starts with an error in its settings file, links open in Safari until it is fixed.
- `profiles` names your Chrome accounts, once. To find a folder, open `chrome://version` in that account and take the
  last part of "Profile Path", such as `Default` or `Profile 1`. The folder must exist. A folder's own name
  works too. Once you have a list, Chrome chooses the account for a name that isn't in it.
- **Links need Hammerspoon.** While it is the default browser, a link clicked when Hammerspoon isn't
  running, or while it starts, can be lost. Before you quit or remove Hammerspoon or windOh for good,
  choose another default browser.
- Links you click inside a browser stay in that browser.
- If your `init.js` already takes links with `hs.urlevent.httpCallback`, windOh leaves that alone and
  URLDispatcher doesn't start.
- URLDispatcher writes the links it handles to the Hammerspoon Console.

### Statuslets

Each check is a name and a command. The dot is green when the command ends with exit code 0, red when
it doesn't, and gray until the first result. The dots are in the bottom-right corner of the main
display, beside the Dock.

![Status lights](docs/images/statuslets.png)

```json
"Statuslets": { "enabled": true, "checks": [
  { "name": "Internet", "command": "/sbin/ping -c 1 -t 5 1.1.1.1", "interval": 60 },
  { "name": "Website", "command": "/usr/bin/curl -fsS -m 10 -o /dev/null https://example.com" }
] }
```

- `command` starts with the full path of the program. Quotes keep words together. No shell runs it, so
  `|`, `>`, `$`, `*` and `~` do nothing special. If you need them: `/bin/sh -c "df / | grep -q disk"`.
- `interval` is in seconds, 300 if left out. A command that takes longer than 30 seconds, or than its
  interval, is stopped and counts as not working.
- A dot that is always red can also mean that the program's path is wrong: try the command in Terminal.
- The commands run with your account's rights, so only add ones you trust. Changing any setting here
  runs all checks again.
- Also: `ok`, `fail` and `textColor` (colors), `textSize`, and `backdrop` (true or false).

### Caffeine

Click the cup in the menu bar, or press the shortcut, to keep the display awake; do it again to let it
sleep. The cup is full while the display is kept awake. It starts empty each time Hammerspoon starts,
and the emergency stop lets the display sleep again. It doesn't change what closing a MacBook's
lid does.

## Links

These links work from Terminal (`open`), Shortcuts or other apps. Encode spaces and special
characters in names, for example `Work%20Desk`.

```
hammerspoon2://windoh?action=apply&layout=Work
hammerspoon2://windoh?action=save&layout=Work
hammerspoon2://windoh?action=save&layout=Work&mode=merge
hammerspoon2://windoh?action=run&name=Left%20Half
hammerspoon2://windoh?action=palette
hammerspoon2://windoh?action=keyboard
hammerspoon2://windoh?action=undo
hammerspoon2://windoh?action=restore
hammerspoon2://windoh?action=settings
hammerspoon2://windoh?action=settings&tab=hover
```

`save` with `mode=merge` merges into an existing layout. Without it, `save` saves a new layout
or replaces the existing one. `settings` opens the settings window, on the tab given by `tab`
(`general`, `actions`, `layouts`, `keyboard`, `hover`, `rules` or `extras`).

## Settings window

Choose Settings… in the windOh menu (or open the `settings` link) to change everything without
editing the file. Changes are saved as you make them, into the same settings file.

![The settings window, Actions tab](docs/images/m5-settings-actions.png)

| Tab | What it has |
| --- | --- |
| General | Automatic arrangement, the menu bar item, where the palette opens, timing, the settings file |
| Actions | Your actions and folders: add, duplicate, delete, reorder, move into a folder. Each kind has its own fields; a grid action is set by dragging across cells. Shortcuts are recorded by typing them. Chains list their steps, which run other actions or are their own moves |
| Layouts | Rename, options, Apply Now, Replace or Merge with the current windows, Delete, saving the current windows as a new layout, and which layout is used automatically |
| Keyboard | The hotkeys, and how keyboard mode works |
| Hover | Hover move and resize: on or off, the keys, the corner and the style |
| App Rules | Rules that run an action on new windows of an app |
| Extras | Add-ons by other authors: on or off, their options and shortcuts |

- Renaming an action or layout also renames what points to it: chain steps, app rules,
  keyboard-mode keys, automatic choices and "Apply layout" actions. Something still in use
  can't be deleted; the window says what uses it.
- A shortcut already used by windOh is refused, and so is one without ⌃, ⌥ or ⌘ (it would fire
  while you type). While you type a shortcut, windOh's other hotkeys are off, except the
  emergency stop.
- Hand edits keep working: the window shows changes to the file as they happen, and a change in
  the window only replaces the part of the file it edits. If the file was changed by hand since
  the window last showed it, the change is refused and the window shows the file as it is.
- If the file has an error, the window says so and changes nothing until the error is fixed.
- ⌘1 to ⌘7 switch tabs; ⌘W closes the window.

## Settings file

Settings live in `~/.config/hammerspoon2/windOh.json`. The settings window edits this file;
to edit it by hand, open it from the General tab of that window.
Pass `{configPath: '...'}` to `start()` to use another path. If you edit it by hand, windOh
picks up the changes. If the file has an error, windOh shows a warning and never overwrites
it: fix the error and it carries on.

Layouts, defaults and hotkeys are stored there too. The `options` keys and their defaults:

| Key | Default | Meaning |
| --- | --- | --- |
| `autoApply` | `true` | Apply layouts when the set of displays changes |
| `applyOnWake` | `true` | Also on wake or unlock, if the displays changed meanwhile |
| `notifyOnAutoApply` | `true` | Show the notification with Undo after an automatic arrangement |
| `settleSeconds` | `2.5` | Wait this long after the last display event |
| `quietAfterChangeSeconds` | `15` | No last-arrangement snapshot this long after a display change |
| `snapshotEverySeconds` | `20` | How often the last arrangement is remembered |
| `undoDepth` | `10` | How many arrangements Undo can step back |
| `secondSetDelay` | `0.4` | Set window frames again after this many seconds, for apps that resize in steps |
| `launchTimeoutSeconds` | `10` | How long to wait for launched apps' windows |
| `menuBar` | `true` | Show the menu bar item |
| `palettePosition` | `"window"` | Where the palette opens: `"window"` (next to the active window) or `"center"` (middle of its screen) |
| `desktopHelper` | not set | Path of the `space-mover` helper, if it isn't `~/.local/bin/space-mover` |
| `defaultActionsAdded` | `true` | Set once the starter actions were added; deleting them all is respected |

These options must have the right kind of value (true or false, or a number from 0; `undoDepth`
a whole number from 1); a wrong one counts as an error in the file. Unknown keys are kept.

## Development

Run the tests with `npm test` (Node 24). The scripts in `dev/` are for on-screen tests on the
author's Mac and move real windows; do not run them elsewhere.

## License

MIT.
