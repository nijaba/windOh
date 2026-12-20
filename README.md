# windOh

windOh is a Spoon for [Hammerspoon 2](https://www.hammerspoon.org/2) that saves your window
layouts and puts them back when your displays change. Plug in a monitor, wake your Mac or
undock it, and your windows go where you left them. More features are coming: grid actions,
a keyboard mode and hover move/resize.

Status: milestone 1 of 5 (layouts that follow your displays).

## Install

Install the Spoon once, from the Hammerspoon 2 Console:

```js
hs.spoons.install('windOh', { source: 'nijaba/windOh', ref: 'v0.1' })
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
| ⌃⌥⌘ L | Find layout: pick a layout or action |
| ⌃⌥⌘ S | Save layout: save where your windows are now |
| ⌃⌥⌘ Z | Undo the last arrangement |
| ⌃⌥⌘ R | Restore last arrangement |
| ⌃⌥⌘ Esc | Stop windOh |

⌃⌥⌘ P and ⌃⌥⌘ Space are reserved for later milestones.

To change a hotkey, add `keyboard.hotkeys` to the settings file. Each entry is
`[modifiers, key]`; `null` turns a hotkey off. Stop can be moved but not removed.

```json
"keyboard": {
  "hotkeys": { "undo": [["ctrl", "alt", "cmd"], "u"], "palette": null }
}
```

The names are `picker`, `save`, `undo`, `restore`, `stop`, `palette` and `keyboard`.

## Layouts

Everything is in the windOh menu bar menu. The hotkeys above do the same things.

- **Save Layout** stores the position of your windows now, along with the displays you have.
  If the name already exists, you choose Update.
- **Update Layout** has two modes. Replace makes the layout your current windows. Merge adds
  your current windows to it and replaces saved windows of the same app and title.
- **Layout Options**, per layout:
  - Match windows: by app and title, by front-to-back order, or any window.
  - Scale to Other Displays: fit the layout to displays of a different size.
  - Launch Missing Apps: start apps the layout uses that are not running.
  - Hide Other Apps: hide apps that are not in the layout.
- **Use Automatically** picks the layout windOh applies by itself: one for these exact
  displays, and one for any N displays. The menu shows the current choice.
- **Last arrangement**: windOh remembers where your windows are every so often. Restore Last
  Arrangement puts them back where they were on the displays you have now.
- **Undo**: after an automatic arrangement, a notification says how many windows moved and has
  an Undo button. Undo is also in the menu and on the hotkey.

You can also rename and delete layouts from the menu. "Arrange Automatically" in the menu turns
the automatic arrangement on or off.

## Links

These links work from Terminal (`open`), Shortcuts or other apps. Encode spaces and special
characters in names, for example `Work%20Desk`.

```
hammerspoon2://windoh?action=apply&layout=Work
hammerspoon2://windoh?action=save&layout=Work
hammerspoon2://windoh?action=save&layout=Work&mode=merge
hammerspoon2://windoh?action=undo
hammerspoon2://windoh?action=restore
```

`save` with `mode=merge` merges into an existing layout. Without it, `save` saves a new layout
or replaces the existing one.

## Settings file

Settings live in `~/.config/hammerspoon2/windOh.json`. Use "Open Settings File" in the menu.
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

## Development

Run the tests with `npm test` (Node 24). The scripts in `dev/` are for on-screen tests on the
author's Mac and move real windows; do not run them elsewhere.

## License

MIT.
